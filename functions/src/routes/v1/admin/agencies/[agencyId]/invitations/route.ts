import { z } from "zod";
import { AGENCY_ROLES, createAgencyInvitation } from "@/lib/firebase/dashboard-access";
import { ApiError } from "@/lib/firebase/auth";
import { apiFailure, jsonOk, readJson } from "@/lib/api/http";

const InvitationSchema = z.object({ email: z.string().trim().email().max(254), role: z.enum(AGENCY_ROLES) }).strict();

export async function POST(request: Request, context: { params: Promise<{ agencyId: string }> }) {
  try {
    const { agencyId } = await context.params;
    if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(agencyId)) throw new ApiError(400, "AGENCY_ID_INVALID");
    const parsed = InvitationSchema.safeParse(await readJson(request, 4 * 1024));
    if (!parsed.success) throw new ApiError(400, "INVITATION_INVALID");
    await createAgencyInvitation(request, agencyId, parsed.data.email, parsed.data.role);
    return jsonOk({ invited: true, email: parsed.data.email.toLowerCase(), agencyId, role: parsed.data.role });
  } catch (error) { return apiFailure(error); }
}
