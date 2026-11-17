import { onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret, defineString } from "firebase-functions/params";
import * as account from "./routes/v1/account/route";
import * as accountProfile from "./routes/v1/account/profile/route";
import * as accountAddresses from "./routes/v1/account/addresses/route";
import * as claims from "./routes/v1/claims/route";
import * as communes from "./routes/v1/communes/route";
import * as quotes from "./routes/v1/quotes/route";
import * as tracking from "./routes/v1/tracking/[trackingNumber]/route";
import * as quoteReserve from "./routes/v1/integrations/quotes/reserve/route";
import * as integrationShipments from "./routes/v1/integrations/shipments/route";
import * as operationsShipments from "./routes/v1/operations/shipments/route";
import * as operationsShipment from "./routes/v1/operations/shipments/[trackingNumber]/route";
import * as deliverShipment from "./routes/v1/operations/shipments/[trackingNumber]/deliver/route";
import * as adminOverview from "./routes/v1/admin/overview/route";
import * as adminDispatchOrigin from "./routes/v1/admin/dispatch-origin/route";
import * as adminCommunes from "./routes/v1/admin/communes/route";
import * as adminCommune from "./routes/v1/admin/communes/[code]/route";
import * as adminRateCards from "./routes/v1/admin/rate-cards/route";
import * as adminRateCard from "./routes/v1/admin/rate-cards/[version]/route";
import * as activateRateCard from "./routes/v1/admin/rate-cards/[version]/activate/route";
import * as adminUserRole from "./routes/v1/admin/users/[uid]/role/route";
import * as emailOutbox from "./routes/v1/internal/process-email-outbox/route";

const functionRegion = defineString("HAIPAC_FUNCTION_REGION", { default: "us-east4" });
const legalApproved = defineString("LEGAL_CONTENT_APPROVED", { default: "false" });
const operationsReady = defineString("OPERATIONS_READY", { default: "false" });
const publicUrl = defineString("HAIPAC_PUBLIC_URL", { default: "https://haipac-7e19d.web.app" });
const emailFrom = defineString("EMAIL_FROM", { default: "" });

const smartCutHmacSecret = defineSecret("SMARTCUT_HMAC_SECRET");
const claimTokenEncryptionKey = defineSecret("CLAIM_TOKEN_ENCRYPTION_KEY");
const deliveryCodeSecret = defineSecret("DELIVERY_CODE_SECRET");
const trackingRateLimitSecret = defineSecret("TRACKING_RATE_LIMIT_SECRET");
const resendApiKey = defineSecret("RESEND_API_KEY");
const cronSecret = defineSecret("CRON_SECRET");

function loadNonSecretConfiguration() {
  process.env.LEGAL_CONTENT_APPROVED = legalApproved.value();
  process.env.OPERATIONS_READY = operationsReady.value();
  process.env.HAIPAC_PUBLIC_URL = publicUrl.value();
  process.env.EMAIL_FROM = emailFrom.value();
}

type Route = {
  method: string;
  pattern: RegExp;
  paramNames?: string[];
  handle: (request: Request, params: Record<string, string>) => Promise<Response>;
};

