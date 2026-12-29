import mongoConnect from "@/src/database/conntection";
import Comment from "@/src/database/modals/comment.schema";
import Notification from "@/src/database/modals/notification.schema";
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
            return NextResponse.json({ message: "Invalid comment id" }, { status: 400 });
        }

        await mongoConnect();

        const userId = loggedUser.userId;
        const existingComment = await Comment.findById(id)
            .select("likes author post")
            .lean<{
                _id: mongoose.Types.ObjectId;
                author?: mongoose.Types.ObjectId;
                post?: mongoose.Types.ObjectId;
                likes?: mongoose.Types.ObjectId[];
            }>();

        if (!existingComment) {
            return NextResponse.json({ message: "Comment not found" }, { status: 404 });
        }

        const alreadyLiked = (existingComment.likes ?? []).some(
            (likedUserId) => likedUserId.toString() === userId
        );

        const update = alreadyLiked
            ? { $pull: { likes: userId } }
            : { $addToSet: { likes: userId } };

        const updatedComment = await Comment.findByIdAndUpdate(id, update, {
            new: true,
            select: "likes",
        }).lean<{
            _id: mongoose.Types.ObjectId;
            likes?: mongoose.Types.ObjectId[];
        }>();

        const likes = (updatedComment?.likes ?? []).map((likedUserId) =>
            likedUserId.toString()
        );

        if (
            !alreadyLiked &&
            existingComment.author &&
            existingComment.author.toString() !== String(userId)
        ) {
            try {
                await Notification.create({
                    recipient: existingComment.author,
                    actor: String(userId),
                    post: existingComment.post ?? null,
                    comment: existingComment._id,
                    type: "comment_like",
                    isRead: false,
                });
            } catch (notifyError) {
                console.error("Could not create comment like notification:", notifyError);
            }
        }

        return NextResponse.json({
            message: alreadyLiked ? "Comment unliked" : "Comment liked",
            data: {
                liked: !alreadyLiked,
                likesCount: likes.length,
                likes,
            },
        });
    } catch (error) {
        console.error("Toggling comment like failed:", error);
        return NextResponse.json(
            { message: "Could not update comment like" },
            { status: 500 }
        );
    }
}
