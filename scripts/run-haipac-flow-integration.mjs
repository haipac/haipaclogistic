import { spawn, spawnSync } from "node:child_process";

const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST ?? "";
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(emulatorHost)) {
  throw new Error("Refusing HAIPAC flow tests without a local Firestore Emulator");
}
if (process.env.FIREBASE_PROJECT_ID !== "haipac-7e19d") {
  throw new Error("Refusing HAIPAC flow tests with an unexpected Firebase project ID");
}

process.env.NODE_ENV = "production";
process.env.SMARTCUT_HMAC_SECRET = "synthetic-emulator-hmac-secret-with-more-than-32-bytes";
process.env.CLAIM_TOKEN_ENCRYPTION_KEY = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
process.env.LEGAL_CONTENT_APPROVED = "true";
process.env.OPERATIONS_READY = "true";
process.env.HAIPAC_PUBLIC_URL = "https://haipac.example.test";
process.env.HAIPAC_TEST_BASE_URL = "http://127.0.0.1:3100";
process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS, "--enable-source-maps"].filter(Boolean).join(" ");

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--port", "3100"], {
  cwd: process.cwd(),
  env: process.env,
  stdio: "inherit",
});

async function waitForServer() {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error("Next production server exited before becoming ready");
    try {
      const response = await fetch(process.env.HAIPAC_TEST_BASE_URL);
      if (response.status < 500) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Timed out waiting for the local Next production server");
}

let testStatus = 1;
try {
  await waitForServer();
  const testRun = spawnSync(process.execPath, [
    "--import",
    "tsx",
    "--test",
    "src/lib/logistics/haipac-flow.integration.test.ts",
  ], {
    cwd: process.cwd(),
    env: process.env,
    stdio: "inherit",
  });
  testStatus = testRun.status ?? 1;
} finally {
  server.kill("SIGTERM");
}

process.exitCode = testStatus;
