'use client'

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "react-toastify";
import LinkifiedText from "./LinkifiedText";
import LinkPreviewCard from "./LinkPreviewCard";
import SharePostModal from "./SharePostModal";

export type PostAuthor = {
    _id: string;
    username: string;
    email?: string;
    profileImage?: string;
    neighborhood?: string;
};

export type PostItem = {
    _id: string;
    author: PostAuthor | null;
    title?: string;
    content: string;
    image?: string;
    mediaType?: "" | "image" | "video";
    visibility?: "public" | "private";
    likes?: string[];
    savedBy?: string[];
    sharedBy?: string[];
    commentsCount?: number;
    createdAt: string;
};

type CommentItemData = {
    _id: string;
    post: string;
    author: PostAuthor | null;
    parentComment: string | null;
    text: string;
    likes?: string[];
    createdAt: string;
};

type CommentNode = CommentItemData & {
    replies: CommentNode[];
};

type CommentsResponse = {
    data?: CommentItemData[];
    message?: string;
};

type CreateCommentResponse = {
    data?: CommentItemData;
    message?: string;
};

function buildCommentTree(flatComments: CommentItemData[]): CommentNode[] {
    const nodeMap = new Map<string, CommentNode>();
    const roots: CommentNode[] = [];

    for (const comment of flatComments) {
        nodeMap.set(comment._id, { ...comment, replies: [] });
    }

    for (const comment of flatComments) {
        const node = nodeMap.get(comment._id);
        if (!node) continue;

        if (comment.parentComment && nodeMap.has(comment.parentComment)) {
            nodeMap.get(comment.parentComment)!.replies.push(node);
        } else {
            roots.push(node);
        }
    }

    return roots;
}

function getSafeAvatarSrc(profileImage?: string): string {
    if (!profileImage || profileImage === "/default-avatar.svg") {
        return "/Avatar.svg";
    }
    return profileImage;
}

function getHandle(author: PostAuthor | null): string {
    if (!author) return "@member";
    if (author.email) {
        const localPart = author.email.split("@")[0]?.toLowerCase().replace(/\s+/g, ".");
        if (localPart) return `@${localPart}`;
    }
    return `@${author.username.toLowerCase().replace(/\s+/g, ".")}`;
}

function formatRelativeTime(isoDate: string): string {
    const timestamp = new Date(isoDate).getTime();
    if (Number.isNaN(timestamp)) return "";

    const diffSeconds = Math.floor((Date.now() - timestamp) / 1000);
    if (diffSeconds < 60) return "Just now";
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;

    return new Date(isoDate).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
    });
}

type PostCardProps = {
    post: PostItem;
    darkMode: boolean;
    currentUserId?: string;
    onDeleted?: (postId: string) => void;
    onVisibilityChange?: (postId: string, visibility: "public" | "private") => void;
};

type LikeResponse = {
    data?: {
        liked: boolean;
        likesCount: number;
        likes: string[];
    };
    message?: string;
};

