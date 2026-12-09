import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { ApiError } from "@/lib/firebase/auth";
import { apiFailure, jsonOk, readJson } from "@/lib/api/http";
import { hashDeliveryCode, safeEqualHex } from "@/lib/security/secrets";
import { queueEmail } from "@/lib/email/outbox";
import { requireDashboardContext, requireDashboardRoles, type DashboardContext } from "@/lib/firebase/dashboard-access";

const LocationIdSchema = z.string().trim().toUpperCase().regex(/^S[A-Z0-9]{1,5}-C\d{2}-N\d{2}-B\d{2}$/);
const CourierSchema = z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9:_-]+$/);
const CodeSchema = z.string().regex(/^\d{6}$/);
const FailureSchema = z.string().trim().min(3).max(300);
const locationId = (agencyId: string, code: string) => `${agencyId}__${code}`;
const placementId = (agencyId: string, trackingNumber: string) => `${agencyId}__${trackingNumber}`;
function occupants(location: FirebaseFirestore.DocumentSnapshot): string[] {
  const values = location.get("occupantTrackingNumbers");
  if (Array.isArray(values)) return values.filter((value): value is string => typeof value === "string");
  const legacyOccupant = location.get("occupiedBy");
  return typeof legacyOccupant === "string" && legacyOccupant ? [legacyOccupant] : [];
}
function occupancyUpdate(trackingNumbers: string[]) {
  return { occupantTrackingNumbers: trackingNumbers, occupiedBy: trackingNumbers.length === 1 ? trackingNumbers[0] : null, updatedAt: FieldValue.serverTimestamp() };
}

async function getShipment(db: FirebaseFirestore.Firestore, trackingNumber: string, agencyId: string) {
  if (!/^HPL\d{10}$/.test(trackingNumber)) throw new ApiError(400, "TRACKING_NUMBER_INVALID");
  const trackingRef = db.collection("tracking").doc(trackingNumber);
  const tracking = await trackingRef.get();
  const shipmentId = tracking.get("shipmentId");
  if (typeof shipmentId !== "string") throw new ApiError(404, "SHIPMENT_NOT_FOUND");
  const shipmentRef = db.collection("shipments").doc(shipmentId);
  const shipment = await shipmentRef.get();
  if (!shipment.exists || shipment.get("agencyId") !== agencyId) throw new ApiError(404, "SHIPMENT_NOT_FOUND");
  return { trackingRef, shipmentRef, shipmentId, shipment };
}

