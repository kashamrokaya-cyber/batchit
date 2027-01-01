'use client'

import { useEffect, useMemo, useState } from "react";

type VideoPlatform = "youtube" | "tiktok" | "facebook";

type PreviewData = {
    platform: VideoPlatform;
    url: string;
    title: string;
    author: string;
    thumbnail: string;
};

const URL_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;

function normalizeUrl(raw: string): string {
    return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

function detectPlatform(url: string): VideoPlatform | null {
    const lower = url.toLowerCase();
    if (lower.includes("youtube.com") || lower.includes("youtu.be")) return "youtube";
    if (lower.includes("tiktok.com")) return "tiktok";
    if (
        lower.includes("facebook.com") ||
        lower.includes("fb.watch") ||
        lower.includes("fb.com")
    ) {
        return "facebook";
    }
    return null;
}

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

function extractVideoLink(text: string): { url: string; platform: VideoPlatform } | null {
    const matches = text.match(URL_REGEX);
    if (!matches) return null;
    for (const m of matches) {
        const url = normalizeUrl(m);
        const platform = detectPlatform(url);
        if (platform) return { url, platform };
    }
    return null;
}

export default function LinkPreviewCard({
    text,
    darkMode,
}: {
    text: string;
    darkMode: boolean;
}) {
    const match = useMemo(() => extractVideoLink(text), [text]);
    const [preview, setPreview] = useState<PreviewData | null>(null);

    useEffect(() => {
        if (!match) {
            setPreview(null);
            return;
        }

        const ytId = match.platform === "youtube" ? extractYouTubeId(match.url) : null;
        const label =
            match.platform === "youtube"
                ? "YouTube"
                : match.platform === "tiktok"
                  ? "TikTok"
                  : "Facebook";

        setPreview({
            platform: match.platform,
            url: match.url,
            title: `${label} Video`,
            author: label,
            thumbnail: ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : "",
        });

        let mounted = true;
        fetch(`/api/link-preview?url=${encodeURIComponent(match.url)}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((json: { data?: PreviewData } | null) => {
                if (mounted && json?.data) {
                    setPreview(json.data);
                }
            })
            .catch(() => {
                // Keep instant fallback
            });

        return () => {
            mounted = false;
        };
    }, [match]);

    if (!match || !preview) return null;

    const platformBg =
        preview.platform === "youtube"
            ? "bg-[#2a0f0f]"
            : preview.platform === "tiktok"
              ? "bg-[#111111]"
              : "bg-[#10203a]";

    const platformLabel =
        preview.platform === "youtube"
            ? "YouTube"
            : preview.platform === "tiktok"
              ? "TikTok"
              : "Facebook";

    return (
        <a
            href={preview.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`mt-4 block overflow-hidden rounded-xl border transition-opacity hover:opacity-95 ${
                darkMode
                    ? "border-[#3a2f2b] bg-[#1e1714]"
                    : "border-[#efe2db] bg-[#fbf6f3]"
            }`}
        >
            <div className={`relative flex h-56 w-full items-center justify-center overflow-hidden ${platformBg}`}>
                {preview.thumbnail ? (
                    <img
                        src={preview.thumbnail}
                        alt={preview.title}
                        className="h-full w-full object-cover"
                    />
                ) : (
                    <span className="text-xl font-bold text-white/90">
                        {platformLabel}
                    </span>
                )}

                <span className="absolute flex h-14 w-14 items-center justify-center rounded-full bg-black/65 text-white shadow-lg">
                    <svg className="ml-0.5 h-6 w-6" viewBox="0 0 24 24" fill="currentColor">
                        <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                </span>

                <span className="absolute top-3 left-3 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-semibold text-white">
                    {platformLabel}
                </span>
            </div>

            <div className="px-4 py-3">
                <p className="line-clamp-2 text-[14.5px] font-semibold">
                    {preview.title}
                </p>
                <p className={`mt-0.5 text-xs ${darkMode ? "text-[#b6a096]" : "text-[#7b665e]"}`}>
                    {preview.author} · Open link to watch
                </p>
            </div>
        </a>
    );
}
