import { Prisma, UserRole } from "@prisma/client";
import { z } from "zod";
import prisma from "../../lib/prisma";
import { AuditService } from "../audit/audit.service";
import {
  TransactionService,
  getWorkflowDateRangeWindow,
  type WorkflowDateRangeWindow,
  type WorkflowTransaction,
} from "../transactions/transaction.service";
import { ApiError } from "../../utils/api-error";
import {
  intentInterpretationSchema,
  type IntentInterpretation,
} from "../intent/intent.types";
import { ACTION_REGISTRY, isWorkflowAction, type WorkflowAction } from "./action-registry";
import type {
  FailureReasonCount,
  GatewayFailureRate,
  WorkflowDateRangeUsed,
  WorkflowExecutionResult,
  WorkflowExecutionStepResult,
  WorkflowExecutionSummary,
} from "./workflow-execution.types";
import type {
  WorkflowConfiguration,
  WorkflowPlan,
  WorkflowStep,
} from "./workflow.types";
import { WorkflowPlannerService } from "./workflow-planner.service";

const persistedStepInputSchema = z
  .object({
    stepId: z.string().regex(/^step-\d+$/),
    title: z.string().min(1),
    description: z.string().min(1),
    inputSummary: z.string().min(1),
    dependencies: z.array(z.string().regex(/^step-\d+$/)),
    configuration: z.unknown(),
  })
  .strict();

type PersistedWorkflow = Prisma.WorkflowExecutionGetPayload<{
  include: { steps: true };
}>;

interface ValidatedWorkflow {
  workflow: PersistedWorkflow;
  plan: WorkflowPlan;
  orderedSteps: PersistedWorkflow["steps"];
}

interface ExecutionState {
  workflowId: string;
  configuration: WorkflowConfiguration;
  dateRangeWindow: WorkflowDateRangeWindow;
  dateRangeUsed: WorkflowDateRangeUsed;
  transactions?: readonly WorkflowTransaction[];
  filteredTransactions?: readonly WorkflowTransaction[];
  failureReasonGroups?: FailureReasonCount[];
  mostCommonFailureReason?: FailureReasonCount | null;
  gatewayFailureRates?: GatewayFailureRate[];
  totalMatchingTransactions?: number;
  failedTransactions?: number;
  completedAt?: Date;
  summary?: WorkflowExecutionSummary;
}

type ActionOutput = Record<string, unknown>;
type ActionHandler = (state: ExecutionState) => Promise<ActionOutput>;

function toPrismaJsonObject(value: ActionOutput): Prisma.InputJsonObject {
  const serialized = JSON.stringify(value);
  if (!serialized) {
    throw new ApiError(500, "Workflow action returned invalid output");
  }
  const parsed: unknown = JSON.parse(serialized);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ApiError(500, "Workflow action returned invalid output");
  }
  return parsed as Prisma.InputJsonObject;
}

function getTransactions(
  transactions: readonly WorkflowTransaction[] | undefined,
  action: string,
): readonly WorkflowTransaction[] {
  if (!transactions) {
    throw new ApiError(500, `${action} is missing its transaction input`);
  }
  return transactions;
}

function getFindConfiguration(
  configuration: WorkflowConfiguration,
): Extract<WorkflowConfiguration, { intentType: "FIND_FAILED_TRANSACTIONS" }> {
  if (configuration.intentType !== "FIND_FAILED_TRANSACTIONS") {
    throw new ApiError(500, "The workflow configuration does not match its action");
  }
  return configuration;
}

function getCompareConfiguration(
  configuration: WorkflowConfiguration,
): Extract<
  WorkflowConfiguration,
  { intentType: "COMPARE_GATEWAY_FAILURE_RATES" }
> {
  if (configuration.intentType !== "COMPARE_GATEWAY_FAILURE_RATES") {
    throw new ApiError(500, "The workflow configuration does not match its action");
  }
  return configuration;
}

