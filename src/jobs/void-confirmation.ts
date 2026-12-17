/**
 * Void confirmation job. Runs every 15 minutes in production (and on demand in tests). For each label in
 * "void_pending" it asks the carrier for its decision:
 *   - confirmed: status "voided", refund "issued", the balance is credited, label.voided is sent;
 *   - rejected (the parcel was scanned before the carrier's batch ran): status back to "purchased",
 *     refund null, label.void_rejected is sent;
 *   - pending: checked again on the next run.
 * Carriers settle within VOID_CONFIRMATION_HOURS (src/carriers/index.ts).
 */
import { carrierFor, type CarrierCode } from "../carriers/index.ts";
import { storeFor, type Mode } from "../lib/store.ts";
import { serialize } from "../routes/labels.ts";
import { emit } from "../webhooks/events.ts";

export async function confirmPendingVoids(mode: Mode) {
  const store = storeFor(mode);
  let confirmed = 0, rejected = 0;
  for (const label of store.labels.list().filter((l) => l.status === "void_pending" && l.void_ref)) {
    const decision = await carrierFor(label.carrier as CarrierCode, mode).checkVoid(label.void_ref!);
    if (decision === "pending") continue;
    if (decision === "confirmed") {
      store.balance += label.refund!.amount;
      label.status = "voided";
      label.refund = { ...label.refund!, status: "issued" };
      emit("label.voided", serialize(label));
      confirmed++;
    } else {
      label.status = "purchased";
      label.refund = null;
      label.first_scan_at = new Date().toISOString();
      emit("label.void_rejected", serialize(label));
      rejected++;
    }
    delete label.void_ref;
  }
  return { confirmed, rejected };
}
