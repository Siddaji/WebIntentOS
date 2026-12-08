import type { RequestHandler } from "express";
import { z } from "zod";

type RequestPart = "body" | "query" | "params";

type RequestSchemas = Partial<Record<RequestPart, z.ZodType>>;

export const validateRequest = (
  schemas: RequestSchemas,
): RequestHandler => (req, res, next) => {
  const requestParts = {
    body: req.body,
    query: req.query,
    params: req.params,
  };
  const validated: Partial<Record<RequestPart, unknown>> = {};
  const issues: z.ZodIssue[] = [];

  for (const part of Object.keys(schemas) as RequestPart[]) {
    const schema = schemas[part];
    if (!schema) {
      continue;
    }

    const result = schema.safeParse(requestParts[part]);
    if (result.success) {
      validated[part] = result.data;
    } else {
      issues.push(...result.error.issues);
    }
  }

  if (issues.length > 0) {
    next(new z.ZodError(issues));
    return;
  }

  res.locals.validated = validated;
  next();
};
