import { ApiError } from "@/lib/firebase/auth";
import { PRODUCTION_FIREBASE_PROJECT_ID } from "@/lib/firebase/project-ids";

export function requireProductionReadiness() {
  const projectId = process.env.GCLOUD_PROJECT ?? process.env.GCP_PROJECT ?? process.env.FIREBASE_PROJECT_ID;
  const isEmulator = Boolean(
    process.env.FUNCTIONS_EMULATOR ||
    process.env.FIRESTORE_EMULATOR_HOST ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST,
  );

  if (!isEmulator && projectId !== PRODUCTION_FIREBASE_PROJECT_ID) {
    throw new ApiError(503, "SERVICE_NOT_READY");
  }

  if (
    !isEmulator &&
    (process.env.LEGAL_CONTENT_APPROVED !== "true" || process.env.OPERATIONS_READY !== "true")
  ) {
    throw new ApiError(503, "SERVICE_NOT_READY");
  }
}
