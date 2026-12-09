import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { requireAdmin, ApiError } from "@/lib/firebase/auth";
import { apiFailure, jsonOk, readJson } from "@/lib/api/http";

const CreateAgencySchema = z.object({ id: z.string().trim().min(2).max(40).regex(/^[a-z0-9][a-z0-9-]*$/), name: z.string().trim().min(2).max(100) }).strict();

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const snapshot = await getFirebaseAdminDb().collection("agencies").orderBy("name").limit(100).get();
    return jsonOk({ agencies: snapshot.docs.map((doc) => ({ id: doc.id, name: doc.get("name"), active: doc.get("active") === true, createdAt: doc.get("createdAt")?.toDate?.().toISOString?.() ?? null })) });
  } catch (error) { return apiFailure(error); }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAdmin(request);
    const parsed = CreateAgencySchema.safeParse(await readJson(request, 4 * 1024));
    if (!parsed.success) throw new ApiError(400, "AGENCY_INVALID");
    const db = getFirebaseAdminDb();
    const agencyRef = db.collection("agencies").doc(parsed.data.id);
    const defaultAgencyRef = db.collection("settings").doc("dashboard");
    const auditRef = db.collection("adminAuditLog").doc();
    await db.runTransaction(async (transaction) => {
      const [existingAgency, dashboardSettings] = await Promise.all([transaction.get(agencyRef), transaction.get(defaultAgencyRef)]);
      if (existingAgency.exists) throw new ApiError(409, "AGENCY_EXISTS");
      transaction.create(agencyRef, { name: parsed.data.name, active: true, createdBy: actor.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      if (!dashboardSettings.exists || !dashboardSettings.get("defaultAgencyId")) transaction.set(defaultAgencyRef, { defaultAgencyId: parsed.data.id, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      transaction.create(auditRef, { actorUid: actor.uid, action: "agency_created", targetId: parsed.data.id, createdAt: FieldValue.serverTimestamp() });
    });
    return jsonOk({ agency: { id: parsed.data.id, name: parsed.data.name, active: true } }, 201);
  } catch (error) { return apiFailure(error); }
}
