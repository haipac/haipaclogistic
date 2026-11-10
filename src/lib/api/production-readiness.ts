import "server-only";
import { ApiError } from "@/lib/firebase/auth";

export function requireProductionReadiness() {
  if (
    process.env.NODE_ENV === "production" &&
    (process.env.LEGAL_CONTENT_APPROVED !== "true" || process.env.OPERATIONS_READY !== "true")
  ) {
    throw new ApiError(503, "SERVICE_NOT_READY");
  }
}
