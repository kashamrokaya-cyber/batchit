import mongoConnect from "@/src/database/conntection";
import Friendship from "@/src/database/modals/friendship.schema";
import User from "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

type PopulatedUser = {
    _id: mongoose.Types.ObjectId;
    username: string;
    email?: string;
    profileImage?: string;
    neighborhood?: string;
};

type PopulatedFriendship = {
    _id: mongoose.Types.ObjectId;
    requester: PopulatedUser | null;
    recipient: PopulatedUser | null;
    status: "pending" | "accepted";
    createdAt: Date;
};

export async function GET() {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        await mongoConnect();

        const myId = String(loggedUser.userId);

        const rows = await Friendship.find({
            $or: [{ requester: myId }, { recipient: myId }],
        })
            .sort({ updatedAt: -1 })
            .populate("requester", "username email profileImage neighborhood")
            .populate("recipient", "username email profileImage neighborhood")
            .lean<PopulatedFriendship[]>();

        const friends: Array<{ friendshipId: string; user: PopulatedUser }> = [];
        const incomingRequests: Array<{ friendshipId: string; user: PopulatedUser }> = [];
        const outgoingRequests: Array<{ friendshipId: string; user: PopulatedUser }> = [];
        const connectedUserIds = new Set<string>([myId]);

        for (const row of rows) {
            if (!row.requester || !row.recipient) continue;

            const requesterId = row.requester._id.toString();
            const recipientId = row.recipient._id.toString();
            const isRequester = requesterId === myId;
            const otherUser = isRequester ? row.recipient : row.requester;

            connectedUserIds.add(otherUser._id.toString());

            if (row.status === "accepted") {
                friends.push({
                    friendshipId: row._id.toString(),
                    user: otherUser,
                });
            } else if (isRequester) {
                outgoingRequests.push({
                    friendshipId: row._id.toString(),
                    user: otherUser,
                });
            } else {
                incomingRequests.push({
                    friendshipId: row._id.toString(),
                    user: otherUser,
                });
            }
        }

        const excludedIds = Array.from(connectedUserIds).map(
            (id) => new mongoose.Types.ObjectId(id)
        );

        const suggestions = await User.find({
            _id: { $nin: excludedIds },
            isDeactivated: { $ne: true },
        })
            .select("username email profileImage neighborhood")
            .limit(8)
            .lean<PopulatedUser[]>();

        return NextResponse.json({
            message: "Friends data fetched",
            data: {
                friends,
                incomingRequests,
                outgoingRequests,
                suggestions,
            },
        });
    } catch (error) {
        console.error("Fetching friends failed:", error);
        return NextResponse.json(
            { message: "Could not fetch friends" },
            { status: 500 }
        );
    }
}
