import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { apiFailure, jsonOk } from "@/lib/api/http";
import { requireDashboardContext } from "@/lib/firebase/dashboard-access";

export async function GET(request: Request) {
  try {
    const context = await requireDashboardContext(request, new URL(request.url).searchParams.get("agencyId") || undefined);
    const snapshot = await getFirebaseAdminDb().collection("parcelMovements").where("agencyId", "==", context.agencyId).orderBy("createdAt", "desc").limit(100).get();
    return jsonOk({ movements: snapshot.docs.map((doc) => ({ trackingNumber: doc.get("trackingNumber"), type: doc.get("type"), locationCode: doc.get("locationCode") ?? null, previousLocationCode: doc.get("previousLocationCode") ?? null, actorUid: doc.get("actorUid"), courierUid: doc.get("courierUid") ?? null, reason: doc.get("reason") ?? "", note: doc.get("note") ?? "", createdAt: doc.get("createdAt")?.toDate?.().toISOString?.() ?? null })) });
  } catch (error) { return apiFailure(error); }
}
