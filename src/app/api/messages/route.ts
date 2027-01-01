import mongoConnect from "@/src/database/conntection";
import Friendship from "@/src/database/modals/friendship.schema";
import Message from "@/src/database/modals/message.schema";
import User from "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import { sendPushToUser } from "@/src/lib/push";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

type SafeUser = {
    _id: mongoose.Types.ObjectId;
    username: string;
    email?: string;
    profileImage?: string;
    neighborhood?: string;
    isDeactivated?: boolean;
};

function buildHandle(username: string, email?: string): string {
    if (email) {
        const localPart = email.split("@")[0]?.toLowerCase().replace(/\s+/g, ".");
        if (localPart) return `@${localPart}`;
    }
    return `@${username.toLowerCase().replace(/\s+/g, ".")}`;
}

function formatCallPreview(
    callType?: string,
    callStatus?: string
): string {
    if (!callType || !callStatus) return "";
    const label = callType === "video" ? "video call" : "voice call";
    if (callStatus === "missed") return `Missed ${label}`;
    if (callStatus === "declined") return `Declined ${label}`;
    return `${callType === "video" ? "Video" : "Voice"} call ended`;
}

export async function GET() {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        await mongoConnect();
        const myId = String(loggedUser.userId);
        const myObjId = new mongoose.Types.ObjectId(myId);

        const [messages, friendships] = await Promise.all([
            Message.find({
                $or: [{ sender: myObjId }, { receiver: myObjId }],
            })
                .sort({ createdAt: -1 })
                .lean<
                    Array<{
                        _id: mongoose.Types.ObjectId;
                        sender: mongoose.Types.ObjectId;
                        receiver: mongoose.Types.ObjectId;
                        text: string;
                        audioUrl?: string;
                        audioDuration?: number;
                        callType?: "" | "audio" | "video";
                        callStatus?: "" | "missed" | "declined" | "ended";
                        callDuration?: number;
                        isRead: boolean;
                        createdAt: Date;
                    }>
                >(),
            Friendship.find({
                status: "accepted",
                $or: [{ requester: myObjId }, { recipient: myObjId }],
            })
                .select("requester recipient")
                .lean<
                    Array<{
                        requester: mongoose.Types.ObjectId;
                        recipient: mongoose.Types.ObjectId;
                    }>
                >(),
        ]);

        const peerIdSet = new Set<string>();
        const lastMessageMap = new Map<
            string,
            { text: string; createdAt: Date; senderId: string }
        >();
        const unreadCountMap = new Map<string, number>();

        for (const msg of messages) {
            const senderId = msg.sender.toString();
            const receiverId = msg.receiver.toString();
            const peerId = senderId === myId ? receiverId : senderId;

            peerIdSet.add(peerId);

            if (!lastMessageMap.has(peerId)) {
                lastMessageMap.set(peerId, {
                    text:
                        msg.text ||
                        (msg.audioUrl ? "Voice message" : "") ||
                        formatCallPreview(msg.callType, msg.callStatus),
                    createdAt: msg.createdAt,
                    senderId,
                });
            }

            if (receiverId === myId && !msg.isRead) {
                unreadCountMap.set(peerId, (unreadCountMap.get(peerId) ?? 0) + 1);
            }
        }

        for (const row of friendships) {
            const reqId = row.requester.toString();
            const recId = row.recipient.toString();
            peerIdSet.add(reqId === myId ? recId : reqId);
        }

        const peerIds = Array.from(peerIdSet).filter((id) =>
            mongoose.Types.ObjectId.isValid(id)
        );

        const users = peerIds.length
            ? await User.find({
                  _id: { $in: peerIds },
                  isDeactivated: { $ne: true },
              })
                  .select("username email profileImage neighborhood")
                  .lean<SafeUser[]>()
            : [];

        const threads = users
            .map((user) => {
                const id = user._id.toString();
                const lastMessage = lastMessageMap.get(id) ?? null;
                return {
                    user: {
                        _id: id,
                        username: user.username,
                        handle: buildHandle(user.username, user.email),
                        profileImage: user.profileImage || "/Avatar.svg",
                        neighborhood: user.neighborhood || "",
                    },
                    lastMessage,
                    unreadCount: unreadCountMap.get(id) ?? 0,
                };
            })
            .sort((a, b) => {
                const tA = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
                const tB = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
                return tB - tA;
            });

        // Also return total unread count for the header badge
        const totalUnread = threads.reduce((sum, t) => sum + t.unreadCount, 0);

        return NextResponse.json({
            message: "Message threads fetched",
            data: {
                threads,
                totalUnread,
            },
        });
    } catch (error) {
        console.error("Fetching message threads failed:", error);
        return NextResponse.json(
            { message: "Could not fetch messages" },
            { status: 500 }
        );
    }
}

