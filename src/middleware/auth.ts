/**
 * Bearer-key authentication. Resolves the key to an account, a mode (test or live), the permissions of a
 * restricted key, and the API version for this request.
 */
import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../lib/errors.ts";
import type { Mode } from "../lib/store.ts";
import { CURRENT_VERSION, resolveVersion, type ApiVersion } from "../lib/version.ts";

export interface RequestContext { accountId: string; mode: Mode; permissions: string[] | "all"; version: ApiVersion }

declare module "express-serve-static-core" {
  interface Request { ctx: RequestContext }
}

/** Key lookup. Production reads hashed keys from the database; tests and local runs accept any well-formed key. */
export type KeyResolver = (key: string) => Omit<RequestContext, "version" | "mode"> & { defaultVersion: ApiVersion } | null;

export const devResolver: KeyResolver = () => ({ accountId: "acct_dev", permissions: "all", defaultVersion: CURRENT_VERSION });

export function auth(resolve: KeyResolver = devResolver) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const header = req.header("authorization");
    if (!header) throw new ApiError(401, "authentication", "missing_api_key", "No API key provided.");
    const key = /^Bearer (lw_(test|live)_[A-Za-z0-9]{12,})$/.exec(header);
    const account = key ? resolve(key[1]!) : null;
    if (!key || !account) throw new ApiError(401, "authentication", "invalid_api_key", "The API key is invalid or was revoked.");
    req.ctx = {
      accountId: account.accountId,
      mode: key[2] as Mode,
      permissions: account.permissions,
      version: resolveVersion(req.header("labelwick-version"), account.defaultVersion),
    };
    next();
  };
}

export function requirePermission(permission: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const { permissions } = req.ctx;
    if (permissions !== "all" && !permissions.includes(permission)) {
      throw new ApiError(403, "authentication", "permission_denied", `This key needs the ${permission} permission.`);
    }
    next();
  };
}
