import { UserRole } from "@prisma/client";
import type { RequestHandler } from "express";
import jwt, {
  JsonWebTokenError,
  NotBeforeError,
  TokenExpiredError,
} from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env";
import { ApiError } from "../utils/api-error";
import prisma from "../lib/prisma";

const JWT_ISSUER = "webintentos-api";
const JWT_AUDIENCE = "webintentos-client";
const subjectSchema = z.string().uuid();

export const authenticate: RequestHandler = async (req, _res, next) => {
  const authorization = req.header("authorization");
  const tokenMatch = authorization?.match(/^Bearer\s+(\S+)$/i);

  if (!tokenMatch) {
    next(new ApiError(401, "Authentication required"));
    return;
  }

  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(tokenMatch[1], env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  } catch (error) {
    if (
      error instanceof TokenExpiredError ||
      error instanceof JsonWebTokenError ||
      error instanceof NotBeforeError
    ) {
      next(new ApiError(401, "Invalid or expired token"));
      return;
    }

    next(error);
    return;
  }

  const subject = typeof payload === "string" ? undefined : payload.sub;
  const parsedSubject = subjectSchema.safeParse(subject);
  if (!parsedSubject.success) {
    next(new ApiError(401, "Invalid or expired token"));
    return;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: parsedSubject.data },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!user) {
      next(new ApiError(401, "Invalid or expired token"));
      return;
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

export const authorizeRoles = (
  ...allowedRoles: UserRole[]
): RequestHandler => (req, _res, next) => {
  if (!req.user) {
    next(new ApiError(401, "Authentication required"));
    return;
  }

  if (!allowedRoles.includes(req.user.role)) {
    next(new ApiError(403, "You do not have permission to perform this action"));
    return;
  }

  next();
};

export { JWT_AUDIENCE, JWT_ISSUER };
