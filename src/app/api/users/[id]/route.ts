import mongoConnect from "@/src/database/conntection";
import Friendship from "@/src/database/modals/friendship.schema";
import User from "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

type RouteContext = {
    params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
    try {
        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ message: "Invalid user id" }, { status: 400 });
        }

        await mongoConnect();

        const user = await User.findById(id)
            .select("username email profileImage backgroundImage description neighborhood isDeactivated")
            .lean<{
                _id: mongoose.Types.ObjectId;
                username: string;
                email?: string;
                profileImage?: string;
                backgroundImage?: string;
                description?: string;
                neighborhood?: string;
                isDeactivated?: boolean;
            }>();

        if (!user || user.isDeactivated) {
            return NextResponse.json({ message: "User not found" }, { status: 404 });
        }

        const friendsCount = await Friendship.countDocuments({
            status: "accepted",
            $or: [{ requester: id }, { recipient: id }],
        });

        const loggedUser = await getLoggedUser();
        const myId = loggedUser ? String(loggedUser.userId) : null;

        let relationship: "self" | "none" | "friends" | "incoming" | "outgoing" = "none";
        let friendshipId: string | null = null;

        if (myId) {
            if (myId === id) {
                relationship = "self";
            } else {
                const record = await Friendship.findOne({
                    $or: [
                        { requester: myId, recipient: id },
                        { requester: id, recipient: myId },
                    ],
                }).lean<{
                    _id: mongoose.Types.ObjectId;
                    requester: mongoose.Types.ObjectId;
                    status: "pending" | "accepted";
                }>();

                if (record) {
                    friendshipId = record._id.toString();
                    if (record.status === "accepted") {
                        relationship = "friends";
                    } else if (record.requester.toString() === myId) {
                        relationship = "outgoing";
                    } else {
                        relationship = "incoming";
                    }
                }
            }
        }

        return NextResponse.json({
            message: "User profile fetched",
            data: {
                user,
                friendsCount,
                relationship,
                friendshipId,
            },
        });
    } catch (error) {
        console.error("Fetching user profile failed:", error);
        return NextResponse.json(
            { message: "Could not fetch user profile" },
            { status: 500 }
        );
    }
}
