import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/why-geo", "/pricing", "/privacy", "/terms"].map((path) => ({
    url: new URL(path, site).href,
  }));
}
