import "server-only";
import {
  applicationDefault,
  getApps,
  initializeApp,
  type Credential,
} from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { Firestore } from "@google-cloud/firestore";
import {
  ExternalAccountClient,
  GoogleAuth,
  OAuth2Client,
  type BaseExternalAccountClient,
} from "google-auth-library";
import { getVercelOidcToken } from "@vercel/oidc";

let vercelWifClient: BaseExternalAccountClient | undefined;
let firestore: Firestore | undefined;

function readWifConfig() {
  const projectId = process.env.GCP_PROJECT_ID ?? process.env.FIREBASE_PROJECT_ID;
  const projectNumber = process.env.GCP_PROJECT_NUMBER;
  const serviceAccountEmail = process.env.GCP_SERVICE_ACCOUNT_EMAIL;
  const poolId = process.env.GCP_WORKLOAD_IDENTITY_POOL_ID;
  const providerId = process.env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID;
  const wifValues = [projectNumber, serviceAccountEmail, poolId, providerId];
  const supplied = wifValues.filter(Boolean).length;

  if (supplied === 0) return null;
  if (!projectId || supplied !== wifValues.length) throw new Error("FIREBASE_WIF_CONFIG_INCOMPLETE");
  return { projectId: projectId!, projectNumber: projectNumber!, serviceAccountEmail: serviceAccountEmail!, poolId: poolId!, providerId: providerId! };
}

function getVercelWifClient(): BaseExternalAccountClient {
  if (vercelWifClient) return vercelWifClient;

  const config = readWifConfig();
  if (!config) throw new Error("FIREBASE_WIF_CONFIG_MISSING");

  const audience =
    "//iam.googleapis.com/projects/" +
    config.projectNumber +
    "/locations/global/workloadIdentityPools/" +
    config.poolId +
    "/providers/" +
    config.providerId;

  const client = ExternalAccountClient.fromJSON({
    type: "external_account",
    audience,
    subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
    token_url: "https://sts.googleapis.com/v1/token",
    service_account_impersonation_url:
      "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/" +
      config.serviceAccountEmail +
      ":generateAccessToken",
    subject_token_supplier: {
      getSubjectToken: async () => getVercelOidcToken(),
    },
  });

  if (!client) throw new Error("FIREBASE_WIF_CLIENT_INVALID");
  vercelWifClient = client;
  return client;
}

function createVercelWifCredential(): Credential {
  const client = getVercelWifClient();
  return {
    async getAccessToken() {
      const response = await client.getAccessToken();
      if (!response.token) throw new Error("FIREBASE_WIF_TOKEN_MISSING");
      return { access_token: response.token, expires_in: 3600 };
    },
  };
}

function createFirestoreAuth(projectId: string): GoogleAuth {
  if (readWifConfig()) {
    return new GoogleAuth({ projectId, authClient: getVercelWifClient() });
  }

  if (process.env.FIRESTORE_EMULATOR_HOST) {
    const emulatorClient = new OAuth2Client();
    emulatorClient.setCredentials({ access_token: "haipac-emulator-only" });
    return new GoogleAuth({ projectId, authClient: emulatorClient });
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return new GoogleAuth({ projectId });
  }

  throw new Error("FIREBASE_ADMIN_CREDENTIALS_MISSING");
}

function createCredential(): Credential {
  const wif = readWifConfig();
  if (wif) return createVercelWifCredential();

  if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    return {
      async getAccessToken() {
        return { access_token: "haipac-emulator-only", expires_in: 3600 };
      },
    };
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return applicationDefault();
  }

  throw new Error("FIREBASE_ADMIN_CREDENTIALS_MISSING");
}

export function getFirebaseAdminApp() {
  const projectId = process.env.GCP_PROJECT_ID ?? process.env.FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("FIREBASE_PROJECT_ID_MISSING");
  if (projectId !== "haipac-7e19d") throw new Error("FIREBASE_PROJECT_ID_MISMATCH");

  const existing = getApps().find((candidate) => candidate.name === "haipac");
  if (existing) return existing;

  return initializeApp(
    { projectId, credential: createCredential() },
    "haipac",
  );
}

export function getFirebaseAdminAuth() {
  return getAuth(getFirebaseAdminApp());
}

export function getFirebaseAdminDb() {
  if (firestore) return firestore;

  const projectId = process.env.GCP_PROJECT_ID ?? process.env.FIREBASE_PROJECT_ID;
  if (projectId !== "haipac-7e19d") throw new Error("FIREBASE_PROJECT_ID_MISMATCH");

  // Firebase Admin currently rejects custom external-account credentials for
  // Firestore. The Google Cloud Firestore client accepts GoogleAuth directly,
  // so WIF can use Vercel's request-scoped OIDC token without a service key.
  const auth = createFirestoreAuth(projectId);
  firestore = new Firestore({
    projectId,
    auth,
  } as ConstructorParameters<typeof Firestore>[0] & { auth: GoogleAuth });
  return firestore;
}
