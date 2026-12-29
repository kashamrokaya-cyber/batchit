'use client'

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

export type UserProfile = {
    _id?: string;
    username: string;
    email?: string;
    profileImage?: string;
    description?: string;
    backgroundImage?: string;
    neighborhood?: string;
};

type ProfileDropdownProps = {
    profile: UserProfile | null;
    isLoading: boolean;
    darkMode: boolean;
    onToggleDarkMode: () => void;
};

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

function getShortName(username?: string): string {
    if (!username) return "Profile";
    return username.trim().split(/\s+/)[0] || username;
}

export default function ProfileDropdown({
    profile,
    isLoading,
    darkMode,
    onToggleDarkMode,
}: ProfileDropdownProps) {
    const [open, setOpen] = useState(false);
    const [isSigningOut, setIsSigningOut] = useState(false);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const router = useRouter();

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

    const handleSignOut = async () => {
        if (isSigningOut) return;
        setIsSigningOut(true);

        try {
            const response = await fetch("/api/logout", {
                method: "POST",
            });

            if (!response.ok) {
                toast.error("Could not sign out. Please try again.");
                setIsSigningOut(false);
                return;
            }

            setOpen(false);
            toast.success("Signed out successfully");
            router.replace("/login");
            router.refresh();
        } catch {
            toast.error("Something went wrong while signing out.");
            setIsSigningOut(false);
        }
    };

    const avatarSrc = getSafeAvatarSrc(profile?.profileImage);
    const displayName = profile?.username || (isLoading ? "Loading..." : "Member");
    const shortName = isLoading ? "..." : getShortName(profile?.username);
    const handle = getHandle(profile);

    return (
        <div ref={containerRef} className="relative">
            {/* Trigger pill */}
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                aria-expanded={open}
                aria-haspopup="menu"
                aria-label="Open profile menu"
                title="Profile menu"
                className={`flex items-center gap-2.5 rounded-full border p-1 pr-3 transition-colors cursor-pointer ${
                    darkMode
                        ? "border-[#3c302c] bg-[#2a211e] text-[#f6ece6] hover:bg-[#332824]"
                        : "border-[#eedfd7] bg-[#fdf6f2] text-[#2c211d] hover:bg-[#f7ece6]"
                }`}
            >
                <img
                    src={avatarSrc}
                    onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = "/Avatar.svg";
                    }}
                    alt={`${displayName} avatar`}
                    className="h-8 w-8 rounded-full object-cover bg-[#efe2db]"
                />
                <span className="max-w-[110px] truncate text-sm font-medium">
                    {shortName}
                </span>
                <svg
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                        open ? "rotate-180" : ""
                    } ${darkMode ? "text-[#b8a299]" : "text-[#846f67]"}`}
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="M5 7.5L10 12.5L15 7.5" />
                </svg>
            </button>

            {/* Dropdown popup */}
            {open && (
                <div
                    role="menu"
                    aria-label="Profile menu"
                    className={`absolute right-0 top-full z-[100] mt-3 w-[290px] overflow-hidden rounded-3xl border p-2 shadow-[0_18px_45px_rgba(48,29,21,0.14)] ${
                        darkMode
                            ? "border-[#3c302c] bg-[#241c19] text-[#f3e8e2]"
                            : "border-[#f0e3dc] bg-white text-[#2c211d]"
                    }`}
                >
                    {/* Profile Header */}
                    <div className="flex items-center justify-between gap-3 px-3 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                            <img
                                src={avatarSrc}
                                onError={(e) => {
                                    e.currentTarget.onerror = null;
                                    e.currentTarget.src = "/Avatar.svg";
                                }}
                                alt={`${displayName} profile`}
                                className="h-11 w-11 shrink-0 rounded-full object-cover bg-[#efe2db]"
                            />
                            <div className="min-w-0">
                                <p className="truncate text-[15px] font-semibold leading-tight">
                                    {displayName}
                                </p>
                                <p
                                    className={`mt-0.5 truncate text-xs ${
                                        darkMode ? "text-[#b8a299]" : "text-[#8b756d]"
                                    }`}
                                >
                                    {handle}
                                </p>
                            </div>
                        </div>
                        <span
                            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                darkMode
                                    ? "bg-[#3d2922] text-[#f0a58d]"
                                    : "bg-[#f8ebe6] text-[#8f2d14]"
                            }`}
                        >
                            Online
                        </span>
                    </div>

                    <div
                        className={`mx-3 my-1 h-px ${
                            darkMode ? "bg-[#3a2e2a]" : "bg-[#f1e6e0]"
                        }`}
                    />

                    {/* Primary Menu Items */}
                    <div className="py-1">
                        <Link
                            href="/profile"
                            role="menuitem"
                            onClick={() => setOpen(false)}
                            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors ${
                                darkMode
                                    ? "hover:bg-[#322723]"
                                    : "hover:bg-[#faf2ee]"
                            }`}
                        >
                            <svg
                                className={`h-4 w-4 shrink-0 ${
                                    darkMode ? "text-[#c3ada4]" : "text-[#6d5952]"
                                }`}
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

                        <Link
                            href="/settings"
                            role="menuitem"
                            onClick={() => setOpen(false)}
                            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors ${
                                darkMode
                                    ? "hover:bg-[#322723]"
                                    : "hover:bg-[#faf2ee]"
                            }`}
                        >
                            <svg
                                className={`h-4 w-4 shrink-0 ${
                                    darkMode ? "text-[#c3ada4]" : "text-[#6d5952]"
                                }`}
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <circle cx="12" cy="12" r="3" />
                                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                            </svg>
                            <span>Account settings</span>
                        </Link>

                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => setOpen(false)}
                            className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                                darkMode
                                    ? "hover:bg-[#322723]"
                                    : "hover:bg-[#faf2ee]"
                            }`}
                        >
                            <span className="flex items-center gap-3">
                                <svg
                                    className={`h-4 w-4 shrink-0 ${
                                        darkMode ? "text-[#c3ada4]" : "text-[#6d5952]"
                                    }`}
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <rect x="4" y="11" width="16" height="10" rx="2" />
                                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                                </svg>
                                <span>Privacy &amp; safety</span>
                            </span>
                            <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                    darkMode
                                        ? "bg-[#3d2922] text-[#f0a58d]"
                                        : "bg-[#f8ebe6] text-[#8f2d14]"
                                }`}
                            >
                                Circle
                            </span>
                        </button>

                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => setOpen(false)}
                            className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                                darkMode
                                    ? "hover:bg-[#322723]"
                                    : "hover:bg-[#faf2ee]"
                            }`}
                        >
                            <span className="flex items-center gap-3">
                                <svg
                                    className={`h-4 w-4 shrink-0 ${
                                        darkMode ? "text-[#c3ada4]" : "text-[#6d5952]"
                                    }`}
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                                </svg>
                                <span>Saved posts</span>
                            </span>
                            <span
                                className={`text-xs font-medium ${
                                    darkMode ? "text-[#b8a299]" : "text-[#8b756d]"
                                }`}
                            >
                                14
                            </span>
                        </button>

                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => setOpen(false)}
                            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                                darkMode
                                    ? "hover:bg-[#322723]"
                                    : "hover:bg-[#faf2ee]"
                            }`}
                        >
                            <svg
                                className={`h-4 w-4 shrink-0 ${
                                    darkMode ? "text-[#c3ada4]" : "text-[#6d5952]"
                                }`}
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4" />
                            </svg>
                            <span>Activity &amp; alerts</span>
                        </button>
                    </div>

                    <div
                        className={`mx-3 my-1 h-px ${
                            darkMode ? "bg-[#3a2e2a]" : "bg-[#f1e6e0]"
                        }`}
                    />

                    {/* Preferences */}
                    <div className="py-1">
                        <button
                            type="button"
                            role="menuitem"
                            onClick={onToggleDarkMode}
                            className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                                darkMode
                                    ? "hover:bg-[#322723]"
                                    : "hover:bg-[#faf2ee]"
                            }`}
                        >
                            <span className="flex items-center gap-3">
                                <svg
                                    className={`h-4 w-4 shrink-0 ${
                                        darkMode ? "text-[#c3ada4]" : "text-[#6d5952]"
                                    }`}
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                                </svg>
                                <span>Dark appearance</span>
                            </span>
                            <span
                                className={`text-xs font-medium ${
                                    darkMode ? "text-[#f0a58d]" : "text-[#8b756d]"
                                }`}
                            >
                                {darkMode ? "On" : "Off"}
                            </span>
                        </button>

                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => setOpen(false)}
                            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors cursor-pointer ${
                                darkMode
                                    ? "hover:bg-[#322723]"
                                    : "hover:bg-[#faf2ee]"
                            }`}
                        >
                            <svg
                                className={`h-4 w-4 shrink-0 ${
                                    darkMode ? "text-[#c3ada4]" : "text-[#6d5952]"
                                }`}
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <circle cx="12" cy="12" r="9" />
                                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                                <line x1="12" y1="17" x2="12.01" y2="17" />
                            </svg>
                            <span>Help &amp; guidelines</span>
                        </button>
                    </div>

                    <div
                        className={`mx-3 my-1 h-px ${
                            darkMode ? "bg-[#3a2e2a]" : "bg-[#f1e6e0]"
                        }`}
                    />

                    {/* Sign out */}
                    <div className="pt-1">
                        <button
                            type="button"
                            role="menuitem"
                            onClick={handleSignOut}
                            disabled={isSigningOut}
                            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                                darkMode
                                    ? "text-[#f29172] hover:bg-[#3a2620]"
                                    : "text-[#b23f24] hover:bg-[#fdf0ec]"
                            }`}
                        >
                            <svg
                                className="h-4 w-4 shrink-0"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                                <polyline points="16 17 21 12 16 7" />
                                <line x1="21" y1="12" x2="9" y2="12" />
                            </svg>
                            <span>{isSigningOut ? "Signing out..." : "Sign out"}</span>
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
