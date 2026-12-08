import prisma from "../../lib/prisma";
import type { WorkflowConfiguration } from "../workflows/workflow.types";

type WorkflowDateRange = WorkflowConfiguration["filters"]["dateRange"];

export interface WorkflowDateRangeWindow {
  type: WorkflowDateRange["type"];
  startAt: Date;
  endAt: Date;
}

export interface WorkflowTransaction {
  status: string;
  gateway: string;
  failureReason: string | null;
}

export function getWorkflowDateRangeWindow(
  dateRange: WorkflowDateRange,
  now = new Date(),
): WorkflowDateRangeWindow {
  const todayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );

  if (dateRange.type === "TODAY") {
    return { type: dateRange.type, startAt: todayStart, endAt: now };
  }

  if (dateRange.type === "YESTERDAY") {
    return {
      type: dateRange.type,
      startAt: new Date(todayStart.getTime() - 24 * 60 * 60 * 1000),
      endAt: new Date(todayStart.getTime() - 1),
    };
  }

  if (dateRange.type === "THIS_WEEK") {
    const daysSinceMonday = (now.getUTCDay() + 6) % 7;
    return {
      type: dateRange.type,
      startAt: new Date(todayStart.getTime() - daysSinceMonday * 24 * 60 * 60 * 1000),
      endAt: now,
    };
  }

  return {
    type: dateRange.type,
    startAt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
    endAt: now,
  };
}

export class TransactionService {
  async findForWorkflow(
    dateRange: WorkflowDateRangeWindow,
    gateways?: readonly string[],
  ): Promise<WorkflowTransaction[]> {
    return prisma.transaction.findMany({
      where: {
        createdAt: {
          gte: dateRange.startAt,
          lte: dateRange.endAt,
        },
        ...(gateways ? { gateway: { in: [...gateways] } } : {}),
      },
      select: {
        status: true,
        gateway: true,
        failureReason: true,
      },
    });
  }
}
