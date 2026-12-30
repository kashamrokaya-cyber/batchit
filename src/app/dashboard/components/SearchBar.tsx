'use client'

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { PostItem } from "./PostCard";

export type SearchUserItem = {
    _id: string;
    username: string;
    handle: string;
    profileImage?: string;
    description?: string;
    neighborhood?: string;
};

type SearchHistoryEntry = {
    _id: string;
    query: string;
};

type SearchApiResponse = {
    data?: {
        users: SearchUserItem[];
        posts: PostItem[];
    };
};

type HistoryApiResponse = {
    data?: SearchHistoryEntry[];
};

function getSafeAvatarSrc(profileImage?: string): string {
    if (!profileImage || profileImage === "/default-avatar.svg") {
        return "/Avatar.svg";
    }
    return profileImage;
}

type SearchBarProps = {
    darkMode: boolean;
    initialQuery?: string;
    currentUserId?: string;
};

export default function SearchBar({
    darkMode,
    initialQuery = "",
    currentUserId,
}: SearchBarProps) {
    const router = useRouter();
    const containerRef = useRef<HTMLDivElement | null>(null);

    const [query, setQuery] = useState(initialQuery);
    const [open, setOpen] = useState(false);
    const [history, setHistory] = useState<SearchHistoryEntry[]>([]);
    const [matchedUsers, setMatchedUsers] = useState<SearchUserItem[]>([]);
    const [matchedPosts, setMatchedPosts] = useState<PostItem[]>([]);
    const [isSearching, setIsSearching] = useState(false);

    useEffect(() => {
        setQuery(initialQuery);
    }, [initialQuery]);

    const fetchHistory = useCallback(async () => {
        try {
            const response = await fetch("/api/search/history");
            if (!response.ok) return;
            const result: HistoryApiResponse = await response.json();
            if (Array.isArray(result.data)) {
                setHistory(result.data);
            }
        } catch {
            // Leave existing history state
        }
    }, []);

    // Live debounced search for dropdown previews
    useEffect(() => {
        if (!open) return;

        const trimmed = query.trim();
        if (!trimmed) {
            setMatchedUsers([]);
            setMatchedPosts([]);
            setIsSearching(false);
            return;
        }

        const timer = setTimeout(async () => {
            setIsSearching(true);
            try {
                const response = await fetch(
                    `/api/search?q=${encodeURIComponent(trimmed)}`
                );
                if (!response.ok) return;
                const result: SearchApiResponse = await response.json();
                if (result.data) {
                    setMatchedUsers(result.data.users.slice(0, 4));
                    setMatchedPosts(result.data.posts.slice(0, 4));
                }
            } catch {
                // Non-blocking preview error
            } finally {
                setIsSearching(false);
            }
        }, 250);

        return () => clearTimeout(timer);
    }, [query, open]);

    // Close on outside click or Escape
    useEffect(() => {
        if (!open) return;

        const handleClickOutside = (event: MouseEvent) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(event.target as Node)
            ) {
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

    const saveAndNavigate = async (rawTerm: string) => {
        const term = rawTerm.trim();
        if (!term) return;

        setQuery(term);
        setOpen(false);

        try {
            await fetch("/api/search/history", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ query: term }),
            });
            void fetchHistory();
        } catch {
            // Still navigate even if saving history fails
        }

        router.push(`/search?q=${encodeURIComponent(term)}`);
    };

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        void saveAndNavigate(query);
    };

    const handleDeleteHistoryItem = async (id: string) => {
        setHistory((prev) => prev.filter((item) => item._id !== id));
        try {
            await fetch(`/api/search/history?id=${encodeURIComponent(id)}`, {
                method: "DELETE",
            });
        } catch {
            void fetchHistory();
        }
    };

    const handleClearAllHistory = async () => {
        setHistory([]);
        try {
            await fetch("/api/search/history", { method: "DELETE" });
        } catch {
            void fetchHistory();
        }
    };

    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";
    const hasMatches = matchedUsers.length > 0 || matchedPosts.length > 0;

    return (
        <div ref={containerRef} className="relative w-full max-w-[520px]">
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <div className="relative flex-1">
                    <svg
                        className={`pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 ${
                            darkMode ? "text-[#a99289]" : "text-[#8e786f]"
                        }`}
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <circle cx="11" cy="11" r="7" />
                        <line x1="20" y1="20" x2="16.5" y2="16.5" />
                    </svg>
                    <input
                        type="search"
                        value={query}
                        onFocus={() => {
                            setOpen(true);
                            void fetchHistory();
                        }}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            if (!open) setOpen(true);
                        }}
                        placeholder="Search users, email, or post titles..."
                        aria-label="Search users, email, or post titles"
                        className={`h-10 w-full rounded-full border pl-11 pr-4 text-sm outline-none transition-colors ${
                            darkMode
                                ? "border-[#3c302c] bg-[#2a211e] text-[#f4eae4] placeholder:text-[#9c877f] focus:border-[#8f2d14]"
                                : "border-[#eedfd7] bg-[#f7efe9] text-[#2b201c] placeholder:text-[#8f7970] focus:border-[#d5b5a7]"
                        }`}
                    />
                </div>

                <button
                    type="submit"
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#8f2d14] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#762410] cursor-pointer"
                >
                    <svg
                        className="h-3.5 w-3.5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <circle cx="11" cy="11" r="7" />
                        <line x1="20" y1="20" x2="16.5" y2="16.5" />
                    </svg>
                    <span className="hidden sm:inline">Search</span>
                </button>
            </form>

            {/* Live matches + Recent searches dropdown */}
            {open ? (
                <div
                    className={`absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-2xl border shadow-[0_14px_34px_rgba(48,29,21,0.16)] ${
                        darkMode
                            ? "border-[#3f322d] bg-[#241c19] text-[#f4eae4]"
                            : "border-[#efe2db] bg-white text-[#2b201c]"
                    }`}
                >
                    {/* Matching users & titles */}
                    {query.trim() ? (
                        <div className="py-2">
                            <div className="flex items-center justify-between px-4 pb-1.5">
                                <span className={`text-[11px] font-semibold ${mutedText}`}>
                                    Matching users &amp; titles
                                </span>
                                <span className={`text-[11px] ${mutedText}`}>On Batchit</span>
                            </div>

                            {isSearching ? (
                                <p className={`px-4 py-2 text-xs ${mutedText}`}>
                                    Searching...
                                </p>
                            ) : !hasMatches ? (
                                <p className={`px-4 py-2 text-xs ${mutedText}`}>
                                    No matching users or post titles.
                                </p>
                            ) : (
                                <div className="space-y-0.5">
                                    {matchedUsers.map((user) => {
                                        const href =
                                            user._id === currentUserId
                                                ? "/profile"
                                                : `/users/${user._id}`;
                                        return (
                                            <Link
                                                key={user._id}
                                                href={href}
                                                onClick={() => setOpen(false)}
                                                className={`flex items-center justify-between gap-3 px-4 py-2 transition-colors ${
                                                    darkMode
                                                        ? "hover:bg-[#322723]"
                                                        : "hover:bg-[#faf2ee]"
                                                }`}
                                            >
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <img
                                                        src={getSafeAvatarSrc(user.profileImage)}
                                                        onError={(e) => {
                                                            e.currentTarget.onerror = null;
                                                            e.currentTarget.src = "/Avatar.svg";
                                                        }}
                                                        alt={`${user.username} avatar`}
                                                        className="h-8 w-8 shrink-0 rounded-full object-cover bg-[#efe2db]"
                                                    />
                                                    <div className="min-w-0">
                                                        <p className="truncate text-[13px] font-semibold leading-tight">
                                                            {user.username}
                                                        </p>
                                                        <p className={`truncate text-[11px] ${mutedText}`}>
                                                            {user.handle}
                                                        </p>
                                                    </div>
                                                </div>
                                                <span
                                                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${
                                                        darkMode
                                                            ? "bg-[#3d2922] text-[#f0a58d]"
                                                            : "bg-[#f8ebe6] text-[#8f2d14]"
                                                    }`}
                                                >
                                                    View profile
                                                </span>
                                            </Link>
                                        );
                                    })}

                                    {matchedPosts.map((post) => (
                                        <button
                                            key={post._id}
                                            type="button"
                                            onClick={() =>
                                                void saveAndNavigate(post.title || query)
                                            }
                                            className={`flex w-full items-center justify-between gap-3 px-4 py-2 text-left transition-colors cursor-pointer ${
                                                darkMode
                                                    ? "hover:bg-[#322723]"
                                                    : "hover:bg-[#faf2ee]"
                                            }`}
                                        >
                                            <div className="flex min-w-0 items-center gap-2.5">
                                                <svg
                                                    className={`h-4 w-4 shrink-0 ${mutedText}`}
                                                    viewBox="0 0 24 24"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    strokeWidth="1.8"
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                >
                                                    <rect x="3" y="4" width="18" height="16" rx="2" />
                                                    <line x1="7" y1="9" x2="17" y2="9" />
                                                    <line x1="7" y1="13" x2="14" y2="13" />
                                                </svg>
                                                <span className="truncate text-[13px] font-medium">
                                                    {post.title}
                                                </span>
                                            </div>
                                            <span className={`shrink-0 text-[11px] font-medium ${mutedText}`}>
                                                Title
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : null}

                    {/* Divider when both sections are visible */}
                    {query.trim() && history.length > 0 ? (
                        <div
                            className={`h-px ${
                                darkMode ? "bg-[#3a2f2b]" : "bg-[#f1e5de]"
                            }`}
                        />
                    ) : null}

                    {/* Recent searches (stored in MongoDB, zero localStorage) */}
                    <div className="py-2">
                        <div className="flex items-center justify-between px-4 pb-1.5">
                            <span className={`text-[11px] font-semibold ${mutedText}`}>
                                Recent searches
                            </span>
                            {history.length > 0 ? (
                                <button
                                    type="button"
                                    onClick={handleClearAllHistory}
                                    className="text-[11px] font-semibold text-[#8f2d14] hover:underline cursor-pointer"
                                >
                                    Clear all
                                </button>
                            ) : null}
                        </div>

                        {history.length === 0 ? (
                            <p className={`px-4 py-2 text-xs ${mutedText}`}>
                                No recent searches yet.
                            </p>
                        ) : (
                            <ul>
                                {history.map((item) => (
                                    <li
                                        key={item._id}
                                        className={`flex items-center justify-between gap-2 px-4 py-2 transition-colors ${
                                            darkMode
                                                ? "hover:bg-[#322723]"
                                                : "hover:bg-[#faf2ee]"
                                        }`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => void saveAndNavigate(item.query)}
                                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                                        >
                                            <svg
                                                className={`h-3.5 w-3.5 shrink-0 ${mutedText}`}
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="1.9"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            >
                                                <circle cx="12" cy="12" r="9" />
                                                <polyline points="12 7 12 12 15.5 14" />
                                            </svg>
                                            <span className="truncate text-[13px]">
                                                {item.query}
                                            </span>
                                        </button>

                                        <button
                                            type="button"
                                            aria-label={`Remove ${item.query} from search history`}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                void handleDeleteHistoryItem(item._id);
                                            }}
                                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${mutedText} hover:bg-[#f2e2da] hover:text-[#8f2d14]`}
                                        >
                                            <svg
                                                className="h-3.5 w-3.5"
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                strokeWidth="2.1"
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                            >
                                                <line x1="18" y1="6" x2="6" y2="18" />
                                                <line x1="6" y1="6" x2="18" y2="18" />
                                            </svg>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>
            ) : null}
        </div>
    );
}
