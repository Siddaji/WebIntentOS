import { UserRole } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import {
  authenticate,
  authorizeRoles,
} from "../../middleware/auth.middleware";
import { validateRequest } from "../../middleware/validate-request.middleware";
import { GeminiIntentService } from "./gemini.service";

const interpretRequestSchema = z.object({
  instruction: z
    .string()
    .trim()
    .min(3, "Instruction must contain at least 3 characters")
    .max(1000, "Instruction must be at most 1000 characters"),
});

export const intentRouter = Router();
const intentService = new GeminiIntentService();

intentRouter.use(
  authenticate,
  authorizeRoles(UserRole.ADMIN, UserRole.ANALYST),
);

intentRouter.post(
  "/interpret",
  validateRequest({ body: interpretRequestSchema }),
  async (_req, res) => {
    const { instruction } = res.locals.validated.body as z.infer<
      typeof interpretRequestSchema
    >;
    const interpretation = await intentService.interpret(instruction);

    res.status(200).json({
      success: true,
      message: "Intent interpreted",
      data: interpretation,
    });
  },
);
