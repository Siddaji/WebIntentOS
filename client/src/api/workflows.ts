import { apiRequest } from "./client";
import type { IntentDateRange, IntentInterpretation } from "./intents";

export type WorkflowAction =
  | "FETCH_TRANSACTIONS"
  | "FILTER_TRANSACTIONS"
  | "GROUP_BY_FAILURE_REASON"
  | "IDENTIFY_COMMON_FAILURE_REASON"
  | "GROUP_BY_GATEWAY"
  | "CALCULATE_FAILURE_RATE"
  | "PREPARE_RESULT_SUMMARY";

export type WorkflowStepStatus = "PENDING" | "READY" | "BLOCKED";

export interface WorkflowStep {
  stepId: string;
  action: WorkflowAction;
  title: string;
  description: string;
  order: number;
  status: WorkflowStepStatus;
  inputSummary: string;
  dependencies: string[];
}

export type WorkflowConfiguration =
  | {
      intentType: "FIND_FAILED_TRANSACTIONS";
      filters: {
        status: "FAILED";
        gateway: "Razorpay" | "Stripe" | "PayU" | "Cashfree" | null;
        dateRange: IntentDateRange;
      };
      analysis: "MOST_COMMON_FAILURE_REASON" | "TRANSACTION_LIST";
    }
  | {
      intentType: "COMPARE_GATEWAY_FAILURE_RATES";
      filters: {
        gateways: Array<"Razorpay" | "Stripe" | "PayU" | "Cashfree">;
        dateRange: IntentDateRange;
      };
    };

export interface WorkflowPlan {
  workflowId: string;
  intentType: WorkflowConfiguration["intentType"];
  originalInstruction: string;
  status: "PLANNED";
  createdAt: string;
  steps: WorkflowStep[];
  totalSteps: number;
  explanation: string;
  configuration: WorkflowConfiguration;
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
  dateRangeUsed: IntentDateRange & {
    startAt: string;
    endAt: string;
    timeZone: "UTC";
  };
  gatewayFilter: string | null;
  gatewayFailureRates: GatewayFailureRate[];
  failureReasonAnalysis: {
    groups: FailureReasonCount[];
    mostCommon: FailureReasonCount | null;
  } | null;
  message: string;
}

export interface WorkflowExecutionResult {
  workflowId: string;
  status: "COMPLETED";
  startedAt: string;
  completedAt: string;
  steps: {
    stepId: string;
    action: WorkflowAction;
    order: number;
    status: "COMPLETED";
    output: Record<string, unknown>;
  }[];
  summary: WorkflowExecutionSummary;
}

export type WorkflowHistoryStatus =
  | "PLANNED"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED"
  | "UNKNOWN";

export interface WorkflowHistoryItem {
  id: string;
  originalInstruction: string;
  interpretedIntent: IntentInterpretation | null;
  status: WorkflowHistoryStatus;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  stepCounts: {
    total: number;
    completed: number;
    failed: number;
    blocked: number;
    running: number;
    waiting: number;
  };
}

export interface WorkflowHistoryStep {
  id: string;
  action: string;
  title: string;
  description: string;
  inputSummary: string | null;
  dependencies: string[];
  status: string;
  output: unknown;
  error: string | null;
  stepOrder: number;
  createdAt: string;
}

export interface WorkflowExecutionDetail extends Omit<
  WorkflowHistoryItem,
  "stepCounts"
> {
  steps: WorkflowHistoryStep[];
}

export interface WorkflowHistoryPage {
  executions: WorkflowHistoryItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export function getWorkflowHistory(
  page: number,
  pageSize = 10,
  status?: Exclude<WorkflowHistoryStatus, "UNKNOWN">,
) {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  if (status) params.set("status", status);
  return apiRequest<WorkflowHistoryPage>(
    `/v1/workflows?${params.toString()}`,
  );
}

export function getWorkflowExecution(workflowId: string) {
  return apiRequest<{ execution: WorkflowExecutionDetail }>(
    `/v1/workflows/${encodeURIComponent(workflowId)}`,
  );
}

export function planWorkflow(instruction: string) {
  return apiRequest<WorkflowPlan>("/v1/workflows/plan", {
    method: "POST",
    body: JSON.stringify({ instruction }),
  });
}

export function executeWorkflow(workflowId: string) {
  return apiRequest<WorkflowExecutionResult>(
    `/v1/workflows/${encodeURIComponent(workflowId)}/execute`,
    {
      method: "POST",
      body: JSON.stringify({}),
    },
  );
}
