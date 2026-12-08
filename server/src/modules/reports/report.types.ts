import { z } from "zod";

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, "Use a valid calendar date");

export const reportFiltersSchema = z
  .object({
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
    status: z.enum(["SUCCESS", "FAILED", "PENDING"]).optional(),
    gateway: z.enum(["Razorpay", "Stripe", "PayU", "Cashfree"]).optional(),
  })
  .strict()
  .superRefine((filters, context) => {
    if (filters.from && filters.to && filters.from > filters.to) {
      context.addIssue({
        code: "custom",
        message: "The start date must be on or before the end date",
        path: ["from"],
      });
    }
  });

export const createReportSchema = z
  .object({
    title: z.string().trim().min(3).max(100).optional(),
    filters: reportFiltersSchema,
  })
  .strict();

export const reportListQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(10),
  })
  .strict();

export const reportIdParamsSchema = z
  .object({ reportId: z.string().uuid() })
  .strict();

export const reportSnapshotSchema = z
  .object({
    filters: reportFiltersSchema,
    generatedAt: z.string().refine((value) => Number.isFinite(Date.parse(value))),
    transactionCount: z.number().int().nonnegative(),
    statusCounts: z
      .object({
        SUCCESS: z.number().int().nonnegative(),
        FAILED: z.number().int().nonnegative(),
        PENDING: z.number().int().nonnegative(),
        OTHER: z.number().int().nonnegative(),
      })
      .strict(),
    gatewayBreakdown: z.array(
      z
        .object({
          gateway: z.string().min(1).max(100),
          totalTransactions: z.number().int().nonnegative(),
          successfulTransactions: z.number().int().nonnegative(),
          failedTransactions: z.number().int().nonnegative(),
          pendingTransactions: z.number().int().nonnegative(),
          otherTransactions: z.number().int().nonnegative(),
        })
        .strict(),
    ),
  })
  .strict();

export type ReportFilters = z.infer<typeof reportFiltersSchema>;
export type CreateReportInput = z.infer<typeof createReportSchema>;
export type ReportSnapshot = z.infer<typeof reportSnapshotSchema>;
