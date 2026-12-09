import assert from "node:assert/strict";
import { createDecipheriv, randomInt, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const projectId = process.env.FIREBASE_PROJECT_ID ?? "";
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "";
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST ?? "";
const baseUrl = process.env.HAIPAC_TEST_BASE_URL ?? "http://127.0.0.1:5000";
assert.equal(projectId, "haipac-7e19d", "Dashboard tests require the HAIPAC project ID");
assert.match(authHost, /^(127\.0\.0\.1|localhost):\d+$/, "Dashboard tests require the local Auth Emulator");
assert.match(firestoreHost, /^(127\.0\.0\.1|localhost):\d+$/, "Dashboard tests require the local Firestore Emulator");
assert.match(baseUrl, /^http:\/\/(127\.0\.0\.1|localhost):5000$/, "Dashboard tests must use the local Hosting Emulator");

const app = initializeApp({ projectId }, "haipac-dashboard-flow-integration");
const auth = getAuth(app);
const db = getFirestore(app);
const agencyId = `integration-${randomUUID()}`;
const trackingBase = randomInt(0, 9_999_999_990);
const hpl = (offset: number) => `HPL${String(trackingBase + offset).padStart(10, "0")}`;
let managerToken = "";
let courierToken = "";
let courierUid = "";

async function signUp(email: string) {
  const password = "SyntheticTestPassword#2026";
  const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const result = await response.json() as { idToken?: string; localId?: string; error?: { message?: string } };
  assert.equal(response.status, 200, result.error?.message ?? "Auth Emulator sign-up failed");
  assert.ok(result.idToken && result.localId);
  await auth.updateUser(result.localId, { emailVerified: true });
  const signedIn = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const signedInResult = await signedIn.json() as { idToken?: string; error?: { message?: string } };
  assert.equal(signedIn.status, 200, signedInResult.error?.message ?? "Auth Emulator sign-in failed");
  return { idToken: signedInResult.idToken!, uid: result.localId };
}

async function api(path: string, token: string, body?: Record<string, unknown>) {
  const response = await fetch(`${baseUrl}/api/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${token}`, "x-forwarded-for": "127.0.0.1", ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.json() as Record<string, any> };
}

async function createParcel(trackingNumber: string, recipientEmail = "") {
  const shipmentId = randomUUID();
  await db.collection("shipments").doc(shipmentId).set({
    agencyId,
    trackingNumber,
    status: "registered",
    warehouseStatus: "awaiting_receipt",
    recipientName: "Destinataire Synthétique",
    recipientEmail,
    recipientPhone: "+50937000000",
    addressLine: "12 Rue de Test",
    locality: "Port-au-Prince",
    directions: "Près du parc de test",
    destinationName: "Port-au-Prince",
    destinationDepartmentCode: "OU",
    destinationDepartmentName: "Ouest",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await db.collection("tracking").doc(trackingNumber).set({ shipmentId, status: "registered", updatedAt: new Date() });
}

async function action(trackingNumber: string, actionName: string, token: string, body: Record<string, unknown> = {}) {
  return api(`dashboard/shipments/${trackingNumber}/${actionName}`, token, body);
}

before(async () => {
  await db.collection("agencies").doc(agencyId).set({ id: agencyId, name: "Agence synthétique", active: true });
  const manager = await signUp(`manager-${randomUUID()}@example.test`);
  managerToken = manager.idToken;
  await db.collection("agencyMembers").doc(manager.uid).set({ uid: manager.uid, memberships: [{ agencyId, role: "agency_manager", active: true }] });

  const courier = await signUp(`courier-${randomUUID()}@example.test`);
  courierToken = courier.idToken;
  courierUid = courier.uid;
  await db.collection("agencyMembers").doc(courier.uid).set({ uid: courier.uid, memberships: [{ agencyId, role: "courier", active: true }] });
});

after(async () => {
  await db.terminate();
  await deleteApp(app);
});

test("agency storage capacity, transfer history, picking and pickup guard work end to end", async () => {
  const first = hpl(1);
  const second = hpl(2);
  const third = hpl(3);
  for (const trackingNumber of [first, second, third]) await createParcel(trackingNumber);

  const firstLocation = "SA1-C10-N07-B01";
  const secondLocation = "SA1-C10-N07-B02";
  const otherAgencyId = `other-${randomUUID()}`;
  await db.collection("agencies").doc(otherAgencyId).set({ id: otherAgencyId, name: "Autre agence synthétique", active: true });
  assert.equal((await api(`dashboard/locations?agencyId=${otherAgencyId}`, managerToken)).status, 403, "An agency member cannot read another agency’s storage");
  const createdA = await fetch(`${baseUrl}/api/v1/dashboard/locations?agencyId=${agencyId}`, { method: "POST", headers: { authorization: `Bearer ${managerToken}`, "content-type": "application/json" }, body: JSON.stringify({ locationCode: firstLocation, capacity: 2 }) });
  assert.equal(createdA.status, 201, JSON.stringify(await createdA.json()));
  const createdB = await fetch(`${baseUrl}/api/v1/dashboard/locations?agencyId=${agencyId}`, { method: "POST", headers: { authorization: `Bearer ${managerToken}`, "content-type": "application/json" }, body: JSON.stringify({ locationCode: secondLocation, capacity: 2 }) });
  assert.equal(createdB.status, 201);

  for (const trackingNumber of [first, second, third]) {
    const received = await action(trackingNumber, "receive", managerToken, { caseNumber: `CASE-${trackingNumber.slice(-4)}` });
    assert.equal(received.status, 200);
    assert.equal(received.body.recipientPhone, "+50937000000");
    assert.equal(received.body.destinationName, "Port-au-Prince");
    const prematurePickup = await action(trackingNumber, "pickup", managerToken, { identityVerified: true });
    assert.equal(prematurePickup.status, 409, "A received but unstored parcel must not be released at the counter");
  }

  assert.equal((await action(first, "placement", managerToken, { locationCode: firstLocation })).status, 200);
  assert.equal((await action(second, "placement", managerToken, { locationCode: firstLocation })).status, 200, "Two parcels may share a compartment up to its capacity");
  const full = await action(third, "placement", managerToken, { locationCode: firstLocation });
  assert.equal(full.status, 409);
  assert.equal(full.body.error, "LOCATION_FULL");

  assert.equal((await action(first, "placement", managerToken, { locationCode: secondLocation })).status, 200, "A transfer should move the parcel to its new location");
  assert.equal((await action(third, "placement", managerToken, { locationCode: firstLocation })).status, 200, "Transfer should free the previous capacity");
  const moves = await api(`dashboard/movements?agencyId=${agencyId}`, managerToken);
  assert.ok(moves.body.movements.some((move: Record<string, unknown>) => move.trackingNumber === first && move.type === "transferred" && move.previousLocationCode === firstLocation && move.locationCode === secondLocation));

  const doublePick = await Promise.all([action(second, "pick", managerToken), action(second, "pick", managerToken)]);
  assert.deepEqual(doublePick.map((result) => result.status).sort(), [200, 409], "Concurrent picks must allow exactly one success");
  assert.equal((await db.collection("shipments").where("trackingNumber", "==", second).get()).docs[0].get("status"), "received", "Picking does not mark the parcel delivered");
  const locations = await api(`dashboard/locations?agencyId=${agencyId}`, managerToken);
  assert.equal(locations.body.locations.find((location: Record<string, unknown>) => location.locationCode === firstLocation).occupiedCount, 1);

  const publicStatus = await api(`tracking/${third}`, managerToken);
  assert.equal(publicStatus.status, 200);
  assert.equal(publicStatus.body.status, "Disponible pour retrait à l’agence");
  assert.equal("recipientPhone" in publicStatus.body, false);
  assert.equal("addressLine" in publicStatus.body, false);
  const pickedUp = await action(third, "pickup", managerToken, { identityVerified: true });
  assert.equal(pickedUp.status, 200);
  assert.equal(pickedUp.body.status, "delivered");
  assert.equal((await action(third, "pickup", managerToken, { identityVerified: true })).status, 409);
});

test("home delivery can skip storage; failed parcel return keeps the same HPL and can re-enter stock", async () => {
  const trackingNumber = hpl(4);
  await createParcel(trackingNumber);
  const createLocation = await fetch(`${baseUrl}/api/v1/dashboard/locations?agencyId=${agencyId}`, { method: "POST", headers: { authorization: `Bearer ${managerToken}`, "content-type": "application/json" }, body: JSON.stringify({ locationCode: "SA1-C10-N07-B03", capacity: 1 }) });
  assert.equal(createLocation.status, 201);
  assert.equal((await action(trackingNumber, "receive", managerToken)).status, 200);
  const assigned = await action(trackingNumber, "assignment", managerToken, { courierUid });
  assert.equal(assigned.status, 200, "Direct home delivery does not require a warehouse placement");
  const failed = await action(trackingNumber, "outcome", courierToken, { outcome: "failed", reason: "Destinataire absent" });
  assert.equal(failed.status, 200);
  assert.equal(failed.body.warehouseStatus, "awaiting_return");
  assert.equal((await action(trackingNumber, "return", managerToken)).status, 200);
  assert.equal((await action(trackingNumber, "receive", managerToken)).status, 200);
  assert.equal((await action(trackingNumber, "placement", managerToken, { locationCode: "SA1-C10-N07-B03" })).status, 200);
  const returnedParcel = await db.collection("shipments").where("trackingNumber", "==", trackingNumber).get();
  assert.equal(returnedParcel.docs[0].get("trackingNumber"), trackingNumber);
  assert.equal((await action(trackingNumber, "pickup", managerToken, { identityVerified: true })).status, 200);

  const deliveredNumber = hpl(5);
  const recipientEmail = `recipient-${randomUUID()}@example.test`;
  await createParcel(deliveredNumber, recipientEmail);
  assert.equal((await action(deliveredNumber, "receive", managerToken)).status, 200);
  assert.equal((await action(deliveredNumber, "assignment", managerToken, { courierUid })).status, 200);
  const outbox = await db.collection("emailOutbox").where("to", "==", recipientEmail).get();
  assert.equal(outbox.size, 1, "The delivery code is queued only in the encrypted local outbox");
  const encrypted = outbox.docs[0].get("encryptedData") as { iv: string; tag: string; ciphertext: string };
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(process.env.CLAIM_TOKEN_ENCRYPTION_KEY!, "base64"), Buffer.from(encrypted.iv, "base64url"));
  decipher.setAuthTag(Buffer.from(encrypted.tag, "base64url"));
  const emailData = JSON.parse(Buffer.concat([decipher.update(Buffer.from(encrypted.ciphertext, "base64url")), decipher.final()]).toString("utf8")) as { code: string };
  assert.match(emailData.code, /^\d{6}$/);
  const wrongCode = emailData.code === "000000" ? "000001" : "000000";
  assert.equal((await action(deliveredNumber, "outcome", courierToken, { outcome: "delivered", code: wrongCode })).status, 403);
  const delivered = await action(deliveredNumber, "outcome", courierToken, { outcome: "delivered", code: emailData.code });
  assert.equal(delivered.status, 200);
  assert.equal(delivered.body.status, "delivered");
});
