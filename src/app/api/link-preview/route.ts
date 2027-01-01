import { NextResponse } from "next/server";

type Platform = "youtube" | "tiktok" | "facebook";

function extractYouTubeId(rawUrl: string): string | null {
    try {
        const u = new URL(rawUrl);
        const host = u.hostname.replace(/^www\./i, "").toLowerCase();
        if (host === "youtu.be") {
            const id = u.pathname.split("/").filter(Boolean)[0];
            return id && /^[a-zA-Z0-9_-]{6,15}$/.test(id) ? id : null;
        }
        if (host.endsWith("youtube.com")) {
            const v = u.searchParams.get("v");
            if (v && /^[a-zA-Z0-9_-]{6,15}$/.test(v)) return v;
            const match = u.pathname.match(/\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{6,15})/);
            if (match?.[1]) return match[1];
        }
    } catch {
        return null;
    }
    return null;
}

function detectPlatform(rawUrl: string): Platform | null {
    try {
        const host = new URL(rawUrl).hostname.replace(/^www\./i, "").toLowerCase();
        if (host === "youtu.be" || host.endsWith("youtube.com")) return "youtube";
        if (host.endsWith("tiktok.com")) return "tiktok";
        if (
            host.endsWith("facebook.com") ||
            host === "fb.watch" ||
            host === "fb.com"
        ) {
            return "facebook";
        }
    } catch {
        return null;
    }
    return null;
}

function extractMetaTag(html: string, property: string): string {
    const regex = new RegExp(
        `<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`,
        "i"
    );
    const match = html.match(regex);
    if (match?.[1]) return match[1];
    const reversed = new RegExp(
        `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${property}["']`,
        "i"
    );
    return html.match(reversed)?.[1] ?? "";
}

async function fetchWithTimeout(url: string, timeoutMs = 3500): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, {
            signal: controller.signal,
            headers: {
                "User-Agent":
                    "Mozilla/5.0 (compatible; BatchitLinkPreview/1.0)",
            },
        });
    } finally {
        clearTimeout(timer);
    }
}

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const rawUrl = (searchParams.get("url") || "").trim();

    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
        return NextResponse.json({ message: "Valid http/https URL required" }, { status: 400 });
    }

    const platform = detectPlatform(rawUrl);
    if (!platform) {
        return NextResponse.json({ message: "Unsupported link platform" }, { status: 400 });
    }

    try {
        if (platform === "youtube") {
            const videoId = extractYouTubeId(rawUrl);
            const fallbackThumb = videoId
                ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`
                : "";
            let title = "YouTube Video";
            let author = "YouTube";
            try {
                const res = await fetchWithTimeout(
                    `https://www.youtube.com/oembed?url=${encodeURIComponent(rawUrl)}&format=json`
                );
                if (res.ok) {
                    const data = (await res.json()) as {
                        title?: string;
                        author_name?: string;
                        thumbnail_url?: string;
                    };
                    return NextResponse.json({
                        data: {
                            platform: "youtube",
                            url: rawUrl,
                            title: data.title || title,
                            author: data.author_name || author,
                            thumbnail: data.thumbnail_url || fallbackThumb,
                        },
                    });
                }
            } catch {
                // Use deterministic thumbnail fallback below
            }

            return NextResponse.json({
                data: {
                    platform: "youtube",
                    url: rawUrl,
                    title,
                    author,
                    thumbnail: fallbackThumb,
                },
            });
        }

        if (platform === "tiktok") {
            try {
                const res = await fetchWithTimeout(
                    `https://www.tiktok.com/oembed?url=${encodeURIComponent(rawUrl)}`
                );
                if (res.ok) {
                    const data = (await res.json()) as {
                        title?: string;
                        author_name?: string;
                        thumbnail_url?: string;
                    };
                    return NextResponse.json({
                        data: {
                            platform: "tiktok",
                            url: rawUrl,
                            title: data.title || "TikTok Video",
                            author: data.author_name || "TikTok",
                            thumbnail: data.thumbnail_url || "",
                        },
                    });
                }
            } catch {
                // Fall through to clean platform fallback
            }

            return NextResponse.json({
                data: {
                    platform: "tiktok",
                    url: rawUrl,
                    title: "TikTok Video",
                    author: "TikTok",
                    thumbnail: "",
                },
            });
        }

        // Facebook Open Graph best-effort fetch
        try {
            const res = await fetchWithTimeout(rawUrl);
            if (res.ok) {
                const html = await res.text();
                const ogImage = extractMetaTag(html, "og:image");
                const ogTitle = extractMetaTag(html, "og:title");
                return NextResponse.json({
                    data: {
                        platform: "facebook",
                        url: rawUrl,
                        title: ogTitle || "Facebook Post / Video",
                        author: "Facebook",
                        thumbnail: ogImage,
                    },
                });
            }
        } catch {
            // Fall through to clean platform fallback
        }

        return NextResponse.json({
            data: {
                platform: "facebook",
                url: rawUrl,
                title: "Facebook Post / Video",
                author: "Facebook",
                thumbnail: "",
            },
        });
    } catch {
        return NextResponse.json(
            { message: "Could not load link preview" },
            { status: 500 }
        );
    }
}
