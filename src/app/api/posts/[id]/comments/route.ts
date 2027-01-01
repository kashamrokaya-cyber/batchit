import mongoConnect from "@/src/database/conntection";
import Comment from "@/src/database/modals/comment.schema";
import Friendship from "@/src/database/modals/friendship.schema";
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

export async function GET(_request: Request, { params }: RouteContext) {
    try {
        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ message: "Invalid post id" }, { status: 400 });
        }

        await mongoConnect();

        const comments = await Comment.find({ post: id })
            .sort({ createdAt: 1 })
            .populate("author", "username email profileImage")
            .lean();

        return NextResponse.json({
            message: "Comments fetched successfully",
            data: comments,
        });
    } catch (error) {
        console.error("Fetching comments failed:", error);
        return NextResponse.json(
            { message: "Could not fetch comments" },
            { status: 500 }
        );
    }
}

type CreateCommentBody = {
    text?: string;
    parentComment?: string | null;
};

export async function POST(request: Request, { params }: RouteContext) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ message: "Invalid post id" }, { status: 400 });
        }

        const body: CreateCommentBody = await request.json();
        const text = typeof body.text === "string" ? body.text.trim() : "";

        if (!text) {
            return NextResponse.json(
                { message: "Comment text is required" },
                { status: 400 }
            );
        }

        if (text.length > 500) {
            return NextResponse.json(
                { message: "Comment must be 500 characters or fewer" },
                { status: 400 }
            );
        }

        await mongoConnect();

        const postDoc = await Post.findById(id)
            .select("author")
            .lean<{ _id: mongoose.Types.ObjectId; author?: mongoose.Types.ObjectId }>();
        if (!postDoc) {
            return NextResponse.json({ message: "Post not found" }, { status: 404 });
        }

        const myId = String(loggedUser.userId);
        const postAuthorId = postDoc.author?.toString();
        if (postAuthorId && postAuthorId !== myId) {
            const isFriend = await Friendship.exists({
                status: "accepted",
                $or: [
                    { requester: myId, recipient: postAuthorId },
                    { requester: postAuthorId, recipient: myId },
                ],
            });
            if (!isFriend) {
                return NextResponse.json(
                    { message: "Only accepted friends can comment on this post" },
                    { status: 403 }
                );
            }
        }

        let parentCommentId: string | null = null;
        let parentAuthorId: string | null = null;
        if (body.parentComment) {
            if (!mongoose.Types.ObjectId.isValid(body.parentComment)) {
                return NextResponse.json(
                    { message: "Invalid parent comment id" },
                    { status: 400 }
                );
            }

            const parentDoc = await Comment.findOne({
                _id: body.parentComment,
                post: id,
            })
                .select("author")
                .lean<{ _id: mongoose.Types.ObjectId; author?: mongoose.Types.ObjectId }>();
            if (!parentDoc) {
                return NextResponse.json(
                    { message: "Parent comment not found" },
                    { status: 404 }
                );
            }
            parentCommentId = body.parentComment;
            parentAuthorId = parentDoc.author?.toString() ?? null;
        }

        const createdComment = await Comment.create({
            post: id,
            author: loggedUser.userId,
            parentComment: parentCommentId,
            text,
        });

        try {
            const actorId = String(loggedUser.userId);
            const actorDoc = await User.findById(actorId)
                .select("username")
                .lean<{ username?: string }>();
            const actorName = actorDoc?.username || "Someone";
            if (parentCommentId && parentAuthorId && parentAuthorId !== actorId) {
                await Notification.create({
                    recipient: parentAuthorId,
                    actor: actorId,
                    post: id,
                    comment: createdComment._id,
                    type: "comment_reply",
                    isRead: false,
                });
                void sendPushToUser(parentAuthorId, {
                    title: "Batchit",
                    body: `${actorName} replied to your comment`,
                    data: { type: "comment_reply", postId: id },
                });
            } else if (
                postDoc.author &&
                postDoc.author.toString() !== actorId
            ) {
                await Notification.create({
                    recipient: postDoc.author,
                    actor: actorId,
                    post: id,
                    comment: createdComment._id,
                    type: "post_comment",
                    isRead: false,
                });
                void sendPushToUser(postDoc.author.toString(), {
                    title: "Batchit",
                    body: `${actorName} commented on your post`,
                    data: { type: "post_comment", postId: id },
                });
            }
        } catch (notifyError) {
            console.error("Could not create comment notification:", notifyError);
        }

        const populatedComment = await Comment.findById(createdComment._id)
            .populate("author", "username email profileImage")
            .lean();

        return NextResponse.json(
            {
                message: "Comment posted",
                data: populatedComment,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("Creating comment failed:", error);
        return NextResponse.json(
            { message: "Could not post comment" },
            { status: 500 }
        );
    }
}
