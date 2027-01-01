import mongoConnect from "@/src/database/conntection";
import Post from "@/src/database/modals/post.schema";
import { getLoggedUser } from "@/src/lib/auth";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

type RouteContext = {
    params: Promise<{ id: string }>;
};

export async function POST(_request: Request, { params }: RouteContext) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ message: "Invalid post id" }, { status: 400 });
        }

        await mongoConnect();

        const updatedPost = await Post.findByIdAndUpdate(
            id,
            { $addToSet: { sharedBy: loggedUser.userId } },
            { new: true, select: "sharedBy" }
        ).lean<{
            _id: mongoose.Types.ObjectId;
            sharedBy?: mongoose.Types.ObjectId[];
        }>();

        if (!updatedPost) {
            return NextResponse.json({ message: "Post not found" }, { status: 404 });
        }

        const sharedBy = (updatedPost.sharedBy ?? []).map((uid) => uid.toString());

        return NextResponse.json({
            message: "Post shared",
            data: {
                sharesCount: sharedBy.length,
                sharedBy,
            },
        });
    } catch (error) {
        console.error("Sharing post failed:", error);
        return NextResponse.json(
            { message: "Could not share post" },
            { status: 500 }
        );
    }
}
