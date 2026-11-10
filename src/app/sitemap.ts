import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.HAIPAC_PUBLIC_URL ?? "https://www.haipaclogistics.com").replace(/\/$/, "");
  return ["/", "/conditions", "/confidentialite"].map((path) => ({
    url: `${base}${path}`,
    changeFrequency: path === "/" ? "weekly" : "yearly",
    priority: path === "/" ? 1 : 0.3,
  }));
}