const routes: Route[] = [
  { method: "GET", pattern: /^\/v1\/account$/, handle: (request) => account.GET(request) },
  { method: "POST", pattern: /^\/v1\/account$/, handle: (request) => account.POST(request) },
  { method: "PATCH", pattern: /^\/v1\/account\/profile$/, handle: (request) => accountProfile.PATCH(request) },
  { method: "GET", pattern: /^\/v1\/account\/addresses$/, handle: (request) => accountAddresses.GET(request) },
  { method: "POST", pattern: /^\/v1\/account\/addresses$/, handle: (request) => accountAddresses.POST(request) },
  { method: "POST", pattern: /^\/v1\/claims$/, handle: (request) => claims.POST(request) },
  { method: "GET", pattern: /^\/v1\/communes$/, handle: (request) => communes.GET() },
  { method: "POST", pattern: /^\/v1\/quotes$/, handle: (request) => quotes.POST(request) },
  {
    method: "GET",
    pattern: /^\/v1\/tracking\/([^/]+)$/,
    paramNames: ["trackingNumber"],
    handle: (request, params) => tracking.GET(request, { params: Promise.resolve({ trackingNumber: params.trackingNumber }) }),
  },
  { method: "POST", pattern: /^\/v1\/integrations\/quotes\/reserve$/, handle: (request) => quoteReserve.POST(request) },
  { method: "POST", pattern: /^\/v1\/integrations\/shipments$/, handle: (request) => integrationShipments.POST(request) },
  { method: "GET", pattern: /^\/v1\/operations\/shipments$/, handle: (request) => operationsShipments.GET(request) },
  {
    method: "PATCH",
    pattern: /^\/v1\/operations\/shipments\/([^/]+)$/,
    paramNames: ["trackingNumber"],
    handle: (request, params) => operationsShipment.PATCH(request, { params: Promise.resolve({ trackingNumber: params.trackingNumber }) }),
  },
  {
    method: "POST",
    pattern: /^\/v1\/operations\/shipments\/([^/]+)\/deliver$/,
    paramNames: ["trackingNumber"],
    handle: (request, params) => deliverShipment.POST(request, { params: Promise.resolve({ trackingNumber: params.trackingNumber }) }),
  },
  { method: "GET", pattern: /^\/v1\/admin\/overview$/, handle: (request) => adminOverview.GET(request) },
  { method: "GET", pattern: /^\/v1\/admin\/dispatch-origin$/, handle: (request) => adminDispatchOrigin.GET(request) },
  { method: "PUT", pattern: /^\/v1\/admin\/dispatch-origin$/, handle: (request) => adminDispatchOrigin.PUT(request) },
  { method: "GET", pattern: /^\/v1\/admin\/communes$/, handle: (request) => adminCommunes.GET(request) },
  {
    method: "PUT",
    pattern: /^\/v1\/admin\/communes\/([^/]+)$/,
    paramNames: ["code"],
    handle: (request, params) => adminCommune.PUT(request, { params: Promise.resolve({ code: params.code }) }),
  },
  { method: "GET", pattern: /^\/v1\/admin\/rate-cards$/, handle: (request) => adminRateCards.GET(request) },
  {
    method: "PUT",
    pattern: /^\/v1\/admin\/rate-cards\/([^/]+)$/,
    paramNames: ["version"],
    handle: (request, params) => adminRateCard.PUT(request, { params: Promise.resolve({ version: params.version }) }),
  },
  {
    method: "POST",
    pattern: /^\/v1\/admin\/rate-cards\/([^/]+)\/activate$/,
    paramNames: ["version"],
    handle: (request, params) => activateRateCard.POST(request, { params: Promise.resolve({ version: params.version }) }),
  },
  {
    method: "PUT",
    pattern: /^\/v1\/admin\/users\/([^/]+)\/role$/,
    paramNames: ["uid"],
    handle: (request, params) => adminUserRole.PUT(request, { params: Promise.resolve({ uid: params.uid }) }),
  },
  { method: "GET", pattern: /^\/v1\/internal\/process-email-outbox$/, handle: (request) => emailOutbox.GET(request) },
  { method: "POST", pattern: /^\/v1\/internal\/process-email-outbox$/, handle: (request) => emailOutbox.POST(request) },
];

