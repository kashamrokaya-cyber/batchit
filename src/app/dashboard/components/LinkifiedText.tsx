'use client'

import React from "react";

const URL_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;

function normalizeUrl(raw: string): string {
    return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

export default function LinkifiedText({ text }: { text: string }) {
    if (!text) return null;

    const parts = text.split(URL_REGEX);

    return (
        <>
            {parts.map((part, index) => {
                if (!part) return null;
                const isUrl = /^(https?:\/\/|www\.)/i.test(part);
                if (!isUrl) {
                    return <React.Fragment key={index}>{part}</React.Fragment>;
                }
                return (
                    <a
                        key={index}
                        href={normalizeUrl(part)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#8f2d14] underline break-all hover:opacity-80"
                    >
                        {part}
                    </a>
                );
            })}
        </>
    );
}
