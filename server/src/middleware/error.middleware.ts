import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { ApiError } from "../utils/api-error";

export const errorMiddleware: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  _next,
) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: "Request validation failed",
    });
    return;
  }

  if (error instanceof ApiError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
    return;
  }

  if (
    error instanceof SyntaxError &&
    "status" in error &&
    error.status === 400
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid JSON request body",
    });
    return;
  }

  if (
    error &&
    typeof error === "object" &&
    "status" in error &&
    error.status === 413
  ) {
    res.status(413).json({
      success: false,
      message: "Request body is too large",
    });
    return;
  }

  console.error(
    "Unhandled API error:",
    error instanceof Error ? error.name : "UnknownError",
  );
  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};
