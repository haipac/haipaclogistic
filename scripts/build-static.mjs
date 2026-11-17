import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "site");
const output = path.join(root, "dist");
const basePath = process.env.HAIPAC_BASE_PATH || "/";
if (!basePath.startsWith("/") || !basePath.endsWith("/")) {
  throw new Error("HAIPAC_BASE_PATH must start and end with a slash");
}
const mode = process.env.HAIPAC_MODE || "emulator";
if (!new Set(["emulator", "production"]).has(mode)) throw new Error("HAIPAC_MODE must be emulator or production");
const apiBaseUrl = process.env.HAIPAC_API_BASE_URL || "/api/";
if (mode === "production" && apiBaseUrl !== "/api/") {
  throw new Error("Production HAIPAC_API_BASE_URL must use Firebase Hosting's same-origin /api/ rewrite");
}
const authEmulatorUrl = process.env.HAIPAC_AUTH_EMULATOR_URL || "http://127.0.0.1:9099";

await rm(output, { recursive: true, force: true });
await cp(source, output, { recursive: true });
await mkdir(path.join(output, "assets", "js"), { recursive: true });
const htmlFiles = await (async function walk(dir) {
  const { readdir, stat } = await import("node:fs/promises");
  const entries = await readdir(dir);
  const files = [];
  for (const entry of entries) {
    const entryPath = path.join(dir, entry);
    const info = await stat(entryPath);
    if (info.isDirectory()) files.push(...await walk(entryPath));
    else if (entry.endsWith(".html")) files.push(entryPath);
  }
  return files;
})(output);
for (const file of htmlFiles) {
  const content = await readFile(file, "utf8");
  await writeFile(file, content.replaceAll("%%HAIPAC_BASE_PATH%%", basePath));
}
await writeFile(path.join(output, "assets", "js", "runtime-config.js"), `window.HAIPAC_CONFIG = ${JSON.stringify({ mode, apiBaseUrl, authEmulatorUrl })};\n`);
await build({
  entryPoints: [path.join(source, "assets", "js", "app.js")],
  outfile: path.join(output, "assets", "js", "app.js"),
  bundle: true,
  minify: true,
  sourcemap: false,
  format: "esm",
  target: ["es2022"],
  legalComments: "none",
});
console.log(`Built static HAIPAC site at ${output} (${mode} mode, base ${basePath})`);
