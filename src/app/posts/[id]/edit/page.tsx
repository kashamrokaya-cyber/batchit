'use client'

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "react-toastify";
import ProfileDropdown, { type UserProfile } from "../../../dashboard/components/ProfileDropdown";
import type { PostItem } from "../../../dashboard/components/PostCard";

type ProfileResponse = {
    data?: UserProfile;
    message?: string;
};

type PostResponse = {
    data?: PostItem;
    message?: string;
};

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

function EditPostContent() {
    const router = useRouter();
    const params = useParams<{ id: string }>();
    const postId = params?.id;
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [darkMode, setDarkMode] = useState(false);

    const [title, setTitle] = useState("");
    const [content, setContent] = useState("");
    const [visibility, setVisibility] = useState<"public" | "private">("public");
    const [existingImage, setExistingImage] = useState("");
    const [newImageFile, setNewImageFile] = useState<File | null>(null);
    const [newImagePreview, setNewImagePreview] = useState("");
    const [removeImage, setRemoveImage] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

    useEffect(() => {
        let isMounted = true;

        const loadData = async () => {
            if (!postId) return;

            try {
                const [profileRes, postRes] = await Promise.all([
                    fetch("/api/profile"),
                    fetch(`/api/posts/${postId}`),
                ]);

                const profileResult: ProfileResponse = await profileRes.json();
                const postResult: PostResponse = await postRes.json();

                if (!isMounted) return;

                if (!profileResult.data) {
                    router.replace("/login");
                    return;
                }

                setProfile(profileResult.data);

                if (!postRes.ok || !postResult.data) {
                    toast.error(postResult.message || "Post not found");
                    router.replace("/profile");
                    return;
                }

                if (postResult.data.author?._id !== profileResult.data._id) {
                    toast.error("Only the post owner can edit this post");
                    router.replace("/profile");
                    return;
                }

                setTitle(postResult.data.title ?? "");
                setContent(postResult.data.content ?? "");
                setVisibility(postResult.data.visibility === "private" ? "private" : "public");
                setExistingImage(postResult.data.image ?? "");
            } catch {
                if (isMounted) {
                    toast.error("Could not load post");
                    router.replace("/profile");
                }
            } finally {
                if (isMounted) {
                    setIsLoading(false);
                }
            }
        };

        void loadData();

        return () => {
            isMounted = false;
        };
    }, [postId, router]);

    useEffect(() => {
        return () => {
            if (newImagePreview) {
                URL.revokeObjectURL(newImagePreview);
            }
        };
    }, [newImagePreview]);

    const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            setErrorMessage("Image must be JPEG, PNG, WebP, or GIF.");
            event.target.value = "";
            return;
        }

        if (file.size === 0 || file.size > MAX_IMAGE_SIZE) {
            setErrorMessage("Image must be smaller than 5 MB.");
            event.target.value = "";
            return;
        }

        if (newImagePreview) {
            URL.revokeObjectURL(newImagePreview);
        }

        setErrorMessage("");
        setNewImageFile(file);
        setNewImagePreview(URL.createObjectURL(file));
        setRemoveImage(false);
    };

    const handleRemoveImage = () => {
        if (newImagePreview) {
            URL.revokeObjectURL(newImagePreview);
        }
        setNewImageFile(null);
        setNewImagePreview("");
        setExistingImage("");
        setRemoveImage(true);
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!postId) return;

        setErrorMessage("");

        const trimmedTitle = title.trim();
        const trimmedContent = content.trim();

        if (!trimmedContent) {
            setErrorMessage("Please write something for your post content.");
            return;
        }

        setIsSubmitting(true);

        try {
            const formData = new FormData();
            formData.append("title", trimmedTitle);
            formData.append("content", trimmedContent);
            formData.append("visibility", visibility);
            if (newImageFile) {
                formData.append("image", newImageFile);
            } else if (removeImage) {
                formData.append("removeImage", "true");
            }

            const response = await fetch(`/api/posts/${postId}`, {
                method: "PATCH",
                body: formData,
            });
            const result: PostResponse = await response.json();

            if (response.status === 401) {
                router.replace("/login");
                return;
            }

            if (!response.ok) {
                const message = result.message || "Could not update post.";
                setErrorMessage(message);
                toast.error(message);
                return;
            }

            toast.success("Post updated!");
            router.push("/profile");
            router.refresh();
        } catch {
            const message = "Could not update post. Please try again.";
            setErrorMessage(message);
            toast.error(message);
        } finally {
            setIsSubmitting(false);
        }
    };

    const previewSrc = newImagePreview || existingImage;
    const cardClass = darkMode
        ? "border-[#3a2f2b] bg-[#241c19] text-[#f4eae4]"
        : "border-[#efe2db] bg-white text-[#2b201c]";
    const inputClass = darkMode
        ? "border-[#3c302c] bg-[#2c221f] text-[#f4eae4] placeholder:text-[#9c877f] focus:border-[#8f2d14]"
        : "border-[#f0e2db] bg-[#fbf4f0] text-[#2b201c] placeholder:text-[#8f7970] focus:border-[#d5b5a7]";
    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";

    return (
        <div
            className={`min-h-screen transition-colors duration-200 ${
                darkMode
                    ? "bg-[#1a1412] text-[#f4eae4]"
                    : "bg-[#fbf6f3] text-[#2b201c]"
            }`}
        >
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
                        isLoading={isLoading}
                        darkMode={darkMode}
                        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
                    />
                </div>
            </header>

            <main className="mx-auto max-w-[720px] px-5 py-8 sm:px-7">
                <div className="mb-6">
                    <Link
                        href="/profile"
                        className={`inline-flex items-center gap-1.5 text-[13px] font-semibold transition-colors ${mutedText} hover:text-[#8f2d14]`}
                    >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="19" y1="12" x2="5" y2="12" />
                            <polyline points="12 19 5 12 12 5" />
                        </svg>
                        <span>Back to profile</span>
                    </Link>
                    <h1 className="mt-2 font-serif text-[30px] font-semibold leading-tight tracking-tight">
                        Edit post
                    </h1>
                </div>

                {isLoading ? (
                    <div
                        className={`rounded-2xl border p-8 text-center text-sm shadow-[0_2px_16px_rgba(48,29,21,0.04)] ${cardClass} ${mutedText}`}
                    >
                        Loading post...
                    </div>
                ) : (
                    <form
                        onSubmit={handleSubmit}
                        className={`rounded-2xl border p-6 shadow-[0_2px_16px_rgba(48,29,21,0.04)] sm:p-7 ${cardClass}`}
                    >
                        {/* Title */}
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <label htmlFor="edit-post-title" className="text-[13px] font-semibold">
                                    Title <span className={`font-normal ${mutedText}`}>(optional)</span>
                                </label>
                                <span className={`text-xs ${mutedText}`}>{title.length}/120</span>
                            </div>
                            <input
                                id="edit-post-title"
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
                                <label htmlFor="edit-post-content" className="text-[13px] font-semibold">
                                    Content <span className="text-[#b53d1e]">*</span>
                                </label>
                                <span className={`text-xs ${mutedText}`}>{content.length}/1000</span>
                            </div>
                            <textarea
                                id="edit-post-content"
                                rows={6}
                                maxLength={1000}
                                required
                                value={content}
                                onChange={(e) => setContent(e.target.value)}
                                placeholder="Share what you're making, planning, or looking for..."
                                className={`w-full resize-y rounded-xl border px-4 py-3 text-sm leading-relaxed outline-none transition-colors ${inputClass}`}
                            />
                        </div>

                        {/* Visibility */}
                        <div className="mt-5 space-y-2">
                            <label className="block text-[13px] font-semibold">
                                Visibility
                            </label>
                            <div className="flex gap-2.5">
                                {(["public", "private"] as const).map((option) => {
                                    const active = visibility === option;
                                    return (
                                        <button
                                            key={option}
                                            type="button"
                                            onClick={() => setVisibility(option)}
                                            className={`rounded-full px-4 py-2 text-[13px] font-semibold capitalize transition-colors cursor-pointer ${
                                                active
                                                    ? "bg-[#8f2d14] text-white"
                                                    : darkMode
                                                      ? "border border-[#3c302c] bg-[#2c221f] text-[#d8c7bf] hover:bg-[#352924]"
                                                      : "border border-[#e8d6cc] bg-white text-[#4f3d37] hover:bg-[#faf2ee]"
                                            }`}
                                        >
                                            {option}
                                        </button>
                                    );
                                })}
                            </div>
                            <p className={`text-xs ${mutedText}`}>
                                {visibility === "private"
                                    ? "Only you can see this post on your profile."
                                    : "Visible to everyone on the neighborhood board."}
                            </p>
                        </div>

                        {/* Image */}
                        <div className="mt-5 space-y-2">
                            <label className="block text-[13px] font-semibold">
                                Photo <span className={`font-normal ${mutedText}`}>(optional, max 5 MB)</span>
                            </label>

                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                onChange={handleImageChange}
                                className="sr-only"
                            />

                            {previewSrc ? (
                                <div className="relative overflow-hidden rounded-xl border border-[#efe2db] bg-[#eadcd3]">
                                    <img
                                        src={previewSrc}
                                        alt="Post preview"
                                        className="max-h-[340px] w-full object-cover"
                                    />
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
                                    <svg className="h-7 w-7 text-[#8f2d14]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                                        <rect x="3" y="4" width="18" height="16" rx="2" />
                                        <circle cx="8.5" cy="9.5" r="1.5" />
                                        <path d="M21 15l-5-5L5 20" />
                                    </svg>
                                    <span className="text-[13px] font-semibold">
                                        Click to upload a photo
                                    </span>
                                    <span className={`text-xs ${mutedText}`}>
                                        JPEG, PNG, WebP, or GIF
                                    </span>
                                </button>
                            )}
                        </div>

                        {errorMessage ? (
                            <p role="alert" className="mt-4 text-[13px] font-medium text-[#b23f24]">
                                {errorMessage}
                            </p>
                        ) : null}

                        <div
                            className={`mt-6 flex items-center justify-end gap-3 border-t pt-5 ${
                                darkMode ? "border-[#3a2f2b]" : "border-[#f1e5de]"
                            }`}
                        >
                            <Link
                                href="/profile"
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
                                {isSubmitting ? "Saving..." : "Save changes"}
                            </button>
                        </div>
                    </form>
                )}
            </main>
        </div>
    );
}

export default function EditPostPage() {
    return (
        <Suspense
            fallback={
                <div className="flex min-h-screen items-center justify-center bg-[#fbf6f3] text-sm text-[#7b665e]">
                    Loading post...
                </div>
            }
        >
            <EditPostContent />
        </Suspense>
    );
}
