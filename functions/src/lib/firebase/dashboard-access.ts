import { createHash } from "node:crypto";
import { FieldValue, type DocumentReference } from "firebase-admin/firestore";
import type { DecodedIdToken } from "firebase-admin/auth";
import { ApiError, requireAdmin, requireUser } from "@/lib/firebase/auth";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";

export const AGENCY_ROLES = ["agency_manager", "warehouse_agent", "courier"] as const;
export type AgencyRole = (typeof AGENCY_ROLES)[number];
export type DashboardContext = { user: DecodedIdToken; role: "admin" | AgencyRole; agencyId: string; agencies: Array<{ id: string; name: string }> };
const db = () => getFirebaseAdminDb();
const emailKey = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex");

export async function requireDashboardContext(request: Request, requestedAgencyId?: string): Promise<DashboardContext> {
  const user = await requireUser(request);
  const agenciesSnapshot = await db().collection("agencies").where("active", "==", true).get();
  const agencies = agenciesSnapshot.docs.map((doc) => ({ id: doc.id, name: String(doc.get("name") ?? doc.id) }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));

  if (user.haipacRole === "admin") {
    const agencyId = requestedAgencyId || agencies[0]?.id || "";
    if (requestedAgencyId && !agencies.some((agency) => agency.id === requestedAgencyId)) throw new ApiError(404, "AGENCY_NOT_FOUND");
    return { user, role: "admin", agencyId, agencies };
  }

  const memberRef = db().collection("agencyMembers").doc(user.uid);
  let member = (await memberRef.get()).data();
  let memberships = Array.isArray(member?.memberships) ? member.memberships as Array<Record<string, unknown>> : [];

  if (user.email_verified && typeof user.email === "string") {
    const invitationRef = db().collection("agencyInvitations").doc(emailKey(user.email));
    const invitation = await invitationRef.get();
    if (invitation.exists && invitation.get("active") === true && agencies.some((agency) => agency.id === invitation.get("agencyId")) && !memberships.some((entry) => entry.active === true && entry.agencyId === invitation.get("agencyId"))) {
      const entry = { agencyId: String(invitation.get("agencyId")), role: String(invitation.get("role")), active: true };
      await db().runTransaction(async (transaction) => {
        const [latestInvitation, latestMember] = await Promise.all([transaction.get(invitationRef), transaction.get(memberRef)]);
        if (!latestInvitation.exists || latestInvitation.get("active") !== true) return;
        const current = Array.isArray(latestMember.get("memberships")) ? latestMember.get("memberships") as Array<Record<string, unknown>> : [];
        transaction.set(memberRef, {
          uid: user.uid,
          email: user.email!.toLowerCase(),
          memberships: [...current.filter((item) => item.agencyId !== entry.agencyId), entry],
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
        transaction.update(invitationRef, { active: false, acceptedBy: user.uid, acceptedAt: FieldValue.serverTimestamp() });
      });
      member = (await memberRef.get()).data();
      memberships = Array.isArray(member?.memberships) ? member.memberships as Array<Record<string, unknown>> : [];
    }
  }

  const active = memberships.filter((entry) => entry.active === true && AGENCY_ROLES.includes(entry.role as AgencyRole) && agencies.some((agency) => agency.id === entry.agencyId));
  if (!active.length) throw new ApiError(403, "DASHBOARD_ACCESS_REQUIRED");
  const chosen = requestedAgencyId ? active.find((entry) => entry.agencyId === requestedAgencyId) : active[0];
  if (!chosen) throw new ApiError(403, "AGENCY_ACCESS_REQUIRED");
  return { user, role: chosen.role as AgencyRole, agencyId: String(chosen.agencyId), agencies: active.map((entry) => {
    const agency = agencies.find((item) => item.id === entry.agencyId)!;
    return { ...agency, role: String(entry.role) } as { id: string; name: string };
  }) };
}

export function requireDashboardRoles(context: DashboardContext, roles: readonly AgencyRole[]) {
  if (context.role !== "admin" && !roles.includes(context.role)) throw new ApiError(403, "DASHBOARD_ROLE_REQUIRED");
}

export async function createAgencyInvitation(request: Request, agencyId: string, email: string, role: AgencyRole) {
  const actor = await requireAdmin(request);
  const normalized = email.trim().toLowerCase();
  const invitationRef = db().collection("agencyInvitations").doc(emailKey(normalized));
  const agencyRef = db().collection("agencies").doc(agencyId);
  const auditRef = db().collection("adminAuditLog").doc();
  await db().runTransaction(async (transaction) => {
    const agency = await transaction.get(agencyRef);
    if (!agency.exists || agency.get("active") !== true) throw new ApiError(404, "AGENCY_NOT_FOUND");
    transaction.set(invitationRef, { email: normalized, agencyId, role, active: true, invitedBy: actor.uid, createdAt: FieldValue.serverTimestamp() });
    transaction.create(auditRef, { actorUid: actor.uid, action: "agency_member_invited", targetId: normalized, agencyId, role, createdAt: FieldValue.serverTimestamp() });
  });
}

export async function lookupShipment(dbRef: ReturnType<typeof db>, trackingNumber: string) {
  if (!/^HPL\d{10}$/.test(trackingNumber)) throw new ApiError(400, "TRACKING_NUMBER_INVALID");
  const trackingRef = dbRef.collection("tracking").doc(trackingNumber);
  const tracking = await trackingRef.get();
  const shipmentId = tracking.get("shipmentId");
  if (typeof shipmentId !== "string") throw new ApiError(404, "SHIPMENT_NOT_FOUND");
  return { trackingRef, shipmentRef: dbRef.collection("shipments").doc(shipmentId), shipmentId };
}

export function agencyScopedShipment(ref: DocumentReference, agencyId: string) {
  return ref.get().then((snapshot) => {
    if (!snapshot.exists || snapshot.get("agencyId") !== agencyId) throw new ApiError(404, "SHIPMENT_NOT_FOUND");
    return snapshot;
  });
}
