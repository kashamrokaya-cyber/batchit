import mongoConnect from "@/src/database/conntection";
import Friendship from "@/src/database/modals/friendship.schema";
import Notification from "@/src/database/modals/notification.schema";
import User from "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import { sendPushToUser } from "@/src/lib/push";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

type RequestBody = {
    recipientId?: string;
};

export async function POST(request: Request) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const body: RequestBody = await request.json();
        const recipientId = body.recipientId;

        if (!recipientId || !mongoose.Types.ObjectId.isValid(recipientId)) {
            return NextResponse.json(
                { message: "Valid recipient user is required" },
                { status: 400 }
            );
        }

        if (recipientId === loggedUser.userId) {
            return NextResponse.json(
                { message: "You cannot send a friend request to yourself" },
                { status: 400 }
            );
        }

        await mongoConnect();

        const recipientExists = await User.exists({ _id: recipientId });
        if (!recipientExists) {
            return NextResponse.json({ message: "User not found" }, { status: 404 });
        }

        const existing = await Friendship.findOne({
            $or: [
                { requester: loggedUser.userId, recipient: recipientId },
                { requester: recipientId, recipient: loggedUser.userId },
            ],
        }).lean<{ _id: mongoose.Types.ObjectId; status: string }>();

        if (existing) {
            return NextResponse.json(
                {
                    message:
                        existing.status === "accepted"
                            ? "You are already friends"
                            : "A friend request already exists",
                },
                { status: 409 }
            );
        }

        const created = await Friendship.create({
            requester: loggedUser.userId,
            recipient: recipientId,
            status: "pending",
        });

        try {
            await Notification.create({
                recipient: recipientId,
                actor: String(loggedUser.userId),
                type: "friend_request",
                isRead: false,
            });
            const actorDoc = await User.findById(loggedUser.userId)
                .select("username")
                .lean<{ username?: string }>();
            void sendPushToUser(recipientId, {
                title: "New friend request",
                body: `${actorDoc?.username || "Someone"} sent you a friend request`,
                data: { type: "friend_request", userId: String(loggedUser.userId) },
            });
        } catch (notifyError) {
            console.error("Could not create friend request notification:", notifyError);
        }

        return NextResponse.json(
            {
                message: "Friend request sent",
                data: created,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("Sending friend request failed:", error);
        return NextResponse.json(
            { message: "Could not send friend request" },
            { status: 500 }
        );
    }
}
