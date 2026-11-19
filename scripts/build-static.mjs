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
const publicUrl = (process.env.HAIPAC_PUBLIC_URL || "https://haipac-7e19d.web.app").trim().replace(/\/$/, "");
const allowedPublicUrls = new Set([
  "https://haipac-7e19d.web.app",
  "https://www.haipaclogistics.com",
]);
if (!allowedPublicUrls.has(publicUrl)) {
  throw new Error("HAIPAC_PUBLIC_URL must be the HAIPAC beta or verified www domain URL");
}
function readBoolean(name) {
  const value = (process.env[name] || "false").trim().toLowerCase();
  if (value !== "true" && value !== "false") throw new Error(`${name} must be true or false`);
  return value === "true";
}
const indexingEnabled = readBoolean("HAIPAC_INDEXING_ENABLED");
const legalContentApproved = readBoolean("LEGAL_CONTENT_APPROVED");
const operationsReady = readBoolean("OPERATIONS_READY");
if (indexingEnabled && (
  mode !== "production"
  || !legalContentApproved
  || !operationsReady
  || publicUrl !== "https://www.haipaclogistics.com"
)) {
  throw new Error("Search indexing requires production mode, approved legal content and operations, and the verified www domain");
}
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
  let content = (await readFile(file, "utf8")).replaceAll("%%HAIPAC_BASE_PATH%%", basePath);
  if (indexingEnabled && path.relative(output, file) === "index.html") {
    const noIndex = '<meta name="robots" content="noindex,nofollow">';
    if (!content.includes(noIndex)) throw new Error("Homepage is missing its expected robots meta tag");
    content = content.replace(noIndex, '<meta name="robots" content="index,follow">');
    content = content.replace(
      "</head>",
      `  <link rel="canonical" href="${publicUrl}/">\n</head>`,
    );
  }
  await writeFile(file, content);
}
await writeFile(
  path.join(output, "assets", "js", "runtime-config.js"),
  `window.HAIPAC_CONFIG = ${JSON.stringify({ mode, apiBaseUrl, authEmulatorUrl, publicUrl, indexingEnabled })};\n`,
);
await writeFile(
  path.join(output, "robots.txt"),
  indexingEnabled
    ? `User-agent: *\nAllow: /\nSitemap: ${publicUrl}/sitemap.xml\n`
    : "User-agent: *\nDisallow: /\n",
);
const sitemapPath = path.join(output, "sitemap.xml");
if (indexingEnabled) {
  await writeFile(
    sitemapPath,
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${publicUrl}/</loc></url></urlset>\n`,
  );
} else {
  await rm(sitemapPath, { force: true });
}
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
console.log(`Built static HAIPAC site at ${output} (${mode} mode, base ${basePath}, indexing ${indexingEnabled ? "enabled" : "disabled"})`);
