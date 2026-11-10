import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { requireAdmin } from "@/lib/firebase/auth";
import { apiFailure, jsonOk } from "@/lib/api/http";

function configuredEnvironment() {
  const wif = [
    process.env.GCP_PROJECT_NUMBER,
    process.env.GCP_SERVICE_ACCOUNT_EMAIL,
    process.env.GCP_WORKLOAD_IDENTITY_POOL_ID,
    process.env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID,
  ].every(Boolean);
  const encryptionKey = Buffer.from(process.env.CLAIM_TOKEN_ENCRYPTION_KEY ?? "", "base64");
  return {
    firebaseAdminIdentity: wif,
    smartCutSignature: (process.env.SMARTCUT_HMAC_SECRET?.length ?? 0) >= 32,
    secureClaimEmail: encryptionKey.length === 32,
    deliveryCodeSecret: (process.env.DELIVERY_CODE_SECRET?.length ?? 0) >= 32,
    trackingRateLimit: (process.env.TRACKING_RATE_LIMIT_SECRET?.length ?? 0) >= 32,
    emailProvider: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
    cronSecret: (process.env.CRON_SECRET?.length ?? 0) >= 32,
    legalContentApproved: process.env.LEGAL_CONTENT_APPROVED === "true",
    operationsReady: process.env.OPERATIONS_READY === "true",
    publicUrlConfigured: Boolean(process.env.HAIPAC_PUBLIC_URL?.startsWith("https://")),
  };
}


export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const db = getFirebaseAdminDb();
    const [rates, dispatch, communeCount, shipments, pendingEmailCount] = await Promise.all([
      db.collection("settings").doc("rates").get(),
      db.collection("settings").doc("dispatch").get(),
      db.collection("communes").where("active", "==", true).count().get(),
      db.collection("shipments").where("status", "in", ["registered", "received", "in_transit", "out_for_delivery", "exception"]).count().get(),
      db.collection("emailOutbox").where("status", "==", "pending").count().get(),
    ]);
    const environment = configuredEnvironment();
    const readinessChecks = [
      Boolean(rates.get("activeVersion")),
      Boolean(dispatch.get("originCommuneCode")),
      communeCount.data().count > 0,
      ...Object.values(environment),
    ];
    return jsonOk({
      activeRateVersion: rates.get("activeVersion") ?? null,
      originCommuneCode: dispatch.get("originCommuneCode") ?? null,
      activeCommuneCount: communeCount.data().count,
      openShipmentCount: shipments.data().count,
      pendingEmailCount: pendingEmailCount.data().count,
      environment,
      productionReady: readinessChecks.every(Boolean),
    });
  } catch (error) {
    return apiFailure(error);
  }
}
