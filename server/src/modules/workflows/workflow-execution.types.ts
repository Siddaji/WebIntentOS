import type { WorkflowConfiguration } from "./workflow.types";
import type { WorkflowAction } from "./action-registry";

export interface WorkflowDateRangeUsed {
  type: WorkflowConfiguration["filters"]["dateRange"]["type"];
  startAt: string;
  endAt: string;
  timeZone: "UTC";
}

export interface GatewayFailureRate {
  gateway: string;
  totalTransactions: number;
  failedTransactions: number;
  failureRate: number | null;
}

export interface FailureReasonCount {
  failureReason: string | null;
  count: number;
}

export interface WorkflowExecutionSummary {
  workflowId: string;
  intentType: WorkflowConfiguration["intentType"];
  status: "COMPLETED";
  completedAt: string;
  totalMatchingTransactions: number;
  failedTransactions: number;
  dateRangeUsed: WorkflowDateRangeUsed;
  gatewayFilter: string | null;
  gatewayFailureRates: GatewayFailureRate[];
  failureReasonAnalysis: {
    groups: FailureReasonCount[];
    mostCommon: FailureReasonCount | null;
  } | null;
  message: string;
}

export interface WorkflowExecutionStepResult {
  stepId: string;
  action: WorkflowAction;
  order: number;
  status: "COMPLETED";
  output: Record<string, unknown>;
}

export interface WorkflowExecutionResult {
  workflowId: string;
  status: "COMPLETED";
  startedAt: string;
  completedAt: string;
  steps: WorkflowExecutionStepResult[];
  summary: WorkflowExecutionSummary;
}
