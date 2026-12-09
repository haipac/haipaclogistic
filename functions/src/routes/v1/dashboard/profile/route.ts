import { apiFailure, jsonOk } from "@/lib/api/http";
import { requireDashboardContext } from "@/lib/firebase/dashboard-access";

export async function GET(request: Request) {
  try {
    const context = await requireDashboardContext(request, new URL(request.url).searchParams.get("agencyId") || undefined);
    return jsonOk({ uid: context.user.uid, email: context.user.email ?? "", role: context.role, agencyId: context.agencyId, agencies: context.agencies });
  } catch (error) { return apiFailure(error); }
}