export async function POST(request: Request) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const body = (await request.json()) as {
            receiverId?: string;
            text?: string;
            audioUrl?: string;
            audioDuration?: number;
            callType?: string;
            callStatus?: string;
            callDuration?: number;
        };

        const receiverId = body.receiverId ?? "";
        const text = typeof body.text === "string" ? body.text.trim() : "";
        const audioUrl =
            typeof body.audioUrl === "string" ? body.audioUrl.trim() : "";
        const audioDuration =
            typeof body.audioDuration === "number" && Number.isFinite(body.audioDuration)
                ? Math.max(0, Math.round(body.audioDuration))
                : 0;
        const callType =
            body.callType === "audio" || body.callType === "video"
                ? body.callType
                : "";
        const callStatus =
            body.callStatus === "missed" ||
            body.callStatus === "declined" ||
            body.callStatus === "ended"
                ? body.callStatus
                : "";
        const callDuration =
            typeof body.callDuration === "number" && Number.isFinite(body.callDuration)
                ? Math.max(0, Math.round(body.callDuration))
                : 0;
        const isCallEvent = Boolean(callType && callStatus);

        if (!mongoose.Types.ObjectId.isValid(receiverId)) {
            return NextResponse.json(
                { message: "Valid receiver is required" },
                { status: 400 }
            );
        }

        if (receiverId === String(loggedUser.userId)) {
            return NextResponse.json(
                { message: "You cannot message yourself" },
                { status: 400 }
            );
        }

        if (!text && !audioUrl && !isCallEvent) {
            return NextResponse.json(
                { message: "Message text or voice recording is required" },
                { status: 400 }
            );
        }

        if (text.length > 2000) {
            return NextResponse.json(
                { message: "Message must be 2000 characters or fewer" },
                { status: 400 }
            );
        }

        if (audioUrl && !/^https?:\/\//i.test(audioUrl)) {
            return NextResponse.json(
                { message: "Invalid audio URL" },
                { status: 400 }
            );
        }

        await mongoConnect();

        const receiverExists = await User.exists({
            _id: receiverId,
            isDeactivated: { $ne: true },
        });
        if (!receiverExists) {
            return NextResponse.json({ message: "User not found" }, { status: 404 });
        }

        const created = await Message.create({
            sender: String(loggedUser.userId),
            receiver: receiverId,
            text,
            audioUrl,
            audioDuration,
            callType,
            callStatus,
            callDuration,
            isRead: false,
        });

        try {
            const senderDoc = await User.findById(loggedUser.userId)
                .select("username")
                .lean<{ username?: string }>();
            const senderName = senderDoc?.username || "A friend";
            const pushBody = text
                ? text.slice(0, 120)
                : audioUrl
                  ? "Sent a voice message"
                  : formatCallPreview(callType, callStatus) || "New message";

            void sendPushToUser(receiverId, {
                title: isCallEvent ? `${senderName}` : `${senderName}`,
                body: pushBody,
                data: {
                    type: "message",
                    senderId: String(loggedUser.userId),
                },
            });
        } catch (pushErr) {
            console.error("Push dispatch failed for message:", pushErr);
        }

        return NextResponse.json(
            {
                message: "Message sent",
                data: {
                    _id: created._id.toString(),
                    sender: created.sender.toString(),
                    receiver: created.receiver.toString(),
                    text: created.text,
                    audioUrl: created.audioUrl || "",
                    audioDuration: created.audioDuration || 0,
                    callType: created.callType || "",
                    callStatus: created.callStatus || "",
                    callDuration: created.callDuration || 0,
                    isRead: created.isRead,
                    createdAt: created.createdAt,
                },
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("Sending message failed:", error);
        return NextResponse.json(
            { message: "Could not send message" },
            { status: 500 }
        );
    }
}
