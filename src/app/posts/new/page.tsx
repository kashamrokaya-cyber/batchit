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

type CreatePostResponse = {
    message?: string;
};

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_VIDEO_SIZE = 50 * 1024 * 1024;
const MAX_VIDEO_DURATION_SECONDS = 120;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

function readVideoDuration(file: File): Promise<number> {
    return new Promise((resolve, reject) => {
        const video = document.createElement("video");
        const objectUrl = URL.createObjectURL(file);
        video.preload = "metadata";
        video.onloadedmetadata = () => {
            URL.revokeObjectURL(objectUrl);
            resolve(video.duration);
        };
        video.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error("Could not read video duration"));
        };
        video.src = objectUrl;
    });
}

function getSafeAvatarSrc(profileImage?: string): string {
    if (!profileImage || profileImage === "/default-avatar.svg") {
        return "/Avatar.svg";
    }
    return profileImage;
}

export default function NewPostPage() {
    const router = useRouter();
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [isLoadingProfile, setIsLoadingProfile] = useState(true);
    const [darkMode, setDarkMode] = useState(false);

    const [title, setTitle] = useState("");
    const [content, setContent] = useState("");
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string>("");
    const [mediaKind, setMediaKind] = useState<"" | "image" | "video">("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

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
        return () => {
            if (imagePreview) {
                URL.revokeObjectURL(imagePreview);
            }
        };
    }, [imagePreview]);

    const handleImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const isImage = ALLOWED_IMAGE_TYPES.includes(file.type);
        const isVideo = ALLOWED_VIDEO_TYPES.includes(file.type);

        if (!isImage && !isVideo) {
            setErrorMessage("Choose an image (JPEG, PNG, WebP, GIF) or video (MP4, WebM, MOV).");
            event.target.value = "";
            return;
        }

        if (isImage && (file.size === 0 || file.size > MAX_IMAGE_SIZE)) {
            setErrorMessage("Image must be smaller than 5 MB.");
            event.target.value = "";
            return;
        }

        if (isVideo) {
            if (file.size === 0 || file.size > MAX_VIDEO_SIZE) {
                setErrorMessage("Video must be smaller than 50 MB.");
                event.target.value = "";
                return;
            }

            try {
                const duration = await readVideoDuration(file);
                if (duration > MAX_VIDEO_DURATION_SECONDS) {
                    setErrorMessage("Video must be shorter than 2 minutes (120 seconds).");
                    event.target.value = "";
                    return;
                }
            } catch {
                setErrorMessage("Could not verify video duration. Please try another file.");
                event.target.value = "";
                return;
            }
        }

        if (imagePreview) {
            URL.revokeObjectURL(imagePreview);
        }

        setErrorMessage("");
        setImageFile(file);
        setMediaKind(isVideo ? "video" : "image");
        setImagePreview(URL.createObjectURL(file));
    };

    const handleRemoveImage = () => {
        if (imagePreview) {
            URL.revokeObjectURL(imagePreview);
        }
        setImageFile(null);
        setImagePreview("");
        setMediaKind("");
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setErrorMessage("");

        const trimmedTitle = title.trim();
        const trimmedContent = content.trim();

        if (!trimmedContent) {
            setErrorMessage("Please write something for your post content.");
            return;
        }

        if (trimmedTitle.length > 120) {
            setErrorMessage("Title must be 120 characters or fewer.");
            return;
        }

        if (trimmedContent.length > 1000) {
            setErrorMessage("Content must be 1000 characters or fewer.");
            return;
        }

        setIsSubmitting(true);

        try {
            const formData = new FormData();
            formData.append("title", trimmedTitle);
            formData.append("content", trimmedContent);
            if (imageFile) {
                formData.append("media", imageFile);
            }

            const response = await fetch("/api/posts", {
                method: "POST",
                body: formData,
            });
            const result: CreatePostResponse = await response.json();

            if (response.status === 401) {
                router.replace("/login");
                return;
            }

            if (!response.ok) {
                const message = result.message || "Could not publish post.";
                setErrorMessage(message);
                toast.error(message);
                return;
            }

            toast.success("Post published!");
            router.push("/dashboard");
            router.refresh();
        } catch {
            const message = "Could not publish post. Please try again.";
            setErrorMessage(message);
            toast.error(message);
        } finally {
            setIsSubmitting(false);
        }
    };

    const cardClass = darkMode
        ? "border-[#3a2f2b] bg-[#241c19] text-[#f4eae4]"
        : "border-[#efe2db] bg-white text-[#2b201c]";
    const inputClass = darkMode
        ? "border-[#3c302c] bg-[#2c221f] text-[#f4eae4] placeholder:text-[#9c877f] focus:border-[#8f2d14]"
        : "border-[#f0e2db] bg-[#fbf4f0] text-[#2b201c] placeholder:text-[#8f7970] focus:border-[#d5b5a7]";
    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";
    const avatarSrc = getSafeAvatarSrc(profile?.profileImage);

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
                        profile={profile}
                        isLoading={isLoadingProfile}
                        darkMode={darkMode}
                        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
                    />
                </div>
            </header>

            {/* Main Content */}
            <main className="mx-auto max-w-[720px] px-5 py-8 sm:px-7">
                <div className="mb-6 flex items-center justify-between gap-4">
                    <div>
                        <Link
                            href="/dashboard"
                            className={`inline-flex items-center gap-1.5 text-[13px] font-semibold transition-colors ${mutedText} hover:text-[#8f2d14]`}
                        >
                            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <line x1="19" y1="12" x2="5" y2="12" />
                                <polyline points="12 19 5 12 12 5" />
                            </svg>
                            <span>Back to feed</span>
                        </Link>
                        <h1 className="mt-2 font-serif text-[30px] font-semibold leading-tight tracking-tight">
                            Create a post
                        </h1>
                        <p className={`mt-1 text-sm ${mutedText}`}>
                            Share an update, idea, or photo with your neighbors.
                        </p>
                    </div>
                </div>

                <form
                    onSubmit={handleSubmit}
                    className={`rounded-2xl border p-6 shadow-[0_2px_16px_rgba(48,29,21,0.04)] sm:p-7 ${cardClass}`}
                >
                    {/* Author preview */}
                    <div className="mb-6 flex items-center gap-3">
                        <img
                            src={avatarSrc}
                            onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = "/Avatar.svg";
                            }}
                            alt={`${profile?.username || "Your"} avatar`}
                            className="h-10 w-10 shrink-0 rounded-full object-cover bg-[#efe2db]"
                        />
                        <div>
                            <p className="text-[14px] font-semibold leading-tight">
                                {profile?.username || (isLoadingProfile ? "Loading..." : "Member")}
                            </p>
                            <p className={`text-xs ${mutedText}`}>
                                Posting to Neighborhood board
                            </p>
                        </div>
                    </div>

                    {/* Title */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label htmlFor="post-title" className="text-[13px] font-semibold">
                                Title <span className={`font-normal ${mutedText}`}>(optional)</span>
                            </label>
                            <span className={`text-xs ${mutedText}`}>
                                {title.length}/120
                            </span>
                        </div>
                        <input
                            id="post-title"
                            type="text"
                            maxLength={120}
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="Give your post a short headline..."
                            className={`h-11 w-full rounded-xl border px-4 text-sm outline-none transition-colors ${inputClass}`}
                        />
                    </div>

                    {/* Content */}
                    <div className="mt-5 space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label htmlFor="post-content" className="text-[13px] font-semibold">
                                Content <span className="text-[#b53d1e]">*</span>
                            </label>
                            <span className={`text-xs ${mutedText}`}>
                                {content.length}/1000
                            </span>
                        </div>
                        <textarea
                            id="post-content"
                            rows={6}
                            maxLength={1000}
                            required
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            placeholder="Share what you're making, planning, or looking for..."
                            className={`w-full resize-y rounded-xl border px-4 py-3 text-sm leading-relaxed outline-none transition-colors ${inputClass}`}
                        />
                    </div>

                    {/* Photo / Video Upload */}
                    <div className="mt-5 space-y-2">
                        <label className="block text-[13px] font-semibold">
                            Photo or Video <span className={`font-normal ${mutedText}`}>(optional • image max 5 MB, video max 2 min / 50 MB)</span>
                        </label>

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                            onChange={handleImageChange}
                            className="sr-only"
                        />

                        {imagePreview ? (
                            <div className="relative overflow-hidden rounded-xl border border-[#efe2db] bg-[#eadcd3]">
                                {mediaKind === "video" ? (
                                    <video
                                        src={imagePreview}
                                        controls
                                        preload="metadata"
                                        className="max-h-[340px] w-full bg-black object-contain"
                                    />
                                ) : (
                                    <img
                                        src={imagePreview}
                                        alt="Selected post preview"
                                        className="max-h-[340px] w-full object-cover"
                                    />
                                )}
                                <div className="absolute right-3 top-3 flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-black/75 cursor-pointer"
                                    >
                                        Change
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleRemoveImage}
                                        className="rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-red-700 cursor-pointer"
                                    >
                                        Remove
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className={`flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors cursor-pointer ${
                                    darkMode
                                        ? "border-[#4b3831] bg-[#2a211e] text-[#d8c7bf] hover:border-[#8f2d14] hover:bg-[#322723]"
                                        : "border-[#e6d5cb] bg-[#fcf7f4] text-[#6e5a52] hover:border-[#c99d8e] hover:bg-[#f8efe9]"
                                }`}
                            >
                                <svg
                                    className="h-7 w-7 text-[#8f2d14]"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.7"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <rect x="3" y="4" width="18" height="16" rx="2" />
                                    <circle cx="8.5" cy="9.5" r="1.5" />
                                    <path d="M21 15l-5-5L5 20" />
                                </svg>
                                <span className="text-[13px] font-semibold">
                                    Click to upload a photo or video
                                </span>
                                <span className={`text-xs ${mutedText}`}>
                                    JPEG, PNG, WebP, GIF • MP4, WebM, MOV (under 2 min)
                                </span>
                            </button>
                        )}
                    </div>

                    {errorMessage ? (
                        <p role="alert" className="mt-4 text-[13px] font-medium text-[#b23f24]">
                            {errorMessage}
                        </p>
                    ) : null}

                    {/* Actions */}
                    <div
                        className={`mt-6 flex items-center justify-end gap-3 border-t pt-5 ${
                            darkMode ? "border-[#3a2f2b]" : "border-[#f1e5de]"
                        }`}
                    >
                        <Link
                            href="/dashboard"
                            className={`rounded-full border px-5 py-2.5 text-[13px] font-semibold transition-colors ${
                                darkMode
                                    ? "border-[#4b3831] text-[#dfd0c9] hover:bg-[#2f2521]"
                                    : "border-[#e8d6cc] text-[#4f3d37] hover:bg-[#faf2ee]"
                            }`}
                        >
                            Cancel
                        </Link>
                        <button
                            type="submit"
                            disabled={isSubmitting || !content.trim()}
                            className="inline-flex items-center gap-2 rounded-full bg-[#8f2d14] px-6 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#762410] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                        >
                            {isSubmitting ? "Publishing..." : "Publish post"}
                        </button>
                    </div>
                </form>
            </main>
        </div>
    );
}
