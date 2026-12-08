import { randomUUID } from "node:crypto";
import { ApiError } from "../../utils/api-error";
import {
  intentInterpretationSchema,
  type IntentInterpretation,
} from "../intent/intent.types";
import {
  ACTION_REGISTRY,
  isWorkflowAction,
  type WorkflowAction,
} from "./action-registry";
import type {
  WorkflowConfiguration,
  WorkflowPlan,
  WorkflowStep,
} from "./workflow.types";

type SupportedIntent = Exclude<
  IntentInterpretation,
  { intentType: "UNSUPPORTED" }
>;

const DATE_RANGE_LABELS = {
  TODAY: "today",
  YESTERDAY: "yesterday",
  THIS_WEEK: "this week",
  LAST_7_DAYS: "the last 7 days",
} as const;

function getConfiguration(intent: SupportedIntent): WorkflowConfiguration {
  if (intent.intentType === "FIND_FAILED_TRANSACTIONS") {
    return {
      intentType: intent.intentType,
      filters: intent.filters,
      analysis: intent.analysis,
    };
  }

  return {
    intentType: intent.intentType,
    filters: intent.filters,
  };
}

function getActions(intent: SupportedIntent): WorkflowAction[] {
  if (intent.intentType === "COMPARE_GATEWAY_FAILURE_RATES") {
    return [
      "FETCH_TRANSACTIONS",
      "GROUP_BY_GATEWAY",
      "CALCULATE_FAILURE_RATE",
      "PREPARE_RESULT_SUMMARY",
    ];
  }

  if (intent.analysis === "MOST_COMMON_FAILURE_REASON") {
    return [
      "FETCH_TRANSACTIONS",
      "FILTER_TRANSACTIONS",
      "GROUP_BY_FAILURE_REASON",
      "IDENTIFY_COMMON_FAILURE_REASON",
      "PREPARE_RESULT_SUMMARY",
    ];
  }

  return [
    "FETCH_TRANSACTIONS",
    "FILTER_TRANSACTIONS",
    "PREPARE_RESULT_SUMMARY",
  ];
}

function getInputSummary(
  action: WorkflowAction,
  configuration: WorkflowConfiguration,
): string {
  const dateRange = DATE_RANGE_LABELS[configuration.filters.dateRange.type];

  if (action === "FETCH_TRANSACTIONS") {
    return `Prepare to use transaction records for ${dateRange}; no records are fetched during planning.`;
  }

  if (action === "FILTER_TRANSACTIONS") {
    if (configuration.intentType !== "FIND_FAILED_TRANSACTIONS") {
      throw new ApiError(500, "The workflow plan contains incompatible filters");
    }
    const gateway = configuration.filters.gateway ?? "all supported gateways";
    return `status=${configuration.filters.status}; gateway=${gateway}; dateRange=${configuration.filters.dateRange.type}.`;
  }

  if (action === "GROUP_BY_FAILURE_REASON") {
    return "Use the filtered failed transactions; group by failure reason.";
  }

  if (action === "IDENTIFY_COMMON_FAILURE_REASON") {
    return "Use failure-reason groups to identify the group with the highest count.";
  }

  if (action === "GROUP_BY_GATEWAY") {
    if (configuration.intentType !== "COMPARE_GATEWAY_FAILURE_RATES") {
      throw new ApiError(500, "The workflow plan contains incompatible gateways");
    }
    const gateways = configuration.filters.gateways.length
      ? configuration.filters.gateways.join(", ")
      : "none selected";
    return `gateways=${gateways}; dateRange=${configuration.filters.dateRange.type}.`;
  }

  if (action === "CALCULATE_FAILURE_RATE") {
    return "Use the selected gateway groups to calculate each failure rate.";
  }

  if (configuration.intentType === "FIND_FAILED_TRANSACTIONS") {
    return `Summarize the ${configuration.analysis.toLowerCase().replaceAll("_", " ")} investigation for ${dateRange}.`;
  }

  return `Summarize gateway failure rates for ${dateRange}.`;
}

