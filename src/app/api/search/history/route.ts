import mongoConnect from "@/src/database/conntection";
import SearchHistory from "@/src/database/modals/searchHistory.schema";
import { getLoggedUser } from "@/src/lib/auth";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

const MAX_HISTORY_ITEMS = 10;

export async function GET() {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        await mongoConnect();
        const userId = String(loggedUser.userId);

        const history = await SearchHistory.find({ user: userId })
            .sort({ updatedAt: -1 })
            .limit(MAX_HISTORY_ITEMS)
            .select("_id query updatedAt")
            .lean();

        return NextResponse.json({
            message: "Search history fetched",
            data: history,
        });
    } catch (error) {
        console.error("Fetching search history failed:", error);
        return NextResponse.json(
            { message: "Could not fetch search history" },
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

        const body = (await request.json()) as { query?: string };
        const query = typeof body.query === "string" ? body.query.trim() : "";

        if (!query || query.length > 100) {
            return NextResponse.json(
                { message: "Valid search query is required" },
                { status: 400 }
            );
        }

        await mongoConnect();
        const userId = String(loggedUser.userId);

        const entry = await SearchHistory.findOneAndUpdate(
            { user: userId, query },
            { $set: { query, updatedAt: new Date() } },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        ).lean();

        // Keep only the latest MAX_HISTORY_ITEMS entries per user
        const overflow = await SearchHistory.find({ user: userId })
            .sort({ updatedAt: -1 })
            .skip(MAX_HISTORY_ITEMS)
            .select("_id")
            .lean<Array<{ _id: mongoose.Types.ObjectId }>>();

        if (overflow.length > 0) {
            await SearchHistory.deleteMany({
                _id: { $in: overflow.map((item) => item._id) },
            });
        }

        return NextResponse.json(
            {
                message: "Search saved",
                data: entry,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("Saving search history failed:", error);
        return NextResponse.json(
            { message: "Could not save search history" },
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

        await mongoConnect();
        const userId = String(loggedUser.userId);
        const { searchParams } = new URL(request.url);
        const id = searchParams.get("id");

        if (id) {
            if (!mongoose.Types.ObjectId.isValid(id)) {
                return NextResponse.json(
                    { message: "Invalid history id" },
                    { status: 400 }
                );
            }

            await SearchHistory.findOneAndDelete({ _id: id, user: userId });
            return NextResponse.json({ message: "Search entry deleted" });
        }

        await SearchHistory.deleteMany({ user: userId });
        return NextResponse.json({ message: "Search history cleared" });
    } catch (error) {
        console.error("Deleting search history failed:", error);
        return NextResponse.json(
            { message: "Could not delete search history" },
            { status: 500 }
        );
    }
}
