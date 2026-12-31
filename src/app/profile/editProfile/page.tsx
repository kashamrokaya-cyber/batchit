'use client'

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "react-toastify";
import ProfileDropdown, { type UserProfile } from "../../dashboard/components/ProfileDropdown";

type ProfileResponse = {
    data?: UserProfile;
    message?: string;
};

type UploadResponse = {
    data?: { profileImage: string };
    message?: string;
};

const MAX_DESCRIPTION = 240;
const DEFAULT_DESCRIPTION =
    "Ceramicist and weekend printmaker in Oakwood. Experimenting with iron-rich stoneware glazes and hosting Sunday morning film walks.";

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

function EyeIcon({ visible }: { visible: boolean }) {
    if (visible) {
        return (
            <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
            >
                <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
                <line x1="1" y1="1" x2="23" y2="23" />
            </svg>
        );
    }

    return (
        <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
        </svg>
    );
}

const EditProfilePage = () => {
    const router = useRouter();
    const avatarInputRef = useRef<HTMLInputElement | null>(null);
    const coverInputRef = useRef<HTMLInputElement | null>(null);

    const [profileData, setProfileData] = useState<UserProfile | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
    const [isUploadingCover, setIsUploadingCover] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [darkMode, setDarkMode] = useState(false);

    const [coverPreview, setCoverPreview] = useState("/ceramics-studio.jpg");
    const [fullName, setFullName] = useState("");
    const [neighborhood, setNeighborhood] = useState("");
    const [description, setDescription] = useState("");

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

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

                setProfileData(result.data);
                setFullName(result.data.username || "");
                setNeighborhood(result.data.neighborhood || "");
                setDescription(result.data.description || "");
                if (result.data.backgroundImage) {
                    setCoverPreview(result.data.backgroundImage);
                }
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

        return () => {
            isMounted = false;
        };
    }, [router]);

    useEffect(() => {
        return () => {
            if (coverPreview.startsWith("blob:")) {
                URL.revokeObjectURL(coverPreview);
            }
        };
    }, [coverPreview]);

    const handleAvatarUpload = async (event: ChangeEvent<HTMLInputElement>) => {
        const image = event.target.files?.[0];
        if (!image) return;

        const mime = (image.type || "").toLowerCase();
        const name = (image.name || "").toLowerCase();
        if (mime.startsWith("video/") || /\.(mp4|m4v|mov|avi|mkv|webm|wmv|flv|3gp)$/i.test(name) || (mime && !mime.startsWith("image/"))) {
            toast.error("Only image files are allowed (videos such as MP4 are not allowed)");
            event.target.value = "";
            return;
        }

        setIsUploadingAvatar(true);

        try {
            const formData = new FormData();
            formData.append("image", image);

            const response = await fetch("/api/profile/image", {
                method: "POST",
                body: formData,
            });
            const result: UploadResponse = await response.json();

            if (!response.ok) {
                toast.error(result.message || "Could not upload image");
                return;
            }

            if (result.data) {
                setProfileData((current) =>
                    current
                        ? { ...current, profileImage: result.data?.profileImage }
                        : current
                );
            }
            toast.success("Profile photo updated");
        } catch {
            toast.error("Could not upload image. Please try again.");
        } finally {
            setIsUploadingAvatar(false);
            event.target.value = "";
        }
    };

    const handleCoverChange = async (event: ChangeEvent<HTMLInputElement>) => {
        const image = event.target.files?.[0];
        if (!image) return;

        const mime = (image.type || "").toLowerCase();
        const name = (image.name || "").toLowerCase();
        if (mime.startsWith("video/") || /\.(mp4|m4v|mov|avi|mkv|webm|wmv|flv|3gp)$/i.test(name) || (mime && !mime.startsWith("image/"))) {
            toast.error("Only image files are allowed (videos such as MP4 are not allowed)");
            event.target.value = "";
            return;
        }

        setIsUploadingCover(true);

        try {
            const formData = new FormData();
            formData.append("image", image);

            const response = await fetch("/api/profile/background", {
                method: "POST",
                body: formData,
            });
            const result: { data?: { backgroundImage: string }; message?: string } =
                await response.json();

            if (!response.ok) {
                toast.error(result.message || "Could not upload background image");
                return;
            }

            if (result.data?.backgroundImage) {
                setCoverPreview(result.data.backgroundImage);
                setProfileData((current) =>
                    current
                        ? { ...current, backgroundImage: result.data?.backgroundImage }
                        : current
                );
            }
            toast.success("Cover background updated");
        } catch {
            toast.error("Could not upload background image. Please try again.");
        } finally {
            setIsUploadingCover(false);
            event.target.value = "";
        }
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        const trimmedName = fullName.trim();
        if (trimmedName.length < 2) {
            toast.error("Full name must be at least 2 characters");
            return;
        }

        const wantsPasswordChange = Boolean(
            currentPassword || newPassword || confirmPassword
        );

        if (wantsPasswordChange) {
            if (!currentPassword || !newPassword || !confirmPassword) {
                toast.error("Fill in current, new, and confirm password fields");
                return;
            }
            if (newPassword.length < 8) {
                toast.error("New password must be at least 8 characters");
                return;
            }
            if (newPassword !== confirmPassword) {
                toast.error("New password and confirm password do not match");
                return;
            }
        }

        setIsSaving(true);

        try {
            const response = await fetch("/api/profile", {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    username: trimmedName,
                    neighborhood: neighborhood.trim(),
                    description: description.trim(),
                    ...(wantsPasswordChange
                        ? { currentPassword, newPassword, confirmPassword }
                        : {}),
                }),
            });

            const result: ProfileResponse = await response.json();

            if (!response.ok) {
                toast.error(result.message || "Could not save changes");
                return;
            }

            if (result.data) {
                setProfileData(result.data);
                setFullName(result.data.username || "");
                setNeighborhood(result.data.neighborhood || "");
                setDescription(result.data.description || "");
            }

            if (wantsPasswordChange) {
                setCurrentPassword("");
                setNewPassword("");
                setConfirmPassword("");
            }

            toast.success(result.message || "Profile updated successfully");
        } catch {
            toast.error("Could not save changes. Please try again.");
        } finally {
            setIsSaving(false);
        }
    };

    const avatarSrc = getSafeAvatarSrc(profileData?.profileImage);
    const handle = getHandle(profileData);

    const cardClass = darkMode
        ? "border-[#3a2f2b] bg-[#241c19] text-[#f4eae4]"
        : "border-[#efe2db] bg-white text-[#2b201c]";

    const inputClass = darkMode
        ? "border-[#3c302c] bg-[#2c221f] text-[#f4eae4] placeholder:text-[#9c877f] focus:border-[#8f2d14]"
        : "border-[#f0e0d8] bg-[#fcf2ec] text-[#2b201c] placeholder:text-[#9a847a] focus:border-[#c99b88]";

    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";

    return (
        <div
            className={`min-h-screen transition-colors duration-200 ${
                darkMode
                    ? "bg-[#1a1412] text-[#f4eae4]"
                    : "bg-[#fbf6f3] text-[#2b201c]"
            }`}
        >
            {/* Hidden file inputs */}
            <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                disabled={isUploadingAvatar}
                className="sr-only"
            />
            <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                onChange={handleCoverChange}
                className="sr-only"
            />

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

                    {/* Search (static) */}
                    <div className="hidden flex-1 justify-center px-6 md:flex">
                        <div className="relative w-full max-w-[460px]">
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
                                placeholder="Search posts, neighbors, or clubs..."
                                aria-label="Search posts, neighbors, or clubs"
                                className={`h-10 w-full rounded-full border pl-11 pr-4 text-sm outline-none transition-colors ${
                                    darkMode
                                        ? "border-[#3c302c] bg-[#2a211e] text-[#f4eae4] placeholder:text-[#9c877f] focus:border-[#8f2d14]"
                                        : "border-[#eedfd7] bg-[#f7efe9] text-[#2b201c] placeholder:text-[#8f7970] focus:border-[#d5b5a7]"
                                }`}
                            />
                        </div>
                    </div>

                    {/* Right actions */}
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            aria-label="Notifications"
                            className={`relative flex h-9 w-9 items-center justify-center rounded-full transition-colors cursor-pointer ${
                                darkMode
                                    ? "text-[#e5d5ce] hover:bg-[#2d2320]"
                                    : "text-[#3f302b] hover:bg-[#f7efe9]"
                            }`}
                        >
                            <svg
                                className="h-[19px] w-[19px]"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                            </svg>
                            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#b53d1e] ring-2 ring-white" />
                        </button>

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
                        aria-label="Edit profile navigation"
                        className={`rounded-2xl border p-3 shadow-[0_2px_12px_rgba(48,29,21,0.03)] ${cardClass}`}
                    >
                        <ul className="space-y-1">
                            <li>
                                <Link
                                    href="/dashboard"
                                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-medium transition-colors ${
                                        darkMode
                                            ? "text-[#dfd0c9] hover:bg-[#2f2521]"
                                            : "text-[#3f302b] hover:bg-[#faf2ee]"
                                    }`}
                                >
                                    <svg
                                        className="h-4 w-4 shrink-0 text-[#7a655d]"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.8"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    >
                                        <path d="M3 10.5L12 3l9 7.5" />
                                        <path d="M5 9.5V20h14V9.5" />
                                        <path d="M9.5 20v-6h5v6" />
                                    </svg>
                                    <span>Home feed</span>
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/profile"
                                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-medium transition-colors ${
                                        darkMode
                                            ? "text-[#dfd0c9] hover:bg-[#2f2521]"
                                            : "text-[#3f302b] hover:bg-[#faf2ee]"
                                    }`}
                                >
                                    <svg
                                        className="h-4 w-4 shrink-0 text-[#7a655d]"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.8"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    >
                                        <circle cx="12" cy="8" r="4" />
                                        <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
                                    </svg>
                                    <span>View profile</span>
                                </Link>
                            </li>
                            <li>
                                <span
                                    aria-current="page"
                                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-medium ${
                                        darkMode
                                            ? "bg-[#3d2922] text-[#f4a58d]"
                                            : "bg-[#fbebe5] text-[#8f2d14]"
                                    }`}
                                >
                                    <svg
                                        className="h-4 w-4 shrink-0 text-[#8f2d14]"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.8"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    >
                                        <path d="M12 20h9" />
                                        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                                    </svg>
                                    <span>Edit profile</span>
                                </span>
                            </li>
                        </ul>
                    </nav>

                    <Link
                        href="/profile"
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
                        <span>Back to profile</span>
                    </Link>
                </aside>

                {/* Form Area */}
                <form onSubmit={handleSubmit} className="min-w-0 space-y-6">
                    {/* Page Heading */}
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <h1 className="font-serif text-[30px] font-semibold leading-tight tracking-tight">
                                Edit profile
                            </h1>
                            <p className={`mt-1 text-[14px] ${mutedText}`}>
                                Update your profile photo, cover background, personal details,
                                and password.
                            </p>
                        </div>
                        <span className={`text-xs font-medium ${mutedText}`}>
                            {handle}
                        </span>
                    </div>

                    {/* Card 1: Cover Background & Profile Picture */}
                    <section
                        className={`overflow-hidden rounded-3xl border shadow-[0_2px_14px_rgba(48,29,21,0.03)] ${cardClass}`}
                    >
                        <div className="relative h-[175px] w-full overflow-hidden bg-[#d8c4b6] sm:h-[195px]">
                            <img
                                src={coverPreview}
                                alt="Profile cover background"
                                className="h-full w-full object-cover object-center"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#2a1a12]/25 via-transparent to-transparent" />

                            <button
                                type="button"
                                onClick={() => coverInputRef.current?.click()}
                                disabled={isUploadingCover}
                                className="absolute bottom-4 right-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-[#2b201c] shadow-sm transition-colors hover:bg-[#faf2ee] disabled:opacity-60 cursor-pointer"
                            >
                                <svg
                                    className="h-4 w-4 text-[#5b4740]"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                                    <circle cx="12" cy="13" r="4" />
                                </svg>
                                <span>
                                    {isUploadingCover ? "Uploading..." : "Change background"}
                                </span>
                            </button>
                        </div>

                        <div className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
                            <div className="flex items-center gap-4">
                                <img
                                    src={avatarSrc}
                                    onError={(e) => {
                                        e.currentTarget.onerror = null;
                                        e.currentTarget.src = "/Avatar.svg";
                                    }}
                                    alt={`${fullName || "User"} profile picture`}
                                    className="h-[72px] w-[72px] shrink-0 rounded-full object-cover ring-2 ring-[#f3e6df] bg-[#efe2db]"
                                />
                                <div>
                                    <h2 className="text-[16px] font-semibold leading-tight">
                                        Profile picture
                                    </h2>
                                    <p className={`mt-1 text-[13px] ${mutedText}`}>
                                        Any image format (no MP4/video). Recommended square portrait.
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => avatarInputRef.current?.click()}
                                disabled={isUploadingAvatar}
                                className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-full border px-4 py-2 text-[13px] font-semibold transition-colors disabled:opacity-60 cursor-pointer ${
                                    darkMode
                                        ? "border-[#4b3831] bg-[#2c221f] text-[#f4eae4] hover:bg-[#382b27]"
                                        : "border-[#e8d6cc] bg-white text-[#2b201c] hover:bg-[#faf2ee]"
                                }`}
                            >
                                <svg
                                    className="h-4 w-4 text-[#6d5952]"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.9"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                    <polyline points="17 8 12 3 7 8" />
                                    <line x1="12" y1="3" x2="12" y2="15" />
                                </svg>
                                <span>
                                    {isUploadingAvatar ? "Uploading..." : "Upload photo"}
                                </span>
                            </button>
                        </div>
                    </section>

                    {/* Card 2: About you */}
                    <section
                        className={`rounded-3xl border p-6 shadow-[0_2px_14px_rgba(48,29,21,0.03)] sm:p-7 ${cardClass}`}
                    >
                        <h2 className="font-serif text-[23px] font-semibold leading-tight tracking-tight">
                            About you
                        </h2>
                        <p className={`mt-1 text-[13px] ${mutedText}`}>
                            Your display name and bio appear on your profile and posts.
                        </p>

                        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
                            <div>
                                <label
                                    htmlFor="edit-full-name"
                                    className="mb-2 block text-[13px] font-semibold"
                                >
                                    Full name
                                </label>
                                <input
                                    id="edit-full-name"
                                    type="text"
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    placeholder="Your full name"
                                    className={`h-11 w-full rounded-xl border px-4 text-[14px] outline-none transition-colors ${inputClass}`}
                                />
                            </div>

                            <div>
                                <label
                                    htmlFor="edit-neighborhood"
                                    className="mb-2 block text-[13px] font-semibold"
                                >
                                    Neighborhood
                                </label>
                                <input
                                    id="edit-neighborhood"
                                    type="text"
                                    value={neighborhood}
                                    onChange={(e) => setNeighborhood(e.target.value)}
                                    placeholder="Your neighborhood"
                                    className={`h-11 w-full rounded-xl border px-4 text-[14px] outline-none transition-colors ${inputClass}`}
                                />
                            </div>
                        </div>

                        <div className="mt-5">
                            <div className="mb-2 flex items-center justify-between">
                                <label
                                    htmlFor="edit-description"
                                    className="text-[13px] font-semibold"
                                >
                                    Description
                                </label>
                                <span className={`text-xs font-medium ${mutedText}`}>
                                    {description.length} / {MAX_DESCRIPTION}
                                </span>
                            </div>
                            <textarea
                                id="edit-description"
                                rows={3}
                                maxLength={MAX_DESCRIPTION}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                placeholder="Write a short bio about yourself..."
                                className={`min-h-[96px] w-full resize-none rounded-xl border px-4 py-3 text-[14px] leading-relaxed outline-none transition-colors ${inputClass}`}
                            />
                        </div>
                    </section>

                    {/* Card 3: Change password */}
                    <section
                        className={`rounded-3xl border p-6 shadow-[0_2px_14px_rgba(48,29,21,0.03)] sm:p-7 ${cardClass}`}
                    >
                        <h2 className="font-serif text-[23px] font-semibold leading-tight tracking-tight">
                            Change password
                        </h2>
                        <p className={`mt-1 text-[13px] ${mutedText}`}>
                            Leave blank if you do not want to update your password.
                        </p>

                        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
                            <div>
                                <label
                                    htmlFor="edit-current-password"
                                    className="mb-2 block text-[13px] font-semibold"
                                >
                                    Current password
                                </label>
                                <div className="relative">
                                    <input
                                        id="edit-current-password"
                                        type={showCurrentPassword ? "text" : "password"}
                                        value={currentPassword}
                                        onChange={(e) => setCurrentPassword(e.target.value)}
                                        placeholder="Enter current"
                                        autoComplete="current-password"
                                        className={`h-11 w-full rounded-xl border pl-4 pr-10 text-[14px] outline-none transition-colors ${inputClass}`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setShowCurrentPassword((prev) => !prev)
                                        }
                                        aria-label={
                                            showCurrentPassword
                                                ? "Hide current password"
                                                : "Show current password"
                                        }
                                        className={`absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer ${mutedText} hover:text-[#8f2d14]`}
                                    >
                                        <EyeIcon visible={showCurrentPassword} />
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label
                                    htmlFor="edit-new-password"
                                    className="mb-2 block text-[13px] font-semibold"
                                >
                                    New password
                                </label>
                                <div className="relative">
                                    <input
                                        id="edit-new-password"
                                        type={showNewPassword ? "text" : "password"}
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        placeholder="At least 8 characters"
                                        autoComplete="new-password"
                                        className={`h-11 w-full rounded-xl border pl-4 pr-10 text-[14px] outline-none transition-colors ${inputClass}`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowNewPassword((prev) => !prev)}
                                        aria-label={
                                            showNewPassword
                                                ? "Hide new password"
                                                : "Show new password"
                                        }
                                        className={`absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer ${mutedText} hover:text-[#8f2d14]`}
                                    >
                                        <EyeIcon visible={showNewPassword} />
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label
                                    htmlFor="edit-confirm-password"
                                    className="mb-2 block text-[13px] font-semibold"
                                >
                                    Confirm password
                                </label>
                                <div className="relative">
                                    <input
                                        id="edit-confirm-password"
                                        type={showConfirmPassword ? "text" : "password"}
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        placeholder="Re-enter new"
                                        autoComplete="new-password"
                                        className={`h-11 w-full rounded-xl border pl-4 pr-10 text-[14px] outline-none transition-colors ${inputClass}`}
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setShowConfirmPassword((prev) => !prev)
                                        }
                                        aria-label={
                                            showConfirmPassword
                                                ? "Hide confirm password"
                                                : "Show confirm password"
                                        }
                                        className={`absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer ${mutedText} hover:text-[#8f2d14]`}
                                    >
                                        <EyeIcon visible={showConfirmPassword} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Footer Action Buttons */}
                    <div className="flex items-center justify-end gap-3 pt-1">
                        <Link
                            href="/profile"
                            className={`rounded-full border px-5 py-2.5 text-[13px] font-semibold transition-colors ${
                                darkMode
                                    ? "border-[#4b3831] bg-[#241c19] text-[#f4eae4] hover:bg-[#322723]"
                                    : "border-[#e8d6cc] bg-white text-[#2b201c] hover:bg-[#faf2ee]"
                            }`}
                        >
                            Cancel
                        </Link>
                        <button
                            type="submit"
                            disabled={isSaving}
                            className="inline-flex items-center gap-2 rounded-full bg-[#8f2d14] px-6 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#762410] disabled:opacity-60 cursor-pointer"
                        >
                            <svg
                                className="h-4 w-4"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.4"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <polyline points="20 6 9 17 4 12" />
                            </svg>
                            <span>{isSaving ? "Saving..." : "Save changes"}</span>
                        </button>
                    </div>
                </form>
            </main>
        </div>
    );
};

export default EditProfilePage;
