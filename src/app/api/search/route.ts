import mongoConnect from "@/src/database/conntection";
import Comment from "@/src/database/modals/comment.schema";
import Post from "@/src/database/modals/post.schema";
import User from "@/src/database/modals/user.schema";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildHandle(username: string, email?: string): string {
    if (email) {
        const localPart = email.split("@")[0]?.toLowerCase().replace(/\s+/g, ".");
        if (localPart) return `@${localPart}`;
    }
    return `@${username.toLowerCase().replace(/\s+/g, ".")}`;
}

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const rawQuery = searchParams.get("q") ?? "";
        const query = rawQuery.trim();

        if (!query) {
            return NextResponse.json({
                message: "Empty search query",
                data: { users: [], posts: [] },
            });
        }

        await mongoConnect();

        const safePattern = new RegExp(escapeRegex(query), "i");

        const [matchedUsers, deactivatedUsers] = await Promise.all([
            User.find({
                isDeactivated: { $ne: true },
                $or: [{ username: safePattern }, { email: safePattern }],
            })
                .select("username email profileImage description neighborhood")
                .limit(12)
                .lean<
                    Array<{
                        _id: mongoose.Types.ObjectId;
                        username: string;
                        email?: string;
                        profileImage?: string;
                        description?: string;
                        neighborhood?: string;
                    }>
                >(),
            User.find({ isDeactivated: true })
                .select("_id")
                .lean<Array<{ _id: mongoose.Types.ObjectId }>>(),
        ]);

        // Never return full email/Gmail addresses publicly — expose only a safe handle
        const users = matchedUsers.map((user) => ({
            _id: user._id.toString(),
            username: user.username,
            handle: buildHandle(user.username, user.email),
            profileImage: user.profileImage || "/Avatar.svg",
            description: user.description || "",
            neighborhood: user.neighborhood || "",
        }));

        const deactivatedIds = deactivatedUsers.map((u) => u._id);

        const postFilter: Record<string, unknown> = {
            visibility: { $ne: "private" },
            title: safePattern,
        };
        if (deactivatedIds.length > 0) {
            postFilter.author = { $nin: deactivatedIds };
        }

        const posts = await Post.find(postFilter)
            .sort({ createdAt: -1 })
            .limit(20)
            .populate("author", "username email profileImage neighborhood")
            .lean();

        const postIds = posts.map((post) => post._id);
        const commentCounts = postIds.length
            ? await Comment.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
                  { $match: { post: { $in: postIds } } },
                  { $group: { _id: "$post", count: { $sum: 1 } } },
              ])
            : [];

        const countMap = new Map<string, number>(
            commentCounts.map((entry) => [entry._id.toString(), entry.count])
        );

        const postsWithCounts = posts.map((post) => ({
            ...post,
            commentsCount: countMap.get(String(post._id)) ?? 0,
        }));

        return NextResponse.json({
            message: "Search completed",
            data: {
                users,
                posts: postsWithCounts,
            },
        });
    } catch (error) {
        console.error("Search failed:", error);
        return NextResponse.json(
            { message: "Could not perform search" },
            { status: 500 }
        );
    }
}
