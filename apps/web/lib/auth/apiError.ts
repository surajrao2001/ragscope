import { NextResponse } from "next/server";
import type { ApiError } from "@ragscope/shared-types";

/** Builds the `{ error: { code, message } }` shape used by every BFF route (blueprint §21). */
export function apiError(
  code: string,
  message: string,
  status: number,
  init?: { headers?: HeadersInit }
) {
  const body: ApiError = { error: { code, message } };
  return NextResponse.json(body, { status, headers: init?.headers });
}
