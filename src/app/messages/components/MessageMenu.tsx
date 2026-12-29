'use client'

import { useEffect, useRef, useState } from "react";

const SPEED_OPTIONS = [1, 1.25, 1.5, 2] as const;

type MessageMenuProps = {
    isMine: boolean;
    hasAudio: boolean;
    playbackRate?: number;
    darkMode: boolean;
    onSpeedChange?: (rate: number) => void;
    onDelete?: () => void;
};

export default function MessageMenu({
    isMine,
    hasAudio,
    playbackRate = 1,
    darkMode,
    onSpeedChange,
    onDelete,
}: MessageMenuProps) {
    const [open, setOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!open) return;

        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open]);

    const showDelete = isMine && Boolean(onDelete);
    const showSpeed = hasAudio && Boolean(onSpeedChange);

    if (!showDelete && !showSpeed) return null;

    return (
        <div ref={menuRef} className="relative shrink-0">
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                aria-label="Message options"
                title="More options"
                className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors cursor-pointer ${
                    darkMode
                        ? "text-[#b6a096] hover:bg-[#3a2f2b] hover:text-[#f4eae4]"
                        : "text-[#8f7970] hover:bg-[#efe2db] hover:text-[#2b201c]"
                }`}
            >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <circle cx="12" cy="5" r="1.75" />
                    <circle cx="12" cy="12" r="1.75" />
                    <circle cx="12" cy="19" r="1.75" />
                </svg>
            </button>

            {open ? (
                <div
                    role="menu"
                    className={`absolute bottom-7 z-30 min-w-[148px] overflow-hidden rounded-xl border p-1 shadow-lg ${
                        isMine ? "right-0" : "left-0"
                    } ${
                        darkMode
                            ? "border-[#3a2f2b] bg-[#241c19] text-[#f4eae4]"
                            : "border-[#efe2db] bg-white text-[#2b201c]"
                    }`}
                >
                    {showSpeed ? (
                        <div className="px-2 py-1.5">
                            <p
                                className={`mb-1.5 text-[10px] font-semibold uppercase tracking-wide ${
                                    darkMode ? "text-[#b6a096]" : "text-[#7b665e]"
                                }`}
                            >
                                Playback speed
                            </p>
                            <div className="grid grid-cols-4 gap-1">
                                {SPEED_OPTIONS.map((rate) => {
                                    const active = playbackRate === rate;
                                    return (
                                        <button
                                            key={rate}
                                            type="button"
                                            role="menuitem"
                                            onClick={() => {
                                                onSpeedChange?.(rate);
                                                setOpen(false);
                                            }}
                                            className={`rounded-md py-1 text-[10px] font-semibold transition-colors cursor-pointer ${
                                                active
                                                    ? "bg-[#8f2d14] text-white"
                                                    : darkMode
                                                      ? "bg-[#312622] text-[#f4eae4] hover:bg-[#3f312c]"
                                                      : "bg-[#f8efe9] text-[#2b201c] hover:bg-[#efe1d8]"
                                            }`}
                                        >
                                            {rate}x
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ) : null}

                    {showSpeed && showDelete ? (
                        <div
                            className={`my-1 border-t ${
                                darkMode ? "border-[#3a2f2b]" : "border-[#f0e3dc]"
                            }`}
                        />
                    ) : null}

                    {showDelete ? (
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                                setOpen(false);
                                onDelete?.();
                            }}
                            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[#d92d20] transition-colors cursor-pointer ${
                                darkMode ? "hover:bg-[#3b2220]" : "hover:bg-[#fef3f2]"
                            }`}
                        >
                            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                                <path d="M10 11v6" />
                                <path d="M14 11v6" />
                                <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                            </svg>
                            <span>Delete</span>
                        </button>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}
