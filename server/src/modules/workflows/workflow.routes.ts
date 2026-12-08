import { UserRole } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import {
  authenticate,
  authorizeRoles,
} from "../../middleware/auth.middleware";
import { validateRequest } from "../../middleware/validate-request.middleware";
import { ApiError } from "../../utils/api-error";
import { GeminiIntentService } from "../intent/gemini.service";
import { intentInterpretationSchema } from "../intent/intent.types";
import { WorkflowPlannerService } from "./workflow-planner.service";
import { WorkflowExecutionService } from "./workflow-execution.service";
import { WorkflowHistoryService } from "./workflow-history.service";

const planRequestSchema = z
  .object({
    instruction: z
      .string()
      .trim()
      .min(3, "Instruction must contain at least 3 characters")
      .max(1000, "Instruction must be at most 1000 characters"),
  })
  .strict();
const executeRequestSchema = z.object({}).strict();
const workflowIdParamsSchema = z.object({
  workflowId: z.string().uuid(),
});
const historyQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(10),
    status: z.enum(["PLANNED", "RUNNING", "COMPLETED", "FAILED"]).optional(),
  })
  .strict();

export const workflowRouter = Router();
const intentService = new GeminiIntentService();
const workflowPlanner = new WorkflowPlannerService();
const workflowExecutionService = new WorkflowExecutionService();
const workflowHistoryService = new WorkflowHistoryService();

workflowRouter.get(
  "/",
  authenticate,
  validateRequest({ query: historyQuerySchema }),
  async (req, res) => {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }
    const query = res.locals.validated.query as z.infer<
      typeof historyQuerySchema
    >;
    const data = await workflowHistoryService.listForUser(
      req.user.id,
      query.page,
      query.pageSize,
      query.status,
    );
    res.status(200).json({
      success: true,
      message: "Workflow executions retrieved",
      data,
    });
  },
);

workflowRouter.post(
  "/plan",
  authenticate,
  authorizeRoles(UserRole.ADMIN, UserRole.ANALYST),
  validateRequest({ body: planRequestSchema }),
  async (req, res) => {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }
    const { instruction } = res.locals.validated.body as z.infer<
      typeof planRequestSchema
    >;
    const intent = intentInterpretationSchema.parse(
      await intentService.interpret(instruction),
    );

    if (intent.intentType === "UNSUPPORTED") {
      throw new ApiError(
        422,
        "This instruction is unsupported; no workflow was created",
      );
    }

    if (intent.requiresClarification) {
      throw new ApiError(
        422,
        "The intent needs clarification before a workflow can be planned",
      );
    }

    const plan = workflowPlanner.plan(instruction, intent);
    await workflowExecutionService.persistPlan(
      req.user.id,
      instruction,
      intent,
      plan,
    );
    res.status(200).json({
      success: true,
      message: "Workflow plan saved; no actions were executed",
      data: plan,
    });
  },
);

workflowRouter.get(
  "/:workflowId",
  authenticate,
  validateRequest({ params: workflowIdParamsSchema }),
  async (req, res) => {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }
    const { workflowId } = res.locals.validated.params as z.infer<
      typeof workflowIdParamsSchema
    >;
    const execution = await workflowHistoryService.getForUser(
      workflowId,
      req.user.id,
    );
    res.status(200).json({
      success: true,
      message: "Workflow execution retrieved",
      data: { execution },
    });
  },
);

workflowRouter.post(
  "/:workflowId/execute",
  authenticate,
  authorizeRoles(UserRole.ADMIN, UserRole.ANALYST),
  validateRequest({
    params: workflowIdParamsSchema,
    body: executeRequestSchema,
  }),
  async (req, res) => {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }
    const { workflowId } = res.locals.validated.params as z.infer<
      typeof workflowIdParamsSchema
    >;
    const result = await workflowExecutionService.execute(
      workflowId,
      req.user.id,
      req.user.role,
    );
    res.status(200).json({
      success: true,
      message: "Workflow execution completed",
      data: result,
    });
  },
);
