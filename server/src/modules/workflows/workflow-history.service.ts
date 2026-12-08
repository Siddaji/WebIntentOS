import { z } from "zod";
import prisma from "../../lib/prisma";
import { ApiError } from "../../utils/api-error";
import { intentInterpretationSchema } from "../intent/intent.types";

const historyStatusSchema = z.enum([
  "PLANNED",
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "UNKNOWN",
]);

const storedStepInputSchema = z.object({
  stepId: z.string().optional(),
  title: z.string().optional(),
  description: z.string().optional(),
  inputSummary: z.string().optional(),
  dependencies: z.array(z.string()).optional(),
});

function normalizeStatus(status: string) {
  if (status === "EXECUTING") return "RUNNING";
  const parsed = historyStatusSchema.safeParse(status);
  return parsed.success ? parsed.data : "UNKNOWN";
}

function getDurationMs(
  status: string,
  startedAt: Date,
  completedAt: Date | null,
): number | null {
  if (status === "PLANNED" || !completedAt) return null;
  const duration = completedAt.getTime() - startedAt.getTime();
  return duration >= 0 ? duration : null;
}

function getStepCounts(statuses: string[]) {
  return statuses.reduce(
    (counts, status) => {
      if (status === "COMPLETED") counts.completed += 1;
      else if (status === "FAILED") counts.failed += 1;
      else if (status === "BLOCKED") counts.blocked += 1;
      else if (status === "RUNNING") counts.running += 1;
      else counts.waiting += 1;
      return counts;
    },
    {
      total: statuses.length,
      completed: 0,
      failed: 0,
      blocked: 0,
      running: 0,
      waiting: 0,
    },
  );
}

function getSafeStepError(error: string | null): string | null {
  if (!error) return null;
  const firstLine = error.split(/\r?\n/, 1)[0].slice(0, 300);
  if (/(?:password|secret|token|api[_ -]?key|database_url|postgres(?:ql)?:\/\/)/i.test(firstLine)) {
    return "The step failed because of a server error.";
  }
  return firstLine;
}

export class WorkflowHistoryService {
  async listForUser(
    userId: string,
    page: number,
    pageSize: number,
    status?: string,
  ) {
    const databaseStatus = status === "RUNNING" ? "EXECUTING" : status;
    const where = {
      userId,
      ...(databaseStatus && databaseStatus !== "UNKNOWN"
        ? { status: databaseStatus }
        : {}),
    };
    const [executions, total] = await prisma.$transaction([
      prisma.workflowExecution.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          originalInstruction: true,
          interpretedIntent: true,
          status: true,
          createdAt: true,
          startedAt: true,
          completedAt: true,
          steps: { select: { status: true } },
        },
      }),
      prisma.workflowExecution.count({ where }),
    ]);

    return {
      executions: executions.map((execution) => {
        const intent = intentInterpretationSchema.safeParse(
          execution.interpretedIntent,
        );
        const statusValue = normalizeStatus(execution.status);
        const stepCounts = getStepCounts(
          execution.steps.map((step) => step.status),
        );

        return {
          id: execution.id,
          originalInstruction: execution.originalInstruction,
          interpretedIntent: intent.success ? intent.data : null,
          status: statusValue,
          createdAt: execution.createdAt,
          startedAt: statusValue === "PLANNED" ? null : execution.startedAt,
          completedAt: execution.completedAt,
          durationMs: getDurationMs(
            statusValue,
            execution.startedAt,
            execution.completedAt,
          ),
          stepCounts,
        };
      }),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async getForUser(workflowId: string, userId: string) {
    const execution = await prisma.workflowExecution.findFirst({
      where: { id: workflowId, userId },
      select: {
        id: true,
        originalInstruction: true,
        interpretedIntent: true,
        status: true,
        createdAt: true,
        startedAt: true,
        completedAt: true,
        steps: {
          orderBy: { stepOrder: "asc" },
          select: {
            id: true,
            action: true,
            status: true,
            input: true,
            output: true,
            error: true,
            stepOrder: true,
            createdAt: true,
          },
        },
      },
    });
    if (!execution) {
      throw new ApiError(404, "Workflow execution not found");
    }

    const intent = intentInterpretationSchema.safeParse(
      execution.interpretedIntent,
    );
    const status = normalizeStatus(execution.status);

    return {
      id: execution.id,
      originalInstruction: execution.originalInstruction,
      interpretedIntent: intent.success ? intent.data : null,
      status,
      createdAt: execution.createdAt,
      startedAt: status === "PLANNED" ? null : execution.startedAt,
      completedAt: execution.completedAt,
      durationMs: getDurationMs(status, execution.startedAt, execution.completedAt),
      steps: execution.steps.map((step) => {
        const input = storedStepInputSchema.safeParse(step.input);
        return {
          id: step.id,
          action: step.action,
          title: input.success ? input.data.title ?? step.action : step.action,
          description: input.success ? input.data.description ?? "" : "",
          inputSummary: input.success ? input.data.inputSummary ?? null : null,
          dependencies: input.success ? input.data.dependencies ?? [] : [],
          status: step.status,
          output: step.output,
          error: getSafeStepError(step.error),
          stepOrder: step.stepOrder,
          createdAt: step.createdAt,
        };
      }),
    };
  }
}
