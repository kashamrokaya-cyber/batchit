'use client'

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

type NotificationActor = {
    _id: string;
    username: string;
    profileImage?: string;
};

type NotificationPost = {
    _id: string;
    title?: string;
    content?: string;
    visibility?: "public" | "private";
};

type NotificationType =
    | "new_post"
    | "friend_request"
    | "friend_accepted"
    | "friend_declined"
    | "friend_cancelled"
    | "unfriended"
    | "post_like"
    | "post_comment"
    | "comment_reply"
    | "comment_like";

type NotificationItem = {
    _id: string;
    actor: NotificationActor | null;
    post: NotificationPost | null;
    type: NotificationType;
    isRead: boolean;
    createdAt: string;
};

function getNotificationActionText(type: NotificationType): string {
    switch (type) {
        case "friend_request":
            return "sent you a friend request";
        case "friend_accepted":
            return "accepted your friend request";
        case "friend_declined":
            return "declined your friend request";
        case "friend_cancelled":
            return "cancelled their friend request";
        case "unfriended":
            return "removed you from friends";
        case "post_like":
            return "liked your post";
        case "post_comment":
            return "commented on your post";
        case "comment_reply":
            return "replied to your comment";
        case "comment_like":
            return "liked your comment";
        case "new_post":
        default:
            return "shared a new post";
    }
}

type NotificationsResponse = {
    data?: {
        notifications: NotificationItem[];
        unreadCount: number;
    };
    message?: string;
};

