import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/dashboard",
        "/analytics",
        "/groups",
        "/settings",
        "/subscribe",
        "/donate",
        "/api/",
        "/r/",
        "/login",
        "/signup",
        "/sso-callback",
      ],
    },
    sitemap: "https://signupsleuth.vercel.app/sitemap.xml",
  };
}
