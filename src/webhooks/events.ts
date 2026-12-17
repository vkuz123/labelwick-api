/**
 * Webhook event types and delivery. Events are signed with the endpoint secret:
 * Labelwick-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">.
 */
import { createHmac } from "node:crypto";
import { newId } from "../lib/store.ts";

export const EVENT_TYPES = [
  "label.purchased",
  "label.voided",
  "label.void_rejected",
  "tracking.updated",
  "tracking.delivered",
  "tracking.exception",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export interface WebhookEvent { id: string; object: "event"; type: EventType; created_at: string; data: { object: unknown } }

export interface Endpoint { id: string; url: string; secret: string; events: EventType[] }

export function sign(body: string, secret: string, now = Math.floor(Date.now() / 1000)) {
  const v1 = createHmac("sha256", secret).update(`${now}.${body}`).digest("hex");
  return `t=${now},v1=${v1}`;
}

/** Outbox. A worker drains it and retries failures 8 times over about 24 hours (src/webhooks/worker.ts). */
export const outbox: Array<{ endpoint: Endpoint; event: WebhookEvent }> = [];
export const endpoints: Endpoint[] = [];

export function emit(type: EventType, object: unknown) {
  const event: WebhookEvent = { id: newId("evt"), object: "event", type, created_at: new Date().toISOString(), data: { object } };
  for (const endpoint of endpoints.filter((e) => e.events.includes(type))) outbox.push({ endpoint, event });
  return event;
}
