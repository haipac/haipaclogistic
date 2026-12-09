import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { ApiError } from "@/lib/firebase/auth";
import { apiFailure, jsonOk, readJson } from "@/lib/api/http";
import { requireDashboardContext, requireDashboardRoles } from "@/lib/firebase/dashboard-access";

const LocationSchema = z.object({ locationCode: z.string().trim().toUpperCase().regex(/^S[A-Z0-9]{1,5}-C\d{2}-N\d{2}-B\d{2}$/), label: z.string().trim().max(80).optional().default(""), capacity: z.coerce.number().int().min(1).max(100).optional().default(1) }).strict();
function locationId(agencyId: string, locationCode: string) { return `${agencyId}__${locationCode}`; }

export async function GET(request: Request) {
  try {
    const context = await requireDashboardContext(request, new URL(request.url).searchParams.get("agencyId") || undefined);
    const snapshot = await getFirebaseAdminDb().collection("storageLocations").where("agencyId", "==", context.agencyId).limit(500).get();
    return jsonOk({ locations: snapshot.docs.map((doc) => {
      const occupants = Array.isArray(doc.get("occupantTrackingNumbers")) ? doc.get("occupantTrackingNumbers") as string[] : doc.get("occupiedBy") ? [String(doc.get("occupiedBy"))] : [];
      const capacity = Number.isInteger(doc.get("capacity")) ? Number(doc.get("capacity")) : 1;
      return { locationCode: doc.get("locationCode"), label: doc.get("label") ?? "", active: doc.get("active") === true, occupied: occupants.length > 0, occupiedCount: occupants.length, capacity };
    }).sort((a, b) => String(a.locationCode).localeCompare(String(b.locationCode), "fr")) });
  } catch (error) { return apiFailure(error); }
}

export async function POST(request: Request) {
  try {
    const context = await requireDashboardContext(request, new URL(request.url).searchParams.get("agencyId") || undefined);
    requireDashboardRoles(context, ["agency_manager"]);
    const parsed = LocationSchema.safeParse(await readJson(request, 4 * 1024));
    if (!parsed.success) throw new ApiError(400, "LOCATION_INVALID");
    const db = getFirebaseAdminDb();
    const ref = db.collection("storageLocations").doc(locationId(context.agencyId, parsed.data.locationCode));
    const audit = db.collection("adminAuditLog").doc();
    await db.runTransaction(async (transaction) => {
      if ((await transaction.get(ref)).exists) throw new ApiError(409, "LOCATION_EXISTS");
      transaction.create(ref, { agencyId: context.agencyId, locationCode: parsed.data.locationCode, label: parsed.data.label, capacity: parsed.data.capacity, occupantTrackingNumbers: [], active: true, occupiedBy: null, createdBy: context.user.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      transaction.create(audit, { actorUid: context.user.uid, agencyId: context.agencyId, action: "storage_location_created", targetId: parsed.data.locationCode, createdAt: FieldValue.serverTimestamp() });
    });
    return jsonOk({ location: { locationCode: parsed.data.locationCode, label: parsed.data.label, active: true, occupied: false, occupiedCount: 0, capacity: parsed.data.capacity } }, 201);
  } catch (error) { return apiFailure(error); }
}
