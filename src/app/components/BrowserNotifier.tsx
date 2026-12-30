'use client'

import { useEffect, useRef } from "react";
import { getSocket } from "@/src/lib/socket";

type ProfileResponse = {
    data?: {
        _id: string;
        username?: string;
    };
};

type NotificationItem = {
    _id: string;
    type: string;
    isRead: boolean;
    actor?: { _id: string; username: string; profileImage?: string } | null;
    post?: { _id: string; title?: string } | null;
};

type NotificationsResponse = {
    data?: {
        notifications: NotificationItem[];
    };
};

function getNotificationCopy(item: NotificationItem): { title: string; body: string } {
    const actor = item.actor?.username || "Someone";
    switch (item.type) {
        case "friend_request":
            return { title: "New friend request", body: `${actor} sent you a friend request` };
        case "friend_accepted":
            return { title: "Friend request accepted", body: `${actor} accepted your friend request` };
        case "post_like":
            return { title: "New like", body: `${actor} liked your post` };
        case "post_comment":
            return { title: "New comment", body: `${actor} commented on your post` };
        case "comment_reply":
            return { title: "New reply", body: `${actor} replied to your comment` };
        case "comment_like":
            return { title: "New like", body: `${actor} liked your comment` };
        case "new_post":
        default:
            return {
                title: "New post",
                body: item.post?.title ? `${actor}: ${item.post.title}` : `${actor} shared a new post`,
            };
    }
}

function showBrowserNotification(
    title: string,
    body: string,
    targetUrl: string,
    tag: string
) {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    try {
        const notif = new Notification(title, {
            body,
            icon: "/favicon.ico",
            tag,
        });
        notif.onclick = () => {
            window.focus();
            if (window.location.pathname + window.location.search !== targetUrl) {
                window.location.href = targetUrl;
            }
            notif.close();
        };
    } catch {
        // Ignore browser restriction errors
    }
}