function getSafeAvatarSrc(profileImage?: string): string {
    if (!profileImage || profileImage === "/default-avatar.svg") {
        return "/Avatar.svg";
    }
    return profileImage;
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

type NotificationBellProps = {
    darkMode: boolean;
};

export default function NotificationBell({ darkMode }: NotificationBellProps) {
    const router = useRouter();
    const containerRef = useRef<HTMLDivElement | null>(null);

    const [open, setOpen] = useState(false);
    const [notifications, setNotifications] = useState<NotificationItem[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isLoading, setIsLoading] = useState(true);

    const fetchNotifications = useCallback(async () => {
        try {
            const response = await fetch("/api/notifications");
            if (!response.ok) return;
            const result: NotificationsResponse = await response.json();
            if (result.data) {
                setNotifications(result.data.notifications);
                setUnreadCount(result.data.unreadCount);
            }
        } catch {
            // Keep existing state on transient error
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        void fetchNotifications();
        const interval = setInterval(() => {
            void fetchNotifications();
        }, 30000);
        return () => clearInterval(interval);
    }, [fetchNotifications]);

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

    const handleMarkAllRead = async () => {
        if (unreadCount === 0) return;

        setUnreadCount(0);
        setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));

        try {
            await fetch("/api/notifications", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({}),
            });
        } catch {
            void fetchNotifications();
        }
    };

    const handleOpenNotification = async (item: NotificationItem) => {
        if (!item.isRead) {
            setUnreadCount((prev) => Math.max(0, prev - 1));
            setNotifications((prev) =>
                prev.map((n) => (n._id === item._id ? { ...n, isRead: true } : n))
            );
            try {
                await fetch("/api/notifications", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ notificationId: item._id }),
                });
            } catch {
                // Non-blocking
            }
        }

        setOpen(false);
        if (item.post?._id) {
            const targetUrl = `/dashboard?postId=${item.post._id}`;
            if (window.location.pathname === "/dashboard") {
                const targetEl = document.getElementById(`post-${item.post._id}`);
                if (targetEl) {
                    window.history.replaceState(null, "", targetUrl);
                    targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
                    targetEl.classList.add("ring-2", "ring-[#8f2d14]", "ring-offset-2");
                    setTimeout(() => {
                        targetEl.classList.remove("ring-2", "ring-[#8f2d14]", "ring-offset-2");
                    }, 2500);
                    return;
                }
            }
            router.push(targetUrl);
        } else if (item.actor?._id) {
            router.push(`/users/${item.actor._id}`);
        } else {
            router.push("/dashboard");
        }
    };

    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";

    return (
        <div ref={containerRef} className="relative">
            <button
                type="button"
                aria-label="Notifications"
                title="Notifications"
                aria-expanded={open}
                onClick={() => {
                    const nextOpen = !open;
                    setOpen(nextOpen);
                    if (nextOpen) {
                        void fetchNotifications();
                    }
                }}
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
                {unreadCount > 0 ? (
                    <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#b53d1e] px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
                        {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                ) : null}
            </button>

            {open ? (
                <div
                    role="menu"
                    className={`absolute right-0 top-12 z-50 w-[320px] overflow-hidden rounded-2xl border shadow-[0_12px_32px_rgba(48,29,21,0.14)] ${
                        darkMode
                            ? "border-[#3f322d] bg-[#241c19] text-[#f4eae4]"
                            : "border-[#efe2db] bg-white text-[#2b201c]"
                    }`}
                >
                    <div
                        className={`flex items-center justify-between border-b px-4 py-3 ${
                            darkMode ? "border-[#3a2f2b]" : "border-[#f1e5de]"
                        }`}
                    >
                        <h3 className="text-[14px] font-semibold">Notifications</h3>
                        {unreadCount > 0 ? (
                            <button
                                type="button"
                                onClick={handleMarkAllRead}
                                className="text-[11px] font-semibold text-[#8f2d14] hover:underline cursor-pointer"
                            >
                                Mark all read
                            </button>
                        ) : null}
                    </div>

                    <div className="max-h-[340px] overflow-y-auto">
                        {isLoading ? (
                            <p className={`px-4 py-6 text-center text-xs ${mutedText}`}>
                                Loading notifications...
                            </p>
                        ) : notifications.length === 0 ? (
                            <p className={`px-4 py-6 text-center text-xs ${mutedText}`}>
                                No notifications yet.
                            </p>
                        ) : (
                            <ul>
                                {notifications.map((item) => {
                                    const actorName = item.actor?.username || "A friend";
                                    const snippet =
                                        item.post?.title ||
                                        (item.post?.content
                                            ? item.post.content.slice(0, 60)
                                            : "");

                                    return (
                                        <li key={item._id}>
                                            <button
                                                type="button"
                                                onClick={() => handleOpenNotification(item)}
                                                className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                                                    !item.isRead
                                                        ? darkMode
                                                            ? "bg-[#33241f] hover:bg-[#3c2b25]"
                                                            : "bg-[#fdf2ec] hover:bg-[#f9e8df]"
                                                        : darkMode
                                                          ? "hover:bg-[#2d2320]"
                                                          : "hover:bg-[#faf2ee]"
                                                }`}
                                            >
                                                <img
                                                    src={getSafeAvatarSrc(item.actor?.profileImage)}
                                                    onError={(e) => {
                                                        e.currentTarget.onerror = null;
                                                        e.currentTarget.src = "/Avatar.svg";
                                                    }}
                                                    alt={`${actorName} avatar`}
                                                    className="mt-0.5 h-9 w-9 shrink-0 rounded-full object-cover bg-[#efe2db]"
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-[13px] leading-snug">
                                                        <span className="font-semibold">
                                                            {actorName}
                                                        </span>{" "}
                                                        {getNotificationActionText(item.type)}
                                                    </p>
                                                    {snippet ? (
                                                        <p className={`mt-0.5 truncate text-xs ${mutedText}`}>
                                                            {snippet}
                                                        </p>
                                                    ) : null}
                                                    <p className={`mt-1 text-[11px] ${mutedText}`}>
                                                        {formatRelativeTime(item.createdAt)}
                                                    </p>
                                                </div>
                                                {!item.isRead ? (
                                                    <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#b53d1e]" />
                                                ) : null}
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                </div>
            ) : null}
        </div>
    );
}
