import mongoConnect from "@/src/database/conntection";
import Comment from "@/src/database/modals/comment.schema";
import Friendship from "@/src/database/modals/friendship.schema";
import Notification from "@/src/database/modals/notification.schema";
import Post from "@/src/database/modals/post.schema";
import User from "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import cloudinary from "@/src/lib/cloudinary";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_VIDEO_SIZE = 50 * 1024 * 1024;
const MAX_VIDEO_DURATION_SECONDS = 120;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

export async function GET(request: Request) {
    try {
        await mongoConnect();

        const { searchParams } = new URL(request.url);
        const authorId = searchParams.get("author");
        const loggedUser = await getLoggedUser();

        const query: Record<string, unknown> = {};
        const deactivatedUsers = await User.find({ isDeactivated: true })
            .select("_id")
            .lean<Array<{ _id: mongoose.Types.ObjectId }>>();
        const deactivatedIds = deactivatedUsers.map((u) => u._id);

        if (authorId) {
            if (!mongoose.Types.ObjectId.isValid(authorId)) {
                return NextResponse.json(
                    { message: "Invalid author id" },
                    { status: 400 }
                );
            }
            if (deactivatedIds.some((id) => id.toString() === authorId)) {
                return NextResponse.json({
                    message: "Posts fetched successfully",
                    data: [],
                });
            }
            query.author = authorId;
            // Only the owner can see their own private posts on their profile
            if (!loggedUser || loggedUser.userId !== authorId) {
                query.visibility = { $ne: "private" };
            }
        } else {
            // Main neighborhood feed shows only public posts from active users
            query.visibility = { $ne: "private" };
            if (deactivatedIds.length > 0) {
                query.author = { $nin: deactivatedIds };
            }
        }

        const posts = await Post.find(query)
            .sort({ createdAt: -1 })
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
            message: "Posts fetched successfully",
            data: postsWithCounts,
        });
    } catch (error) {
        console.error("Fetching posts failed:", error);
        return NextResponse.json(
            { message: "Could not fetch posts" },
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

        const formData = await request.formData();
        const rawTitle = formData.get("title");
        const rawContent = formData.get("content");
        const media = formData.get("media") ?? formData.get("image");

        const title = typeof rawTitle === "string" ? rawTitle.trim() : "";
        const content = typeof rawContent === "string" ? rawContent.trim() : "";

        if (title.length > 120) {
            return NextResponse.json(
                { message: "Title must be 120 characters or fewer" },
                { status: 400 }
            );
        }

        if (!content) {
            return NextResponse.json(
                { message: "Post content is required" },
                { status: 400 }
            );
        }

        if (content.length > 1000) {
            return NextResponse.json(
                { message: "Content must be 1000 characters or fewer" },
                { status: 400 }
            );
        }

        let imageUrl = "";
        let mediaType: "" | "image" | "video" = "";

        if (media instanceof File && media.size > 0) {
            const lowerType = (media.type || "").toLowerCase();
            const isImage = lowerType.startsWith("image/") || ALLOWED_IMAGE_TYPES.includes(lowerType);
            const isVideo = lowerType.startsWith("video/") || ALLOWED_VIDEO_TYPES.includes(lowerType);

            if (!isImage && !isVideo) {
                return NextResponse.json(
                    { message: "File must be an image or a video (MP4, WebM, MOV)" },
                    { status: 400 }
                );
            }

            if (isImage && media.size > MAX_IMAGE_SIZE) {
                return NextResponse.json(
                    { message: "Image must be smaller than 5 MB" },
                    { status: 400 }
                );
            }

            if (isVideo && media.size > MAX_VIDEO_SIZE) {
                return NextResponse.json(
                    { message: "Video must be smaller than 50 MB" },
                    { status: 400 }
                );
            }

            if (
                !process.env.CLOUDINARY_CLOUD_NAME ||
                !process.env.CLOUDINARY_API_KEY ||
                !process.env.CLOUDINARY_API_SECRET
            ) {
                return NextResponse.json(
                    { message: "Cloudinary is not configured on the server" },
                    { status: 500 }
                );
            }

            const buffer = Buffer.from(await media.arrayBuffer());
            const uploadResult = await new Promise<{
                secure_url: string;
                public_id: string;
                duration?: number;
            }>((resolve, reject) => {
                cloudinary.uploader
                    .upload_stream(
                        {
                            folder: isVideo ? "post-videos" : "post-images",
                            resource_type: isVideo ? "video" : "image",
                        },
                        (error, result) => {
                            if (error) {
                                reject(error);
                            } else if (result) {
                                resolve(result);
                            } else {
                                reject(new Error("Cloudinary returned no upload result"));
                            }
                        }
                    )
                    .end(buffer);
            });

            if (
                isVideo &&
                typeof uploadResult.duration === "number" &&
                uploadResult.duration > MAX_VIDEO_DURATION_SECONDS
            ) {
                try {
                    await cloudinary.uploader.destroy(uploadResult.public_id, {
                        resource_type: "video",
                        invalidate: true,
                    });
                } catch (cleanupError) {
                    console.error("Could not delete oversized video:", cleanupError);
                }

                return NextResponse.json(
                    { message: "Video must be shorter than 2 minutes (120 seconds)" },
                    { status: 400 }
                );
            }

            imageUrl = uploadResult.secure_url;
            mediaType = isVideo ? "video" : "image";
        }

        await mongoConnect();

        const createdPost = await Post.create({
            author: loggedUser.userId,
            title,
            content,
            image: imageUrl,
            mediaType,
        });

        // Notify all accepted mutual friends about the new public post
        try {
            const authorId = String(loggedUser.userId);
            const friendships = await Friendship.find({
                status: "accepted",
                $or: [{ requester: authorId }, { recipient: authorId }],
            })
                .select("requester recipient")
                .lean<
                    Array<{
                        requester: mongoose.Types.ObjectId;
                        recipient: mongoose.Types.ObjectId;
                    }>
                >();

            const friendIds = friendships.map((row) =>
                row.requester.toString() === authorId
                    ? row.recipient
                    : row.requester
            );

            if (friendIds.length > 0) {
                await Notification.insertMany(
                    friendIds.map((friendId) => ({
                        recipient: friendId,
                        actor: authorId,
                        post: createdPost._id,
                        type: "new_post",
                        isRead: false,
                    }))
                );
            }
        } catch (notifyError) {
            console.error("Could not create friend notifications:", notifyError);
        }

        const populatedPost = await Post.findById(createdPost._id)
            .populate("author", "username email profileImage neighborhood")
            .lean();

        return NextResponse.json(
            {
                message: "Post created successfully",
                data: {
                    ...populatedPost,
                    commentsCount: 0,
                },
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("Creating post failed:", error);
        return NextResponse.json(
            { message: "Could not create post" },
            { status: 500 }
        );
    }
}