export default function BrowserNotifier() {
    const userIdRef = useRef<string | null>(null);
    const seenNotifIdsRef = useRef<Set<string>>(new Set());
    const hasSeededNotifsRef = useRef(false);

    useEffect(() => {
        if (typeof window === "undefined") return;

        // Request permission on first user interaction (required by modern browsers)
        const requestPermissionOnce = () => {
            if ("Notification" in window && Notification.permission === "default") {
                void Notification.requestPermission().catch(() => {});
            }
            window.removeEventListener("click", requestPermissionOnce);
        };

        if ("Notification" in window && Notification.permission === "default") {
            window.addEventListener("click", requestPermissionOnce, { once: true });
        }

        let active = true;
        let pollTimer: ReturnType<typeof setInterval> | null = null;
        let cleanupSocket: (() => void) | null = null;

        const pollNotifications = async () => {
            try {
                const res = await fetch("/api/notifications");
                if (!res.ok) return;
                const json = (await res.json()) as NotificationsResponse;
                const list = json.data?.notifications ?? [];

                // Seed existing notifications on first load so we never spam old ones
                if (!hasSeededNotifsRef.current) {
                    for (const item of list) {
                        seenNotifIdsRef.current.add(item._id);
                    }
                    hasSeededNotifsRef.current = true;
                    return;
                }

                for (const item of list) {
                    if (seenNotifIdsRef.current.has(item._id)) continue;
                    seenNotifIdsRef.current.add(item._id);
                    if (item.isRead) continue;

                    const { title, body } = getNotificationCopy(item);
                    const targetUrl = item.post?._id
                        ? `/dashboard?postId=${item.post._id}`
                        : item.actor?._id
                          ? `/users/${item.actor._id}`
                          : "/dashboard";
                    showBrowserNotification(title, body, targetUrl, `notif-${item._id}`);
                }
            } catch {
                // Non-blocking background poll
            }
        };

        const init = async () => {
            try {
                const res = await fetch("/api/profile");
                if (!res.ok) return;
                const json = (await res.json()) as ProfileResponse;
                const myId = json.data?._id;
                if (!active || !myId) return;

                userIdRef.current = String(myId);

                const socket = getSocket();
                socket.emit("user:online", myId);

                const handleConnect = () => {
                    if (userIdRef.current) {
                        socket.emit("user:online", userIdRef.current);
                    }
                };

                const handleNewMessage = (msg: {
                    _id: string;
                    sender: string;
                    receiver: string;
                    text?: string;
                    audioUrl?: string;
                    callType?: string;
                    callStatus?: string;
                }) => {
                    if (!userIdRef.current || msg.receiver !== userIdRef.current) return;
                    if (msg.callType && msg.callStatus) return;

                    const onMessagesPage = window.location.pathname.startsWith("/messages");
                    if (!document.hidden && onMessagesPage) return;

                    const body = msg.text || (msg.audioUrl ? "Sent a voice message" : "New message");
                    showBrowserNotification(
                        "New message on Batchit",
                        body,
                        "/messages",
                        `msg-${msg._id}`
                    );
                };

                const handleGroupMessage = (msg: {
                    _id: string;
                    sender?: { _id: string; username?: string } | null;
                    text?: string;
                    audioUrl?: string;
                }) => {
                    if (!userIdRef.current || msg.sender?._id === userIdRef.current) return;

                    const onMessagesPage = window.location.pathname.startsWith("/messages");
                    if (!document.hidden && onMessagesPage) return;

                    const senderName = msg.sender?.username || "Someone";
                    const content = msg.text || (msg.audioUrl ? "sent a voice message" : "sent a message");
                    showBrowserNotification(
                        "New group message",
                        `${senderName}: ${content}`,
                        "/messages",
                        `gmsg-${msg._id}`
                    );
                };

                const handleCallOffer = (payload: {
                    from?: string;
                    fromUser?: { username?: string };
                    callType?: "audio" | "video";
                }) => {
                    const onMessagesPage = window.location.pathname.startsWith("/messages");
                    if (!document.hidden && onMessagesPage) return;

                    const caller = payload.fromUser?.username || "A friend";
                    const kind = payload.callType === "video" ? "video" : "voice";
                    showBrowserNotification(
                        `Incoming ${kind} call`,
                        `${caller} is calling you on Batchit`,
                        "/messages",
                        `call-${payload.from || "incoming"}`
                    );
                };

                const handleGroupCallIncoming = (payload: {
                    groupId?: string;
                    groupName?: string;
                    callType?: "audio" | "video";
                    fromUser?: { _id?: string; username?: string };
                }) => {
                    if (!userIdRef.current || payload.fromUser?._id === userIdRef.current) return;

                    const onMessagesPage = window.location.pathname.startsWith("/messages");
                    if (!document.hidden && onMessagesPage) return;

                    const caller = payload.fromUser?.username || "A friend";
                    const group = payload.groupName || "your group";
                    const kind = payload.callType === "video" ? "video" : "voice";
                    showBrowserNotification(
                        `Incoming group ${kind} call`,
                        `${caller} started a call in ${group}`,
                        "/messages",
                        `gcall-${payload.groupId || "incoming"}`
                    );
                };

                socket.on("connect", handleConnect);
                socket.on("message:new", handleNewMessage);
                socket.on("group:message:new", handleGroupMessage);
                socket.on("call:offer", handleCallOffer);
                socket.on("group:call:incoming", handleGroupCallIncoming);

                cleanupSocket = () => {
                    socket.off("connect", handleConnect);
                    socket.off("message:new", handleNewMessage);
                    socket.off("group:message:new", handleGroupMessage);
                    socket.off("call:offer", handleCallOffer);
                    socket.off("group:call:incoming", handleGroupCallIncoming);
                };

                void pollNotifications();
                pollTimer = setInterval(() => {
                    void pollNotifications();
                }, 25000);
            } catch {
                // User not logged in or network error
            }
        };

        void init();

        return () => {
            active = false;
            window.removeEventListener("click", requestPermissionOnce);
            if (pollTimer) clearInterval(pollTimer);
            cleanupSocket?.();
        };
    }, []);

    return null;
}