export default function PostCard({
    post,
    darkMode,
    currentUserId,
    onDeleted,
    onVisibilityChange,
}: PostCardProps) {
    const initialLikes = post.likes ?? [];
    const [likes, setLikes] = useState<string[]>(initialLikes);
    const [isLiking, setIsLiking] = useState(false);
    const [sharedBy, setSharedBy] = useState<string[]>(post.sharedBy ?? []);
    const [shareModalOpen, setShareModalOpen] = useState(false);

    const [visibility, setVisibility] = useState<"public" | "private">(
        post.visibility === "private" ? "private" : "public"
    );
    const [menuOpen, setMenuOpen] = useState(false);
    const [isUpdatingVisibility, setIsUpdatingVisibility] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const menuRef = useRef<HTMLDivElement | null>(null);

    const isOwner = Boolean(currentUserId && post.author?._id === currentUserId);

    const [commentsOpen, setCommentsOpen] = useState(false);
    const [comments, setComments] = useState<CommentItemData[]>([]);
    const [commentsCount, setCommentsCount] = useState<number>(post.commentsCount ?? 0);
    const [hasLoadedComments, setHasLoadedComments] = useState(false);
    const [isLoadingComments, setIsLoadingComments] = useState(false);
    const [newCommentText, setNewCommentText] = useState("");
    const [isPostingComment, setIsPostingComment] = useState(false);

    useEffect(() => {
        setLikes(post.likes ?? []);
    }, [post.likes]);

    useEffect(() => {
        setSharedBy(post.sharedBy ?? []);
    }, [post.sharedBy]);

    useEffect(() => {
        setVisibility(post.visibility === "private" ? "private" : "public");
    }, [post.visibility]);

    useEffect(() => {
        setCommentsCount(post.commentsCount ?? 0);
    }, [post.commentsCount]);

    useEffect(() => {
        if (!menuOpen) return;

        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setMenuOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setMenuOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [menuOpen]);

    const handleToggleVisibility = async () => {
        if (!isOwner || isUpdatingVisibility) return;

        const nextVisibility = visibility === "private" ? "public" : "private";
        setIsUpdatingVisibility(true);

        try {
            const response = await fetch(`/api/posts/${post._id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ visibility: nextVisibility }),
            });
            const result = await response.json();

            if (!response.ok) {
                toast.error(result.message || "Could not update post visibility");
                return;
            }

            setVisibility(nextVisibility);
            setMenuOpen(false);
            toast.success(
                nextVisibility === "private"
                    ? "Post is now private"
                    : "Post is now public"
            );
            onVisibilityChange?.(post._id, nextVisibility);
        } catch {
            toast.error("Could not update post visibility. Please try again.");
        } finally {
            setIsUpdatingVisibility(false);
        }
    };

    const handleDeletePost = async () => {
        if (!isOwner || isDeleting) return;

        setIsDeleting(true);

        try {
            const response = await fetch(`/api/posts/${post._id}`, {
                method: "DELETE",
            });
            const result = await response.json();

            if (!response.ok) {
                toast.error(result.message || "Could not delete post");
                return;
            }

            setShowDeleteConfirm(false);
            setMenuOpen(false);
            toast.success("Post deleted");
            onDeleted?.(post._id);
        } catch {
            toast.error("Could not delete post. Please try again.");
        } finally {
            setIsDeleting(false);
        }
    };

    const commentTree = useMemo(() => buildCommentTree(comments), [comments]);

    const hasLiked = Boolean(currentUserId && likes.includes(currentUserId));

    const fetchComments = async () => {
        setIsLoadingComments(true);
        try {
            const response = await fetch(`/api/posts/${post._id}/comments`);
            const result: CommentsResponse = await response.json();
            if (!response.ok || !Array.isArray(result.data)) {
                toast.error(result.message || "Could not load comments");
                return;
            }
            setComments(result.data);
            setCommentsCount(result.data.length);
            setHasLoadedComments(true);
        } catch {
            toast.error("Could not load comments. Please try again.");
        } finally {
            setIsLoadingComments(false);
        }
    };

    const handleToggleComments = () => {
        const nextOpen = !commentsOpen;
        setCommentsOpen(nextOpen);
        if (nextOpen && !hasLoadedComments) {
            void fetchComments();
        }
    };

    const submitComment = async (text: string, parentComment: string | null): Promise<boolean> => {
        if (!currentUserId) {
            toast.error("Login required to comment");
            return false;
        }

        const trimmed = text.trim();
        if (!trimmed) return false;

        try {
            const response = await fetch(`/api/posts/${post._id}/comments`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    text: trimmed,
                    parentComment,
                }),
            });
            const result: CreateCommentResponse = await response.json();

            if (!response.ok || !result.data) {
                toast.error(result.message || "Could not post comment");
                return false;
            }

            setComments((prev) => [...prev, result.data!]);
            setCommentsCount((prev) => prev + 1);
            return true;
        } catch {
            toast.error("Could not post comment. Please try again.");
            return false;
        }
    };

    const handleAddTopLevelComment = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (isPostingComment || !newCommentText.trim()) return;

        setIsPostingComment(true);
        const ok = await submitComment(newCommentText, null);
        if (ok) {
            setNewCommentText("");
        }
        setIsPostingComment(false);
    };

    const handleDeleteComment = async (commentId: string): Promise<void> => {
        try {
            const response = await fetch(`/api/comments/${commentId}`, {
                method: "DELETE",
            });
            const result = (await response.json()) as {
                message?: string;
                data?: { deletedIds: string[]; deletedCount: number };
            };

            if (!response.ok || !result.data) {
                toast.error(result.message || "Could not delete comment");
                return;
            }

            const removedSet = new Set(result.data.deletedIds);
            setComments((prev) => prev.filter((item) => !removedSet.has(item._id)));
            setCommentsCount((prev) => Math.max(0, prev - result.data!.deletedCount));
            toast.success("Comment deleted");
        } catch {
            toast.error("Could not delete comment. Please try again.");
        }
    };

    const handleToggleLike = async () => {
        if (!currentUserId || isLiking) return;

        const previousLikes = likes;
        const nextLikes = hasLiked
            ? likes.filter((id) => id !== currentUserId)
            : [...likes, currentUserId];

        setLikes(nextLikes);
        setIsLiking(true);

        try {
            const response = await fetch(`/api/posts/${post._id}/like`, {
                method: "POST",
            });
            const result: LikeResponse = await response.json();

            if (!response.ok || !result.data) {
                setLikes(previousLikes);
                toast.error(result.message || "Could not update like");
                return;
            }

            setLikes(result.data.likes);
        } catch {
            setLikes(previousLikes);
            toast.error("Could not update like. Please try again.");
        } finally {
            setIsLiking(false);
        }
    };

    const cardClass = darkMode
        ? "border-[#3a2f2b] bg-[#241c19] text-[#f4eae4]"
        : "border-[#efe2db] bg-white text-[#2b201c]";
    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";

    const authorName = post.author?.username || "Member";
    const avatarSrc = getSafeAvatarSrc(post.author?.profileImage);
    const handle = getHandle(post.author);
    const timeLabel = formatRelativeTime(post.createdAt);
    const authorHref = post.author?._id
        ? post.author._id === currentUserId
            ? "/profile"
            : `/users/${post.author._id}`
        : null;

    return (
        <article
            id={`post-${post._id}`}
            className={`scroll-mt-[92px] rounded-xl border p-2 shadow-[0_2px_12px_rgba(48,29,21,0.03)] transition-shadow duration-500 ${cardClass}`}
        >
            <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                    {authorHref ? (
                        <Link href={authorHref} className="shrink-0">
                            <img
                                src={avatarSrc}
                                onError={(e) => {
                                    e.currentTarget.onerror = null;
                                    e.currentTarget.src = "/Avatar.svg";
                                }}
                                alt={`${authorName} avatar`}
                                className="h-10 w-10 rounded-full object-cover bg-[#efe2db] transition-opacity hover:opacity-90"
                            />
                        </Link>
                    ) : (
                        <img
                            src={avatarSrc}
                            onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = "/Avatar.svg";
                            }}
                            alt={`${authorName} avatar`}
                            className="h-10 w-10 shrink-0 rounded-full object-cover bg-[#efe2db]"
                        />
                    )}
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            {authorHref ? (
                                <Link
                                    href={authorHref}
                                    className="text-[14px] font-semibold leading-tight hover:underline"
                                >
                                    {authorName}
                                </Link>
                            ) : (
                                <p className="text-[14px] font-semibold leading-tight">
                                    {authorName}
                                </p>
                            )}
                            {visibility === "private" ? (
                                <span
                                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                        darkMode
                                            ? "bg-[#3d2922] text-[#f0a58d]"
                                            : "bg-[#f8ebe6] text-[#8f2d14]"
                                    }`}
                                >
                                    <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                        <rect x="4" y="11" width="16" height="10" rx="2" />
                                        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                                    </svg>
                                    Private
                                </span>
                            ) : null}
                        </div>
                        <p className={`text-xs ${mutedText}`}>
                            {handle}
                            {timeLabel ? ` • ${timeLabel}` : ""}
                        </p>
                    </div>
                </div>

                {/* Owner-only 3-dots menu */}
                {isOwner ? (
                    <div ref={menuRef} className="relative shrink-0">
                        <button
                            type="button"
                            onClick={() => setMenuOpen((prev) => !prev)}
                            aria-haspopup="menu"
                            aria-expanded={menuOpen}
                            aria-label="Post options"
                            title="Post options"
                            className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
                                darkMode
                                    ? "text-[#b6a096] hover:bg-[#332722] hover:text-[#f4eae4]"
                                    : "text-[#7b665e] hover:bg-[#f7efe9] hover:text-[#2b201c]"
                            }`}
                        >
                            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                <circle cx="12" cy="5" r="1.9" />
                                <circle cx="12" cy="12" r="1.9" />
                                <circle cx="12" cy="19" r="1.9" />
                            </svg>
                        </button>

                        {menuOpen ? (
                            <div
                                role="menu"
                                className={`absolute right-0 top-9 z-30 w-44 overflow-hidden rounded-xl border py-1 shadow-[0_8px_24px_rgba(48,29,21,0.12)] ${
                                    darkMode
                                        ? "border-[#3f322d] bg-[#2a211e] text-[#f4eae4]"
                                        : "border-[#efe2db] bg-white text-[#2b201c]"
                                }`}
                            >
                                <Link
                                    href={`/posts/${post._id}/edit`}
                                    role="menuitem"
                                    onClick={() => setMenuOpen(false)}
                                    className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-[13px] font-medium transition-colors ${
                                        darkMode ? "hover:bg-[#362b26]" : "hover:bg-[#faf2ee]"
                                    }`}
                                >
                                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M12 20h9" />
                                        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                                    </svg>
                                    Edit post
                                </Link>

                                <button
                                    type="button"
                                    role="menuitem"
                                    disabled={isUpdatingVisibility}
                                    onClick={handleToggleVisibility}
                                    className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                                        darkMode ? "hover:bg-[#362b26]" : "hover:bg-[#faf2ee]"
                                    }`}
                                >
                                    {visibility === "private" ? (
                                        <>
                                            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                                <circle cx="12" cy="12" r="9" />
                                                <line x1="3" y1="12" x2="21" y2="12" />
                                                <path d="M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18" />
                                            </svg>
                                            Make public
                                        </>
                                    ) : (
                                        <>
                                            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                                <rect x="4" y="11" width="16" height="10" rx="2" />
                                                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                                            </svg>
                                            Make private
                                        </>
                                    )}
                                </button>

                                <div
                                    className={`my-1 h-px ${
                                        darkMode ? "bg-[#3f322d]" : "bg-[#f1e5de]"
                                    }`}
                                />

                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                        setMenuOpen(false);
                                        setShowDeleteConfirm(true);
                                    }}
                                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium text-[#b53d1e] transition-colors hover:bg-[#fdf0ec] cursor-pointer"
                                >
                                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                        <polyline points="3 6 5 6 21 6" />
                                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                                        <path d="M10 11v6" />
                                        <path d="M14 11v6" />
                                        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                                    </svg>
                                    Delete post
                                </button>
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </div>

            {post.title ? (
                <h2 className="mt-4 font-serif text-[23px] font-semibold leading-snug tracking-tight">
                    <LinkifiedText text={post.title} />
                </h2>
            ) : null}

            <p
                className={`${post.title ? "mt-2" : "mt-4"} whitespace-pre-wrap text-[14px] leading-relaxed ${mutedText}`}
            >
                <LinkifiedText text={post.content} />
            </p>

            {post.image ? (
                <div className="mt-4 overflow-hidden rounded-xl bg-[#eadcd3]">
                    {post.mediaType === "video" || post.image.includes("/video/upload/") ? (
                        <video
                            src={post.image}
                            controls
                            preload="metadata"
                            className="max-h-[420px] w-full bg-black object-contain"
                        />
                    ) : (
                        <img
                            src={post.image}
                            alt={post.title || `Post by ${authorName}`}
                            className="max-h-[380px] w-full object-cover"
                        />
                    )}
                </div>
            ) : (
                <LinkPreviewCard
                    text={`${post.title || ""} ${post.content || ""}`}
                    darkMode={darkMode}
                />
            )}

            <div className={`mt-4 flex items-center gap-5 text-xs font-medium ${mutedText}`}>
                <button
                    type="button"
                    onClick={handleToggleLike}
                    disabled={!currentUserId || isLiking}
                    aria-pressed={hasLiked}
                    aria-label={hasLiked ? "Unlike post" : "Like post"}
                    title={hasLiked ? "Unlike" : "Like"}
                    className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed ${
                        hasLiked
                            ? "text-[#8f2d14]"
                            : darkMode
                              ? "hover:text-[#f4a58d]"
                              : "hover:text-[#8f2d14]"
                    }`}
                >
                    <svg
                        className="h-4 w-4"
                        viewBox="0 0 24 24"
                        fill={hasLiked ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z" />
                    </svg>
                    <span>{likes.length}</span>
                </button>
                <button
                    type="button"
                    onClick={handleToggleComments}
                    aria-expanded={commentsOpen}
                    aria-label={commentsOpen ? "Hide comments" : "Show comments"}
                    title={commentsOpen ? "Hide comments" : "Comments"}
                    className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        commentsOpen
                            ? "text-[#8f2d14]"
                            : darkMode
                              ? "hover:text-[#f4a58d]"
                              : "hover:text-[#8f2d14]"
                    }`}
                >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>
                    <span>{commentsCount}</span>
                </button>
                <button
                    type="button"
                    onClick={() => setShareModalOpen(true)}
                    aria-label="Share post"
                    title="Share"
                    className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        shareModalOpen
                            ? "text-[#8f2d14]"
                            : darkMode
                              ? "hover:text-[#f4a58d]"
                              : "hover:text-[#8f2d14]"
                    }`}
                >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="18" cy="5" r="2.5" />
                        <circle cx="6" cy="12" r="2.5" />
                        <circle cx="18" cy="19" r="2.5" />
                        <line x1="8.2" y1="10.8" x2="15.8" y2="6.2" />
                        <line x1="8.2" y1="13.2" x2="15.8" y2="17.8" />
                    </svg>
                    <span>{sharedBy.length}</span>
                </button>
            </div>

            {shareModalOpen ? (
                <SharePostModal
                    postId={post._id}
                    postTitle={post.title}
                    postContent={post.content}
                    darkMode={darkMode}
                    onClose={() => setShareModalOpen(false)}
                    onShared={(_count, updatedSharedBy) => setSharedBy(updatedSharedBy)}
                />
            ) : null}

            {/* Expandable Comments Section */}
            {commentsOpen ? (
                <div
                    className={`mt-4 border-t pt-4 ${
                        darkMode ? "border-[#3a2f2b]" : "border-[#f1e5de]"
                    }`}
                >
                    {/* New top-level comment form */}
                    <form onSubmit={handleAddTopLevelComment} className="flex items-center gap-2">
                        <input
                            type="text"
                            maxLength={500}
                            value={newCommentText}
                            onChange={(e) => setNewCommentText(e.target.value)}
                            placeholder="Write a comment..."
                            className={`h-9 flex-1 rounded-full border px-4 text-[13px] outline-none transition-colors ${
                                darkMode
                                    ? "border-[#3c302c] bg-[#2c221f] text-[#f4eae4] placeholder:text-[#9c877f] focus:border-[#8f2d14]"
                                    : "border-[#efe2db] bg-[#fbf4f0] text-[#2b201c] placeholder:text-[#8f7970] focus:border-[#d5b5a7]"
                            }`}
                        />
                        <button
                            type="submit"
                            disabled={!currentUserId || isPostingComment || !newCommentText.trim()}
                            className="h-9 rounded-full bg-[#8f2d14] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#762410] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        >
                            {isPostingComment ? "Sending..." : "Comment"}
                        </button>
                    </form>

                    {/* Comments list */}
                    <div className="mt-4 space-y-3">
                        {isLoadingComments ? (
                            <p className={`text-xs ${mutedText}`}>Loading comments...</p>
                        ) : commentTree.length === 0 ? (
                            <p className={`text-xs ${mutedText}`}>
                                No comments yet. Start the conversation!
                            </p>
                        ) : (
                            commentTree.map((comment) => (
                                <CommentItem
                                    key={comment._id}
                                    comment={comment}
                                    depth={0}
                                    darkMode={darkMode}
                                    currentUserId={currentUserId}
                                    postAuthorId={post.author?._id}
                                    onReply={submitComment}
                                    onDelete={handleDeleteComment}
                                />
                            ))
                        )}
                    </div>
                </div>
            ) : null}
            {/* Delete confirmation modal */}
            {showDeleteConfirm ? (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Delete post confirmation"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
                >
                    <div
                        className={`w-full max-w-sm rounded-2xl border p-6 shadow-xl ${cardClass}`}
                    >
                        <h3 className="font-serif text-[22px] font-semibold">
                            Delete this post?
                        </h3>
                        <p className={`mt-2 text-sm leading-relaxed ${mutedText}`}>
                            This will permanently remove the post and all of its comments.
                        </p>
                        <div className="mt-5 flex justify-end gap-2.5">
                            <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setShowDeleteConfirm(false)}
                                className={`rounded-full border px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer ${
                                    darkMode
                                        ? "border-[#4b3831] text-[#dfd0c9] hover:bg-[#2f2521]"
                                        : "border-[#e8d6cc] text-[#4f3d37] hover:bg-[#faf2ee]"
                                }`}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={isDeleting}
                                onClick={handleDeletePost}
                                className="rounded-full bg-[#b53d1e] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#8f2d14] disabled:opacity-60 cursor-pointer"
                            >
                                {isDeleting ? "Deleting..." : "Delete"}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}
        </article>
    );
}

