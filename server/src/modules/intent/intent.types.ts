import { z } from "zod";

export const gatewaySchema = z.enum([
  "Razorpay",
  "Stripe",
  "PayU",
  "Cashfree",
]);

export const dateRangeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("TODAY") }),
  z.object({ type: z.literal("YESTERDAY") }),
  z.object({ type: z.literal("THIS_WEEK") }),
  z.object({ type: z.literal("LAST_7_DAYS") }),
]);

const failedTransactionsIntentSchema = z.object({
  intentType: z.literal("FIND_FAILED_TRANSACTIONS"),
  interpretation: z.string().min(1).max(500),
  filters: z.object({
    status: z.literal("FAILED"),
    gateway: gatewaySchema.nullable(),
    dateRange: dateRangeSchema,
  }),
  analysis: z.enum([
    "MOST_COMMON_FAILURE_REASON",
    "TRANSACTION_LIST",
  ]),
  requiresClarification: z.boolean(),
  clarification: z.string().max(500).optional(),
});

const gatewayComparisonIntentSchema = z.object({
  intentType: z.literal("COMPARE_GATEWAY_FAILURE_RATES"),
  interpretation: z.string().min(1).max(500),
  filters: z.object({
    gateways: z.array(gatewaySchema).max(4),
    dateRange: dateRangeSchema,
  }),
  requiresClarification: z.boolean(),
  clarification: z.string().max(500).optional(),
});

const unsupportedIntentSchema = z.object({
  intentType: z.literal("UNSUPPORTED"),
  interpretation: z.string().min(1).max(500),
  requiresClarification: z.boolean(),
  clarification: z.string().min(1).max(500),
});

export const intentInterpretationSchema = z.discriminatedUnion(
  "intentType",
  [
    failedTransactionsIntentSchema,
    gatewayComparisonIntentSchema,
    unsupportedIntentSchema,
  ],
);

export type IntentInterpretation = z.infer<
  typeof intentInterpretationSchema
>;
