'use client'

import Link from "next/link";
import { useState } from "react";
import { toast } from "react-toastify";

export type FriendUser = {
    _id: string;
    username: string;
    email?: string;
    profileImage?: string;
    neighborhood?: string;
};

export type FriendEntry = {
    friendshipId: string;
    user: FriendUser;
};

export type FriendsData = {
    friends: FriendEntry[];
    incomingRequests: FriendEntry[];
    outgoingRequests: FriendEntry[];
    suggestions: FriendUser[];
};

function getSafeAvatarSrc(profileImage?: string): string {
    if (!profileImage || profileImage === "/default-avatar.svg") {
        return "/Avatar.svg";
    }
    return profileImage;
}

function getHandle(user: FriendUser): string {
    if (user.email) {
        const localPart = user.email.split("@")[0]?.toLowerCase().replace(/\s+/g, ".");
        if (localPart) return `@${localPart}`;
    }
    return `@${user.username.toLowerCase().replace(/\s+/g, ".")}`;
}

type FriendsPanelProps = {
    data: FriendsData | null;
    isLoading: boolean;
    darkMode: boolean;
    mode: "dashboard" | "profile";
    onRefresh: () => Promise<void>;
};

export default function FriendsPanel({
    data,
    isLoading,
    darkMode,
    mode,
    onRefresh,
}: FriendsPanelProps) {
    const [busyId, setBusyId] = useState<string | null>(null);

    const cardClass =
        mode === "profile"
            ? darkMode
                ? "border-[#3a2f2b] bg-[#2a201c] text-[#f4eae4]"
                : "border-[#f1e2da] bg-[#fdf2ec] text-[#2b201c]"
            : darkMode
              ? "border-[#3a2f2b] bg-[#241c19] text-[#f4eae4]"
              : "border-[#efe2db] bg-white text-[#2b201c]";

    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";

    const sendRequest = async (recipientId: string) => {
        setBusyId(recipientId);
        try {
            const response = await fetch("/api/friends/request", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ recipientId }),
            });
            const result = await response.json();
            if (!response.ok) {
                toast.error(result.message || "Could not send request");
                return;
            }
            toast.success("Friend request sent");
            await onRefresh();
        } catch {
            toast.error("Could not send request. Please try again.");
        } finally {
            setBusyId(null);
        }
    };

    const acceptRequest = async (friendshipId: string) => {
        setBusyId(friendshipId);
        try {
            const response = await fetch(`/api/friends/${friendshipId}`, {
                method: "PATCH",
            });
            const result = await response.json();
            if (!response.ok) {
                toast.error(result.message || "Could not accept request");
                return;
            }
            toast.success("Friend request accepted!");
            await onRefresh();
        } catch {
            toast.error("Could not accept request. Please try again.");
        } finally {
            setBusyId(null);
        }
    };

    const removeConnection = async (friendshipId: string, label: string) => {
        setBusyId(friendshipId);
        try {
            const response = await fetch(`/api/friends/${friendshipId}`, {
                method: "DELETE",
            });
            const result = await response.json();
            if (!response.ok) {
                toast.error(result.message || `Could not ${label.toLowerCase()}`);
                return;
            }
            toast.success(result.message || "Updated");
            await onRefresh();
        } catch {
            toast.error("Something went wrong. Please try again.");
        } finally {
            setBusyId(null);
        }
    };

    const friends = data?.friends ?? [];
    const incoming = data?.incomingRequests ?? [];
    const outgoing = data?.outgoingRequests ?? [];
    const suggestions = data?.suggestions ?? [];

    return (
        <div
            className={`rounded-2xl border p-5 shadow-[0_2px_12px_rgba(48,29,21,0.03)] space-y-5 ${cardClass}`}
        >
            {/* Incoming friend requests */}
            {incoming.length > 0 ? (
                <div>
                    <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#8f2d14]">
                        Friend requests ({incoming.length})
                    </h3>
                    <ul className="mt-3 space-y-3">
                        {incoming.map(({ friendshipId, user }) => (
                            <li key={friendshipId} className="space-y-2">
                                <Link href={`/users/${user._id}`} className="flex items-center gap-2.5 group">
                                    <img
                                        src={getSafeAvatarSrc(user.profileImage)}
                                        onError={(e) => {
                                            e.currentTarget.onerror = null;
                                            e.currentTarget.src = "/Avatar.svg";
                                        }}
                                        alt={`${user.username} avatar`}
                                        className="h-9 w-9 shrink-0 rounded-full object-cover bg-[#efe2db] transition-opacity group-hover:opacity-90"
                                    />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-[13px] font-semibold leading-tight group-hover:underline">
                                            {user.username}
                                        </p>
                                        <p className={`truncate text-[11px] ${mutedText}`}>
                                            {getHandle(user)}
                                        </p>
                                    </div>
                                </Link>
                                <div className="flex gap-2 pl-11">
                                    <button
                                        type="button"
                                        disabled={busyId === friendshipId}
                                        onClick={() => acceptRequest(friendshipId)}
                                        className="rounded-full bg-[#8f2d14] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#762410] disabled:opacity-50 cursor-pointer"
                                    >
                                        Accept
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busyId === friendshipId}
                                        onClick={() => removeConnection(friendshipId, "decline")}
                                        className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                                            darkMode
                                                ? "border-[#4b3831] text-[#dfd0c9] hover:bg-[#362b26]"
                                                : "border-[#e3d2c8] text-[#5e4a43] hover:bg-[#f6ece6]"
                                        }`}
                                    >
                                        Decline
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : null}

            {/* Mutual friends */}
            <div>
                <h3
                    className={
                        mode === "profile"
                            ? "font-serif text-[20px] font-semibold leading-tight"
                            : "text-[13px] font-semibold uppercase tracking-wide text-[#8b756d]"
                    }
                >
                    {mode === "profile"
                        ? `Friends (${friends.length})`
                        : `Your friends (${friends.length})`}
                </h3>

                {isLoading ? (
                    <p className={`mt-3 text-xs ${mutedText}`}>Loading...</p>
                ) : friends.length === 0 ? (
                    <p className={`mt-3 text-xs ${mutedText}`}>
                        No mutual friends yet.
                    </p>
                ) : (
                    <ul className="mt-3 space-y-3">
                        {friends.map(({ friendshipId, user }) => (
                            <li
                                key={friendshipId}
                                className="flex items-center justify-between gap-2.5"
                            >
                                <Link href={`/users/${user._id}`} className="flex min-w-0 items-center gap-2.5 group">
                                    <img
                                        src={getSafeAvatarSrc(user.profileImage)}
                                        onError={(e) => {
                                            e.currentTarget.onerror = null;
                                            e.currentTarget.src = "/Avatar.svg";
                                        }}
                                        alt={`${user.username} avatar`}
                                        className="h-9 w-9 shrink-0 rounded-full object-cover bg-[#efe2db] transition-opacity group-hover:opacity-90"
                                    />
                                    <div className="min-w-0">
                                        <p className="truncate text-[13px] font-semibold leading-tight group-hover:underline">
                                            {user.username}
                                        </p>
                                        <p className={`truncate text-[11px] ${mutedText}`}>
                                            {user.neighborhood || getHandle(user)}
                                        </p>
                                    </div>
                                </Link>
                                <button
                                    type="button"
                                    disabled={busyId === friendshipId}
                                    onClick={() => removeConnection(friendshipId, "unfriend")}
                                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 cursor-pointer ${mutedText} hover:text-[#b53d1e]`}
                                >
                                    Unfriend
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* Outgoing pending requests */}
            {outgoing.length > 0 ? (
                <div>
                    <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#8b756d]">
                        Sent requests
                    </h3>
                    <ul className="mt-3 space-y-2.5">
                        {outgoing.map(({ friendshipId, user }) => (
                            <li
                                key={friendshipId}
                                className="flex items-center justify-between gap-2"
                            >
                                <Link href={`/users/${user._id}`} className="flex min-w-0 items-center gap-2.5 group">
                                    <img
                                        src={getSafeAvatarSrc(user.profileImage)}
                                        onError={(e) => {
                                            e.currentTarget.onerror = null;
                                            e.currentTarget.src = "/Avatar.svg";
                                        }}
                                        alt={`${user.username} avatar`}
                                        className="h-8 w-8 shrink-0 rounded-full object-cover bg-[#efe2db] transition-opacity group-hover:opacity-90"
                                    />
                                    <p className="truncate text-[13px] font-medium group-hover:underline">
                                        {user.username}
                                    </p>
                                </Link>
                                <button
                                    type="button"
                                    disabled={busyId === friendshipId}
                                    onClick={() => removeConnection(friendshipId, "cancel")}
                                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                                        darkMode
                                            ? "border-[#4b3831] text-[#dfd0c9] hover:bg-[#362b26]"
                                            : "border-[#e3d2c8] text-[#5e4a43] hover:bg-[#f6ece6]"
                                    }`}
                                >
                                    Cancel
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : null}

            {/* Discover neighbors (suggestions) */}
            {mode === "dashboard" && suggestions.length > 0 ? (
                <div>
                    <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#8b756d]">
                        Active neighbors
                    </h3>
                    <ul className="mt-3 space-y-3">
                        {suggestions.map((user) => (
                            <li
                                key={user._id}
                                className="flex items-center justify-between gap-2"
                            >
                                <Link href={`/users/${user._id}`} className="flex min-w-0 items-center gap-2.5 group">
                                    <img
                                        src={getSafeAvatarSrc(user.profileImage)}
                                        onError={(e) => {
                                            e.currentTarget.onerror = null;
                                            e.currentTarget.src = "/Avatar.svg";
                                        }}
                                        alt={`${user.username} avatar`}
                                        className="h-9 w-9 shrink-0 rounded-full object-cover bg-[#efe2db] transition-opacity group-hover:opacity-90"
                                    />
                                    <div className="min-w-0">
                                        <p className="truncate text-[13px] font-semibold leading-tight group-hover:underline">
                                            {user.username}
                                        </p>
                                        <p className={`truncate text-[11px] ${mutedText}`}>
                                            {user.neighborhood || getHandle(user)}
                                        </p>
                                    </div>
                                </Link>
                                <button
                                    type="button"
                                    disabled={busyId === user._id}
                                    onClick={() => sendRequest(user._id)}
                                    className="shrink-0 rounded-full bg-[#8f2d14] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#762410] disabled:opacity-50 cursor-pointer"
                                >
                                    Add
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : null}
        </div>
    );
}
