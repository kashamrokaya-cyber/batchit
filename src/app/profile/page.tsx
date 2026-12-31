'use client'

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { toast } from "react-toastify";
import FriendsPanel, { type FriendsData } from "../dashboard/components/FriendsPanel";
import NotificationBell from "../dashboard/components/NotificationBell";
import PostCard, { type PostItem } from "../dashboard/components/PostCard";
import ProfileDropdown, { type UserProfile } from "../dashboard/components/ProfileDropdown";
import SearchBar from "../dashboard/components/SearchBar";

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

type UploadResponse = {
    data?: { profileImage: string };
    message?: string;
};

type ProfileTab = "posts" | "saved" | "clubs";

const SIDEBAR_NAV = [
    { id: "home", label: "Home feed", href: "/dashboard" },
    { id: "weekend", label: "Weekend plans", href: "/dashboard" },
    { id: "clubs", label: "Topic clubs", href: "/dashboard" },
    { id: "saved", label: "Saved", href: "/dashboard" },
] as const;

const INTEREST_TAGS = ["Wheel throwing", "35mm film", "Printmaking"];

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

const ProfilePage = () => {
    const [profileData, setProfileData] = useState<UserProfile | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isUploading, setIsUploading] = useState(false);
    const [uploadMessage, setUploadMessage] = useState("");
    const [activeTab, setActiveTab] = useState<ProfileTab>("posts");
    const [posts, setPosts] = useState<PostItem[]>([]);
    const [isLoadingPosts, setIsLoadingPosts] = useState(true);
    const [friendsData, setFriendsData] = useState<FriendsData | null>(null);
    const [isLoadingFriends, setIsLoadingFriends] = useState(true);
    const [darkMode, setDarkMode] = useState(false);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const router = useRouter();

    const fetchFriends = useCallback(async () => {
        try {
            const response = await fetch("/api/friends");
            const result: FriendsResponse = await response.json();
            if (result.data) {
                setFriendsData(result.data);
            }
        } catch {
            // Keep previous state on error
        } finally {
            setIsLoadingFriends(false);
        }
    }, []);

    useEffect(() => {
        let isMounted = true;

        const fetchUserData = async () => {
            try {
                const response = await fetch("/api/profile");
                const result: ProfileResponse = await response.json();

                if (!isMounted) return;

                if (!result.data) {
                    router.replace("/login");
                    return;
                }

                setProfileData(result.data);

                if (result.data._id) {
                    try {
                        const postsResponse = await fetch(`/api/posts?author=${result.data._id}`);
                        const postsResult: PostsResponse = await postsResponse.json();
                        if (isMounted && Array.isArray(postsResult.data)) {
                            setPosts(postsResult.data);
                        }
                    } catch {
                        // Keep empty state on error
                    } finally {
                        if (isMounted) {
                            setIsLoadingPosts(false);
                        }
                    }
                } else {
                    setIsLoadingPosts(false);
                }
            } catch {
                if (isMounted) {
                    setIsLoadingPosts(false);
                    router.replace("/login");
                }
            } finally {
                if (isMounted) {
                    setIsLoading(false);
                }
            }
        };

        void fetchUserData();
        void fetchFriends();

        return () => {
            isMounted = false;
        };
    }, [router, fetchFriends]);

    const uploadProfileImage = async (event: ChangeEvent<HTMLInputElement>) => {
        const image = event.target.files?.[0];
        if (!image) return;

        const mime = (image.type || "").toLowerCase();
        const name = (image.name || "").toLowerCase();
        if (mime.startsWith("video/") || /\.(mp4|m4v|mov|avi|mkv|webm|wmv|flv|3gp)$/i.test(name) || (mime && !mime.startsWith("image/"))) {
            const message = "Only image files are allowed (videos such as MP4 are not allowed)";
            setUploadMessage(message);
            toast.error(message);
            event.target.value = "";
            return;
        }

        setIsUploading(true);
        setUploadMessage("");

        try {
            const formData = new FormData();
            formData.append("image", image);

            const response = await fetch("/api/profile/image", {
                method: "POST",
                body: formData,
            });
            const result: UploadResponse = await response.json();

            if (!response.ok) {
                const message = result.message || "Could not upload image";
                setUploadMessage(message);
                toast.error(message);
                return;
            }

            if (result.data) {
                setProfileData((current) =>
                    current
                        ? { ...current, profileImage: result.data?.profileImage }
                        : current
                );
            }
            setUploadMessage("Profile image updated");
            toast.success("Profile photo updated");
        } catch {
            const message = "Could not upload image. Please try again.";
            setUploadMessage(message);
            toast.error(message);
        } finally {
            setIsUploading(false);
            event.target.value = "";
        }
    };

    const handleShare = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            toast.success("Profile link copied");
        } catch {
            toast.info("Copy the URL from your browser address bar to share.");
        }
    };

    const avatarSrc = getSafeAvatarSrc(profileData?.profileImage);
    const displayName = profileData?.username || (isLoading ? "Loading..." : "Member");
    const handle = getHandle(profileData);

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
            {/* Hidden file input for profile photo upload */}
            <input
                ref={fileInputRef}
                className="sr-only"
                type="file"
                accept="image/*"
                onChange={uploadProfileImage}
                disabled={isUploading}
            />

            {/* Top Navbar */}
            <header
                className={`sticky top-0 z-50 border-b ${
                    darkMode
                        ? "border-[#332925] bg-[#1f1815]"
                        : "border-[#f0e3dc] bg-white"
                }`}
            >
                <div className="mx-auto flex h-17 max-w-330 items-center justify-between gap-4 px-5 sm:px-7">
                    {/* Brand */}
                    <Link href="/dashboard" className="flex items-center gap-3">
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
                    </Link>

                    {/* Search */}
                    <div className="hidden flex-1 justify-center px-6 md:flex">
                        <SearchBar darkMode={darkMode} currentUserId={profileData?._id} />
                    </div>

                    {/* Right actions */}
                    <div className="flex items-center gap-3">
                        <NotificationBell darkMode={darkMode} />

                        <ProfileDropdown
                            profile={profileData}
                            isLoading={isLoading}
                            darkMode={darkMode}
                            onToggleDarkMode={() => setDarkMode((prev) => !prev)}
                        />
                    </div>
                </div>
            </header>

            {/* Main Content */}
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
                        <svg
                            className="h-4 w-4 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        >
                            <line x1="19" y1="12" x2="5" y2="12" />
                            <polyline points="12 19 5 12 12 5" />
                        </svg>
                        <span>Back to board</span>
                    </Link>
                </aside>

                {/* Right Main Area: Hero Card + 2-col body */}
                <div className="min-w-0 space-y-6">
                    {/* Profile Hero Card */}
                    <section
                        className={`overflow-hidden rounded-3xl border shadow-[0_2px_16px_rgba(48,29,21,0.04)] ${cardClass}`}
                    >
                        {/* Cover Photo */}
                        <div className="relative h-[160px] w-full overflow-hidden bg-[#d8c4b6] sm:h-[185px]">
                            <img
                                src={profileData?.backgroundImage || "/ceramics-studio.jpg"}
                                onError={(e) => {
                                    e.currentTarget.onerror = null;
                                    e.currentTarget.src = "/ceramics-studio.jpg";
                                }}
                                alt="Studio cover"
                                className="h-full w-full object-cover object-center"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#2a1a12]/25 via-transparent to-transparent" />
                        </div>

                        {/* Avatar + Name + Actions */}
                        <div className="px-6 pb-6 sm:px-7">
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                                <div className="flex items-end gap-4">
                                    {/* Avatar with click-to-upload */}
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        disabled={isUploading}
                                        title="Change profile photo"
                                        className="group relative -mt-12 shrink-0 rounded-full ring-4 ring-white focus:outline-none focus:ring-[#8f2d14]/40 cursor-pointer"
                                    >
                                        <img
                                            src={avatarSrc}
                                            onError={(e) => {
                                                e.currentTarget.onerror = null;
                                                e.currentTarget.src = "/Avatar.svg";
                                            }}
                                            alt={`${displayName}'s profile`}
                                            className="h-[92px] w-[92px] rounded-full object-cover bg-[#efe2db]"
                                        />
                                        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                                            {isUploading ? "..." : "Change"}
                                        </span>
                                    </button>

                                    <div className="pb-1">
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <h1 className="font-serif text-[26px] font-semibold leading-tight tracking-tight">
                                                {displayName}
                                            </h1>
                                            <span
                                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                    darkMode
                                                        ? "bg-[#3d2922] text-[#f0a58d]"
                                                        : "bg-[#f8ebe6] text-[#8f2d14]"
                                                }`}
                                            >
                                                Online
                                            </span>
                                        </div>
                                        <p className={`mt-1 text-[13px] ${mutedText}`}>
                                            {handle}
                                            {profileData?.neighborhood
                                                ? ` • ${profileData.neighborhood}`
                                                : ""}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2.5 pb-1">
                                    <button
                                        type="button"
                                        onClick={handleShare}
                                        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
                                            darkMode
                                                ? "border-[#4b3831] bg-[#2c221f] text-[#f4eae4] hover:bg-[#382b27]"
                                                : "border-[#e8d6cc] bg-white text-[#3b2c26] hover:bg-[#faf2ee]"
                                        }`}
                                    >
                                        <svg
                                            className="h-3.5 w-3.5"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="1.9"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        >
                                            <circle cx="18" cy="5" r="2.5" />
                                            <circle cx="6" cy="12" r="2.5" />
                                            <circle cx="18" cy="19" r="2.5" />
                                            <line x1="8.2" y1="10.8" x2="15.8" y2="6.2" />
                                            <line x1="8.2" y1="13.2" x2="15.8" y2="17.8" />
                                        </svg>
                                        <span>Share</span>
                                    </button>

                                    <Link
                                        href="/profile/editProfile"
                                        className="inline-flex items-center gap-2 rounded-full bg-[#8f2d14] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#762410]"
                                    >
                                        <svg
                                            className="h-3.5 w-3.5"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="2"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        >
                                            <path d="M12 20h9" />
                                            <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                                        </svg>
                                        <span>Edit profile</span>
                                    </Link>
                                </div>
                            </div>

                            {uploadMessage && (
                                <p
                                    role="status"
                                    className={`mt-3 text-xs font-medium ${
                                        uploadMessage === "Profile image updated"
                                            ? "text-[#8f2d14]"
                                            : "text-[#b23f24]"
                                    }`}
                                >
                                    {uploadMessage}
                                </p>
                            )}

                            <div
                                className={`my-5 h-px ${
                                    darkMode ? "bg-[#3a2f2b]" : "bg-[#f1e5de]"
                                }`}
                            />

                            {/* Bio + Stats */}
                            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                                <p className={`max-w-[560px] text-[14px] leading-relaxed ${mutedText}`}>
                                    {profileData?.description ||
                                        "No bio added yet. Click Edit profile to share a short description about yourself."}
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
                                            {friendsData?.friends.length ?? 0}
                                        </p>
                                        <p className={`mt-1 text-[11px] font-medium ${mutedText}`}>
                                            Friends
                                        </p>
                                    </div>
                                    <div className="text-center">
                                        <p className="font-serif text-[21px] font-semibold leading-none">
                                            14
                                        </p>
                                        <p className={`mt-1 text-[11px] font-medium ${mutedText}`}>
                                            Saved
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Lower 2-column grid: Posts / Details + Friends */}
                    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_290px]">
                        {/* Posts Column */}
                        <section className="min-w-0 space-y-5">
                            {/* Filter Tabs */}
                            <div className="flex items-center gap-2">
                                {([
                                    { id: "posts", label: "Posts" },
                                    { id: "saved", label: "Saved" },
                                    { id: "clubs", label: "Clubs" },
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

                            {/* Posts List */}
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
                                        Share your first update with the neighborhood.
                                    </p>
                                    <Link
                                        href="/posts/new"
                                        className="mt-4 inline-flex items-center rounded-full bg-[#8f2d14] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#762410]"
                                    >
                                        Create post
                                    </Link>
                                </div>
                            ) : (
                                posts.map((post) => (
                                    <PostCard
                                        key={post._id}
                                        post={post}
                                        darkMode={darkMode}
                                        currentUserId={profileData?._id}
                                        onDeleted={(postId) =>
                                            setPosts((prev) => prev.filter((item) => item._id !== postId))
                                        }
                                        onVisibilityChange={(postId, nextVisibility) =>
                                            setPosts((prev) =>
                                                prev.map((item) =>
                                                    item._id === postId
                                                        ? { ...item, visibility: nextVisibility }
                                                        : item
                                                )
                                            )
                                        }
                                    />
                                ))
                            )}
                        </section>

                        {/* Details & Friends Sidebar */}
                        <aside className="space-y-5">
                            {/* Details Card */}
                            <div
                                className={`rounded-2xl border p-5 shadow-[0_2px_12px_rgba(48,29,21,0.03)] ${cardClass}`}
                            >
                                <h3 className="font-serif text-[20px] font-semibold leading-tight">
                                    Details
                                </h3>

                                <ul className={`mt-4 space-y-3 text-[13px] ${mutedText}`}>
                                    <li className="flex items-center gap-2.5">
                                        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z" />
                                            <circle cx="12" cy="10" r="3" />
                                        </svg>
                                        <span>
                                            {profileData?.neighborhood || "Add neighborhood"}
                                        </span>
                                    </li>
                                    <li className="flex items-center gap-2.5">
                                        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                            <rect x="3" y="4" width="18" height="17" rx="2" />
                                            <line x1="8" y1="2" x2="8" y2="6" />
                                            <line x1="16" y1="2" x2="16" y2="6" />
                                            <line x1="3" y1="9" x2="21" y2="9" />
                                        </svg>
                                        <span>Joined March 2024</span>
                                    </li>
                                    <li className="flex items-center gap-2.5">
                                        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                            <rect x="4" y="11" width="16" height="10" rx="2" />
                                            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                                        </svg>
                                        <span>Visible to Friends</span>
                                    </li>
                                </ul>

                                <div
                                    className={`my-4 h-px ${
                                        darkMode ? "bg-[#3a2f2b]" : "bg-[#f1e5de]"
                                    }`}
                                />

                                <div className="flex flex-wrap gap-2">
                                    {INTEREST_TAGS.map((tag) => (
                                        <span
                                            key={tag}
                                            className={`rounded-full px-3 py-1 text-[12px] font-medium ${
                                                darkMode
                                                    ? "bg-[#3d2922] text-[#f0a58d]"
                                                    : "bg-[#f8ebe6] text-[#8f2d14]"
                                            }`}
                                        >
                                            {tag}
                                        </span>
                                    ))}
                                </div>
                            </div>

                            {/* Friends Card (real mutual friends & requests) */}
                            <FriendsPanel
                                data={friendsData}
                                isLoading={isLoadingFriends}
                                darkMode={darkMode}
                                mode="profile"
                                onRefresh={fetchFriends}
                            />
                        </aside>
                    </div>
                </div>
            </main>
        </div>
    );
};

export default ProfilePage;
