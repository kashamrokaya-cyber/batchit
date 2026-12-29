import mongoConnect from "@/src/database/conntection";
import Comment from "@/src/database/modals/comment.schema";
import Notification from "@/src/database/modals/notification.schema";
import Post from "@/src/database/modals/post.schema";
import { getLoggedUser } from "@/src/lib/auth";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

type RouteContext = {
    params: Promise<{ id: string }>;
};

export async function DELETE(_request: Request, { params }: RouteContext) {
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

        const targetComment = await Comment.findById(id)
            .select("_id post author")
            .lean<{
                _id: mongoose.Types.ObjectId;
                post: mongoose.Types.ObjectId;
                author: mongoose.Types.ObjectId;
            }>();

        if (!targetComment) {
            return NextResponse.json({ message: "Comment not found" }, { status: 404 });
        }

        const parentPost = await Post.findById(targetComment.post)
            .select("author")
            .lean<{ _id: mongoose.Types.ObjectId; author: mongoose.Types.ObjectId }>();

        const myId = String(loggedUser.userId);
        const isCommentAuthor = targetComment.author.toString() === myId;
        const isPostOwner = parentPost?.author?.toString() === myId;

        if (!isCommentAuthor && !isPostOwner) {
            return NextResponse.json(
                { message: "Only the comment author or post creator can delete this comment" },
                { status: 403 }
            );
        }

        // Collect the target comment and all nested descendant replies (handles unlimited nesting)
        const allPostComments = await Comment.find({ post: targetComment.post })
            .select("_id parentComment")
            .lean<
                Array<{
                    _id: mongoose.Types.ObjectId;
                    parentComment?: mongoose.Types.ObjectId | null;
                }>
            >();

        const childrenByParent = new Map<string, string[]>();
        for (const row of allPostComments) {
            if (!row.parentComment) continue;
            const parentKey = row.parentComment.toString();
            const list = childrenByParent.get(parentKey) ?? [];
            list.push(row._id.toString());
            childrenByParent.set(parentKey, list);
        }

        const idsToDelete: string[] = [];
        const queue: string[] = [targetComment._id.toString()];

        while (queue.length > 0) {
            const currentId = queue.shift()!;
            idsToDelete.push(currentId);
            const children = childrenByParent.get(currentId);
            if (children) {
                queue.push(...children);
            }
        }

        await Promise.all([
            Comment.deleteMany({ _id: { $in: idsToDelete } }),
            Notification.deleteMany({ comment: { $in: idsToDelete } }),
        ]);

        return NextResponse.json({
            message: "Comment deleted",
            data: {
                deletedIds: idsToDelete,
                deletedCount: idsToDelete.length,
            },
        });
    } catch (error) {
        console.error("Deleting comment failed:", error);
        return NextResponse.json(
            { message: "Could not delete comment" },
            { status: 500 }
        );
    }
}