function getDateRangeUsed(
  dateRangeWindow: WorkflowDateRangeWindow,
): WorkflowDateRangeUsed {
  return {
    type: dateRangeWindow.type,
    startAt: dateRangeWindow.startAt.toISOString(),
    endAt: dateRangeWindow.endAt.toISOString(),
    timeZone: "UTC",
  };
}

function groupByFailureReason(
  transactions: readonly WorkflowTransaction[],
): FailureReasonCount[] {
  const counts = new Map<string | null, number>();
  for (const transaction of transactions) {
    const reason = transaction.failureReason?.trim() || null;
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([failureReason, count]) => ({ failureReason, count }))
    .sort((left, right) => {
      const byCount = right.count - left.count;
      if (byCount !== 0) return byCount;
      if (left.failureReason === null) return 1;
      if (right.failureReason === null) return -1;
      return left.failureReason.localeCompare(right.failureReason);
    });
}

function buildSummary(state: ExecutionState, completedAt: Date): WorkflowExecutionSummary {
  const configuration = state.configuration;
  const totalMatchingTransactions = state.totalMatchingTransactions ?? 0;
  const failedTransactions = state.failedTransactions ?? 0;
  const gatewayFailureRates = state.gatewayFailureRates ?? [];
  const failureReasonAnalysis =
    state.failureReasonGroups === undefined
      ? null
      : {
          groups: state.failureReasonGroups,
          mostCommon: state.mostCommonFailureReason ?? null,
        };

  let message: string;
  if (configuration.intentType === "FIND_FAILED_TRANSACTIONS") {
    if (failureReasonAnalysis) {
      const common = failureReasonAnalysis.mostCommon;
      message = common
        ? `${totalMatchingTransactions} failed transaction(s) matched. The most common recorded failure reason was ${common.failureReason ?? "not recorded"} (${common.count}).`
        : `${totalMatchingTransactions} failed transaction(s) matched; no failure reasons were recorded.`;
    } else {
      message = `${totalMatchingTransactions} failed transaction(s) matched the requested filters.`;
    }
  } else {
    message =
      totalMatchingTransactions === 0
        ? "No transactions matched the selected gateways and date range."
        : `Compared failure rates for ${gatewayFailureRates.length} selected gateway(s) across ${totalMatchingTransactions} transaction(s).`;
  }

  return {
    workflowId: state.workflowId,
    intentType: configuration.intentType,
    status: "COMPLETED",
    completedAt: completedAt.toISOString(),
    totalMatchingTransactions,
    failedTransactions,
    dateRangeUsed: state.dateRangeUsed,
    gatewayFilter:
      configuration.intentType === "FIND_FAILED_TRANSACTIONS"
        ? configuration.filters.gateway
        : null,
    gatewayFailureRates,
    failureReasonAnalysis,
    message,
  };
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
    .join(",")}}`;
}

function getSafeStepError(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : "The action failed because of a server error";
}

export class WorkflowExecutionService {
  private readonly planner = new WorkflowPlannerService();
  private readonly transactionService = new TransactionService();
  private readonly auditService = new AuditService();

  async persistPlan(
    userId: string,
    instruction: string,
    intent: IntentInterpretation,
    plan: WorkflowPlan,
  ): Promise<void> {
    const validatedIntent = intentInterpretationSchema.parse(intent);

    await prisma.$transaction(async (transaction) => {
      await transaction.workflowExecution.create({
        data: {
          id: plan.workflowId,
          userId,
          originalInstruction: instruction,
          interpretedIntent: validatedIntent,
          status: "PLANNED",
          createdAt: new Date(plan.createdAt),
          steps: {
            create: plan.steps.map((step) => ({
              action: step.action,
              status: step.status,
              stepOrder: step.order,
              input: {
                stepId: step.stepId,
                title: step.title,
                description: step.description,
                inputSummary: step.inputSummary,
                dependencies: step.dependencies,
                configuration: plan.configuration,
              },
            })),
          },
        },
      });

      await this.auditService.recordEvent(transaction, {
        userId,
        executionId: plan.workflowId,
        action: "WORKFLOW_PLANNED",
        details: {
          intentType: plan.intentType,
          stepCount: plan.totalSteps,
        },
      });
    });
  }

  async execute(
    workflowId: string,
    userId: string,
    role: UserRole,
  ): Promise<WorkflowExecutionResult> {
    const validated = await this.loadAndValidateWorkflow(workflowId, userId);
    for (const step of validated.orderedSteps) {
      if (
        !isWorkflowAction(step.action) ||
        !ACTION_REGISTRY[step.action].requiredPermissions.includes(role)
      ) {
        throw new ApiError(403, "You do not have permission to execute this workflow");
      }
    }

    const startedAt = new Date();
    await prisma.$transaction(async (transaction) => {
      const transition = await transaction.workflowExecution.updateMany({
        where: {
          id: workflowId,
          userId,
          status: "PLANNED",
        },
        data: {
          status: "EXECUTING",
          startedAt,
        },
      });
      if (transition.count !== 1) {
        throw new ApiError(409, "This workflow is no longer available for execution");
      }
      await this.auditService.recordEvent(transaction, {
        userId,
        executionId: workflowId,
        action: "WORKFLOW_EXECUTION_STARTED",
        details: { stepCount: validated.orderedSteps.length },
      });
    });

    const dateRangeWindow = getWorkflowDateRangeWindow(
      validated.plan.configuration.filters.dateRange,
      startedAt,
    );
    const state: ExecutionState = {
      workflowId,
      configuration: validated.plan.configuration,
      dateRangeWindow,
      dateRangeUsed: getDateRangeUsed(dateRangeWindow),
    };
    const stepResults: WorkflowExecutionStepResult[] = [];

    for (const [index, persistedStep] of validated.orderedSteps.entries()) {
      const action = persistedStep.action;
      if (!isWorkflowAction(action)) {
        throw new ApiError(409, "The stored workflow contains an unapproved action");
      }

      try {
        await prisma.workflowStep.update({
          where: { id: persistedStep.id },
          data: { status: "RUNNING", error: null },
        });
        const output = await this.executeAction(action, state);
        await prisma.workflowStep.update({
          where: { id: persistedStep.id },
          data: { status: "COMPLETED", output: toPrismaJsonObject(output) },
        });
        stepResults.push({
          stepId: validated.plan.steps[index].stepId,
          action,
          order: persistedStep.stepOrder,
          status: "COMPLETED",
          output,
        });
      } catch (error) {
        await this.recordFailure(
          workflowId,
          userId,
          persistedStep.id,
          persistedStep.stepOrder,
          action,
          getSafeStepError(error),
        );
        console.error("Workflow action failed:", {
          workflowId,
          action,
          name: error instanceof Error ? error.name : "UnknownError",
        });
        throw new ApiError(
          500,
          "Workflow execution failed; no further actions were run",
        );
      }
    }

    const completedAt = state.completedAt ?? new Date();
    const summary = state.summary;
    if (!summary) {
      throw new ApiError(500, "The workflow completed without a result summary");
    }
    await prisma.$transaction(async (transaction) => {
      const transition = await transaction.workflowExecution.updateMany({
        where: {
          id: workflowId,
          userId,
          status: "EXECUTING",
        },
        data: {
          status: "COMPLETED",
          completedAt,
        },
      });
      if (transition.count !== 1) {
        throw new ApiError(409, "The workflow execution state changed unexpectedly");
      }
      await this.auditService.recordEvent(transaction, {
        userId,
        executionId: workflowId,
        action: "WORKFLOW_EXECUTION_COMPLETED",
        details: {
          totalMatchingTransactions: summary.totalMatchingTransactions,
          failedTransactions: summary.failedTransactions,
        },
      });
    });

    return {
      workflowId,
      status: "COMPLETED",
      startedAt: startedAt.toISOString(),
      completedAt: completedAt.toISOString(),
      steps: stepResults,
      summary,
    };
  }

  private async loadAndValidateWorkflow(
    workflowId: string,
    userId: string,
  ): Promise<ValidatedWorkflow> {
    const workflow = await prisma.workflowExecution.findFirst({
      where: { id: workflowId, userId },
      include: { steps: true },
    });
    if (!workflow) {
      throw new ApiError(404, "Workflow not found");
    }
    if (workflow.status !== "PLANNED" || workflow.completedAt !== null) {
      throw new ApiError(409, "This workflow has already been submitted for execution");
    }

    const intent = intentInterpretationSchema.safeParse(workflow.interpretedIntent);
    if (!intent.success) {
      throw new ApiError(409, "The stored workflow intent is invalid");
    }

    let plan: WorkflowPlan;
    try {
      plan = this.planner.plan(workflow.originalInstruction, intent.data);
    } catch (error) {
      if (error instanceof ApiError) {
        throw new ApiError(409, "The stored workflow plan is invalid");
      }
      throw error;
    }

    const orderedSteps = [...workflow.steps].sort(
      (left, right) => left.stepOrder - right.stepOrder,
    );
    if (orderedSteps.length !== plan.steps.length) {
      throw new ApiError(409, "The stored workflow steps are invalid");
    }

    for (const [index, step] of orderedSteps.entries()) {
      const expected = plan.steps[index];
      const storedInput = persistedStepInputSchema.safeParse(step.input);
      if (
        !isWorkflowAction(step.action) ||
        step.action !== expected.action ||
        step.stepOrder !== expected.order ||
        step.status !== expected.status ||
        step.output !== null ||
        step.error !== null ||
        !storedInput.success ||
        storedInput.data.stepId !== expected.stepId ||
        storedInput.data.title !== expected.title ||
        storedInput.data.description !== expected.description ||
        storedInput.data.inputSummary !== expected.inputSummary ||
        canonicalJson(storedInput.data.dependencies) !==
          canonicalJson(expected.dependencies) ||
        canonicalJson(storedInput.data.configuration) !==
          canonicalJson(plan.configuration)
      ) {
        throw new ApiError(409, "The stored workflow steps failed integrity validation");
      }
    }

    return { workflow, plan, orderedSteps };
  }

  private async executeAction(
    action: WorkflowAction,
    state: ExecutionState,
  ): Promise<ActionOutput> {
    const handlers: Record<WorkflowAction, ActionHandler> = {
      FETCH_TRANSACTIONS: async (context) => {
        const gateways =
          context.configuration.intentType === "COMPARE_GATEWAY_FAILURE_RATES"
            ? context.configuration.filters.gateways
            : undefined;
        context.transactions = await this.transactionService.findForWorkflow(
          context.dateRangeWindow,
          gateways,
        );
        return {
          candidateTransactionCount: context.transactions.length,
          dateRangeUsed: context.dateRangeUsed,
        };
      },
      FILTER_TRANSACTIONS: async (context) => {
        const configuration = getFindConfiguration(context.configuration);
        const transactions = getTransactions(
          context.transactions,
          "FILTER_TRANSACTIONS",
        );
        context.filteredTransactions = transactions.filter(
          (transaction) =>
            transaction.status === configuration.filters.status &&
            (configuration.filters.gateway === null ||
              transaction.gateway === configuration.filters.gateway),
        );
        return {
          matchingTransactionCount: context.filteredTransactions.length,
          status: configuration.filters.status,
          gateway: configuration.filters.gateway,
          dateRange: context.dateRangeUsed,
        };
      },
      GROUP_BY_FAILURE_REASON: async (context) => {
        context.failureReasonGroups = groupByFailureReason(
          getTransactions(context.filteredTransactions, "GROUP_BY_FAILURE_REASON"),
        );
        return {
          groups: context.failureReasonGroups.map((group) => ({
            failureReason: group.failureReason,
            count: group.count,
          })),
        };
      },
      IDENTIFY_COMMON_FAILURE_REASON: async (context) => {
        const groups = context.failureReasonGroups;
        if (!groups) {
          throw new ApiError(
            500,
            "IDENTIFY_COMMON_FAILURE_REASON is missing grouped input",
          );
        }
        context.mostCommonFailureReason = groups[0] ?? null;
        return {
          mostCommon: context.mostCommonFailureReason
            ? {
                failureReason: context.mostCommonFailureReason.failureReason,
                count: context.mostCommonFailureReason.count,
              }
            : null,
        };
      },
      GROUP_BY_GATEWAY: async (context) => {
        const configuration = getCompareConfiguration(context.configuration);
        const transactions = getTransactions(
          context.transactions,
          "GROUP_BY_GATEWAY",
        );
        context.totalMatchingTransactions = transactions.length;
        context.gatewayFailureRates = configuration.filters.gateways.map(
          (gateway) => {
            const gatewayTransactions = transactions.filter(
              (transaction) => transaction.gateway === gateway,
            );
            return {
              gateway,
              totalTransactions: gatewayTransactions.length,
              failedTransactions: gatewayTransactions.filter(
                (transaction) => transaction.status === "FAILED",
              ).length,
              failureRate: null,
            };
          },
        );
        return {
          gateways: context.gatewayFailureRates.map((gateway) => ({
            gateway: gateway.gateway,
            totalTransactions: gateway.totalTransactions,
          })),
        };
      },
      CALCULATE_FAILURE_RATE: async (context) => {
        const gatewayFailureRates = context.gatewayFailureRates;
        if (!gatewayFailureRates) {
          throw new ApiError(
            500,
            "CALCULATE_FAILURE_RATE is missing grouped gateway input",
          );
        }
        context.gatewayFailureRates = gatewayFailureRates.map((gateway) => ({
          ...gateway,
          failureRate:
            gateway.totalTransactions === 0
              ? null
              : Number(
                  (
                    (gateway.failedTransactions / gateway.totalTransactions) *
                    100
                  ).toFixed(2),
                ),
        }));
        context.failedTransactions = context.gatewayFailureRates.reduce(
          (total, gateway) => total + gateway.failedTransactions,
          0,
        );
        return {
          gatewayFailureRates: context.gatewayFailureRates.map((gateway) => ({
            gateway: gateway.gateway,
            totalTransactions: gateway.totalTransactions,
            failedTransactions: gateway.failedTransactions,
            failureRate: gateway.failureRate,
          })),
        };
      },
      PREPARE_RESULT_SUMMARY: async (context) => {
        if (context.configuration.intentType === "FIND_FAILED_TRANSACTIONS") {
          const transactions = getTransactions(
            context.filteredTransactions,
            "PREPARE_RESULT_SUMMARY",
          );
          context.totalMatchingTransactions = transactions.length;
          context.failedTransactions = transactions.filter(
            (transaction) => transaction.status === "FAILED",
          ).length;
        }
        context.completedAt = new Date();
        context.summary = buildSummary(context, context.completedAt);
        return { summary: context.summary };
      },
    };

    return handlers[action](state);
  }

  private async recordFailure(
    workflowId: string,
    userId: string,
    stepId: string,
    stepOrder: number,
    action: WorkflowAction,
    safeMessage: string,
  ): Promise<void> {
    const completedAt = new Date();
    await prisma.$transaction(async (transaction) => {
      await transaction.workflowStep.update({
        where: { id: stepId },
        data: { status: "FAILED", error: safeMessage },
      });
      await transaction.workflowStep.updateMany({
        where: {
          executionId: workflowId,
          stepOrder: { gt: stepOrder },
          status: { in: ["READY", "PENDING"] },
        },
        data: {
          status: "BLOCKED",
          error: "Blocked because an earlier workflow step failed",
        },
      });
      await transaction.workflowExecution.updateMany({
        where: { id: workflowId, userId, status: "EXECUTING" },
        data: { status: "FAILED", completedAt },
      });
      await this.auditService.recordEvent(transaction, {
        userId,
        executionId: workflowId,
        action: "WORKFLOW_EXECUTION_FAILED",
        details: { failedAction: action },
      });
    });
  }
}
