import { UserRole } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import {
  authenticate,
  authorizeRoles,
} from "../../middleware/auth.middleware";
import { validateRequest } from "../../middleware/validate-request.middleware";
import prisma from "../../lib/prisma";
import { ApiError } from "../../utils/api-error";

const summaryQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const dashboardRouter = Router();

dashboardRouter.use(
  authenticate,
  authorizeRoles(UserRole.ADMIN, UserRole.ANALYST, UserRole.VIEWER),
);

dashboardRouter.get(
  "/summary",
  validateRequest({ query: summaryQuerySchema }),
  async (_req, res) => {
    const query = res.locals.validated.query as z.infer<
      typeof summaryQuerySchema
    >;

    if (query.from && query.to && query.from > query.to) {
      throw new ApiError(400, "The from date must be before the to date");
    }

    const where =
      query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: query.from } : {}),
              ...(query.to ? { lte: query.to } : {}),
            },
          }
        : {};

    const [counts, successfulValue, gateways, recent] = await prisma.$transaction([
      prisma.transaction.groupBy({
        by: ["status"],
        where,
        orderBy: { status: "asc" },
        _count: { _all: true },
      }),
      prisma.transaction.aggregate({
        where: { ...where, status: "SUCCESS" },
        _sum: { amount: true },
      }),
      prisma.transaction.groupBy({
        by: ["gateway", "status"],
        where,
        orderBy: { gateway: "asc" },
        _count: { _all: true },
      }),
      prisma.transaction.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          transactionReference: true,
          amount: true,
          currency: true,
          status: true,
          gateway: true,
          createdAt: true,
        },
      }),
    ]);

    const statusCount = (item: (typeof counts)[number]) =>
      (item._count as { _all: number })._all;
    const countMap = new Map(
      counts.map((item) => [item.status, statusCount(item)]),
    );
    const total = counts.reduce((sum, item) => sum + statusCount(item), 0);
    const successful = countMap.get("SUCCESS") ?? 0;
    const failed = countMap.get("FAILED") ?? 0;
    const pending = countMap.get("PENDING") ?? 0;

    const gatewayMap = new Map<
      string,
      { total: number; failed: number }
    >();
    for (const item of gateways) {
      const current = gatewayMap.get(item.gateway) ?? { total: 0, failed: 0 };
      const count = (item._count as { _all: number })._all;
      current.total += count;
      if (item.status === "FAILED") {
        current.failed += count;
      }
      gatewayMap.set(item.gateway, current);
    }

    const gatewayStats = Array.from(gatewayMap.entries())
      .map(([gateway, values]) => ({
        gateway,
        transactionCount: values.total,
        failureRate:
          values.total === 0 ? 0 : Number(((values.failed / values.total) * 100).toFixed(2)),
      }))
      .sort((left, right) =>
        right.transactionCount - left.transactionCount,
      );

    res.status(200).json({
      success: true,
      message: "Dashboard summary retrieved",
      data: {
        totalTransactions: total,
        successfulTransactions: successful,
        failedTransactions: failed,
        pendingTransactions: pending,
        successRate: total === 0 ? 0 : Number(((successful / total) * 100).toFixed(2)),
        failureRate: total === 0 ? 0 : Number(((failed / total) * 100).toFixed(2)),
        totalSuccessfulValue: successfulValue._sum.amount?.toString() ?? "0",
        gateways: gatewayStats,
        recentTransactions: recent,
      },
    });
  },
);
