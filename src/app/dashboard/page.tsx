'use client'

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSocket } from "@/src/lib/socket";
import FriendsPanel, { type FriendsData } from "./components/FriendsPanel";
import MessagesIcon from "./components/MessagesIcon";
import NotificationBell from "./components/NotificationBell";
import PostCard, { type PostItem } from "./components/PostCard";
import ProfileDropdown, { type UserProfile } from "./components/ProfileDropdown";
import SearchBar from "./components/SearchBar";

type ProfileResponse = {
    data?: UserProfile;
    message?: string;
};

type PostsResponse = {
    data?: PostItem[];
    message?: string;
};

type FriendsResponse = {
    data?: FriendsData;
    message?: string;
};

type NavId = "home" | "weekend" | "clubs" | "saved";

const NAV_ITEMS: { id: NavId; label: string }[] = [
    { id: "home", label: "Home feed" },
    { id: "weekend", label: "Weekend plans" },
    { id: "clubs", label: "Topic clubs" },
    { id: "saved", label: "Saved" },
];

function getSafeAvatarSrc(profileImage?: string): string {
    if (!profileImage || profileImage === "/default-avatar.svg") {
        return "/Avatar.svg";
    }
    return profileImage;
}

function NavIcon({ id, active }: { id: NavId; active: boolean }) {
    const className = `h-4 w-4 shrink-0 ${active ? "text-[#8f2d14]" : "text-[#7a655d]"}`;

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

const DashboardPage = () => {
    const router = useRouter();
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [activeNav, setActiveNav] = useState<NavId>("home");
    const [posts, setPosts] = useState<PostItem[]>([]);
    const [isLoadingPosts, setIsLoadingPosts] = useState(true);
    const [friendsData, setFriendsData] = useState<FriendsData | null>(null);
    const [isLoadingFriends, setIsLoadingFriends] = useState(true);
    const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
    const [darkMode, setDarkMode] = useState(false);

    useEffect(() => {
        if (!profile?._id) return;

        const socket = getSocket();
        socket.emit("user:online", profile._id);

        const handleOnlineUsers = (ids: string[]) => {
            setOnlineUserIds(new Set(ids.map((id) => String(id))));
        };

        const handleConnect = () => {
            socket.emit("user:online", profile._id);
        };

        socket.on("users:online", handleOnlineUsers);
        socket.on("connect", handleConnect);

        return () => {
            socket.off("users:online", handleOnlineUsers);
            socket.off("connect", handleConnect);
        };
    }, [profile?._id]);

    const onlineFriends = useMemo(() => {
        const myId = profile?._id ? String(profile._id) : "";
        const list = friendsData?.friends ?? [];
        return list.filter(
            (entry) =>
                String(entry.user._id) !== myId &&
                onlineUserIds.has(String(entry.user._id))
        );
    }, [friendsData?.friends, onlineUserIds, profile?._id]);

    useEffect(() => {
        if (isLoadingPosts || posts.length === 0 || typeof window === "undefined") return;
        const params = new URLSearchParams(window.location.search);
        const targetPostId = params.get("postId");
        if (!targetPostId) return;

        const targetEl = document.getElementById(`post-${targetPostId}`);
        if (!targetEl) return;

        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        targetEl.classList.add("ring-2", "ring-[#8f2d14]", "ring-offset-2");
        const timer = setTimeout(() => {
            targetEl.classList.remove("ring-2", "ring-[#8f2d14]", "ring-offset-2");
        }, 2500);

        return () => clearTimeout(timer);
    }, [isLoadingPosts, posts]);

    const fetchFriends = useCallback(async () => {
        try {
            const response = await fetch("/api/friends");
            const result: FriendsResponse = await response.json();
            if (result.data) {
                setFriendsData(result.data);
            }
        } catch {
            // Leave previous state on error
        } finally {
            setIsLoadingFriends(false);
        }
    }, []);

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
                    setIsLoading(false);
                }
            }
        };

        void fetchProfile();

        const fetchPosts = async () => {
            try {
                const response = await fetch("/api/posts");
                const result: PostsResponse = await response.json();
                if (isMounted && Array.isArray(result.data)) {
                    setPosts(result.data);
                }
            } catch {
                // Keep empty state on error
            } finally {
                if (isMounted) {
                    setIsLoadingPosts(false);
                }
            }
        };

        void fetchPosts();
        void fetchFriends();

        return () => {
            isMounted = false;
        };
    }, [router, fetchFriends]);

    const avatarSrc = getSafeAvatarSrc(profile?.profileImage);

    const cardClass = darkMode
        ? "border-[#3a2f2b] bg-[#241c19] text-[#f4eae4]"
        : "border-[#efe2db] bg-white text-[#2b201c]";

    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";

    return (
        <div
            className={`min-h-screen transition-colors duration-200 ${
                darkMode
                    ? "bg-[#1a1412] text-[#f4eae4]"
                    : "bg-[#fbf6f3] text-[#2b201c]"
            }`}
        >
            {/* Top Navbar */}
            <header
                className={`sticky top-0 z-50 border-b ${
                    darkMode
                        ? "border-[#332925] bg-[#1f1815]"
                        : "border-[#f0e3dc] bg-white"
                }`}
            >
                <div className="mx-auto flex h-[68px] max-w-[1320px] items-center justify-between gap-4 px-5 sm:px-7">
                    {/* Brand */}
                    <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#8f2d14] text-white shadow-sm">
                            <svg
                                className="h-5 w-5"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                                aria-hidden="true"
                            >
                                <circle cx="12" cy="7.5" r="2.6" />
                                <circle cx="7.5" cy="14.5" r="2.6" />
                                <circle cx="16.5" cy="14.5" r="2.6" />
                            </svg>
                        </div>
                        <span className="font-serif text-[23px] font-semibold tracking-tight">
                            Batchit
                        </span>
                    </div>

                    {/* Search */}
                    <div className="hidden flex-1 justify-center px-6 md:flex">
                        <SearchBar darkMode={darkMode} currentUserId={profile?._id} />
                    </div>

                    {/* Right actions */}
                    <div className="flex items-center gap-3">
                        <MessagesIcon darkMode={darkMode} userId={profile?._id} />

                        <NotificationBell darkMode={darkMode} />

                        <ProfileDropdown
                            profile={profile}
                            isLoading={isLoading}
                            darkMode={darkMode}
                            onToggleDarkMode={() => setDarkMode((prev) => !prev)}
                        />
                    </div>
                </div>
            </header>

            {/* Main 3-column layout */}
            <main className="mx-auto grid max-w-[1320px] grid-cols-1 gap-7 px-5 py-8 sm:px-7 lg:grid-cols-[260px_minmax(0,1fr)_270px]">
                {/* Left Sidebar (static nav) */}
                <aside className="lg:sticky lg:top-[100px] lg:self-start">
                    <nav
                        aria-label="Dashboard navigation"
                        className={`rounded-2xl border p-3 shadow-[0_2px_12px_rgba(48,29,21,0.03)] ${cardClass}`}
                    >
                        <ul className="space-y-1">
                            {NAV_ITEMS.map((item) => {
                                const isActive = activeNav === item.id;
                                return (
                                    <li key={item.id}>
                                        <button
                                            type="button"
                                            onClick={() => setActiveNav(item.id)}
                                            className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[14px] font-medium transition-colors cursor-pointer ${
                                                isActive
                                                    ? darkMode
                                                        ? "bg-[#3d2922] text-[#f4a58d]"
                                                        : "bg-[#fbebe5] text-[#8f2d14]"
                                                    : darkMode
                                                      ? "text-[#dfd0c9] hover:bg-[#2f2521]"
                                                      : "text-[#3f302b] hover:bg-[#faf2ee]"
                                            }`}
                                        >
                                            <NavIcon id={item.id} active={isActive} />
                                            <span>{item.label}</span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </nav>
                </aside>

                {/* Center Feed Column */}
                <section className="min-w-0 space-y-5">
                    {/* Feed Heading */}
                    <div className="flex items-baseline justify-between px-0.5">
                        <h1 className="font-serif text-[28px] font-semibold leading-tight tracking-tight">
                            Neighborhood board
                        </h1>
                        <span
                            title={
                                onlineFriends.length > 0
                                    ? `Online friends: ${onlineFriends.map((f) => f.user.username).join(", ")}`
                                    : "No friends online right now"
                            }
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${mutedText}`}
                        >
                            <span
                                className={`h-2 w-2 rounded-full ${
                                    onlineFriends.length > 0 ? "bg-emerald-500" : "bg-[#b9aaa3]"
                                }`}
                            />
                            {onlineFriends.length} online
                        </span>
                    </div>

                    {/* Post trigger card (links to dedicated /posts/new page) */}
                    <div
                        className={`rounded-2xl border p-5 shadow-[0_2px_12px_rgba(48,29,21,0.03)] ${cardClass}`}
                    >
                        <div className="flex items-center gap-3.5">
                            <img
                                src={avatarSrc}
                                onError={(e) => {
                                    e.currentTarget.onerror = null;
                                    e.currentTarget.src = "/Avatar.svg";
                                }}
                                alt={`${profile?.username || "Your"} avatar`}
                                className="h-10 w-10 shrink-0 rounded-full object-cover bg-[#efe2db]"
                            />
                            <Link
                                href="/posts/new"
                                className={`flex h-11 w-full items-center rounded-xl border px-4 text-sm transition-colors ${
                                    darkMode
                                        ? "border-[#3c302c] bg-[#2c221f] text-[#9c877f] hover:border-[#8f2d14]"
                                        : "border-[#f0e2db] bg-[#fbf4f0] text-[#8f7970] hover:border-[#d5b5a7]"
                                }`}
                            >
                                Share what you&apos;re making or planning this weekend...
                            </Link>
                        </div>

                        <div className="mt-4 flex items-center justify-between gap-3">
                            <Link
                                href="/posts/new"
                                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-semibold transition-colors ${
                                    darkMode
                                        ? "border-[#4b3831] bg-[#332722] text-[#f4c6b6] hover:bg-[#3f2f29]"
                                        : "border-[#f1e1d8] bg-[#fbf0ea] text-[#8f2d14] hover:bg-[#f6e4db]"
                                }`}
                            >
                                <svg
                                    className="h-4 w-4"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <rect x="3" y="4" width="18" height="16" rx="2" />
                                    <circle cx="8.5" cy="9.5" r="1.5" />
                                    <path d="M21 15l-5-5L5 20" />
                                </svg>
                                <span>Add photo</span>
                            </Link>

                            <Link
                                href="/posts/new"
                                className="rounded-full bg-[#8f2d14] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#762410]"
                            >
                                Create post
                            </Link>
                        </div>
                    </div>

                    {/* Posts Feed */}
                    {isLoadingPosts ? (
                        <div
                            className={`rounded-2xl border p-6 text-center text-sm shadow-[0_2px_12px_rgba(48,29,21,0.03)] ${cardClass} ${mutedText}`}
                        >
                            Loading posts...
                        </div>
                    ) : posts.length === 0 ? (
                        <div
                            className={`rounded-2xl border p-8 text-center shadow-[0_2px_12px_rgba(48,29,21,0.03)] ${cardClass}`}
                        >
                            <p className="font-serif text-[20px] font-semibold">
                                No posts yet
                            </p>
                            <p className={`mt-1 text-sm ${mutedText}`}>
                                Be the first to share an update with the neighborhood.
                            </p>
                            <Link
                                href="/posts/new"
                                className="mt-4 inline-flex items-center rounded-full bg-[#8f2d14] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#762410]"
                            >
                                Create first post
                            </Link>
                        </div>
                    ) : (
                        posts.map((post) => (
                            <PostCard
                                key={post._id}
                                post={post}
                                darkMode={darkMode}
                                currentUserId={profile?._id}
                                onDeleted={(postId) =>
                                    setPosts((prev) => prev.filter((item) => item._id !== postId))
                                }
                                onVisibilityChange={(postId, nextVisibility) => {
                                    if (nextVisibility === "private") {
                                        setPosts((prev) => prev.filter((item) => item._id !== postId));
                                    }
                                }}
                            />
                        ))
                    )}
                </section>

                {/* Right Sidebar (real mutual friends & requests) */}
                <aside className="hidden lg:block lg:sticky lg:top-[100px] lg:self-start">
                    <FriendsPanel
                        data={friendsData}
                        isLoading={isLoadingFriends}
                        darkMode={darkMode}
                        mode="dashboard"
                        onRefresh={fetchFriends}
                    />
                </aside>
            </main>
        </div>
    );
};

export default DashboardPage;
