import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { mapDatabaseError } from "../lib/dbErrors";
import { HttpError } from "../lib/errors";

export function errorHandler(
  error: unknown,
  _request: Request,
  response: Response,
  _next: NextFunction,
) {
  const httpError = error instanceof HttpError ? error : mapDatabaseError(error);

  if (httpError) {
    response
      .status(httpError.status)
      .json({ error: { code: httpError.code, message: httpError.message } });
    return;
  }

  if (error instanceof ZodError) {
    response.status(400).json({
      error: {
        code: "validation_failed",
        message: error.issues[0]?.message ?? "Invalid request",
        issues: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
    return;
  }

  console.error(error);
  response
    .status(500)
    .json({ error: { code: "internal_error", message: "Something went wrong" } });
}
