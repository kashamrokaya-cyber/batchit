'use client'

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import PostCard, { type PostItem } from "../../dashboard/components/PostCard";
import ProfileDropdown, { type UserProfile } from "../../dashboard/components/ProfileDropdown";

type Relationship = "self" | "none" | "friends" | "incoming" | "outgoing";

type PublicUserResponse = {
    data?: {
        user: UserProfile;
        friendsCount: number;
        relationship: Relationship;
        friendshipId: string | null;
    };
    message?: string;
};

type ProfileResponse = {
    data?: UserProfile;
    message?: string;
};

type PostsResponse = {
    data?: PostItem[];
    message?: string;
};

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

function getHandle(profile: UserProfile | null): string {
    if (!profile) return "@member";
    if (profile.email) {
        const localPart = profile.email.split("@")[0]?.toLowerCase().replace(/\s+/g, ".");
        if (localPart) return `@${localPart}`;
    }
    return `@${profile.username.toLowerCase().replace(/\s+/g, ".")}`;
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

function UserProfileContent() {
    const params = useParams<{ id: string }>();
    const userId = params?.id;
    const router = useRouter();

    const [me, setMe] = useState<UserProfile | null>(null);
    const [targetUser, setTargetUser] = useState<UserProfile | null>(null);
    const [friendsCount, setFriendsCount] = useState(0);
    const [relationship, setRelationship] = useState<Relationship>("none");
    const [friendshipId, setFriendshipId] = useState<string | null>(null);
    const [posts, setPosts] = useState<PostItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isBusy, setIsBusy] = useState(false);
    const [notFound, setNotFound] = useState(false);
    const [darkMode, setDarkMode] = useState(false);

    const fetchTargetProfile = useCallback(async () => {
        if (!userId) return;
        const response = await fetch(`/api/users/${userId}`);
        const result: PublicUserResponse = await response.json();

        if (!response.ok || !result.data) {
            setNotFound(true);
            return;
        }

        if (result.data.relationship === "self") {
            router.replace("/profile");
            return;
        }

        setTargetUser(result.data.user);
        setFriendsCount(result.data.friendsCount);
        setRelationship(result.data.relationship);
        setFriendshipId(result.data.friendshipId);
    }, [userId, router]);

    useEffect(() => {
        let isMounted = true;

        const loadAll = async () => {
            if (!userId) return;

            try {
                const [meRes, postsRes] = await Promise.all([
                    fetch("/api/profile"),
                    fetch(`/api/posts?author=${userId}`),
                ]);

                const meResult: ProfileResponse = await meRes.json();
                const postsResult: PostsResponse = await postsRes.json();

                if (!isMounted) return;

                if (meResult.data) {
                    setMe(meResult.data);
                    if (meResult.data._id === userId) {
                        router.replace("/profile");
                        return;
                    }
                }

                if (Array.isArray(postsResult.data)) {
                    setPosts(postsResult.data);
                }

                await fetchTargetProfile();
            } catch {
                if (isMounted) {
                    setNotFound(true);
                }
            } finally {
                if (isMounted) {
                    setIsLoading(false);
                }
            }
        };

        void loadAll();

        return () => {
            isMounted = false;
        };
    }, [userId, router, fetchTargetProfile]);

    const handleSendRequest = async () => {
        if (!userId || isBusy) return;
        setIsBusy(true);
        try {
            const response = await fetch("/api/friends/request", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ recipientId: userId }),
            });
            const result = await response.json();
            if (!response.ok) {
                toast.error(result.message || "Could not send friend request");
                return;
            }
            toast.success("Friend request sent");
            await fetchTargetProfile();
        } catch {
            toast.error("Could not send friend request");
        } finally {
            setIsBusy(false);
        }
    };

    const handleAcceptRequest = async () => {
        if (!friendshipId || isBusy) return;
        setIsBusy(true);
        try {
            const response = await fetch(`/api/friends/${friendshipId}`, {
                method: "PATCH",
            });
            const result = await response.json();
            if (!response.ok) {
                toast.error(result.message || "Could not accept request");
                return;
            }
            toast.success("Friend request accepted!");
            await fetchTargetProfile();
        } catch {
            toast.error("Could not accept request");
        } finally {
            setIsBusy(false);
        }
    };

    const handleRemoveConnection = async () => {
        if (!friendshipId || isBusy) return;
        setIsBusy(true);
        try {
            const response = await fetch(`/api/friends/${friendshipId}`, {
                method: "DELETE",
            });
            const result = await response.json();
            if (!response.ok) {
                toast.error(result.message || "Could not update connection");
                return;
            }
            toast.success(result.message || "Updated");
            await fetchTargetProfile();
        } catch {
            toast.error("Something went wrong");
        } finally {
            setIsBusy(false);
        }
    };

    const cardClass = darkMode
        ? "border-[#3a2f2b] bg-[#241c19] text-[#f4eae4]"
        : "border-[#efe2db] bg-white text-[#2b201c]";
    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";
    const avatarSrc = getSafeAvatarSrc(targetUser?.profileImage);
    const displayName = targetUser?.username || (isLoading ? "Loading..." : "Member");
    const handle = getHandle(targetUser);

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
                    <Link href="/dashboard" className="flex items-center gap-3">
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

                    <ProfileDropdown
                        profile={me}
                        isLoading={isLoading}
                        darkMode={darkMode}
                        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
                    />
                </div>
            </header>

            <main className="mx-auto grid max-w-[1320px] grid-cols-1 gap-7 px-5 py-8 sm:px-7 lg:grid-cols-[240px_minmax(0,1fr)]">
                {/* Left Sidebar */}
                <aside className="space-y-4 lg:sticky lg:top-[100px] lg:self-start">
                    <nav
                        aria-label="Profile sidebar navigation"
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
                        <span>Back to board</span>
                    </Link>
                </aside>

                {/* Main Profile Area (read-only view for other users) */}
                <div className="min-w-0 space-y-6">
                    {notFound ? (
                        <div className={`rounded-3xl border p-10 text-center ${cardClass}`}>
                            <h1 className="font-serif text-[26px] font-semibold">
                                User not found
                            </h1>
                            <p className={`mt-2 text-sm ${mutedText}`}>
                                This profile may not exist or is unavailable.
                            </p>
                            <Link
                                href="/dashboard"
                                className="mt-5 inline-flex rounded-full bg-[#8f2d14] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#762410]"
                            >
                                Return to feed
                            </Link>
                        </div>
                    ) : (
                        <>
                            {/* Hero Card */}
                            <section
                                className={`overflow-hidden rounded-3xl border shadow-[0_2px_16px_rgba(48,29,21,0.04)] ${cardClass}`}
                            >
                                <div className="relative h-[160px] w-full overflow-hidden bg-[#d8c4b6] sm:h-[185px]">
                                    <img
                                        src={targetUser?.backgroundImage || "/ceramics-studio.jpg"}
                                        onError={(e) => {
                                            e.currentTarget.onerror = null;
                                            e.currentTarget.src = "/ceramics-studio.jpg";
                                        }}
                                        alt={`${displayName}'s cover`}
                                        className="h-full w-full object-cover object-center"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-[#2a1a12]/25 via-transparent to-transparent" />
                                </div>

                                <div className="px-6 pb-6 sm:px-7">
                                    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                                        <div className="flex items-end gap-4">
                                            <div className="relative -mt-12 shrink-0 rounded-full ring-4 ring-white">
                                                <img
                                                    src={avatarSrc}
                                                    onError={(e) => {
                                                        e.currentTarget.onerror = null;
                                                        e.currentTarget.src = "/Avatar.svg";
                                                    }}
                                                    alt={`${displayName}'s profile`}
                                                    className="h-[92px] w-[92px] rounded-full object-cover bg-[#efe2db]"
                                                />
                                            </div>

                                            <div className="pb-1">
                                                <h1 className="font-serif text-[26px] font-semibold leading-tight tracking-tight">
                                                    {displayName}
                                                </h1>
                                                <p className={`mt-1 text-[13px] ${mutedText}`}>
                                                    {handle}
                                                    {targetUser?.neighborhood
                                                        ? ` • ${targetUser.neighborhood}`
                                                        : ""}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Friend actions instead of Edit Profile */}
                                        <div className="flex items-center gap-2.5 pb-1">
                                            {relationship === "none" ? (
                                                <button
                                                    type="button"
                                                    disabled={isBusy || !me}
                                                    onClick={handleSendRequest}
                                                    className="inline-flex items-center gap-2 rounded-full bg-[#8f2d14] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#762410] disabled:opacity-50 cursor-pointer"
                                                >
                                                    Add friend
                                                </button>
                                            ) : relationship === "outgoing" ? (
                                                <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={handleRemoveConnection}
                                                    className={`rounded-full border px-5 py-2 text-[13px] font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                                                        darkMode
                                                            ? "border-[#4b3831] bg-[#2c221f] text-[#f4eae4] hover:bg-[#382b27]"
                                                            : "border-[#e8d6cc] bg-white text-[#3b2c26] hover:bg-[#faf2ee]"
                                                    }`}
                                                >
                                                    Cancel request
                                                </button>
                                            ) : relationship === "incoming" ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={handleAcceptRequest}
                                                        className="rounded-full bg-[#8f2d14] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#762410] disabled:opacity-50 cursor-pointer"
                                                    >
                                                        Accept
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={handleRemoveConnection}
                                                        className={`rounded-full border px-4 py-2 text-[13px] font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                                                            darkMode
                                                                ? "border-[#4b3831] bg-[#2c221f] text-[#f4eae4] hover:bg-[#382b27]"
                                                                : "border-[#e8d6cc] bg-white text-[#3b2c26] hover:bg-[#faf2ee]"
                                                        }`}
                                                    >
                                                        Decline
                                                    </button>
                                                </>
                                            ) : relationship === "friends" ? (
                                                <button
                                                    type="button"
                                                    disabled={isBusy}
                                                    onClick={handleRemoveConnection}
                                                    className={`rounded-full border px-5 py-2 text-[13px] font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                                                        darkMode
                                                            ? "border-[#4b3831] bg-[#2c221f] text-[#f4eae4] hover:text-[#f0a58d]"
                                                            : "border-[#e8d6cc] bg-white text-[#3b2c26] hover:bg-[#fdf0ec] hover:text-[#b53d1e]"
                                                    }`}
                                                >
                                                    Friends • Unfriend
                                                </button>
                                            ) : null}
                                        </div>
                                    </div>

                                    <div
                                        className={`my-5 h-px ${
                                            darkMode ? "bg-[#3a2f2b]" : "bg-[#f1e5de]"
                                        }`}
                                    />

                                    {/* Bio + Stats */}
                                    <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                                        <p className={`max-w-[560px] text-[14px] leading-relaxed ${mutedText}`}>
                                            {targetUser?.description || "No bio added yet."}
                                        </p>

                                        <div className="flex shrink-0 items-center gap-7">
                                            <div className="text-center">
                                                <p className="font-serif text-[21px] font-semibold leading-none">
                                                    {posts.length}
                                                </p>
                                                <p className={`mt-1 text-[11px] font-medium ${mutedText}`}>
                                                    Posts
                                                </p>
                                            </div>
                                            <div className="text-center">
                                                <p className="font-serif text-[21px] font-semibold leading-none">
                                                    {friendsCount}
                                                </p>
                                                <p className={`mt-1 text-[11px] font-medium ${mutedText}`}>
                                                    Friends
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </section>

                            {/* Posts List (read-only for other users: no edit/delete/visibility controls) */}
                            <section className="space-y-5">
                                <h2 className="font-serif text-[22px] font-semibold">
                                    Public posts
                                </h2>

                                {isLoading ? (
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
                                            No public posts yet
                                        </p>
                                        <p className={`mt-1 text-sm ${mutedText}`}>
                                            {displayName} hasn&apos;t shared any public posts.
                                        </p>
                                    </div>
                                ) : (
                                    posts.map((post) => (
                                        <PostCard
                                            key={post._id}
                                            post={post}
                                            darkMode={darkMode}
                                            currentUserId={me?._id}
                                        />
                                    ))
                                )}
                            </section>
                        </>
                    )}
                </div>
            </main>
        </div>
    );
}

export default function UserProfilePage() {
    return (
        <Suspense
            fallback={
                <div className="flex min-h-screen items-center justify-center bg-[#fbf6f3] text-sm text-[#7b665e]">
                    Loading profile...
                </div>
            }
        >
            <UserProfileContent />
        </Suspense>
    );
}
