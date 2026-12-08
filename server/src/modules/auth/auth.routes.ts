import { UserRole } from "@prisma/client";
import bcrypt from "bcrypt";
import { randomBytes } from "node:crypto";
import { Router } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../../config/env";
import {
  authenticate,
  authorizeRoles,
  JWT_AUDIENCE,
  JWT_ISSUER,
} from "../../middleware/auth.middleware";
import { validateRequest } from "../../middleware/validate-request.middleware";
import prisma from "../../lib/prisma";
import { ApiError } from "../../utils/api-error";

const BCRYPT_ROUNDS = 12;
const dummyPasswordHash = bcrypt.hash(
  randomBytes(32).toString("hex"),
  BCRYPT_ROUNDS,
);

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((email) => email.toLowerCase()),
  password: z
    .string()
    .min(1)
    .max(72)
    .refine((password) => Buffer.byteLength(password, "utf8") <= 72),
});

type LoginCredentials = z.infer<typeof loginSchema>;

export const authRouter = Router();

authRouter.post(
  "/login",
  validateRequest({ body: loginSchema }),
  async (_req, res) => {
    const { email, password } = res.locals.validated
      .body as LoginCredentials;
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        passwordHash: true,
      },
    });
    const passwordMatches = await bcrypt.compare(
      password,
      user?.passwordHash ?? (await dummyPasswordHash),
    );

    if (!user || !passwordMatches) {
      throw new ApiError(401, "Invalid email or password");
    }

    const token = jwt.sign({}, env.JWT_SECRET, {
      algorithm: "HS256",
      subject: user.id,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: env.JWT_EXPIRES_IN,
    });

    res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        token,
      },
    });
  },
);

authRouter.get("/me", authenticate, (req, res, next) => {
  if (!req.user) {
    next(new ApiError(401, "Authentication required"));
    return;
  }

  res.status(200).json({
    success: true,
    message: "Authenticated user retrieved",
    data: { user: req.user },
  });
});

const roleTestRouter = Router();

roleTestRouter.get(
  "/admin",
  authenticate,
  authorizeRoles(UserRole.ADMIN),
  (_req, res) => {
    res.status(200).json({
      success: true,
      message: "Admin access granted",
      data: {},
    });
  },
);

roleTestRouter.get(
  "/analyst",
  authenticate,
  authorizeRoles(UserRole.ADMIN, UserRole.ANALYST),
  (_req, res) => {
    res.status(200).json({
      success: true,
      message: "Admin or analyst access granted",
      data: {},
    });
  },
);

roleTestRouter.get(
  "/authenticated",
  authenticate,
  (_req, res) => {
    res.status(200).json({
      success: true,
      message: "Authenticated access granted",
      data: {},
    });
  },
);

if (env.NODE_ENV === "development") {
  authRouter.use("/test", roleTestRouter);
}