const hopByHopHeaders = new Set([
  "connection",
  "host",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

function normalizePath(path: string) {
  const withoutFunctionPrefix = path === "/api" ? "/" : path.startsWith("/api/") ? path.slice(4) : path;
  return withoutFunctionPrefix.length > 1 ? withoutFunctionPrefix.replace(/\/$/, "") : withoutFunctionPrefix;
}

function decodeParams(names: string[], match: RegExpMatchArray) {
  return Object.fromEntries(match.slice(1).map((value, index) => [names[index], decodeURIComponent(value)]));
}

type HttpResponse = {
  status(code: number): HttpResponse;
  set(name: string, value: string): HttpResponse;
  send(body: unknown): unknown;
};

function sendJson(res: HttpResponse, status: number, body: unknown, allow?: string[]) {
  res.status(status).set("Content-Type", "application/json; charset=utf-8").set("Cache-Control", "no-store");
  if (allow?.length) res.set("Allow", allow.join(", "));
  res.send(JSON.stringify(body));
}

export const api = onRequest(
  {
    region: functionRegion,
    cors: [
      "https://haipac-7e19d.web.app",
      "https://haipac-7e19d.firebaseapp.com",
      "https://www.haipaclogistics.com",
      "https://haipaclogistics.com",
      "https://smartcutservices.github.io",
      "http://localhost:5500",
      "http://127.0.0.1:5500",
    ],
    timeoutSeconds: 60,
    memory: "512MiB",
    maxInstances: 10,
    secrets: [
      smartCutHmacSecret,
      claimTokenEncryptionKey,
      deliveryCodeSecret,
      trackingRateLimitSecret,
      resendApiKey,
      cronSecret,
    ],
  },
  async (req, res) => {
    loadNonSecretConfiguration();
    const requestPath = normalizePath(req.path);
    const pathMatches = routes.flatMap((route) => {
      const match = requestPath.match(route.pattern);
      return match ? [{ route, match }] : [];
    });
    const selected = pathMatches.find(({ route }) => route.method === req.method);
    if (!selected) {
      if (pathMatches.length) {
        sendJson(res, 405, { error: "METHOD_NOT_ALLOWED" }, [...new Set(pathMatches.map(({ route }) => route.method))]);
      } else {
        sendJson(res, 404, { error: "NOT_FOUND" });
      }
      return;
    }

    let params: Record<string, string>;
    try {
      params = decodeParams(selected.route.paramNames ?? [], selected.match);
    } catch {
      sendJson(res, 400, { error: "INVALID_PATH" });
      return;
    }

    const query = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    const signedPath = `/api${requestPath}${query}`;
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (hopByHopHeaders.has(name.toLowerCase())) continue;
      if (typeof value === "string") headers.set(name, value);
      else if (Array.isArray(value)) headers.set(name, value.join(", "));
    }

    const rawBody = (req as typeof req & { rawBody?: Buffer }).rawBody;
    const methodAllowsBody = !["GET", "HEAD"].includes(req.method);
    const body = methodAllowsBody
      ? rawBody
        ? new TextDecoder().decode(rawBody)
        : req.body === undefined
          ? undefined
          : JSON.stringify(req.body)
      : undefined;

    try {
      const request = new Request(`https://${req.get("host") ?? "localhost"}${signedPath}`, {
        method: req.method,
        headers,
        ...(body ? { body } : {}),
      });
      const response = await selected.route.handle(request, params);
      const responseBody = Buffer.from(await response.arrayBuffer());
      res.status(response.status);
      response.headers.forEach((value, name) => res.set(name, value));
      res.send(responseBody);
    } catch {
      sendJson(res, 500, { error: "INTERNAL_ERROR" });
    }
  },
);

export const processHaipacEmailOutbox = onSchedule(
  {
    schedule: "every 1 minutes",
    timeZone: "America/Port-au-Prince",
    region: functionRegion,
    timeoutSeconds: 60,
    memory: "256MiB",
    maxInstances: 1,
    secrets: [cronSecret, claimTokenEncryptionKey, resendApiKey],
  },
  async () => {
    loadNonSecretConfiguration();
    const response = await emailOutbox.processOutbox(
      new Request("https://haipac.internal/api/v1/internal/process-email-outbox", {
        method: "POST",
        headers: { authorization: `Bearer ${cronSecret.value()}` },
      }),
    );
    if (!response.ok) throw new Error("HAIPAC_EMAIL_OUTBOX_PROCESSING_FAILED");
  },
);
