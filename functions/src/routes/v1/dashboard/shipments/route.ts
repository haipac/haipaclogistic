import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { ApiError } from "@/lib/firebase/auth";
import { apiFailure, jsonOk } from "@/lib/api/http";
import { requireDashboardContext } from "@/lib/firebase/dashboard-access";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const context = await requireDashboardContext(request, url.searchParams.get("agencyId") || undefined);
    if (!context.agencyId) return jsonOk({ shipments: [] });
    const status = url.searchParams.get("status");
    const collection = getFirebaseAdminDb().collection("shipments");
    let query = collection.where("agencyId", "==", context.agencyId);
    if (context.role === "courier") query = query.where("courierUid", "==", context.user.uid);
    if (status) query = query.where("status", "==", status);
    const orderedQuery = query.orderBy("createdAt", "desc").limit(100);
    const snapshot = await orderedQuery.get();
    const shipments = snapshot.docs.map((doc) => ({
      trackingNumber: doc.get("trackingNumber"), status: doc.get("status"), warehouseStatus: doc.get("warehouseStatus") ?? "awaiting_receipt",
      recipientName: doc.get("recipientName"), recipientPhone: doc.get("recipientPhone"), destinationName: doc.get("destinationName"),
      locality: doc.get("locality"), addressLine: doc.get("addressLine") ?? "", directions: doc.get("directions") ?? "", caseNumber: doc.get("caseNumber") ?? "", destinationDepartmentCode: doc.get("destinationDepartmentCode") ?? "", destinationDepartmentName: doc.get("destinationDepartmentName") ?? "", createdAt: doc.get("createdAt")?.toDate?.().toISOString?.() ?? null,
      receivedAt: doc.get("receivedAt")?.toDate?.().toISOString?.() ?? null,
      deliveredAt: doc.get("deliveredAt")?.toDate?.().toISOString?.() ?? null,
      locationCode: doc.get("locationCode") ?? null, courierUid: doc.get("courierUid") ?? null,
    }));
    return jsonOk({ agencyId: context.agencyId, shipments });
  } catch (error) { return apiFailure(error); }
}
