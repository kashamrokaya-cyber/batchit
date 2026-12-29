import mongoConnect from "@/src/database/conntection";
import Notification from "@/src/database/modals/notification.schema";
import "@/src/database/modals/post.schema";
import "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

export async function GET() {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        await mongoConnect();
        const myId = String(loggedUser.userId);

        const [notifications, unreadCount] = await Promise.all([
            Notification.find({ recipient: myId })
                .sort({ createdAt: -1 })
                .limit(20)
                .populate("actor", "username profileImage")
                .populate("post", "title content visibility")
                .lean(),
            Notification.countDocuments({ recipient: myId, isRead: false }),
        ]);

        return NextResponse.json({
            message: "Notifications fetched",
            data: {
                notifications,
                unreadCount,
            },
        });
    } catch (error) {
        console.error("Fetching notifications failed:", error);
        return NextResponse.json(
            { message: "Could not fetch notifications" },
            { status: 500 }
        );
    }
}

export async function PATCH(request: Request) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        await mongoConnect();
        const myId = String(loggedUser.userId);

        let notificationId: string | undefined;
        try {
            const body = (await request.json()) as { notificationId?: string };
            notificationId = body.notificationId;
        } catch {
            // Empty body marks all notifications as read
        }

        if (notificationId) {
            if (!mongoose.Types.ObjectId.isValid(notificationId)) {
                return NextResponse.json(
                    { message: "Invalid notification id" },
                    { status: 400 }
                );
            }

            await Notification.findOneAndUpdate(
                { _id: notificationId, recipient: myId },
                { isRead: true }
            );
        } else {
            await Notification.updateMany(
                { recipient: myId, isRead: false },
                { isRead: true }
            );
        }

        const unreadCount = await Notification.countDocuments({
            recipient: myId,
            isRead: false,
        });

        return NextResponse.json({
            message: "Notifications updated",
            data: { unreadCount },
        });
    } catch (error) {
        console.error("Updating notifications failed:", error);
        return NextResponse.json(
            { message: "Could not update notifications" },
            { status: 500 }
        );
    }
}
