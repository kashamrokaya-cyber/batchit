'use client'

import { useState, type FormEvent } from "react";
import { toast } from "react-toastify";
import type { ChatGroup } from "./CreateGroupModal";

function getSafeAvatarSrc(profileImage?: string): string {
    if (!profileImage || profileImage === "/default-avatar.svg") {
        return "/Avatar.svg";
    }
    return profileImage;
}

type GroupSettingsModalProps = {
    group: ChatGroup;
    currentUserId: string;
    darkMode: boolean;
    onClose: () => void;
    onRenamed: (groupId: string, newName: string) => void;
    onRemoved: (groupId: string) => void;
};

export default function GroupSettingsModal({
    group,
    currentUserId,
    darkMode,
    onClose,
    onRenamed,
    onRemoved,
}: GroupSettingsModalProps) {
    const isCreator = String(group.creator) === String(currentUserId);
    const [name, setName] = useState(group.name);
    const [isSaving, setIsSaving] = useState(false);
    const [confirmingDanger, setConfirmingDanger] = useState(false);
    const [isRemoving, setIsRemoving] = useState(false);

    const handleRename = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!isCreator) return;

        const trimmed = name.trim();
        if (!trimmed) {
            toast.error("Group name cannot be empty");
            return;
        }
        if (trimmed === group.name) {
            toast.info("No changes to save");
            return;
        }

        setIsSaving(true);
        try {
            const response = await fetch(`/api/groups/${group._id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: trimmed }),
            });
            const result = (await response.json()) as {
                message?: string;
                data?: { name?: string };
            };

            if (!response.ok) {
                toast.error(result.message || "Could not rename group");
                return;
            }

            onRenamed(group._id, result.data?.name || trimmed);
            toast.success("Group renamed");
            onClose();
        } catch {
            toast.error("Could not rename group. Please try again.");
        } finally {
            setIsSaving(false);
        }
    };

    const handleDeleteOrLeave = async () => {
        setIsRemoving(true);
        try {
            const response = await fetch(`/api/groups/${group._id}`, {
                method: "DELETE",
            });
            const result = (await response.json()) as { message?: string };

            if (!response.ok) {
                toast.error(result.message || "Action failed");
                return;
            }

            toast.success(isCreator ? "Group deleted" : "You left the group");
            onRemoved(group._id);
            onClose();
        } catch {
            toast.error("Could not update group. Please try again.");
        } finally {
            setIsRemoving(false);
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
            aria-label="Group settings"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
            <div className={`w-full max-w-md rounded-2xl border p-6 shadow-xl ${cardClass}`}>
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <h3 className="font-serif text-[23px] font-semibold">
                            Group settings
                        </h3>
                        <p className={`mt-0.5 text-xs ${mutedText}`}>
                            {group.members.length} members · {isCreator ? "You are the creator" : "Member"}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close group settings"
                        className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
                            darkMode ? "hover:bg-[#332722]" : "hover:bg-[#f7efe9]"
                        }`}
                    >
                        ✕
                    </button>
                </div>

                {/* Rename (creator only) */}
                {isCreator && (
                    <form onSubmit={handleRename} className="mt-5 space-y-2">
                        <label htmlFor="rename-group-input" className="block text-[13px] font-semibold">
                            Rename group
                        </label>
                        <div className="flex gap-2">
                            <input
                                id="rename-group-input"
                                type="text"
                                maxLength={80}
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Group name"
                                className={`h-10 flex-1 rounded-xl border px-3.5 text-sm outline-none transition-colors ${
                                    darkMode
                                        ? "border-[#3c302c] bg-[#2c221f] text-[#f4eae4] placeholder:text-[#9c877f] focus:border-[#8f2d14]"
                                        : "border-[#f0e2db] bg-[#fbf4f0] text-[#2b201c] placeholder:text-[#8f7970] focus:border-[#d5b5a7]"
                                }`}
                            />
                            <button
                                type="submit"
                                disabled={isSaving || !name.trim() || name.trim() === group.name}
                                className="rounded-xl bg-[#8f2d14] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#762410] disabled:opacity-50 cursor-pointer"
                            >
                                {isSaving ? "Saving..." : "Save"}
                            </button>
                        </div>
                    </form>
                )}

                {/* Members list */}
                <div className="mt-5 space-y-2">
                    <p className="text-[13px] font-semibold">
                        Members ({group.members.length})
                    </p>
                    <div
                        className={`max-h-[190px] space-y-1 overflow-y-auto rounded-xl border p-2 ${
                            darkMode ? "border-[#3a2f2b] bg-[#1e1714]" : "border-[#f0e2db] bg-[#fcf8f5]"
                        }`}
                    >
                        {group.members.map((member) => {
                            const memberIsCreator = String(member._id) === String(group.creator);
                            return (
                                <div
                                    key={member._id}
                                    className="flex items-center justify-between gap-2.5 rounded-lg px-2 py-1.5"
                                >
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <img
                                            src={getSafeAvatarSrc(member.profileImage)}
                                            onError={(e) => {
                                                e.currentTarget.onerror = null;
                                                e.currentTarget.src = "/Avatar.svg";
                                            }}
                                            alt={member.username}
                                            className="h-8 w-8 shrink-0 rounded-full object-cover bg-[#efe2db]"
                                        />
                                        <span className="truncate text-[13px] font-medium">
                                            {member.username}
                                            {String(member._id) === String(currentUserId) ? " (You)" : ""}
                                        </span>
                                    </div>
                                    {memberIsCreator && (
                                        <span className="shrink-0 rounded-full bg-[#8f2d14]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#8f2d14]">
                                            Creator
                                        </span>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Danger zone: Delete (creator) or Leave (member) */}
                <div
                    className={`mt-5 rounded-xl border p-3.5 ${
                        darkMode
                            ? "border-[#5a2b28] bg-[#2e1c1a]"
                            : "border-[#f2cbc7] bg-[#fdf2f1]"
                    }`}
                >
                    {!confirmingDanger ? (
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <p className="text-[13px] font-semibold text-[#b42318]">
                                    {isCreator ? "Delete group" : "Leave group"}
                                </p>
                                <p className={`text-[11.5px] ${mutedText}`}>
                                    {isCreator
                                        ? "Permanently deletes this group and all messages."
                                        : "You will stop receiving messages from this group."}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setConfirmingDanger(true)}
                                className="shrink-0 rounded-full bg-[#b42318] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#912018] cursor-pointer"
                            >
                                {isCreator ? "Delete" : "Leave"}
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-2.5">
                            <p className="text-xs font-semibold text-[#b42318]">
                                {isCreator
                                    ? `Delete "${group.name}" permanently for all members?`
                                    : `Leave "${group.name}"?`}
                            </p>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    disabled={isRemoving}
                                    onClick={() => setConfirmingDanger(false)}
                                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                        darkMode
                                            ? "border-[#4b3831] text-[#dfd0c9]"
                                            : "border-[#e8d6cc] text-[#4f3d37]"
                                    }`}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    disabled={isRemoving}
                                    onClick={handleDeleteOrLeave}
                                    className="rounded-full bg-[#b42318] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#912018] disabled:opacity-50 cursor-pointer"
                                >
                                    {isRemoving
                                        ? isCreator
                                            ? "Deleting..."
                                            : "Leaving..."
                                        : isCreator
                                          ? "Confirm delete"
                                          : "Confirm leave"}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
