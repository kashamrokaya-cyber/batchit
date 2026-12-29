import type { MetadataRoute } from "next";

const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL || "https://batchit-ehsy.onrender.com";

export default function robots(): MetadataRoute.Robots {
    return {
        rules: [
            {
                userAgent: "*",
                allow: ["/", "/login", "/register"],
                disallow: [
                    "/api/",
                    "/dashboard",
                    "/messages",
                    "/profile",
                    "/settings",
                    "/posts/",
                    "/search",
                    "/users/",
                ],
            },
        ],
        sitemap: `${siteUrl}/sitemap.xml`,
    };
}
