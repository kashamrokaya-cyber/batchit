import mongoConnect from "@/src/database/conntection";
import Group from "@/src/database/modals/group.schema";
import GroupMessage from "@/src/database/modals/groupMessage.schema";
import { getLoggedUser } from "@/src/lib/auth";
import { deleteCloudinaryAudio } from "@/src/lib/cloudinary";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

type RouteContext = {
    params: Promise<{ id: string; messageId: string }>;
};

export async function DELETE(_request: Request, { params }: RouteContext) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const { id, messageId } = await params;
        if (
            !mongoose.Types.ObjectId.isValid(id) ||
            !mongoose.Types.ObjectId.isValid(messageId)
        ) {
            return NextResponse.json(
                { message: "Invalid group or message id" },
                { status: 400 }
            );
        }

        await mongoConnect();
        const myId = String(loggedUser.userId);

        const group = await Group.findById(id)
            .select("members")
            .lean<{ _id: mongoose.Types.ObjectId; members: mongoose.Types.ObjectId[] }>();

        if (!group) {
            return NextResponse.json({ message: "Group not found" }, { status: 404 });
        }

        const isMember = group.members.some((m) => m.toString() === myId);
        if (!isMember) {
            return NextResponse.json(
                { message: "You are not a member of this group" },
                { status: 403 }
            );
        }

        const groupMessage = await GroupMessage.findOne({
            _id: messageId,
            group: id,
        });
        if (!groupMessage) {
            return NextResponse.json({ message: "Message not found" }, { status: 404 });
        }

        if (groupMessage.sender.toString() !== myId) {
            return NextResponse.json(
                { message: "You can only delete messages you sent" },
                { status: 403 }
            );
        }

        const audioUrl =
            typeof groupMessage.audioUrl === "string" ? groupMessage.audioUrl : "";

        await groupMessage.deleteOne();
        if (audioUrl) {
            await deleteCloudinaryAudio(audioUrl);
        }

        return NextResponse.json({
            message: "Group message deleted",
            data: {
                _id: messageId,
                group: id,
            },
        });
    } catch (error) {
        console.error("Deleting group message failed:", error);
        return NextResponse.json(
            { message: "Could not delete group message" },
            { status: 500 }
        );
    }
}
