import mongoConnect from "@/src/database/conntection";
import Notification from "@/src/database/modals/notification.schema";
import Post from "@/src/database/modals/post.schema";
import User from "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import { sendPushToUser } from "@/src/lib/push";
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

        const userId = loggedUser.userId;
        const existingPost = await Post.findById(id).select("likes author").lean<{
            _id: mongoose.Types.ObjectId;
            author?: mongoose.Types.ObjectId;
            likes?: mongoose.Types.ObjectId[];
        }>();

        if (!existingPost) {
            return NextResponse.json({ message: "Post not found" }, { status: 404 });
        }

        const alreadyLiked = (existingPost.likes ?? []).some(
            (likedUserId) => likedUserId.toString() === userId
        );

        const update = alreadyLiked
            ? { $pull: { likes: userId } }
            : { $addToSet: { likes: userId } };

        const updatedPost = await Post.findByIdAndUpdate(id, update, {
            new: true,
            select: "likes",
        }).lean<{
            _id: mongoose.Types.ObjectId;
            likes?: mongoose.Types.ObjectId[];
        }>();

        const likes = (updatedPost?.likes ?? []).map((likedUserId) =>
            likedUserId.toString()
        );

        if (
            !alreadyLiked &&
            existingPost.author &&
            existingPost.author.toString() !== String(userId)
        ) {
            try {
                await Notification.create({
                    recipient: existingPost.author,
                    actor: String(userId),
                    post: existingPost._id,
                    type: "post_like",
                    isRead: false,
                });
                const actorDoc = await User.findById(userId)
                    .select("username")
                    .lean<{ username?: string }>();
                void sendPushToUser(existingPost.author.toString(), {
                    title: "Batchit",
                    body: `${actorDoc?.username || "Someone"} liked your post`,
                    data: { type: "post_like", postId: id },
                });
            } catch (notifyError) {
                console.error("Could not create post like notification:", notifyError);
            }
        }

        return NextResponse.json({
            message: alreadyLiked ? "Post unliked" : "Post liked",
            data: {
                liked: !alreadyLiked,
                likesCount: likes.length,
                likes,
            },
        });
    } catch (error) {
        console.error("Toggling like failed:", error);
        return NextResponse.json(
            { message: "Could not update like" },
            { status: 500 }
        );
    }
}
