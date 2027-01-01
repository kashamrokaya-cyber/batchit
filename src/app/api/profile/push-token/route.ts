import mongoConnect from "@/src/database/conntection";
import User from "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import { NextResponse } from "next/server";

function isValidToken(token: unknown): token is string {
    return (
        typeof token === "string" &&
        token.length > 10 &&
        token.length < 300 &&
        (token.startsWith("ExponentPushToken[") ||
            token.startsWith("ExpoPushToken["))
    );
}

export async function POST(request: Request) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const body = (await request.json()) as { token?: unknown };
        if (!isValidToken(body.token)) {
            return NextResponse.json(
                { message: "Valid Expo push token is required" },
                { status: 400 }
            );
        }

        await mongoConnect();
        await User.findByIdAndUpdate(loggedUser.userId, {
            $addToSet: { expoPushTokens: body.token },
        });

        return NextResponse.json({ message: "Push token saved" });
    } catch (error) {
        console.error("Saving push token failed:", error);
        return NextResponse.json(
            { message: "Could not save push token" },
            { status: 500 }
        );
    }
}

export async function DELETE(request: Request) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const body = (await request.json()) as { token?: unknown };
        if (typeof body.token === "string" && body.token.trim()) {
            await mongoConnect();
            await User.findByIdAndUpdate(loggedUser.userId, {
                $pull: { expoPushTokens: body.token.trim() },
            });
        }

        return NextResponse.json({ message: "Push token removed" });
    } catch (error) {
        console.error("Removing push token failed:", error);
        return NextResponse.json(
            { message: "Could not remove push token" },
            { status: 500 }
        );
    }
}
