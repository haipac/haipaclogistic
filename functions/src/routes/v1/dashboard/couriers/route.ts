import { getFirebaseAdminDb } from "@/lib/firebase/admin";
import { apiFailure, jsonOk } from "@/lib/api/http";
import { requireDashboardContext } from "@/lib/firebase/dashboard-access";

export async function GET(request: Request) {
  try {
    const context = await requireDashboardContext(request, new URL(request.url).searchParams.get("agencyId") || undefined);
    if (context.role === "courier") return jsonOk({ couriers: [] });
    const members = await getFirebaseAdminDb().collection("agencyMembers").limit(500).get();
    const couriers = members.docs.flatMap((doc) => {
      const memberships = Array.isArray(doc.get("memberships")) ? doc.get("memberships") as Array<Record<string, unknown>> : [];
      const match = memberships.find((item) => item.agencyId === context.agencyId && item.role === "courier" && item.active === true);
      return match ? [{ uid: doc.id, email: String(doc.get("email") ?? "Livreur") }] : [];
    });
    return jsonOk({ couriers });
  } catch (error) { return apiFailure(error); }
}
