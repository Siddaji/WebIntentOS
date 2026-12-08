import type { IntentInterpretation } from "../intent/intent.types";
import type { WorkflowAction } from "./action-registry";

type FindFailedTransactionsIntent = Extract<
  IntentInterpretation,
  { intentType: "FIND_FAILED_TRANSACTIONS" }
>;

type CompareGatewayFailureRatesIntent = Extract<
  IntentInterpretation,
  { intentType: "COMPARE_GATEWAY_FAILURE_RATES" }
>;

export type WorkflowConfiguration =
  | {
      intentType: FindFailedTransactionsIntent["intentType"];
      filters: FindFailedTransactionsIntent["filters"];
      analysis: FindFailedTransactionsIntent["analysis"];
    }
  | {
      intentType: CompareGatewayFailureRatesIntent["intentType"];
      filters: CompareGatewayFailureRatesIntent["filters"];
    };

export type WorkflowStatus = "PLANNED";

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

export interface WorkflowPlan {
  workflowId: string;
  intentType: WorkflowConfiguration["intentType"];
  originalInstruction: string;
  status: WorkflowStatus;
  createdAt: string;
  steps: WorkflowStep[];
  totalSteps: number;
  explanation: string;
  configuration: WorkflowConfiguration;
}
