import { FieldValue } from "firebase-admin/firestore";
import { createHash } from "node:crypto";
import { z } from "zod";
import { ApiError } from "@/lib/firebase/auth";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { apiFailure, jsonOk } from "@/lib/api/http";
import { getIdempotencyKey, verifySmartCutRequest } from "@/lib/integrations/smartcut-signature";

const HandoffSchema = z.object({
  smartCutOrderId: z.string().trim().min(1).max(100),
  vendorId: z.string().trim().min(1).max(128),
  actorType: z.enum(["vendor", "admin"]),
  actorUid: z.string().trim().min(1).max(128),
  handoffMethod: z.enum(["seller_dropoff", "agent_pickup"]),
  agentId: z.string().trim().min(1).max(128).optional(),
  trackingNumbers: z.array(z.string().trim().toUpperCase().regex(/^HPL\d{10}$/)).min(1).max(50),
}).strict();

export async function POST(request: Request) {
  try {
    if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) throw new ApiError(415, "JSON_REQUIRED");
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 16 * 1024) throw new ApiError(413, "REQUEST_TOO_LARGE");
    const { bodyHash } = await verifySmartCutRequest(request, rawBody);
    const idempotencyKey = getIdempotencyKey(request);
    let body: unknown;
    try { body = JSON.parse(rawBody) as unknown; } catch { throw new ApiError(400, "INVALID_JSON"); }
    const parsed = HandoffSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "SHIPMENT_HANDOFF_INVALID");
    const input = parsed.data;
    if (input.handoffMethod === "agent_pickup" && !input.agentId) throw new ApiError(400, "PICKUP_AGENT_REQUIRED");
    if (input.handoffMethod === "seller_dropoff" && input.agentId) throw new ApiError(400, "AGENT_NOT_ALLOWED_FOR_DROPOFF");
    if (new Set(input.trackingNumbers).size !== input.trackingNumbers.length) throw new ApiError(400, "TRACKING_NUMBERS_DUPLICATED");

    const db = getFirebaseAdminDb();
    const idemRef = db.collection("integrationIdempotency").doc(`handoff_${createHash("sha256").update(idempotencyKey).digest("hex")}`);
    const handoffId = createHash("sha256").update(`${input.smartCutOrderId}\n${input.vendorId}\n${idempotencyKey}`).digest("hex");
    const rows = input.trackingNumbers.map((trackingNumber) => ({
      trackingNumber,
      trackingRef: db.collection("tracking").doc(trackingNumber),
      eventRef: db.collection("shipmentEvents").doc(createHash("sha256").update(`${handoffId}\n${trackingNumber}`).digest("hex")),
    }));
    const timestamp = FieldValue.serverTimestamp();

    await db.runTransaction(async (transaction) => {
      const idem = await transaction.get(idemRef);
      if (idem.exists) {
        if (idem.get("bodyHash") !== bodyHash) throw new ApiError(409, "IDEMPOTENCY_KEY_REUSED");
        return;
      }
      const trackingSnapshots = await Promise.all(rows.map((row) => transaction.get(row.trackingRef)));
      const shipments = trackingSnapshots.map((snapshot, index) => {
        if (!snapshot.exists) throw new ApiError(404, "SHIPMENT_NOT_FOUND");
        const shipmentId = String(snapshot.get("shipmentId") || "");
        if (!shipmentId) throw new ApiError(404, "SHIPMENT_NOT_FOUND");
        return { ...rows[index], shipmentId, shipmentRef: db.collection("shipments").doc(shipmentId) };
      });
      const shipmentSnapshots = await Promise.all(shipments.map((row) => transaction.get(row.shipmentRef)));

      for (let index = 0; index < shipments.length; index += 1) {
        const shipment = shipmentSnapshots[index];
        if (!shipment.exists || shipment.get("smartCutOrderId") !== input.smartCutOrderId || String(shipment.get("status")) !== "registered") {
          throw new ApiError(409, "SHIPMENT_NOT_AWAITING_HANDOFF");
        }
        if (shipment.get("handoff")) throw new ApiError(409, "SHIPMENT_HANDOFF_ALREADY_RECORDED");
      }

      for (const row of shipments) {
        transaction.update(row.shipmentRef, {
          handoff: {
            handoffId,
            method: input.handoffMethod,
            vendorId: input.vendorId,
            actorType: input.actorType,
            actorUid: input.actorUid,
            agentId: input.agentId || null,
            reportedAt: timestamp,
          },
          updatedAt: timestamp,
        });
        transaction.create(row.eventRef, {
          shipmentId: row.shipmentId,
          trackingNumber: row.trackingNumber,
          status: "registered",
          eventType: "sender_handoff",
          isPublic: true,
          publicMessage: "Le colis a été remis à HAIPAC. Il sera marqué reçu après vérification à l’entrepôt.",
          locationLabel: "",
          actorType: input.actorType,
          actorUid: input.actorUid,
          handoffMethod: input.handoffMethod,
          createdAt: timestamp,
        });
      }
      transaction.create(idemRef, {
        handoffId,
        bodyHash,
        smartCutOrderId: input.smartCutOrderId,
        vendorId: input.vendorId,
        trackingNumbers: input.trackingNumbers,
        createdAt: timestamp,
      });
    });

    return jsonOk({ ok: true, handoffId, trackingNumbers: input.trackingNumbers });
  } catch (error) {
    return apiFailure(error);
  }
}
