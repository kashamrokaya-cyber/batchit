'use client'

import { useState, type FormEvent } from "react";
import { toast } from "react-toastify";

export type GroupMemberOption = {
    _id: string;
    username: string;
    profileImage?: string;
    neighborhood?: string;
};

export type ChatGroup = {
    _id: string;
    name: string;
    creator: string;
    members: GroupMemberOption[];
    lastMessage: {
        text: string;
        createdAt: string;
    } | null;
};

function getSafeAvatarSrc(profileImage?: string): string {
    if (!profileImage || profileImage === "/default-avatar.svg") {
        return "/Avatar.svg";
    }
    return profileImage;
}

type CreateGroupModalProps = {
    friends: GroupMemberOption[];
    darkMode: boolean;
    onClose: () => void;
    onCreated: (group: ChatGroup) => void;
};

export default function CreateGroupModal({
    friends,
    darkMode,
    onClose,
    onCreated,
}: CreateGroupModalProps) {
    const [name, setName] = useState("");
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [isCreating, setIsCreating] = useState(false);

    const toggleMember = (id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const trimmedName = name.trim();
        if (!trimmedName) {
            toast.error("Enter a group name");
            return;
        }
        if (selectedIds.size === 0) {
            toast.error("Select at least one friend");
            return;
        }

        setIsCreating(true);
        try {
            const response = await fetch("/api/groups", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: trimmedName,
                    memberIds: Array.from(selectedIds),
                }),
            });
            const result = (await response.json()) as {
                data?: ChatGroup;
                message?: string;
            };

            if (!response.ok || !result.data) {
                toast.error(result.message || "Could not create group");
                return;
            }

            toast.success(`Group "${result.data.name}" created!`);
            onCreated(result.data);
            onClose();
        } catch {
            toast.error("Could not create group. Please try again.");
        } finally {
            setIsCreating(false);
        }
    };

    const cardClass = darkMode
        ? "border-[#3a2f2b] bg-[#241c19] text-[#f4eae4]"
        : "border-[#efe2db] bg-white text-[#2b201c]";
    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Create group chat"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
            <form
                onSubmit={handleSubmit}
                className={`w-full max-w-md rounded-2xl border p-6 shadow-xl ${cardClass}`}
            >
                <h3 className="font-serif text-[23px] font-semibold">
                    Create a group
                </h3>
                <p className={`mt-1 text-xs ${mutedText}`}>
                    Chat, voice call, or video call with multiple friends together.
                </p>

                <div className="mt-4 space-y-1.5">
                    <label htmlFor="group-name" className="block text-[13px] font-semibold">
                        Group name
                    </label>
                    <input
                        id="group-name"
                        type="text"
                        maxLength={80}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Oakwood Kiln Group"
                        autoFocus
                        className={`h-10 w-full rounded-xl border px-3.5 text-sm outline-none transition-colors ${
                            darkMode
                                ? "border-[#3c302c] bg-[#2c221f] text-[#f4eae4] placeholder:text-[#9c877f] focus:border-[#8f2d14]"
                                : "border-[#f0e2db] bg-[#fbf4f0] text-[#2b201c] placeholder:text-[#8f7970] focus:border-[#d5b5a7]"
                        }`}
                    />
                </div>

                <div className="mt-4 space-y-2">
                    <p className="text-[13px] font-semibold">
                        Add friends ({selectedIds.size} selected)
                    </p>
                    <div
                        className={`max-h-[220px] space-y-1 overflow-y-auto rounded-xl border p-2 ${
                            darkMode ? "border-[#3a2f2b] bg-[#1e1714]" : "border-[#f0e2db] bg-[#fcf8f5]"
                        }`}
                    >
                        {friends.length === 0 ? (
                            <p className={`px-2 py-4 text-center text-xs ${mutedText}`}>
                                Add mutual friends first to invite them to a group.
                            </p>
                        ) : (
                            friends.map((friend) => {
                                const checked = selectedIds.has(friend._id);
                                return (
                                    <button
                                        key={friend._id}
                                        type="button"
                                        onClick={() => toggleMember(friend._id)}
                                        className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                            checked
                                                ? darkMode
                                                    ? "bg-[#3d2922]"
                                                    : "bg-[#fbebe5]"
                                                : darkMode
                                                  ? "hover:bg-[#2d2320]"
                                                  : "hover:bg-[#f6ece6]"
                                        }`}
                                    >
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <img
                                                src={getSafeAvatarSrc(friend.profileImage)}
                                                onError={(e) => {
                                                    e.currentTarget.onerror = null;
                                                    e.currentTarget.src = "/Avatar.svg";
                                                }}
                                                alt={friend.username}
                                                className="h-8 w-8 shrink-0 rounded-full object-cover bg-[#efe2db]"
                                            />
                                            <span className="truncate text-[13px] font-medium">
                                                {friend.username}
                                            </span>
                                        </div>
                                        <span
                                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                                                checked
                                                    ? "border-[#8f2d14] bg-[#8f2d14] text-white"
                                                    : darkMode
                                                      ? "border-[#5a4740]"
                                                      : "border-[#d8c4b8]"
                                            }`}
                                        >
                                            {checked ? "✓" : ""}
                                        </span>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>

                <div className="mt-5 flex justify-end gap-2.5">
                    <button
                        type="button"
                        disabled={isCreating}
                        onClick={onClose}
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
                        disabled={isCreating || !name.trim() || selectedIds.size === 0}
                        className="rounded-full bg-[#8f2d14] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#762410] disabled:opacity-50 cursor-pointer"
                    >
                        {isCreating ? "Creating..." : "Create group"}
                    </button>
                </div>
            </form>
        </div>
    );
}
