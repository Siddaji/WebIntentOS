import { apiRequest } from "./client";

export type IntentDateRange =
  | { type: "TODAY" }
  | { type: "YESTERDAY" }
  | { type: "THIS_WEEK" }
  | { type: "LAST_7_DAYS" };

export type IntentInterpretation =
  | {
      intentType: "FIND_FAILED_TRANSACTIONS";
      interpretation: string;
      filters: {
        status: "FAILED";
        gateway: "Razorpay" | "Stripe" | "PayU" | "Cashfree" | null;
        dateRange: IntentDateRange;
      };
      analysis: "MOST_COMMON_FAILURE_REASON" | "TRANSACTION_LIST";
      requiresClarification: boolean;
      clarification?: string;
    }
  | {
      intentType: "COMPARE_GATEWAY_FAILURE_RATES";
      interpretation: string;
      filters: {
        gateways: Array<"Razorpay" | "Stripe" | "PayU" | "Cashfree">;
        dateRange: IntentDateRange;
      };
      requiresClarification: boolean;
      clarification?: string;
    }
  | {
      intentType: "UNSUPPORTED";
      interpretation: string;
      requiresClarification: boolean;
      clarification: string;
    };

export function interpretIntent(instruction: string) {
  return apiRequest<IntentInterpretation>("/v1/intents/interpret", {
    method: "POST",
    body: JSON.stringify({ instruction }),
  });
}
