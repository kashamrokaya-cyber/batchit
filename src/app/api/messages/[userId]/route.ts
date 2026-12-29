import mongoConnect from "@/src/database/conntection";
import Message from "@/src/database/modals/message.schema";
import { getLoggedUser } from "@/src/lib/auth";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

type RouteContext = {
    params: Promise<{ userId: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const { userId: peerId } = await params;
        if (!mongoose.Types.ObjectId.isValid(peerId)) {
            return NextResponse.json({ message: "Invalid user id" }, { status: 400 });
        }

        await mongoConnect();
        const myId = String(loggedUser.userId);

        // Mark incoming unread messages from this peer as read
        await Message.updateMany(
            { sender: peerId, receiver: myId, isRead: false },
            { isRead: true }
        );

        const messages = await Message.find({
            $or: [
                { sender: myId, receiver: peerId },
                { sender: peerId, receiver: myId },
            ],
        })
            .sort({ createdAt: 1 })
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
            >();

        return NextResponse.json({
            message: "Conversation fetched",
            data: messages.map((msg) => ({
                _id: msg._id.toString(),
                sender: msg.sender.toString(),
                receiver: msg.receiver.toString(),
                text: msg.text,
                audioUrl: msg.audioUrl || "",
                audioDuration: msg.audioDuration || 0,
                callType: msg.callType || "",
                callStatus: msg.callStatus || "",
                callDuration: msg.callDuration || 0,
                isRead: msg.isRead,
                createdAt: msg.createdAt,
            })),
        });
    } catch (error) {
        console.error("Fetching conversation failed:", error);
        return NextResponse.json(
            { message: "Could not fetch conversation" },
            { status: 500 }
        );
    }
}
