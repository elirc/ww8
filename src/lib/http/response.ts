/**
 * What this file does:
 * Normalizes success and error HTTP responses for route handlers.
 * What calls it:
 * Every API route under src/app/api uses jsonOk() or handleRouteError().
 * What it calls:
 * NextResponse plus AppError classes.
 * One thing a junior engineer would likely get wrong when writing something similar:
 * Returning ad hoc response shapes from each route, which makes the client layer harder to trust.
 */

import { ZodError } from "zod";
import { NextResponse } from "next/server";
import { AppError, ValidationBoundaryError } from "@/lib/errors";

export function jsonOk<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export function jsonCreated<T>(data: T) {
  return NextResponse.json({ data }, { status: 201 });
}

export function handleRouteError(error: unknown) {
  if (error instanceof ZodError) {
    const wrapped = new ValidationBoundaryError("Request validation failed", error.flatten());
    return NextResponse.json(
      {
        error: {
          code: wrapped.code,
          message: wrapped.message,
          details: wrapped.details,
        },
      },
      { status: wrapped.statusCode },
    );
  }

  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      },
      { status: error.statusCode },
    );
  }

  // ⚠️ SENIOR NOTE: This is the last stop before an exception leaks to clients, so avoid echoing raw stack traces.
  console.error(error);

  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Something went wrong",
      },
    },
    { status: 500 },
  );
}
