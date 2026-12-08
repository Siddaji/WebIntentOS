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

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  status: z.enum(["SUCCESS", "FAILED", "PENDING"]).optional(),
  gateway: z.enum(["Razorpay", "Stripe", "PayU", "Cashfree"]).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  sort: z.enum(["asc", "desc"]).default("desc"),
});

const idParamSchema = z.object({
  id: z.string().uuid(),
});

export const transactionRouter = Router();

transactionRouter.use(
  authenticate,
  authorizeRoles(UserRole.ADMIN, UserRole.ANALYST, UserRole.VIEWER),
);

transactionRouter.get(
  "/",
  validateRequest({ query: listQuerySchema }),
  async (_req, res) => {
    const query = res.locals.validated.query as z.infer<typeof listQuerySchema>;

    if (query.from && query.to && query.from > query.to) {
      throw new ApiError(400, "The from date must be before the to date");
    }

    const where = {
      ...(query.search
        ? { transactionReference: { contains: query.search, mode: "insensitive" as const } }
        : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.gateway ? { gateway: query.gateway } : {}),
      ...((query.from || query.to)
        ? {
            createdAt: {
              ...(query.from ? { gte: query.from } : {}),
              ...(query.to ? { lte: query.to } : {}),
            },
          }
        : {}),
    };

    const [transactions, total] = await prisma.$transaction([
      prisma.transaction.findMany({
        where,
        orderBy: { createdAt: query.sort },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: {
          id: true,
          transactionReference: true,
          amount: true,
          currency: true,
          status: true,
          gateway: true,
          failureReason: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.transaction.count({ where }),
    ]);

    res.status(200).json({
      success: true,
      message: "Transactions retrieved",
      data: {
        transactions,
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          totalPages: Math.ceil(total / query.pageSize),
        },
      },
    });
  },
);

transactionRouter.get(
  "/:id",
  validateRequest({ params: idParamSchema }),
  async (req, res) => {
    const { id } = res.locals.validated.params as z.infer<typeof idParamSchema>;
    const transaction = await prisma.transaction.findUnique({ where: { id } });

    if (!transaction) {
      throw new ApiError(404, "Transaction not found");
    }

    res.status(200).json({
      success: true,
      message: "Transaction retrieved",
      data: { transaction },
    });
  },
);
