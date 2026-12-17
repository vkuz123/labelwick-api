/**
 * The Express application: authentication, rate limiting, the v1 routes and the error handler.
 * server.ts listens; tests mount createApp() on an ephemeral port.
 */
import express, { type NextFunction, type Request, type Response } from "express";
import { randomBytes } from "node:crypto";
import { ApiError } from "./lib/errors.ts";
import { auth, type KeyResolver } from "./middleware/auth.ts";
import { rateLimit } from "./middleware/rate-limit.ts";
import { labels } from "./routes/labels.ts";
import { rates } from "./routes/rates.ts";
import { shipments } from "./routes/shipments.ts";

export function createApp(resolveKey?: KeyResolver) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "256kb" }));
  app.use((req, res, next) => {
    res.locals.requestId = `req_${randomBytes(6).toString("base64url")}`;
    res.setHeader("Request-Id", res.locals.requestId);
    next();
  });

  const v1 = express.Router();
  v1.use(auth(resolveKey), rateLimit);
  v1.use("/shipments", shipments);
  v1.use("/rates", rates);
  v1.use("/labels", labels);
  app.use("/v1", v1);

  app.use((_req, _res, next) => next(new ApiError(404, "invalid_request", "route_not_found", "No such endpoint.")));

  // Express 5 forwards rejected promises from async handlers here.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const e = err instanceof ApiError ? err : new ApiError(500, "api", "internal_error", "An error occurred on our side.");
    if (!(err instanceof ApiError)) console.error(err);
    res.status(e.status).json({
      error: { type: e.type, code: e.code, message: e.message, ...(e.param ? { param: e.param } : {}), request_id: res.locals.requestId },
    });
  });
  return app;
}
