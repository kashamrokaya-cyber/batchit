'use client'

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "react-toastify";
import NotificationBell from "../dashboard/components/NotificationBell";
import ProfileDropdown, { type UserProfile } from "../dashboard/components/ProfileDropdown";
import SearchBar from "../dashboard/components/SearchBar";

type ProfileResponse = {
    data?: UserProfile;
    message?: string;
};

type AccountActionMode = "temporary" | "permanent";

const SIDEBAR_NAV = [
    { id: "home", label: "Home feed", href: "/dashboard" },
    { id: "weekend", label: "Weekend plans", href: "/dashboard" },
    { id: "clubs", label: "Topic clubs", href: "/dashboard" },
    { id: "saved", label: "Saved", href: "/dashboard" },
] as const;

const ACTIVE_CIRCLE = [
    {
        name: "Mara Lin",
        status: "Kiln studio",
        initials: "ML",
        avatarBg: "bg-[#d9b8a3] text-[#4d2f1e]",
    },
    {
        name: "Julian Mercer",
        status: "Planning Sunday walk",
        initials: "JM",
        avatarBg: "bg-[#cbbba8] text-[#3d3124]",
    },
    {
        name: "Tessa Kim",
        status: "Reading recipes",
        initials: "TK",
        avatarBg: "bg-[#b84c2a] text-white",
    },
];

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