type CommentItemProps = {
    comment: CommentNode;
    depth: number;
    darkMode: boolean;
    currentUserId?: string;
    postAuthorId?: string;
    onReply: (text: string, parentComment: string) => Promise<boolean>;
    onDelete: (commentId: string) => Promise<void>;
};

function CommentItem({
    comment,
    depth,
    darkMode,
    currentUserId,
    postAuthorId,
    onReply,
    onDelete,
}: CommentItemProps) {
    const [showReplyBox, setShowReplyBox] = useState(false);
    const [replyText, setReplyText] = useState("");
    const [isReplying, setIsReplying] = useState(false);
    const [isDeletingComment, setIsDeletingComment] = useState(false);
    const [likes, setLikes] = useState<string[]>(comment.likes ?? []);
    const [isLikingComment, setIsLikingComment] = useState(false);

    const isCreator = Boolean(postAuthorId && comment.author?._id === postAuthorId);
    const canDelete = Boolean(
        currentUserId &&
            (comment.author?._id === currentUserId || currentUserId === postAuthorId)
    );

    useEffect(() => {
        setLikes(comment.likes ?? []);
    }, [comment.likes]);

    const hasLikedComment = Boolean(currentUserId && likes.includes(currentUserId));

    const handleToggleCommentLike = async () => {
        if (!currentUserId || isLikingComment) return;

        const previousLikes = likes;
        const nextLikes = hasLikedComment
            ? likes.filter((id) => id !== currentUserId)
            : [...likes, currentUserId];

        setLikes(nextLikes);
        setIsLikingComment(true);

        try {
            const response = await fetch(`/api/comments/${comment._id}/like`, {
                method: "POST",
            });
            const result: LikeResponse = await response.json();

            if (!response.ok || !result.data) {
                setLikes(previousLikes);
                toast.error(result.message || "Could not update comment like");
                return;
            }

            setLikes(result.data.likes);
        } catch {
            setLikes(previousLikes);
            toast.error("Could not update comment like. Please try again.");
        } finally {
            setIsLikingComment(false);
        }
    };

    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";
    const authorName = comment.author?.username || "Member";
    const avatarSrc = getSafeAvatarSrc(comment.author?.profileImage);
    const timeLabel = formatRelativeTime(comment.createdAt);
    const commentAuthorHref = comment.author?._id
        ? comment.author._id === currentUserId
            ? "/profile"
            : `/users/${comment.author._id}`
        : null;

    // Cap visual nesting at 4 levels so deep threads stay readable on small screens
    const indentClass =
        depth > 0 && depth <= 4
            ? `ml-6 border-l pl-3 ${darkMode ? "border-[#3f322d]" : "border-[#eadbd3]"}`
            : "";

    const handleReplySubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (isReplying || !replyText.trim()) return;

        setIsReplying(true);
        const ok = await onReply(replyText, comment._id);
        if (ok) {
            setReplyText("");
            setShowReplyBox(false);
        }
        setIsReplying(false);
    };

    return (
        <div className={indentClass}>
            <div className="flex items-start gap-2.5">
                {commentAuthorHref ? (
                    <Link href={commentAuthorHref} className="mt-0.5 shrink-0">
                        <img
                            src={avatarSrc}
                            onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = "/Avatar.svg";
                            }}
                            alt={`${authorName} avatar`}
                            className="h-7 w-7 rounded-full object-cover bg-[#efe2db] transition-opacity hover:opacity-90"
                        />
                    </Link>
                ) : (
                    <img
                        src={avatarSrc}
                        onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = "/Avatar.svg";
                        }}
                        alt={`${authorName} avatar`}
                        className="mt-0.5 h-7 w-7 shrink-0 rounded-full object-cover bg-[#efe2db]"
                    />
                )}
                <div className="min-w-0 flex-1">
                    <div
                        className={`rounded-2xl px-3.5 py-2 ${
                            darkMode ? "bg-[#2e2420]" : "bg-[#fbf4f0]"
                        }`}
                    >
                        <div className="flex flex-wrap items-baseline gap-2">
                            {commentAuthorHref ? (
                                <Link
                                    href={commentAuthorHref}
                                    className="text-[13px] font-semibold leading-tight hover:underline"
                                >
                                    {authorName}
                                </Link>
                            ) : (
                                <span className="text-[13px] font-semibold leading-tight">
                                    {authorName}
                                </span>
                            )}
                            {isCreator ? (
                                <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                        darkMode
                                            ? "bg-[#3d2922] text-[#f0a58d]"
                                            : "bg-[#f8ebe6] text-[#8f2d14]"
                                    }`}
                                >
                                    Creator
                                </span>
                            ) : null}
                            {timeLabel ? (
                                <span className={`text-[11px] ${mutedText}`}>
                                    {timeLabel}
                                </span>
                            ) : null}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed">
                            {comment.text}
                        </p>
                    </div>

                    <div className="mt-1 flex items-center gap-3 pl-2">
                        <button
                            type="button"
                            onClick={handleToggleCommentLike}
                            disabled={!currentUserId || isLikingComment}
                            aria-pressed={hasLikedComment}
                            aria-label={hasLikedComment ? "Unlike comment" : "Like comment"}
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                                hasLikedComment
                                    ? "text-[#8f2d14]"
                                    : `${mutedText} hover:text-[#8f2d14]`
                            }`}
                        >
                            <svg
                                className="h-3.5 w-3.5"
                                viewBox="0 0 24 24"
                                fill={hasLikedComment ? "currentColor" : "none"}
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z" />
                            </svg>
                            <span>{likes.length}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowReplyBox((prev) => !prev)}
                            className={`text-[11px] font-semibold transition-colors cursor-pointer ${mutedText} hover:text-[#8f2d14]`}
                        >
                            {showReplyBox ? "Cancel" : "Reply"}
                        </button>
                        {canDelete ? (
                            <button
                                type="button"
                                disabled={isDeletingComment}
                                onClick={async () => {
                                    setIsDeletingComment(true);
                                    await onDelete(comment._id);
                                    setIsDeletingComment(false);
                                }}
                                className={`text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${mutedText} hover:text-[#b42318]`}
                            >
                                {isDeletingComment ? "Deleting..." : "Delete"}
                            </button>
                        ) : null}
                    </div>

                    {showReplyBox ? (
                        <form
                            onSubmit={handleReplySubmit}
                            className="mt-2 flex items-center gap-2"
                        >
                            <input
                                type="text"
                                maxLength={500}
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder={`Reply to ${authorName}...`}
                                autoFocus
                                className={`h-8 flex-1 rounded-full border px-3.5 text-xs outline-none transition-colors ${
                                    darkMode
                                        ? "border-[#3c302c] bg-[#2c221f] text-[#f4eae4] placeholder:text-[#9c877f] focus:border-[#8f2d14]"
                                        : "border-[#efe2db] bg-white text-[#2b201c] placeholder:text-[#8f7970] focus:border-[#d5b5a7]"
                                }`}
                            />
                            <button
                                type="submit"
                                disabled={!currentUserId || isReplying || !replyText.trim()}
                                className="h-8 rounded-full bg-[#8f2d14] px-3.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#762410] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                            >
                                {isReplying ? "..." : "Reply"}
                            </button>
                        </form>
                    ) : null}
                </div>
            </div>

            {comment.replies.length > 0 ? (
                <div className="mt-2.5 space-y-2.5">
                    {comment.replies.map((reply) => (
                        <CommentItem
                            key={reply._id}
                            comment={reply}
                            depth={depth + 1}
                            darkMode={darkMode}
                            currentUserId={currentUserId}
                            postAuthorId={postAuthorId}
                            onReply={onReply}
                            onDelete={onDelete}
                        />
                    ))}
                </div>
            ) : null}
        </div>
    );
}
