import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const launchReady = process.env.VERCEL_ENV === "production"
    && process.env.LEGAL_CONTENT_APPROVED === "true"
    && process.env.OPERATIONS_READY === "true";
  return {
    rules: { userAgent: "*", allow: launchReady ? "/" : undefined, disallow: launchReady ? undefined : "/" },
    sitemap: `${(process.env.HAIPAC_PUBLIC_URL ?? "https://www.haipaclogistics.com").replace(/\/$/, "")}/sitemap.xml`,
  };
}
