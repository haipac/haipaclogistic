import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { ApiError } from "@/lib/firebase/auth";
import { apiFailure, jsonOk } from "@/lib/api/http";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { sha256 } from "@/lib/security/secrets";
import { getIdempotencyKey, verifySmartCutRequest } from "@/lib/integrations/smartcut-signature";
import { requireProductionReadiness } from "@/lib/api/production-readiness";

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
    await requireProductionReadiness();
    if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
      throw new ApiError(415, "JSON_REQUIRED");
    }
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
    if (new Set(input.trackingNumbers).size !== input.trackingNumbers.length) {
      throw new ApiError(400, "TRACKING_NUMBERS_DUPLICATED");
    }

    const db = getFirebaseAdminDb();
    const idempotencyRef = db.collection("integrationIdempotency").doc(`handoff_${sha256(idempotencyKey)}`);
    const rows = input.trackingNumbers.map((trackingNumber) => ({
      trackingNumber,
      trackingRef: db.collection("tracking").doc(trackingNumber),
    }));
    const replayed = await db.runTransaction(async (transaction) => {
      const existingRequest = await transaction.get(idempotencyRef);
      if (existingRequest.exists) {
        if (existingRequest.get("bodyHash") !== bodyHash) throw new ApiError(409, "IDEMPOTENCY_KEY_REUSED");
        return true;
      }

      const trackingSnapshots = await Promise.all(rows.map((row) => transaction.get(row.trackingRef)));
      const shipmentRows = trackingSnapshots.map((trackingSnapshot, index) => {
        if (!trackingSnapshot.exists) throw new ApiError(404, "SHIPMENT_NOT_FOUND");
        const shipmentId = String(trackingSnapshot.get("shipmentId") ?? "");
        if (!shipmentId) throw new ApiError(404, "SHIPMENT_NOT_FOUND");
        return {
          ...rows[index],
          shipmentId,
          shipmentRef: db.collection("shipments").doc(shipmentId),
          eventRef: db.collection("shipmentEvents").doc(sha256(`${idempotencyKey}\n${rows[index].trackingNumber}`)),
        };
      });
      if (new Set(shipmentRows.map((row) => row.shipmentId)).size !== shipmentRows.length) {
        throw new ApiError(400, "TRACKING_NUMBERS_DUPLICATED");
      }

      const shipmentSnapshots = await Promise.all(shipmentRows.map((row) => transaction.get(row.shipmentRef)));
      for (const shipment of shipmentSnapshots) {
        if (!shipment.exists || shipment.get("smartCutOrderId") !== input.smartCutOrderId) {
          throw new ApiError(404, "SHIPMENT_NOT_FOUND");
        }
        if (String(shipment.get("status")) !== "registered") throw new ApiError(409, "SHIPMENT_NOT_AWAITING_HANDOFF");
        if (shipment.get("handoff")) throw new ApiError(409, "SHIPMENT_HANDOFF_ALREADY_RECORDED");
      }

      const timestamp = FieldValue.serverTimestamp();
      for (const row of shipmentRows) {
        transaction.update(row.shipmentRef, {
          handoff: {
            idempotencyKey,
            method: input.handoffMethod,
            vendorId: input.vendorId,
            actorType: input.actorType,
            actorUid: input.actorUid,
            agentId: input.agentId ?? null,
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
      transaction.create(idempotencyRef, {
        bodyHash,
        smartCutOrderId: input.smartCutOrderId,
        vendorId: input.vendorId,
        trackingNumbers: input.trackingNumbers,
        createdAt: timestamp,
      });
      return false;
    });

    return jsonOk({
      ok: true,
      alreadyRecorded: replayed,
      smartCutOrderId: input.smartCutOrderId,
      trackingNumbers: input.trackingNumbers,
    }, replayed ? 200 : 201);
  } catch (error) {
    return apiFailure(error);
  }
}