function resolveDependencies(
  action: WorkflowAction,
  previousSteps: readonly WorkflowStep[],
): string[] {
  return ACTION_REGISTRY[action].dependencies.map((dependency) => {
    if (dependency === "PREVIOUS") {
      const previousStep = previousSteps[previousSteps.length - 1];
      if (!previousStep) {
        throw new ApiError(500, "The workflow action is missing a prerequisite");
      }
      return previousStep.stepId;
    }

    if (!isWorkflowAction(dependency)) {
      throw new ApiError(500, "The workflow registry contains an invalid dependency");
    }
    const prerequisite = [...previousSteps]
      .reverse()
      .find((step) => step.action === dependency);
    if (!prerequisite) {
      throw new ApiError(500, "The workflow action is missing a prerequisite");
    }
    return prerequisite.stepId;
  });
}

export function validateWorkflowPlan(plan: WorkflowPlan): void {
  const fail = (): never => {
    throw new ApiError(500, "Generated workflow plan failed integrity validation");
  };

  if (
    plan.status !== "PLANNED" ||
    plan.totalSteps !== plan.steps.length ||
    plan.steps.length === 0
  ) {
    fail();
  }

  const stepIds = new Set<string>();
  const orders = new Set<number>();
  const stepsById = new Map<string, WorkflowStep>();

  for (const [index, step] of plan.steps.entries()) {
    if (
      !isWorkflowAction(step.action) ||
      step.stepId !== `step-${index + 1}` ||
      step.order !== index + 1 ||
      stepIds.has(step.stepId) ||
      orders.has(step.order) ||
      step.status !== (index === 0 ? "READY" : "PENDING")
    ) {
      fail();
    }

    stepIds.add(step.stepId);
    orders.add(step.order);
    stepsById.set(step.stepId, step);

    const priorSteps = plan.steps.slice(0, index);
    const expectedDependencies = resolveDependencies(step.action, priorSteps);
    if (
      expectedDependencies.length !== step.dependencies.length ||
      expectedDependencies.some(
        (dependency, dependencyIndex) =>
          dependency !== step.dependencies[dependencyIndex],
      )
    ) {
      fail();
    }

    for (const dependencyId of step.dependencies) {
      const dependency = stepsById.get(dependencyId);
      if (!dependency || dependency.order >= step.order) {
        fail();
      }
    }
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (stepId: string): void => {
    if (visiting.has(stepId)) {
      fail();
    }
    if (visited.has(stepId)) {
      return;
    }

    visiting.add(stepId);
    const step = stepsById.get(stepId);
    if (!step) {
      throw new ApiError(500, "Generated workflow plan failed integrity validation");
    }
    for (const dependencyId of step.dependencies) {
      visit(dependencyId);
    }
    visiting.delete(stepId);
    visited.add(stepId);
  };

  for (const step of plan.steps) {
    visit(step.stepId);
  }
}

export class WorkflowPlannerService {
  plan(
    originalInstruction: string,
    intent: IntentInterpretation,
  ): WorkflowPlan {
    const validatedIntent = intentInterpretationSchema.parse(intent);
    if (validatedIntent.intentType === "UNSUPPORTED") {
      throw new ApiError(422, "This instruction is unsupported; no workflow was created");
    }
    if (validatedIntent.requiresClarification) {
      throw new ApiError(422, "The intent needs clarification before a workflow can be planned");
    }
    if (
      validatedIntent.intentType === "COMPARE_GATEWAY_FAILURE_RATES" &&
      validatedIntent.filters.gateways.length === 0
    ) {
      throw new ApiError(
        422,
        "Select at least one payment gateway before planning a comparison",
      );
    }

    const configuration = getConfiguration(validatedIntent);
    const actions = getActions(validatedIntent);
    const steps: WorkflowStep[] = [];

    for (const [index, action] of actions.entries()) {
      if (!Object.prototype.hasOwnProperty.call(ACTION_REGISTRY, action)) {
        throw new ApiError(500, "The workflow planner selected an unapproved action");
      }
      const definition = ACTION_REGISTRY[action];
      steps.push({
        stepId: `step-${index + 1}`,
        action: definition.id,
        title: definition.name,
        description: definition.description,
        order: index + 1,
        status: index === 0 ? "READY" : "PENDING",
        inputSummary: getInputSummary(action, configuration),
        dependencies: resolveDependencies(action, steps),
      });
    }

    const plan: WorkflowPlan = {
      workflowId: randomUUID(),
      intentType: configuration.intentType,
      originalInstruction,
      status: "PLANNED",
      createdAt: new Date().toISOString(),
      steps,
      totalSteps: steps.length,
      explanation:
        "This is a deterministic preview based on the validated intent. No transactions are queried and no workflow actions have been executed.",
      configuration,
    };

    validateWorkflowPlan(plan);
    return plan;
  }
}
