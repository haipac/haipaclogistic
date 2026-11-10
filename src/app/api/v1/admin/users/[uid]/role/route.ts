import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { getFirebaseAdminAuth, getFirebaseAdminDb } from "@/lib/firebase/admin";
import { requireAdmin, ApiError } from "@/lib/firebase/auth";
import { apiFailure, jsonOk, readJson } from "@/lib/api/http";


const RoleSchema = z.object({ role: z.enum(["admin", "operations", "support", "customer"]) }).strict();
const OWNER_EMAIL = "haipaclogistics@gmail.com";

export async function PUT(request: Request, context: { params: Promise<{ uid: string }> }) {
  try {
    const actor = await requireAdmin(request);
    const { uid } = await context.params;
    if (!/^[A-Za-z0-9:_-]{1,128}$/.test(uid)) throw new ApiError(400, "USER_ID_INVALID");
    const parsed = RoleSchema.safeParse(await readJson(request, 4 * 1024));
    if (!parsed.success) throw new ApiError(400, "ROLE_INVALID");
    const auth = getFirebaseAdminAuth();
    const target = await auth.getUser(uid);
    if (target.email?.toLowerCase() === OWNER_EMAIL && parsed.data.role !== "admin") {
      throw new ApiError(409, "OWNER_ADMIN_ROLE_PROTECTED");
    }
    const nextClaims = { ...(target.customClaims ?? {}) };
    if (parsed.data.role === "customer") delete nextClaims.haipacRole;
    else nextClaims.haipacRole = parsed.data.role;
    await auth.setCustomUserClaims(uid, nextClaims);
    await getFirebaseAdminDb().collection("adminAuditLog").add({
      actorUid: actor.uid,
      action: "user_role_changed",
      targetId: uid,
      role: parsed.data.role,
      createdAt: FieldValue.serverTimestamp(),
    });
    return jsonOk({ uid, role: parsed.data.role, tokenRefreshRequired: true });
  } catch (error) { return apiFailure(error); }
}
