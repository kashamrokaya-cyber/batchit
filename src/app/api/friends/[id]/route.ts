import mongoConnect from "@/src/database/conntection";
import Friendship from "@/src/database/modals/friendship.schema";
import Notification from "@/src/database/modals/notification.schema";
import User from "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import { sendPushToUser } from "@/src/lib/push";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

type RouteContext = {
    params: Promise<{ id: string }>;
};

export async function PATCH(_request: Request, { params }: RouteContext) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json(
                { message: "Invalid friendship id" },
                { status: 400 }
            );
        }

        await mongoConnect();

        const friendship = await Friendship.findById(id).lean<{
            _id: mongoose.Types.ObjectId;
            requester: mongoose.Types.ObjectId;
            recipient: mongoose.Types.ObjectId;
            status: "pending" | "accepted";
        }>();

        if (!friendship) {
            return NextResponse.json(
                { message: "Friend request not found" },
                { status: 404 }
            );
        }

        if (friendship.recipient.toString() !== loggedUser.userId) {
            return NextResponse.json(
                { message: "Only the recipient can accept this request" },
                { status: 403 }
            );
        }

        if (friendship.status === "accepted") {
            return NextResponse.json({
                message: "Already friends",
                data: friendship,
            });
        }

        const updated = await Friendship.findByIdAndUpdate(
            id,
            { status: "accepted" },
            { new: true }
        ).lean();

        try {
            await Notification.create({
                recipient: friendship.requester,
                actor: String(loggedUser.userId),
                type: "friend_accepted",
                isRead: false,
            });
            const actorDoc = await User.findById(loggedUser.userId)
                .select("username")
                .lean<{ username?: string }>();
            void sendPushToUser(friendship.requester.toString(), {
                title: "Friend request accepted",
                body: `${actorDoc?.username || "Someone"} accepted your friend request`,
                data: { type: "friend_accepted", userId: String(loggedUser.userId) },
            });
        } catch (notifyError) {
            console.error("Could not create friend accepted notification:", notifyError);
        }

        return NextResponse.json({
            message: "Friend request accepted",
            data: updated,
        });
    } catch (error) {
        console.error("Accepting friend request failed:", error);
        return NextResponse.json(
            { message: "Could not accept friend request" },
            { status: 500 }
        );
    }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json(
                { message: "Invalid friendship id" },
                { status: 400 }
            );
        }

        await mongoConnect();

        const friendship = await Friendship.findById(id).lean<{
            _id: mongoose.Types.ObjectId;
            requester: mongoose.Types.ObjectId;
            recipient: mongoose.Types.ObjectId;
            status: "pending" | "accepted";
        }>();

        if (!friendship) {
            return NextResponse.json(
                { message: "Friend record not found" },
                { status: 404 }
            );
        }

        const myId = loggedUser.userId;
        const isParticipant =
            friendship.requester.toString() === myId ||
            friendship.recipient.toString() === myId;

        if (!isParticipant) {
            return NextResponse.json(
                { message: "Not allowed to remove this connection" },
                { status: 403 }
            );
        }

        await Friendship.findByIdAndDelete(id);

        try {
            const requesterId = friendship.requester.toString();
            const recipientId = friendship.recipient.toString();
            const otherUserId = myId === requesterId ? recipientId : requesterId;

            const notificationType =
                friendship.status === "accepted"
                    ? "unfriended"
                    : myId === requesterId
                      ? "friend_cancelled"
                      : "friend_declined";

            await Notification.create({
                recipient: otherUserId,
                actor: myId,
                type: notificationType,
                isRead: false,
            });
        } catch (notifyError) {
            console.error("Could not create friendship removal notification:", notifyError);
        }

        return NextResponse.json({
            message:
                friendship.status === "accepted"
                    ? "Removed from friends"
                    : "Friend request removed",
        });
    } catch (error) {
        console.error("Removing friend failed:", error);
        return NextResponse.json(
            { message: "Could not remove friend" },
            { status: 500 }
        );
    }
}
