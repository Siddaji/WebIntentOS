import { Router } from "express";
import prisma from "../../lib/prisma";
import { ApiError } from "../../utils/api-error";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "WebIntentOS API is running",
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get("/ready", async (_req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      success: true,
      message: "Database is ready",
      data: { database: "connected" },
    });
  } catch {
    next(new ApiError(503, "Database is not ready"));
  }
});