export default function AccountSettingsPage() {
    const router = useRouter();
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [darkMode, setDarkMode] = useState(false);

    const [activeMode, setActiveMode] = useState<AccountActionMode | null>(null);
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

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

        return () => {
            isMounted = false;
        };
    }, [router]);

    const openModal = (mode: AccountActionMode) => {
        setActiveMode(mode);
        setPassword("");
        setShowPassword(false);
        setErrorMessage("");
    };

    const closeModal = () => {
        if (isSubmitting) return;
        setActiveMode(null);
        setPassword("");
        setErrorMessage("");
    };

    const handleConfirmAction = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!activeMode) return;

        setErrorMessage("");

        if (!password) {
            setErrorMessage("Please enter your old password.");
            return;
        }

        setIsSubmitting(true);

        try {
            const response = await fetch("/api/account", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    mode: activeMode,
                    password,
                }),
            });
            const result = await response.json();

            if (!response.ok) {
                const message = result.message || "Password does not match";
                setErrorMessage(message);
                return;
            }

            toast.success(
                activeMode === "temporary"
                    ? "Account deactivated. Sign in anytime to reactivate."
                    : "Account permanently deleted."
            );
            setActiveMode(null);
            router.replace("/login");
        } catch {
            setErrorMessage("Something went wrong. Please try again.");
        } finally {
            setIsSubmitting(false);
        }
    };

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

                    <div className="hidden flex-1 justify-center px-6 md:flex">
                        <SearchBar darkMode={darkMode} currentUserId={profile?._id} />
                    </div>

                    <div className="flex items-center gap-3">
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
                {/* Left Sidebar */}
                <aside className="lg:sticky lg:top-[100px] lg:self-start">
                    <nav
                        aria-label="Settings navigation"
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
                </aside>

                {/* Center Account Settings Content */}
                <section className="min-w-0 space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <h1 className="font-serif text-[30px] font-semibold leading-tight tracking-tight">
                                Account settings
                            </h1>
                            <p className={`mt-1 text-sm ${mutedText}`}>
                                Manage your account status and deletion options.
                            </p>
                        </div>

                        <Link
                            href="/dashboard"
                            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[13px] font-semibold transition-colors ${
                                darkMode
                                    ? "border-[#4b3831] bg-[#2c221f] text-[#f4eae4] hover:bg-[#382b27]"
                                    : "border-[#e8d6cc] bg-white text-[#2b201c] hover:bg-[#faf2ee]"
                            }`}
                        >
                            <span>← Back to feed</span>
                        </Link>
                    </div>

                    {/* Delete or deactivate account card */}
                    <div
                        className={`rounded-3xl border p-6 shadow-[0_2px_16px_rgba(48,29,21,0.04)] sm:p-7 ${cardClass}`}
                    >
                        <div className="flex items-start gap-3.5">
                            <div
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                                    darkMode
                                        ? "bg-[#3d2922] text-[#f0a58d]"
                                        : "bg-[#f8ebe6] text-[#8f2d14]"
                                }`}
                            >
                                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                    <circle cx="9" cy="7" r="3" />
                                    <path d="M3 19c0-3 2.7-5 6-5s6 2 6 5" />
                                    <path d="M18 8l2 2 2-2" />
                                    <circle cx="19" cy="14" r="2.2" />
                                </svg>
                            </div>
                            <div>
                                <h2 className="font-serif text-[23px] font-semibold leading-tight">
                                    Delete or deactivate account
                                </h2>
                                <p className={`mt-1 text-sm ${mutedText}`}>
                                    Choose whether to take a temporary break or permanently remove your Batchit account.
                                </p>
                            </div>
                        </div>

                        <div
                            className={`my-6 h-px ${
                                darkMode ? "bg-[#3a2f2b]" : "bg-[#f1e5de]"
                            }`}
                        />

                        <div className="space-y-4">
                            {/* Temporary delete option */}
                            <div
                                className={`flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between ${
                                    darkMode
                                        ? "border-[#4b3831] bg-[#2a201c]"
                                        : "border-[#f1e2da] bg-[#fdf6f2]"
                                }`}
                            >
                                <div className="flex items-start gap-3.5">
                                    <div
                                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${
                                            darkMode
                                                ? "border-[#5a4339] bg-[#362822] text-[#e6c18f]"
                                                : "border-[#efe2d3] bg-[#fdfbf7] text-[#8a6a2a]"
                                        }`}
                                    >
                                        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                            <circle cx="12" cy="12" r="9" />
                                            <line x1="10" y1="9" x2="10" y2="15" />
                                            <line x1="14" y1="9" x2="14" y2="15" />
                                        </svg>
                                    </div>
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="text-[15px] font-semibold">
                                                Temporarily delete account
                                            </h3>
                                            <span
                                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                                    darkMode
                                                        ? "border-[#4f3f38] bg-[#332824] text-[#d8c7bf]"
                                                        : "border-[#e6d7cf] bg-white text-[#5e4b44]"
                                                }`}
                                            >
                                                Reversible
                                            </span>
                                        </div>
                                        <p className={`mt-1 text-[13px] leading-relaxed ${mutedText}`}>
                                            Hide your profile, posts, and comments from neighbors. You can reactivate anytime by signing back in.
                                        </p>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => openModal("temporary")}
                                    className={`shrink-0 rounded-full border px-5 py-2.5 text-[13px] font-semibold transition-colors cursor-pointer ${
                                        darkMode
                                            ? "border-[#55423a] bg-[#332824] text-[#f4eae4] hover:bg-[#3f312c]"
                                            : "border-[#e3d2c8] bg-white text-[#2b201c] hover:bg-[#f7efe9]"
                                    }`}
                                >
                                    Deactivate
                                </button>
                            </div>

                            {/* Permanent delete option */}
                            <div
                                className={`flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between ${
                                    darkMode
                                        ? "border-[#5a322c] bg-[#2e1c1a]"
                                        : "border-[#f3d4cf] bg-[#fdf3f1]"
                                }`}
                            >
                                <div className="flex items-start gap-3.5">
                                    <div
                                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                                            darkMode
                                                ? "bg-[#4d2622] text-[#f4968c]"
                                                : "bg-[#f8dcd8] text-[#b42318]"
                                        }`}
                                    >
                                        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                            <polyline points="3 6 5 6 21 6" />
                                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                                            <path d="M10 11v6" />
                                            <path d="M14 11v6" />
                                            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                                        </svg>
                                    </div>
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="text-[15px] font-semibold">
                                                Permanently delete account
                                            </h3>
                                            <span
                                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                    darkMode
                                                        ? "bg-[#4d2622] text-[#f4968c]"
                                                        : "bg-[#fbe4e1] text-[#b42318]"
                                                }`}
                                            >
                                                Cannot undo
                                            </span>
                                        </div>
                                        <p className={`mt-1 text-[13px] leading-relaxed ${mutedText}`}>
                                            Permanently erase your profile, posts, saved items, and friends list. This cannot be recovered.
                                        </p>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => openModal("permanent")}
                                    className="shrink-0 rounded-full bg-[#b42318] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#912018] cursor-pointer"
                                >
                                    Delete forever
                                </button>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Right Sidebar */}
                <aside className="hidden lg:block lg:sticky lg:top-[100px] lg:self-start">
                    <div
                        className={`rounded-2xl border p-5 shadow-[0_2px_12px_rgba(48,29,21,0.03)] ${
                            darkMode
                                ? "border-[#3a2f2b] bg-[#2a201c] text-[#f4eae4]"
                                : "border-[#f1e2da] bg-[#fdf2ec] text-[#2b201c]"
                        }`}
                    >
                        <h3 className="font-serif text-[20px] font-semibold leading-tight">
                            Active circle
                        </h3>
                        <ul className="mt-4 space-y-4">
                            {ACTIVE_CIRCLE.map((neighbor) => (
                                <li key={neighbor.name} className="flex items-center gap-3">
                                    <div
                                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${neighbor.avatarBg}`}
                                    >
                                        {neighbor.initials}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="truncate text-[14px] font-semibold leading-tight">
                                            {neighbor.name}
                                        </p>
                                        <p className={`truncate text-xs ${mutedText}`}>
                                            {neighbor.status}
                                        </p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                </aside>
            </main>

            {/* Password Confirmation Modal */}
            {activeMode ? (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={
                        activeMode === "temporary"
                            ? "Confirm account deactivation"
                            : "Confirm permanent account deletion"
                    }
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
                >
                    <form
                        onSubmit={handleConfirmAction}
                        className={`w-full max-w-md rounded-2xl border p-6 shadow-xl ${cardClass}`}
                    >
                        <h3 className="font-serif text-[24px] font-semibold leading-tight">
                            {activeMode === "temporary"
                                ? "Deactivate your account?"
                                : "Delete your account forever?"}
                        </h3>
                        <p className={`mt-2 text-sm leading-relaxed ${mutedText}`}>
                            {activeMode === "temporary"
                                ? "Enter your old password to temporarily deactivate your account. You can sign back in anytime to reactivate it."
                                : "Enter your old password to permanently delete your account, posts, comments, and friends. This cannot be undone."}
                        </p>

                        <div className="mt-5 space-y-1.5">
                            <label
                                htmlFor="confirm-old-password"
                                className="block text-[13px] font-semibold"
                            >
                                Old password
                            </label>
                            <div className="relative">
                                <input
                                    id="confirm-old-password"
                                    type={showPassword ? "text" : "password"}
                                    value={password}
                                    onChange={(e) => {
                                        setPassword(e.target.value);
                                        if (errorMessage) setErrorMessage("");
                                    }}
                                    placeholder="Enter your old password"
                                    autoFocus
                                    className={`h-11 w-full rounded-xl border pl-4 pr-16 text-sm outline-none transition-colors ${
                                        errorMessage
                                            ? "border-[#b42318] bg-[#fdf3f1] text-[#2b201c] focus:border-[#b42318]"
                                            : darkMode
                                              ? "border-[#3c302c] bg-[#2c221f] text-[#f4eae4] placeholder:text-[#9c877f] focus:border-[#8f2d14]"
                                              : "border-[#f0e2db] bg-[#fbf4f0] text-[#2b201c] placeholder:text-[#8f7970] focus:border-[#d5b5a7]"
                                    }`}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((prev) => !prev)}
                                    className={`absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold cursor-pointer ${mutedText} hover:text-[#8f2d14]`}
                                >
                                    {showPassword ? "Hide" : "Show"}
                                </button>
                            </div>
                        </div>

                        {errorMessage ? (
                            <p
                                role="alert"
                                className="mt-2.5 text-[13px] font-semibold text-[#b42318]"
                            >
                                {errorMessage}
                            </p>
                        ) : null}

                        <div className="mt-6 flex justify-end gap-2.5">
                            <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={closeModal}
                                className={`rounded-full border px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
                                    darkMode
                                        ? "border-[#4b3831] text-[#dfd0c9] hover:bg-[#2f2521]"
                                        : "border-[#e8d6cc] text-[#4f3d37] hover:bg-[#faf2ee]"
                                }`}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={isSubmitting || !password}
                                className={`rounded-full px-5 py-2 text-[13px] font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer ${
                                    activeMode === "permanent"
                                        ? "bg-[#b42318] hover:bg-[#912018]"
                                        : "bg-[#8f2d14] hover:bg-[#762410]"
                                }`}
                            >
                                {isSubmitting
                                    ? "Verifying..."
                                    : activeMode === "permanent"
                                      ? "Delete forever"
                                      : "Deactivate"}
                            </button>
                        </div>
                    </form>
                </div>
            ) : null}
        </div>
    );
}
