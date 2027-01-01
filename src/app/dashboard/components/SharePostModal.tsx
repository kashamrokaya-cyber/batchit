'use client'

import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { getSocket } from "@/src/lib/socket";
import type { FriendsData } from "./FriendsPanel";

type SharePostModalProps = {
    postId: string;
    postTitle?: string;
    postContent: string;
    darkMode: boolean;
    onClose: () => void;
    onShared: (sharesCount: number, sharedBy: string[]) => void;
};

function getSafeAvatarSrc(profileImage?: string): string {
    if (!profileImage || profileImage === "/default-avatar.svg") {
        return "/Avatar.svg";
    }
    return profileImage;
}

export default function SharePostModal({
    postId,
    postTitle,
    postContent,
    darkMode,
    onClose,
    onShared,
}: SharePostModalProps) {
    const [friendsData, setFriendsData] = useState<FriendsData | null>(null);
    const [isLoadingFriends, setIsLoadingFriends] = useState(true);
    const [search, setSearch] = useState("");
    const [sendingToId, setSendingToId] = useState<string | null>(null);
    const [sentIds, setSentIds] = useState<Set<string>>(new Set());

    const postUrl =
        typeof window !== "undefined"
            ? `${window.location.origin}/dashboard?postId=${postId}`
            : `/dashboard?postId=${postId}`;

    const shareText = postTitle
        ? `${postTitle} — ${postContent.slice(0, 100)}`
        : postContent.slice(0, 120);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") onClose();
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [onClose]);

    useEffect(() => {
        let isMounted = true;
        const loadFriends = async () => {
            try {
                const response = await fetch("/api/friends");
                if (!response.ok) return;
                const result = (await response.json()) as { data?: FriendsData };
                if (isMounted && result.data) {
                    setFriendsData(result.data);
                }
            } catch {
                // Keep empty list
            } finally {
                if (isMounted) setIsLoadingFriends(false);
            }
        };
        void loadFriends();
        return () => {
            isMounted = false;
        };
    }, []);

    const recordShare = async () => {
        try {
            const response = await fetch(`/api/posts/${postId}/share`, {
                method: "POST",
            });
            if (!response.ok) return;
            const result = (await response.json()) as {
                data?: { sharesCount: number; sharedBy: string[] };
            };
            if (result.data) {
                onShared(result.data.sharesCount, result.data.sharedBy);
            }
        } catch {
            // Non-blocking count update
        }
    };

    const handleShareWhatsApp = () => {
        const url = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${postUrl}`)}`;
        window.open(url, "_blank", "noopener,noreferrer");
        void recordShare();
    };

    const handleShareFacebook = () => {
        const url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(postUrl)}`;
        window.open(url, "_blank", "noopener,noreferrer");
        void recordShare();
    };

    const handleShareMessenger = async () => {
        const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
        if (isMobile) {
            window.location.href = `fb-messenger://share/?link=${encodeURIComponent(postUrl)}`;
            void recordShare();
            return;
        }
        try {
            await navigator.clipboard.writeText(postUrl);
            toast.success("Link copied! Paste it in Messenger.");
        } catch {
            // Still open Messenger even if clipboard fails
        }
        window.open("https://www.messenger.com/", "_blank", "noopener,noreferrer");
        void recordShare();
    };

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(postUrl);
            toast.success("Post link copied!");
            void recordShare();
        } catch {
            toast.error("Could not copy link");
        }
    };

    const handleSendToFriend = async (friendId: string, friendName: string) => {
        setSendingToId(friendId);
        try {
            const messageText = `${postTitle ? `${postTitle}\n` : ""}${postUrl}`;
            const response = await fetch("/api/messages", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    receiverId: friendId,
                    text: messageText,
                }),
            });
            const result = await response.json();
            if (!response.ok || !result.data) {
                toast.error(result.message || "Could not send post");
                return;
            }
            getSocket().emit("message:send", result.data);
            setSentIds((prev) => new Set(prev).add(friendId));
            toast.success(`Shared with ${friendName}`);
            void recordShare();
        } catch {
            toast.error("Could not send post. Please try again.");
        } finally {
            setSendingToId(null);
        }
    };

    const filteredFriends = useMemo(() => {
        const list = friendsData?.friends ?? [];
        const q = search.trim().toLowerCase();
        if (!q) return list;
        return list.filter(
            (entry) =>
                entry.user.username.toLowerCase().includes(q) ||
                (entry.user.email ?? "").toLowerCase().includes(q)
        );
    }, [friendsData?.friends, search]);

    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Share post"
            onClick={onClose}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className={`w-full max-w-md rounded-2xl border p-5 shadow-xl ${
                    darkMode
                        ? "border-[#3a2f2b] bg-[#241c19] text-[#f4eae4]"
                        : "border-[#efe2db] bg-white text-[#2b201c]"
                }`}
            >
                <div className="flex items-center justify-between gap-3">
                    <h3 className="font-serif text-[20px] font-semibold">Share post</h3>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close share modal"
                        className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
                            darkMode ? "hover:bg-[#332722]" : "hover:bg-[#f7efe9]"
                        }`}
                    >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                    </button>
                </div>

                {/* External share buttons */}
                <div className="mt-4 grid grid-cols-4 gap-2">
                    <button
                        type="button"
                        onClick={handleShareWhatsApp}
                        className="flex flex-col items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-2 py-3 text-[11px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-400 cursor-pointer"
                    >
                        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.01c-.24.68-1.42 1.3-1.95 1.38-.5.07-1.13.1-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.38-.14-.19-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.26-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.65.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.13.58.17.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.42.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.26.1 1.68.79 1.97.94.29.14.48.22.55.34.07.12.07.68-.17 1.35z" />
                        </svg>
                        <span>WhatsApp</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleShareFacebook}
                        className="flex flex-col items-center gap-1.5 rounded-xl border border-blue-500/25 bg-blue-500/10 px-2 py-3 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-500/20 dark:text-blue-400 cursor-pointer"
                    >
                        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.99 3.66 9.13 8.44 9.88v-6.99H7.9v-2.89h2.54V9.8c0-2.5 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.44 2.89h-2.34v6.99C18.34 21.13 22 16.99 22 12z" />
                        </svg>
                        <span>Facebook</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleShareMessenger}
                        className="flex flex-col items-center gap-1.5 rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-2 py-3 text-[11px] font-semibold text-indigo-700 transition-colors hover:bg-indigo-500/20 dark:text-indigo-400 cursor-pointer"
                    >
                        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2C6.48 2 2 6.14 2 11.24c0 2.9 1.44 5.49 3.69 7.18V22l3.37-1.85c.9.25 1.86.38 2.94.38 5.52 0 10-4.14 10-9.24S17.52 2 12 2zm1.07 12.44l-2.55-2.72-4.98 2.72 5.48-5.82 2.61 2.72 4.92-2.72-5.48 5.82z" />
                        </svg>
                        <span>Messenger</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleCopyLink}
                        className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-[11px] font-semibold transition-colors cursor-pointer ${
                            darkMode
                                ? "border-[#4b3831] bg-[#2e231f] text-[#f4eae4] hover:bg-[#3a2d28]"
                                : "border-[#eadbd2] bg-[#faf3ee] text-[#3f302b] hover:bg-[#f2e5dd]"
                        }`}
                    >
                        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                        <span>Copy link</span>
                    </button>
                </div>

                {/* Send to your friends */}
                <div className="mt-5">
                    <p className={`text-xs font-semibold uppercase tracking-wide ${mutedText}`}>
                        Send to a friend
                    </p>
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search friends..."
                        className={`mt-2 h-9 w-full rounded-full border px-3.5 text-xs outline-none ${
                            darkMode
                                ? "border-[#3c302c] bg-[#2c221f] text-[#f4eae4] placeholder:text-[#9c877f] focus:border-[#8f2d14]"
                                : "border-[#eedfd7] bg-[#fbf4f0] text-[#2b201c] placeholder:text-[#8f7970] focus:border-[#d5b5a7]"
                        }`}
                    />

                    <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
                        {isLoadingFriends ? (
                            <p className={`py-4 text-center text-xs ${mutedText}`}>
                                Loading friends...
                            </p>
                        ) : filteredFriends.length === 0 ? (
                            <p className={`py-4 text-center text-xs ${mutedText}`}>
                                {search.trim()
                                    ? "No matching friends found."
                                    : "Add mutual friends to share posts directly."}
                            </p>
                        ) : (
                            filteredFriends.map(({ user }) => {
                                const isSent = sentIds.has(user._id);
                                const isBusy = sendingToId === user._id;
                                return (
                                    <div
                                        key={user._id}
                                        className="flex items-center justify-between gap-2.5 py-1"
                                    >
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <img
                                                src={getSafeAvatarSrc(user.profileImage)}
                                                onError={(e) => {
                                                    e.currentTarget.onerror = null;
                                                    e.currentTarget.src = "/Avatar.svg";
                                                }}
                                                alt={user.username}
                                                className="h-9 w-9 shrink-0 rounded-full bg-[#efe2db] object-cover"
                                            />
                                            <span className="truncate text-[13px] font-semibold">
                                                {user.username}
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={isBusy || isSent}
                                            onClick={() =>
                                                void handleSendToFriend(user._id, user.username)
                                            }
                                            className={`shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-default ${
                                                isSent
                                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                                                    : "bg-[#8f2d14] text-white hover:bg-[#762410] disabled:opacity-50"
                                            }`}
                                        >
                                            {isSent ? "Sent" : isBusy ? "Sending..." : "Send"}
                                        </button>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
