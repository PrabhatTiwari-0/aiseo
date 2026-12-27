import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/", "/api/scorecard/", "/api/social"], disallow: ["/api/"] },
    sitemap: new URL("/sitemap.xml", site).href,
  };
}
