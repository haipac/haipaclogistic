import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { ApiError, requireAdmin } from "@/lib/firebase/auth";
import { apiFailure, jsonOk, readJson } from "@/lib/api/http";

const Schema = z.object({ trackingNumbers: z.array(z.string().trim().toUpperCase().regex(/^HPL\d{10}$/)).min(1).max(25) }).strict();

export async function POST(request: Request, context: { params: Promise<{ agencyId: string }> }) {
  try {
    const actor = await requireAdmin(request);
    const { agencyId } = await context.params;
    const parsed = Schema.safeParse(await readJson(request, 8 * 1024));
    if (!parsed.success || new Set(parsed.data?.trackingNumbers).size !== parsed.data?.trackingNumbers.length) throw new ApiError(400, "TRACKING_NUMBERS_INVALID");
    const db = getFirebaseAdminDb();
    const agencyRef = db.collection("agencies").doc(agencyId);
    const agency = await agencyRef.get();
    if (!agency.exists || agency.get("active") !== true) throw new ApiError(404, "AGENCY_NOT_FOUND");
    const assigned: string[] = [];
    for (const trackingNumber of parsed.data.trackingNumbers) {
      const trackingRef = db.collection("tracking").doc(trackingNumber);
      const tracking = await trackingRef.get();
      const shipmentId = tracking.get("shipmentId");
      if (typeof shipmentId !== "string") throw new ApiError(404, "SHIPMENT_NOT_FOUND");
      const shipmentRef = db.collection("shipments").doc(shipmentId);
      const auditRef = db.collection("adminAuditLog").doc();
      await db.runTransaction(async (transaction) => {
        const shipment = await transaction.get(shipmentRef);
        if (!shipment.exists) throw new ApiError(404, "SHIPMENT_NOT_FOUND");
        if (shipment.get("agencyId") && shipment.get("agencyId") !== agencyId) throw new ApiError(409, "SHIPMENT_ALREADY_ASSIGNED_TO_AGENCY");
        transaction.update(shipmentRef, { agencyId, updatedAt: FieldValue.serverTimestamp() });
        transaction.create(auditRef, { actorUid: actor.uid, agencyId, action: "legacy_shipment_assigned_to_agency", targetId: trackingNumber, createdAt: FieldValue.serverTimestamp() });
      });
      assigned.push(trackingNumber);
    }
    return jsonOk({ assigned });
  } catch (error) { return apiFailure(error); }
}
