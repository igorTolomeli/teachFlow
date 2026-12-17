import "server-only";

import { NextResponse } from "next/server";

import {
  ConflictError,
  DomainError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
} from "@/lib/errors";
import { logger } from "@/lib/logger";

function statusFor(error: DomainError) {
  if (error instanceof ValidationError) return 422;
  if (error instanceof UnauthenticatedError) return 401;
  if (error instanceof NotFoundError) return 404;
  if (error instanceof ConflictError) return 409;
  return 400;
}

/** Translates domain errors to JSON responses; unknown errors become a generic 500. */
export function errorResponse(error: unknown) {
  if (error instanceof DomainError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error instanceof ValidationError ? { fieldErrors: error.fieldErrors } : {}),
        },
      },
      { status: statusFor(error) },
    );
  }

  logger.error("Unhandled API error", { error });
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Erro interno. Tente novamente." } },
    { status: 500 },
  );
}
