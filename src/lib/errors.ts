/**
 * API errors. Every error response has the same body: { error: { type, code, message, param?, request_id } }.
 * Handlers throw ApiError; the error middleware in app.ts turns it into the response.
 */

export type ErrorType = "invalid_request" | "authentication" | "balance" | "rate_limit" | "carrier" | "api";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly type: ErrorType,
    readonly code: string,
    message: string,
    readonly param?: string,
  ) {
    super(message);
  }
}

// --- Codes used by more than one route ---

export const missingParameter = (param: string) =>
  new ApiError(400, "invalid_request", "parameter_missing", `${param} is required.`, param);

export const notFound = (code: string, what: string) =>
  new ApiError(404, "invalid_request", code, `No ${what} with this ID exists in this mode.`);

export const carrierTimeout = () =>
  new ApiError(504, "carrier", "carrier_timeout", "The carrier did not answer within 15 seconds. Retry the request.");