async function action(request: Request, context: { params: Promise<{ trackingNumber: string; action: string }> }) {
  const params = await context.params;
  const trackingNumber = params.trackingNumber.trim().toUpperCase();
  const db = getFirebaseAdminDb();
  const membership = await requireDashboardContext(request, new URL(request.url).searchParams.get("agencyId") || undefined);
  const body = await readJson(request, 8 * 1024) as Record<string, unknown>;
  const refs = await getShipment(db, trackingNumber, membership.agencyId);
  const { shipmentRef, trackingRef, shipmentId, shipment } = refs;
  const placementRef = db.collection("parcelPlacements").doc(placementId(membership.agencyId, trackingNumber));
  const eventRef = db.collection("shipmentEvents").doc();
  const movementRef = db.collection("parcelMovements").doc();
  const auditRef = db.collection("adminAuditLog").doc();

  if (params.action === "receive") {
    requireDashboardRoles(membership, ["agency_manager", "warehouse_agent"]);
    await db.runTransaction(async (transaction) => {
      const latest = await transaction.get(shipmentRef);
      if (!latest.exists || latest.get("agencyId") !== membership.agencyId) throw new ApiError(404, "SHIPMENT_NOT_FOUND");
      const currentStatus = String(latest.get("status"));
      if (currentStatus !== "registered" && !(currentStatus === "exception" && latest.get("warehouseStatus") === "return_confirmed")) throw new ApiError(409, "SHIPMENT_NOT_READY_FOR_RECEIPT");
      const caseNumber = typeof body.caseNumber === "string" ? body.caseNumber.trim().slice(0, 40) : "";
      if (caseNumber && !/^[A-Za-z0-9._/-]+$/.test(caseNumber)) throw new ApiError(400, "CASE_NUMBER_INVALID");
      transaction.update(shipmentRef, { status: "received", warehouseStatus: "received", ...(caseNumber ? { caseNumber } : {}), receivedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      transaction.update(trackingRef, { status: "received", updatedAt: FieldValue.serverTimestamp() });
      transaction.create(eventRef, { shipmentId, trackingNumber, status: "received", isPublic: true, publicMessage: "Colis reçu par HAIPAC", locationLabel: "", actorUid: membership.user.uid, createdAt: FieldValue.serverTimestamp() });
      transaction.create(movementRef, { agencyId: membership.agencyId, trackingNumber, type: "received", actorUid: membership.user.uid, note: typeof body.note === "string" ? body.note.trim().slice(0, 300) : "", createdAt: FieldValue.serverTimestamp() });
      transaction.create(auditRef, { actorUid: membership.user.uid, agencyId: membership.agencyId, action: "parcel_received", targetId: trackingNumber, createdAt: FieldValue.serverTimestamp() });
    });
    return jsonOk({ trackingNumber, status: "received", recipientName: shipment.get("recipientName") ?? "", recipientPhone: shipment.get("recipientPhone") ?? "", addressLine: shipment.get("addressLine") ?? "", locality: shipment.get("locality") ?? "", directions: shipment.get("directions") ?? "", destinationName: shipment.get("destinationName") ?? "", departmentName: shipment.get("destinationDepartmentName") ?? "", country: "Haïti", caseNumber: typeof body.caseNumber === "string" ? body.caseNumber.trim().slice(0, 40) : "" });
  }

  if (params.action === "placement") {
    requireDashboardRoles(membership, ["agency_manager", "warehouse_agent"]);
    const parsed = LocationIdSchema.safeParse(body.locationCode);
    if (!parsed.success) throw new ApiError(400, "LOCATION_INVALID");
    const locationRef = db.collection("storageLocations").doc(locationId(membership.agencyId, parsed.data));
    const oldPlacement = await placementRef.get();
    const oldLocationRef = oldPlacement.exists && oldPlacement.get("state") === "stored" && typeof oldPlacement.get("locationCode") === "string" && oldPlacement.get("locationCode") !== parsed.data
      ? db.collection("storageLocations").doc(locationId(membership.agencyId, String(oldPlacement.get("locationCode"))))
      : null;
    await db.runTransaction(async (transaction) => {
      const [location, latest, existingPlacement, oldLocation] = await Promise.all([
        transaction.get(locationRef), transaction.get(shipmentRef), transaction.get(placementRef), oldLocationRef ? transaction.get(oldLocationRef) : Promise.resolve(null),
      ]);
      if (!location.exists || location.get("active") !== true) throw new ApiError(404, "LOCATION_NOT_AVAILABLE");
      if (!latest.exists || latest.get("agencyId") !== membership.agencyId) throw new ApiError(404, "SHIPMENT_NOT_FOUND");
      if (existingPlacement.exists !== oldPlacement.exists || (existingPlacement.exists && existingPlacement.get("locationCode") !== oldPlacement.get("locationCode"))) throw new ApiError(409, "PARCEL_STATE_CHANGED");
      const isReturn = latest.get("status") === "exception" && latest.get("warehouseStatus") === "return_confirmed";
      if (latest.get("status") !== "received" && !isReturn) throw new ApiError(409, "SHIPMENT_NOT_READY_FOR_STORAGE");
      const occupantIds = occupants(location);
      const capacity = Number.isInteger(location.get("capacity")) ? Number(location.get("capacity")) : 1;
      if (!occupantIds.includes(trackingNumber) && occupantIds.length >= capacity) throw new ApiError(409, "LOCATION_FULL");
      const previousLocationCode = existingPlacement.exists && existingPlacement.get("state") === "stored" ? String(existingPlacement.get("locationCode") ?? "") : "";
      if (oldLocationRef && oldLocation?.exists) transaction.update(oldLocationRef, occupancyUpdate(occupants(oldLocation).filter((id) => id !== trackingNumber)));
      if (previousLocationCode !== parsed.data) transaction.update(locationRef, occupancyUpdate([...new Set([...occupantIds, trackingNumber])]));
      transaction.set(placementRef, { agencyId: membership.agencyId, trackingNumber, locationCode: parsed.data, state: "stored", updatedBy: membership.user.uid, updatedAt: FieldValue.serverTimestamp(), ...(existingPlacement.exists ? {} : { createdAt: FieldValue.serverTimestamp() }) }, { merge: true });
      transaction.update(shipmentRef, { ...(isReturn ? { status: "received" } : {}), warehouseStatus: "stored", locationCode: parsed.data, updatedAt: FieldValue.serverTimestamp() });
      transaction.update(trackingRef, { status: "pickup_available", updatedAt: FieldValue.serverTimestamp() });
      transaction.create(movementRef, { agencyId: membership.agencyId, trackingNumber, type: previousLocationCode && previousLocationCode !== parsed.data ? "transferred" : "stored", locationCode: parsed.data, ...(previousLocationCode && previousLocationCode !== parsed.data ? { previousLocationCode } : {}), actorUid: membership.user.uid, note: typeof body.note === "string" ? body.note.trim().slice(0, 300) : "", createdAt: FieldValue.serverTimestamp() });
      transaction.create(auditRef, { actorUid: membership.user.uid, agencyId: membership.agencyId, action: previousLocationCode && previousLocationCode !== parsed.data ? "parcel_transferred" : "parcel_stored", targetId: trackingNumber, locationCode: parsed.data, ...(previousLocationCode && previousLocationCode !== parsed.data ? { previousLocationCode } : {}), createdAt: FieldValue.serverTimestamp() });
      transaction.create(eventRef, { shipmentId, trackingNumber, status: "pickup_available", isPublic: true, publicMessage: "Colis disponible pour retrait à l’agence HAIPAC", locationLabel: "", actorUid: membership.user.uid, createdAt: FieldValue.serverTimestamp() });
    });
    return jsonOk({ trackingNumber, warehouseStatus: "stored", locationCode: parsed.data });
  }

  if (params.action === "pick") {
    requireDashboardRoles(membership, ["agency_manager", "warehouse_agent"]);
    const current = await placementRef.get();
    if (!current.exists || current.get("state") !== "stored") throw new ApiError(409, "PARCEL_NOT_STORED");
    const locationCode = String(current.get("locationCode"));
    const locationRef = db.collection("storageLocations").doc(locationId(membership.agencyId, locationCode));
    await db.runTransaction(async (transaction) => {
      const [latest, placement, location] = await Promise.all([transaction.get(shipmentRef), transaction.get(placementRef), transaction.get(locationRef)]);
      if (!latest.exists || latest.get("agencyId") !== membership.agencyId || !placement.exists || placement.get("state") !== "stored") throw new ApiError(409, "PARCEL_STATE_CHANGED");
      if (location.exists) transaction.update(locationRef, occupancyUpdate(occupants(location).filter((id) => id !== trackingNumber)));
      transaction.update(placementRef, { state: "picked", locationCode: null, pickedBy: membership.user.uid, pickedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      transaction.update(shipmentRef, { warehouseStatus: "picked", locationCode: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
      transaction.create(movementRef, { agencyId: membership.agencyId, trackingNumber, type: "picked", previousLocationCode: locationCode, actorUid: membership.user.uid, createdAt: FieldValue.serverTimestamp() });
      transaction.create(auditRef, { actorUid: membership.user.uid, agencyId: membership.agencyId, action: "parcel_picked", targetId: trackingNumber, previousLocationCode: locationCode, createdAt: FieldValue.serverTimestamp() });
    });
    return jsonOk({ trackingNumber, warehouseStatus: "picked", previousLocationCode: locationCode });
  }

  if (params.action === "assignment") {
    requireDashboardRoles(membership, ["agency_manager", "warehouse_agent"]);
    const parsed = CourierSchema.safeParse(body.courierUid);
    if (!parsed.success) throw new ApiError(400, "COURIER_INVALID");
    const courierRef = db.collection("agencyMembers").doc(parsed.data);
    const courier = await courierRef.get();
    const memberships = Array.isArray(courier.get("memberships")) ? courier.get("memberships") as Array<Record<string, unknown>> : [];
    if (!memberships.some((entry) => entry.agencyId === membership.agencyId && entry.role === "courier" && entry.active === true)) throw new ApiError(404, "COURIER_NOT_IN_AGENCY");
    const currentPlacement = await placementRef.get();
    if (currentPlacement.exists && currentPlacement.get("state") !== "picked") throw new ApiError(409, "PARCEL_MUST_BE_PICKED");
    const deliveryCode = String(randomInt(100000, 1_000_000));
    const expiresAt = Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000);
    await db.runTransaction(async (transaction) => {
      const latest = await transaction.get(shipmentRef);
      if (!latest.exists || latest.get("agencyId") !== membership.agencyId) throw new ApiError(404, "SHIPMENT_NOT_FOUND");
      if (!["received", "in_transit"].includes(String(latest.get("status")))) throw new ApiError(409, "SHIPMENT_NOT_READY_FOR_DELIVERY");
      transaction.update(shipmentRef, { status: "out_for_delivery", warehouseStatus: "with_courier", courierUid: parsed.data, deliveryCodeHash: hashDeliveryCode(deliveryCode), deliveryCodeExpiresAt: expiresAt, deliveryCodeAttemptCount: 0, updatedAt: FieldValue.serverTimestamp() });
      transaction.update(trackingRef, { status: "out_for_delivery", updatedAt: FieldValue.serverTimestamp() });
      transaction.create(eventRef, { shipmentId, trackingNumber, status: "out_for_delivery", isPublic: true, publicMessage: "Colis remis au livreur", locationLabel: "", actorUid: membership.user.uid, createdAt: FieldValue.serverTimestamp() });
      transaction.create(movementRef, { agencyId: membership.agencyId, trackingNumber, type: "handed_to_courier", courierUid: parsed.data, actorUid: membership.user.uid, createdAt: FieldValue.serverTimestamp() });
      transaction.create(auditRef, { actorUid: membership.user.uid, agencyId: membership.agencyId, action: "parcel_assigned_to_courier", targetId: trackingNumber, courierUid: parsed.data, createdAt: FieldValue.serverTimestamp() });
      const email = String(latest.get("recipientEmail") ?? "");
      if (email) queueEmail(transaction, db, { template: "delivery_code", to: email, subject: `Code de remise — colis ${trackingNumber}`, data: { trackingNumber, recipientName: String(latest.get("recipientName") ?? ""), code: deliveryCode } });
    });
    return jsonOk({ trackingNumber, status: "out_for_delivery", courierUid: parsed.data, deliveryCodeQueued: Boolean(shipment.get("recipientEmail")) });
  }

  if (params.action === "outcome") {
    if (membership.role !== "courier") throw new ApiError(403, "COURIER_REQUIRED");
    if (shipment.get("courierUid") !== membership.user.uid || shipment.get("status") !== "out_for_delivery") throw new ApiError(403, "SHIPMENT_NOT_ASSIGNED_TO_COURIER");
    const outcome = body.outcome;
    if (outcome !== "delivered" && outcome !== "failed") throw new ApiError(400, "DELIVERY_OUTCOME_INVALID");
    if (outcome === "failed") {
      const reason = FailureSchema.safeParse(body.reason);
      if (!reason.success) throw new ApiError(400, "DELIVERY_FAILURE_REASON_REQUIRED");
      await db.runTransaction(async (transaction) => {
        const latest = await transaction.get(shipmentRef);
        if (latest.get("agencyId") !== membership.agencyId || latest.get("courierUid") !== membership.user.uid || latest.get("status") !== "out_for_delivery") throw new ApiError(409, "SHIPMENT_STATE_CHANGED");
        transaction.update(shipmentRef, { status: "exception", warehouseStatus: "awaiting_return", deliveryFailureReason: reason.data, deliveryFailedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
        transaction.update(trackingRef, { status: "exception", updatedAt: FieldValue.serverTimestamp() });
        transaction.create(eventRef, { shipmentId, trackingNumber, status: "exception", isPublic: true, publicMessage: "La livraison n’a pas abouti; le colis revient à l’agence", locationLabel: "", actorUid: membership.user.uid, createdAt: FieldValue.serverTimestamp() });
        transaction.create(movementRef, { agencyId: membership.agencyId, trackingNumber, type: "delivery_failed", reason: reason.data, actorUid: membership.user.uid, createdAt: FieldValue.serverTimestamp() });
        transaction.create(auditRef, { actorUid: membership.user.uid, agencyId: membership.agencyId, action: "delivery_failed", targetId: trackingNumber, reason: reason.data, createdAt: FieldValue.serverTimestamp() });
      });
      return jsonOk({ trackingNumber, status: "exception", warehouseStatus: "awaiting_return" });
    }
    const code = CodeSchema.safeParse(body.code);
    if (!code.success) throw new ApiError(400, "DELIVERY_CODE_INVALID");
    let delivered = false;
    await db.runTransaction(async (transaction) => {
      const latest = await transaction.get(shipmentRef);
      if (latest.get("agencyId") !== membership.agencyId || latest.get("courierUid") !== membership.user.uid || latest.get("status") !== "out_for_delivery") throw new ApiError(409, "SHIPMENT_STATE_CHANGED");
      if ((latest.get("deliveryCodeExpiresAt") as { toDate?: () => Date } | undefined)?.toDate?.().getTime()! <= Date.now()) throw new ApiError(410, "DELIVERY_CODE_EXPIRED");
      const attempts = Number(latest.get("deliveryCodeAttemptCount") ?? 0);
      if (attempts >= 5) throw new ApiError(429, "DELIVERY_CODE_ATTEMPTS_EXCEEDED");
      if (!safeEqualHex(String(latest.get("deliveryCodeHash") ?? ""), hashDeliveryCode(code.data))) {
        transaction.update(shipmentRef, { deliveryCodeAttemptCount: attempts + 1, updatedAt: FieldValue.serverTimestamp() });
        return;
      }
      delivered = true;
      transaction.update(shipmentRef, { status: "delivered", warehouseStatus: "delivered", deliveredAt: FieldValue.serverTimestamp(), deliveryCodeHash: FieldValue.delete(), deliveryCodeExpiresAt: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
      transaction.update(trackingRef, { status: "delivered", updatedAt: FieldValue.serverTimestamp() });
      transaction.create(eventRef, { shipmentId, trackingNumber, status: "delivered", isPublic: true, publicMessage: "Livré au destinataire", locationLabel: "", actorUid: membership.user.uid, createdAt: FieldValue.serverTimestamp() });
      transaction.create(movementRef, { agencyId: membership.agencyId, trackingNumber, type: "delivered", actorUid: membership.user.uid, createdAt: FieldValue.serverTimestamp() });
      transaction.create(auditRef, { actorUid: membership.user.uid, agencyId: membership.agencyId, action: "parcel_delivered", targetId: trackingNumber, createdAt: FieldValue.serverTimestamp() });
    });
    if (!delivered) throw new ApiError(403, "DELIVERY_CODE_MISMATCH");
    return jsonOk({ trackingNumber, status: "delivered" });
  }

  if (params.action === "return") {
    requireDashboardRoles(membership, ["agency_manager", "warehouse_agent"]);
    if (shipment.get("status") !== "exception" || shipment.get("warehouseStatus") !== "awaiting_return") throw new ApiError(409, "SHIPMENT_NOT_AWAITING_RETURN");
    await db.runTransaction(async (transaction) => {
      const latest = await transaction.get(shipmentRef);
      if (latest.get("agencyId") !== membership.agencyId || latest.get("status") !== "exception" || latest.get("warehouseStatus") !== "awaiting_return") throw new ApiError(409, "SHIPMENT_STATE_CHANGED");
      transaction.update(shipmentRef, { status: "exception", warehouseStatus: "return_confirmed", courierUid: FieldValue.delete(), returnReceivedAt: FieldValue.serverTimestamp(), returnReceivedBy: membership.user.uid, updatedAt: FieldValue.serverTimestamp() });
      transaction.create(eventRef, { shipmentId, trackingNumber, status: "exception", isPublic: false, publicMessage: "Retour physique confirmé à l’agence", locationLabel: "", actorUid: membership.user.uid, createdAt: FieldValue.serverTimestamp() });
      transaction.create(movementRef, { agencyId: membership.agencyId, trackingNumber, type: "return_received", actorUid: membership.user.uid, createdAt: FieldValue.serverTimestamp() });
      transaction.create(auditRef, { actorUid: membership.user.uid, agencyId: membership.agencyId, action: "parcel_return_received", targetId: trackingNumber, createdAt: FieldValue.serverTimestamp() });
    });
    return jsonOk({ trackingNumber, status: "exception", warehouseStatus: "return_confirmed" });
  }

  if (params.action === "pickup") {
    requireDashboardRoles(membership, ["agency_manager", "warehouse_agent"]);
    if (body.identityVerified !== true) throw new ApiError(400, "RECIPIENT_IDENTITY_CHECK_REQUIRED");
    const [latest, placement] = await db.runTransaction(async (transaction) => {
      const [currentShipment, currentPlacement] = await Promise.all([transaction.get(shipmentRef), transaction.get(placementRef)]);
      if (!currentShipment.exists || currentShipment.get("agencyId") !== membership.agencyId) throw new ApiError(404, "SHIPMENT_NOT_FOUND");
      if (currentShipment.get("status") !== "received" || !currentPlacement.exists || currentPlacement.get("state") !== "stored" || typeof currentPlacement.get("locationCode") !== "string") throw new ApiError(409, "SHIPMENT_NOT_AVAILABLE_FOR_PICKUP");
      const locationRef = db.collection("storageLocations").doc(locationId(membership.agencyId, String(currentPlacement.get("locationCode"))));
      const location = await transaction.get(locationRef);
      if (!location.exists || !occupants(location).includes(trackingNumber)) throw new ApiError(409, "PARCEL_LOCATION_INCONSISTENT");
      transaction.update(locationRef, occupancyUpdate(occupants(location).filter((id) => id !== trackingNumber)));
      if (currentPlacement.exists) transaction.update(placementRef, { state: "released", locationCode: null, releasedBy: membership.user.uid, releasedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      transaction.update(shipmentRef, { status: "delivered", warehouseStatus: "delivered", deliveredAt: FieldValue.serverTimestamp(), pickupVerifiedBy: membership.user.uid, pickupVerifiedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      transaction.update(trackingRef, { status: "delivered", updatedAt: FieldValue.serverTimestamp() });
      transaction.create(eventRef, { shipmentId, trackingNumber, status: "delivered", isPublic: true, publicMessage: "Colis remis au destinataire à l’agence HAIPAC", locationLabel: "", actorUid: membership.user.uid, createdAt: FieldValue.serverTimestamp() });
      transaction.create(movementRef, { agencyId: membership.agencyId, trackingNumber, type: "recipient_pickup", actorUid: membership.user.uid, identityVerified: true, createdAt: FieldValue.serverTimestamp() });
      transaction.create(auditRef, { actorUid: membership.user.uid, agencyId: membership.agencyId, action: "recipient_pickup", targetId: trackingNumber, identityVerified: true, createdAt: FieldValue.serverTimestamp() });
      return [currentShipment, currentPlacement] as const;
    });
    return jsonOk({ trackingNumber, status: "delivered", warehouseStatus: "delivered", recipientName: latest.get("recipientName") ?? "", pickup: true, placementState: placement.exists ? "released" : null });
  }

  throw new ApiError(404, "DASHBOARD_ACTION_NOT_FOUND");
}

export async function POST(request: Request, context: { params: Promise<{ trackingNumber: string; action: string }> }) {
  try { return await action(request, context); } catch (error) { return apiFailure(error); }
}
