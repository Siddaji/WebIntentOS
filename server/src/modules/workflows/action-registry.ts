import { UserRole } from "@prisma/client";

type ActionDefinition = {
  id: string;
  name: string;
  description: string;
  expectedInput: string;
  expectedOutput: string;
  requiredPermissions: readonly UserRole[];
  dependencies: readonly string[];
};

const requiredPermissions = [UserRole.ADMIN, UserRole.ANALYST] as const;

function defineAction<const Id extends string>(
  id: Id,
  definition: Omit<ActionDefinition, "id">,
) {
  return { id, ...definition };
}

export const ACTION_REGISTRY = {
  FETCH_TRANSACTIONS: defineAction("FETCH_TRANSACTIONS", {
    name: "Fetch transactions",
    description: "Identify the transaction records needed for this investigation.",
    expectedInput: "Validated date range and transaction scope.",
    expectedOutput: "Candidate transaction records.",
    requiredPermissions,
    dependencies: [],
  }),
  FILTER_TRANSACTIONS: defineAction("FILTER_TRANSACTIONS", {
    name: "Filter transactions",
    description: "Apply the validated status and optional gateway filters.",
    expectedInput: "Candidate transactions and validated filters.",
    expectedOutput: "Transactions matching the requested filters.",
    requiredPermissions,
    dependencies: ["FETCH_TRANSACTIONS"],
  }),
  GROUP_BY_FAILURE_REASON: defineAction("GROUP_BY_FAILURE_REASON", {
    name: "Group by failure reason",
    description: "Group filtered failed transactions by their failure reason.",
    expectedInput: "Filtered failed transactions.",
    expectedOutput: "Failure-reason groups and their counts.",
    requiredPermissions,
    dependencies: ["FILTER_TRANSACTIONS"],
  }),
  IDENTIFY_COMMON_FAILURE_REASON: defineAction(
    "IDENTIFY_COMMON_FAILURE_REASON",
    {
      name: "Identify the most common failure reason",
      description: "Select the failure reason with the highest transaction count.",
      expectedInput: "Failure-reason groups and their counts.",
      expectedOutput: "The most common failure reason and its count.",
      requiredPermissions,
      dependencies: ["GROUP_BY_FAILURE_REASON"],
    },
  ),
  GROUP_BY_GATEWAY: defineAction("GROUP_BY_GATEWAY", {
    name: "Group by gateway",
    description: "Group the selected transactions by payment gateway.",
    expectedInput: "Candidate transactions and selected gateways.",
    expectedOutput: "Transaction groups for each selected gateway.",
    requiredPermissions,
    dependencies: ["FETCH_TRANSACTIONS"],
  }),
  CALCULATE_FAILURE_RATE: defineAction("CALCULATE_FAILURE_RATE", {
    name: "Calculate failure rate",
    description: "Calculate the failure rate for each selected gateway.",
    expectedInput: "Gateway transaction groups.",
    expectedOutput: "Failure rates by gateway.",
    requiredPermissions,
    dependencies: ["GROUP_BY_GATEWAY"],
  }),
  PREPARE_RESULT_SUMMARY: defineAction("PREPARE_RESULT_SUMMARY", {
    name: "Prepare result summary",
    description: "Prepare a human-readable summary of the planned investigation.",
    expectedInput: "The preceding investigation result.",
    expectedOutput: "A concise result summary.",
    requiredPermissions,
    dependencies: ["PREVIOUS"],
  }),
} as const;

export type WorkflowAction = keyof typeof ACTION_REGISTRY;

export function isWorkflowAction(action: string): action is WorkflowAction {
  return Object.prototype.hasOwnProperty.call(ACTION_REGISTRY, action);
}
