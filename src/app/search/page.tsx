'use client'

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import NotificationBell from "../dashboard/components/NotificationBell";
import PostCard, { type PostItem } from "../dashboard/components/PostCard";
import ProfileDropdown, { type UserProfile } from "../dashboard/components/ProfileDropdown";
import SearchBar, { type SearchUserItem } from "../dashboard/components/SearchBar";

type ProfileResponse = {
    data?: UserProfile;
};

type SearchResponse = {
    data?: {
        users: SearchUserItem[];
        posts: PostItem[];
    };
};

type SearchTab = "all" | "people" | "posts";

const SIDEBAR_NAV = [
    { id: "home", label: "Home feed", href: "/dashboard" },
    { id: "weekend", label: "Weekend plans", href: "/dashboard" },
    { id: "clubs", label: "Topic clubs", href: "/dashboard" },
    { id: "saved", label: "Saved", href: "/dashboard" },
] as const;

function getSafeAvatarSrc(profileImage?: string): string {
    if (!profileImage || profileImage === "/default-avatar.svg") {
        return "/Avatar.svg";
    }
    return profileImage;
}

function SidebarIcon({ id }: { id: (typeof SIDEBAR_NAV)[number]["id"] }) {
    const className = "h-4 w-4 shrink-0 text-[#7a655d]";

    if (id === "home") {
        return (
            <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 10.5L12 3l9 7.5" />
                <path d="M5 9.5V20h14V9.5" />
                <path d="M9.5 20v-6h5v6" />
            </svg>
        );
    }

    if (id === "weekend") {
        return (
            <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="17" rx="2" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="3" y1="9" x2="21" y2="9" />
            </svg>
        );
    }

    if (id === "clubs") {
        return (
            <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="8" r="3" />
                <path d="M3 19c0-3 2.7-5 6-5s6 2 6 5" />
                <path d="M16 5.5a3 3 0 0 1 0 5.5" />
                <path d="M18 14c2.1.5 3.5 2.2 3.5 5" />
            </svg>
        );
    }

    return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
        </svg>
    );
}

function SearchResultsContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const q = (searchParams.get("q") ?? "").trim();

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [isLoadingProfile, setIsLoadingProfile] = useState(true);
    const [users, setUsers] = useState<SearchUserItem[]>([]);
    const [posts, setPosts] = useState<PostItem[]>([]);
    const [isLoadingResults, setIsLoadingResults] = useState(false);
    const [activeTab, setActiveTab] = useState<SearchTab>("all");
    const [darkMode, setDarkMode] = useState(false);

    useEffect(() => {
        let isMounted = true;

        const fetchProfile = async () => {
            try {
                const response = await fetch("/api/profile");
                const result: ProfileResponse = await response.json();
                if (!isMounted) return;
                if (!result.data) {
                    router.replace("/login");
                    return;
                }
                setProfile(result.data);
            } catch {
                if (isMounted) {
                    router.replace("/login");
                }
            } finally {
                if (isMounted) {
                    setIsLoadingProfile(false);
                }
            }
        };

        void fetchProfile();

        return () => {
            isMounted = false;
        };
    }, [router]);

    useEffect(() => {
        let isMounted = true;

        if (!q) {
            setUsers([]);
            setPosts([]);
            return;
        }

        const runSearch = async () => {
            setIsLoadingResults(true);
            try {
                const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
                const result: SearchResponse = await response.json();
                if (isMounted && result.data) {
                    setUsers(result.data.users);
                    setPosts(result.data.posts);
                }
            } catch {
                if (isMounted) {
                    setUsers([]);
                    setPosts([]);
                }
            } finally {
                if (isMounted) {
                    setIsLoadingResults(false);
                }
            }
        };

        void runSearch();

        return () => {
            isMounted = false;
        };
    }, [q]);

    const cardClass = darkMode
        ? "border-[#3a2f2b] bg-[#241c19] text-[#f4eae4]"
        : "border-[#efe2db] bg-white text-[#2b201c]";
    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";

    const totalMatches = users.length + posts.length;
    const showPeople = activeTab === "all" || activeTab === "people";
    const showPosts = activeTab === "all" || activeTab === "posts";

    return (
        <div
            className={`min-h-screen transition-colors duration-200 ${
                darkMode
                    ? "bg-[#1a1412] text-[#f4eae4]"
                    : "bg-[#fbf6f3] text-[#2b201c]"
            }`}
        >
            {/* Header */}
            <header
                className={`sticky top-0 z-50 border-b ${
                    darkMode
                        ? "border-[#332925] bg-[#1f1815]"
                        : "border-[#f0e3dc] bg-white"
                }`}
            >
                <div className="mx-auto flex h-[68px] max-w-[1320px] items-center justify-between gap-4 px-5 sm:px-7">
                    <Link href="/dashboard" className="flex items-center gap-3 shrink-0">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#8f2d14] text-white shadow-sm">
                            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                <circle cx="12" cy="7.5" r="2.6" />
                                <circle cx="7.5" cy="14.5" r="2.6" />
                                <circle cx="16.5" cy="14.5" r="2.6" />
                            </svg>
                        </div>
                        <span className="font-serif text-[23px] font-semibold tracking-tight">
                            Batchit
                        </span>
                    </Link>

                    <div className="flex flex-1 justify-center px-2 sm:px-6">
                        <SearchBar
                            darkMode={darkMode}
                            initialQuery={q}
                            currentUserId={profile?._id}
                        />
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                        <NotificationBell darkMode={darkMode} />
                        <ProfileDropdown
                            profile={profile}
                            isLoading={isLoadingProfile}
                            darkMode={darkMode}
                            onToggleDarkMode={() => setDarkMode((prev) => !prev)}
                        />
                    </div>
                </div>
            </header>

            {/* Main 2-column layout (full wide results area like Saved UI) */}
            <main className="mx-auto grid max-w-[1320px] grid-cols-1 gap-7 px-5 py-8 sm:px-7 lg:grid-cols-[240px_minmax(0,1fr)]">
                {/* Left Sidebar */}
                <aside className="space-y-4 lg:sticky lg:top-[100px] lg:self-start">
                    <nav
                        aria-label="Search navigation"
                        className={`rounded-2xl border p-3 shadow-[0_2px_12px_rgba(48,29,21,0.03)] ${cardClass}`}
                    >
                        <ul className="space-y-1">
                            {SIDEBAR_NAV.map((item) => (
                                <li key={item.id}>
                                    <Link
                                        href={item.href}
                                        className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-medium transition-colors ${
                                            darkMode
                                                ? "text-[#dfd0c9] hover:bg-[#2f2521]"
                                                : "text-[#3f302b] hover:bg-[#faf2ee]"
                                        }`}
                                    >
                                        <SidebarIcon id={item.id} />
                                        <span>{item.label}</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </nav>

                    <Link
                        href="/dashboard"
                        className={`flex w-full items-center gap-2.5 rounded-2xl border px-4 py-3 text-[14px] font-semibold transition-colors ${
                            darkMode
                                ? "border-[#4b3831] bg-[#2d211d] text-[#f0a58d] hover:bg-[#382924]"
                                : "border-[#f1e1d8] bg-[#fdf2ec] text-[#8f2d14] hover:bg-[#f8e6dd]"
                        }`}
                    >
                        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="19" y1="12" x2="5" y2="12" />
                            <polyline points="12 19 5 12 12 5" />
                        </svg>
                        <span>Back to feed</span>
                    </Link>
                </aside>

                {/* Full Results Content */}
                <section className="min-w-0 space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <h1 className="font-serif text-[30px] font-semibold leading-tight tracking-tight">
                                {q ? `Search results for “${q}”` : "Search Batchit"}
                            </h1>
                            {q ? (
                                <p className={`mt-1 text-sm ${mutedText}`}>
                                    {users.length} {users.length === 1 ? "user" : "users"} • {posts.length}{" "}
                                    {posts.length === 1 ? "post" : "posts"} found
                                </p>
                            ) : (
                                <p className={`mt-1 text-sm ${mutedText}`}>
                                    Type a user&apos;s name, email, or post title in the search bar above.
                                </p>
                            )}
                        </div>

                        {q ? (
                            <span
                                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                                    darkMode
                                        ? "bg-[#3d2922] text-[#f0a58d]"
                                        : "bg-[#f8ebe6] text-[#8f2d14]"
                                }`}
                            >
                                {totalMatches} {totalMatches === 1 ? "match" : "matches"}
                            </span>
                        ) : null}
                    </div>

                    {/* Filter Tabs */}
                    <div className="flex items-center gap-2">
                        {([
                            { id: "all", label: "All" },
                            { id: "people", label: "People" },
                            { id: "posts", label: "Posts" },
                        ] as const).map((tab) => {
                            const active = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`rounded-full px-5 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
                                        active
                                            ? "bg-[#8f2d14] text-white"
                                            : darkMode
                                              ? "border border-[#3c302c] bg-[#241c19] text-[#d8c7bf] hover:bg-[#2f2521]"
                                              : "border border-[#ede0d8] bg-white text-[#4f3d37] hover:bg-[#faf2ee]"
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    {isLoadingResults ? (
                        <div className={`rounded-2xl border p-8 text-center text-sm ${cardClass} ${mutedText}`}>
                            Searching...
                        </div>
                    ) : !q ? null : totalMatches === 0 ? (
                        <div className={`rounded-2xl border p-10 text-center ${cardClass}`}>
                            <p className="font-serif text-[22px] font-semibold">
                                No matches found
                            </p>
                            <p className={`mt-1 text-sm ${mutedText}`}>
                                Try searching another name, email, or post title.
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* People Section */}
                            {showPeople && users.length > 0 ? (
                                <div className="space-y-3">
                                    <div className="flex items-baseline justify-between">
                                        <h2 className="font-serif text-[22px] font-semibold">
                                            People
                                        </h2>
                                        <span className={`text-xs ${mutedText}`}>
                                            {users.length} {users.length === 1 ? "profile" : "profiles"}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                        {users.map((user) => {
                                            const href =
                                                user._id === profile?._id
                                                    ? "/profile"
                                                    : `/users/${user._id}`;

                                            return (
                                                <div
                                                    key={user._id}
                                                    className={`flex items-center justify-between gap-4 rounded-2xl border p-4 shadow-[0_2px_12px_rgba(48,29,21,0.03)] ${cardClass}`}
                                                >
                                                    <div className="flex min-w-0 items-center gap-3">
                                                        <img
                                                            src={getSafeAvatarSrc(user.profileImage)}
                                                            onError={(e) => {
                                                                e.currentTarget.onerror = null;
                                                                e.currentTarget.src = "/Avatar.svg";
                                                            }}
                                                            alt={`${user.username} avatar`}
                                                            className="h-12 w-12 shrink-0 rounded-full object-cover bg-[#efe2db]"
                                                        />
                                                        <div className="min-w-0">
                                                            <p className="truncate text-[15px] font-semibold leading-tight">
                                                                {user.username}
                                                            </p>
                                                            <p className={`truncate text-xs ${mutedText}`}>
                                                                {user.handle}
                                                            </p>
                                                            {user.description || user.neighborhood ? (
                                                                <p className={`mt-0.5 truncate text-xs ${mutedText}`}>
                                                                    {user.description || user.neighborhood}
                                                                </p>
                                                            ) : null}
                                                        </div>
                                                    </div>

                                                    <Link
                                                        href={href}
                                                        className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                                                            darkMode
                                                                ? "bg-[#3d2922] text-[#f0a58d] hover:bg-[#4a3229]"
                                                                : "bg-[#f8ebe6] text-[#8f2d14] hover:bg-[#f2dcd3]"
                                                        }`}
                                                    >
                                                        View profile
                                                    </Link>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : null}

                            {/* Posts Section */}
                            {showPosts && posts.length > 0 ? (
                                <div className="space-y-4">
                                    <div className="flex items-baseline justify-between">
                                        <h2 className="font-serif text-[22px] font-semibold">
                                            Related posts &amp; titles
                                        </h2>
                                        <span className={`text-xs ${mutedText}`}>
                                            {posts.length} {posts.length === 1 ? "post" : "posts"}
                                        </span>
                                    </div>

                                    <div className="space-y-5">
                                        {posts.map((post) => (
                                            <PostCard
                                                key={post._id}
                                                post={post}
                                                darkMode={darkMode}
                                                currentUserId={profile?._id}
                                                onDeleted={(postId) =>
                                                    setPosts((prev) =>
                                                        prev.filter((item) => item._id !== postId)
                                                    )
                                                }
                                                onVisibilityChange={(postId, nextVisibility) => {
                                                    if (nextVisibility === "private") {
                                                        setPosts((prev) =>
                                                            prev.filter((item) => item._id !== postId)
                                                        );
                                                    }
                                                }}
                                            />
                                        ))}
                                    </div>
                                </div>
                            ) : null}
                        </>
                    )}
                </section>
            </main>
        </div>
    );
}

export default function SearchPage() {
    return (
        <Suspense
            fallback={
                <div className="flex min-h-screen items-center justify-center bg-[#fbf6f3] text-sm text-[#7b665e]">
                    Loading search...
                </div>
            }
        >
            <SearchResultsContent />
        </Suspense>
    );
}
