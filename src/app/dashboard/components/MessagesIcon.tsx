'use client'

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSocket } from "@/src/lib/socket";

type MessagesSummaryResponse = {
    data?: {
        totalUnread?: number;
    };
};

type MessagesIconProps = {
    darkMode: boolean;
    active?: boolean;
    userId?: string;
};

export default function MessagesIcon({
    darkMode,
    active = false,
    userId,
}: MessagesIconProps) {
    const [unreadCount, setUnreadCount] = useState(0);

    const fetchUnreadCount = useCallback(async () => {
        try {
            const response = await fetch("/api/messages");
            if (!response.ok) return;
            const result: MessagesSummaryResponse = await response.json();
            if (typeof result.data?.totalUnread === "number") {
                setUnreadCount(result.data.totalUnread);
            }
        } catch {
            // Keep existing count on transient error
        }
    }, []);

    useEffect(() => {
        void fetchUnreadCount();
        const interval = setInterval(() => {
            void fetchUnreadCount();
        }, 30000);

        const socket = getSocket();
        if (userId) {
            socket.emit("user:online", userId);
        }
        const handleNewMessage = () => {
            void fetchUnreadCount();
        };
        socket.on("message:new", handleNewMessage);

        return () => {
            clearInterval(interval);
            socket.off("message:new", handleNewMessage);
        };
    }, [fetchUnreadCount, userId]);

    return (
        <Link
            href="/messages"
            aria-label="Messages"
            title="Messages"
            className={`relative flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                active
                    ? "bg-[#fbebe5] text-[#8f2d14]"
                    : darkMode
                      ? "text-[#e5d5ce] hover:bg-[#2d2320]"
                      : "text-[#3f302b] hover:bg-[#f7efe9]"
            }`}
        >
            <svg
                className="h-[20px] w-[20px]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
            >
                <path d="M12 3C6.8 3 2.5 6.8 2.5 11.4c0 2.6 1.3 4.9 3.4 6.5V21l3-1.7c1 .3 2 .4 3.1.4 5.2 0 9.5-3.8 9.5-8.3S17.2 3 12 3z" />
                <path
                    d="M7.5 13.8l3.2-3.4 2.1 2.2 3.7-3.4-3.2 3.5-2.1-2.2-3.7 3.3z"
                    fill="currentColor"
                    stroke="none"
                />
            </svg>
            {unreadCount > 0 ? (
                <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#b53d1e] px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                </span>
            ) : null}
        </Link>
    );
}
