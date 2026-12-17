/**
 * API versions. A request runs against the version in its Labelwick-Version header, or the account default.
 * Breaking changes ship only in a new dated version; see the versioning policy in the public docs.
 */
import { ApiError } from "./errors.ts";

export const API_VERSIONS = ["2025-06-01", "2026-03-01", "2026-09-01", "2026-12-01"] as const;
export type ApiVersion = (typeof API_VERSIONS)[number];

export const CURRENT_VERSION: ApiVersion = "2026-12-01";

/** From this version, POST /v1/labels/{id}/void answers 202 Accepted instead of 200 OK. */
export const ASYNC_VOID_VERSION = "2026-12-01";

export function resolveVersion(header: string | undefined, accountDefault: ApiVersion): ApiVersion {
  if (!header) return accountDefault;
  if ((API_VERSIONS as readonly string[]).includes(header)) return header as ApiVersion;
  throw new ApiError(400, "invalid_request", "version_invalid", `Unknown API version "${header}".`, "Labelwick-Version");
}

/** True when `version` is the same as or newer than `since`. Versions are ISO dates, so they sort as strings. */
export const atLeast = (version: ApiVersion, since: string) => version >= since;
