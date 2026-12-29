import mongoConnect from "@/src/database/conntection";
import Message from "@/src/database/modals/message.schema";
import { getLoggedUser } from "@/src/lib/auth";
import { deleteCloudinaryAudio } from "@/src/lib/cloudinary";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

type RouteContext = {
    params: Promise<{ messageId: string }>;
};

export async function DELETE(_request: Request, { params }: RouteContext) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const { messageId } = await params;
        if (!mongoose.Types.ObjectId.isValid(messageId)) {
            return NextResponse.json({ message: "Invalid message id" }, { status: 400 });
        }

        await mongoConnect();
        const myId = String(loggedUser.userId);

        const message = await Message.findById(messageId);
        if (!message) {
            return NextResponse.json({ message: "Message not found" }, { status: 404 });
        }

        if (message.sender.toString() !== myId) {
            return NextResponse.json(
                { message: "You can only delete messages you sent" },
                { status: 403 }
            );
        }

        const sender = message.sender.toString();
        const receiver = message.receiver.toString();
        const audioUrl = typeof message.audioUrl === "string" ? message.audioUrl : "";

        await message.deleteOne();
        if (audioUrl) {
            await deleteCloudinaryAudio(audioUrl);
        }

        return NextResponse.json({
            message: "Message deleted",
            data: {
                _id: messageId,
                sender,
                receiver,
            },
        });
    } catch (error) {
        console.error("Deleting message failed:", error);
        return NextResponse.json(
            { message: "Could not delete message" },
            { status: 500 }
        );
    }
}
