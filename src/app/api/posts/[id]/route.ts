import mongoConnect from "@/src/database/conntection";
import Comment from "@/src/database/modals/comment.schema";
import Notification from "@/src/database/modals/notification.schema";
import Post from "@/src/database/modals/post.schema";
import "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import cloudinary from "@/src/lib/cloudinary";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_VIDEO_SIZE = 50 * 1024 * 1024;
const MAX_VIDEO_DURATION_SECONDS = 120;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

type RouteContext = {
    params: Promise<{ id: string }>;
};

function extractCloudinaryPublicId(imageUrl?: string): string | null {
    if (!imageUrl || !imageUrl.includes("res.cloudinary.com")) {
        return null;
    }

    const match = imageUrl.match(/\/upload\/(?:v\d+\/)?(.+?)\.[a-zA-Z0-9]+$/);
    return match?.[1] ?? null;
}

async function deleteCloudinaryMedia(mediaUrl?: string, mediaType?: string) {
    const publicId = extractCloudinaryPublicId(mediaUrl);
    if (!publicId) return;

    const resourceType = mediaType === "video" || mediaUrl?.includes("/video/upload/")
        ? "video"
        : "image";

    try {
        await cloudinary.uploader.destroy(publicId, {
            resource_type: resourceType,
            invalidate: true,
        });
    } catch (cleanupError) {
        console.error("Could not delete old Cloudinary post media:", cleanupError);
    }
}

export async function GET(_request: Request, { params }: RouteContext) {
    try {
        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ message: "Invalid post id" }, { status: 400 });
        }

        await mongoConnect();

        const post = await Post.findById(id)
            .populate("author", "username email profileImage neighborhood")
            .lean<{
                _id: mongoose.Types.ObjectId;
                author: { _id: mongoose.Types.ObjectId } | null;
                visibility?: "public" | "private";
            }>();

        if (!post) {
            return NextResponse.json({ message: "Post not found" }, { status: 404 });
        }

        if (post.visibility === "private") {
            const loggedUser = await getLoggedUser();
            if (!loggedUser || String(post.author?._id) !== loggedUser.userId) {
                return NextResponse.json({ message: "Post not found" }, { status: 404 });
            }
        }

        return NextResponse.json({
            message: "Post fetched successfully",
            data: post,
        });
    } catch (error) {
        console.error("Fetching post failed:", error);
        return NextResponse.json(
            { message: "Could not fetch post" },
            { status: 500 }
        );
    }
}

export async function PATCH(request: Request, { params }: RouteContext) {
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

        const existingPost = await Post.findById(id).lean<{
            _id: mongoose.Types.ObjectId;
            author: mongoose.Types.ObjectId;
            image?: string;
            mediaType?: "" | "image" | "video";
            visibility?: "public" | "private";
        }>();

        if (!existingPost) {
            return NextResponse.json({ message: "Post not found" }, { status: 404 });
        }

        if (existingPost.author.toString() !== loggedUser.userId) {
            return NextResponse.json(
                { message: "Only the post owner can edit this post" },
                { status: 403 }
            );
        }

        const updates: Record<string, unknown> = {};
        let oldMediaToDelete = "";
        let oldMediaTypeToDelete = "";

        const contentType = request.headers.get("content-type") || "";

        if (contentType.includes("multipart/form-data")) {
            const formData = await request.formData();
            const rawTitle = formData.get("title");
            const rawContent = formData.get("content");
            const rawVisibility = formData.get("visibility");
            const removeImage = formData.get("removeImage") === "true" || formData.get("removeMedia") === "true";
            const media = formData.get("media") ?? formData.get("image");

            if (typeof rawTitle === "string") {
                const title = rawTitle.trim();
                if (title.length > 120) {
                    return NextResponse.json(
                        { message: "Title must be 120 characters or fewer" },
                        { status: 400 }
                    );
                }
                updates.title = title;
            }

            if (typeof rawContent === "string") {
                const content = rawContent.trim();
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
                updates.content = content;
            }

            if (rawVisibility === "public" || rawVisibility === "private") {
                updates.visibility = rawVisibility;
            }

            if (media instanceof File && media.size > 0) {
                const isImage = ALLOWED_IMAGE_TYPES.includes(media.type);
                const isVideo = ALLOWED_VIDEO_TYPES.includes(media.type);

                if (!isImage && !isVideo) {
                    return NextResponse.json(
                        { message: "File must be an image (JPEG, PNG, WebP, GIF) or video (MP4, WebM, MOV)" },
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

                updates.image = uploadResult.secure_url;
                updates.mediaType = isVideo ? "video" : "image";
                if (existingPost.image) {
                    oldMediaToDelete = existingPost.image;
                    oldMediaTypeToDelete = existingPost.mediaType ?? "";
                }
            } else if (removeImage) {
                updates.image = "";
                updates.mediaType = "";
                if (existingPost.image) {
                    oldMediaToDelete = existingPost.image;
                    oldMediaTypeToDelete = existingPost.mediaType ?? "";
                }
            }
        } else {
            const body = (await request.json()) as {
                title?: string;
                content?: string;
                visibility?: string;
            };

            if (typeof body.title === "string") {
                const title = body.title.trim();
                if (title.length > 120) {
                    return NextResponse.json(
                        { message: "Title must be 120 characters or fewer" },
                        { status: 400 }
                    );
                }
                updates.title = title;
            }

            if (typeof body.content === "string") {
                const content = body.content.trim();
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
                updates.content = content;
            }

            if (body.visibility !== undefined) {
                if (body.visibility !== "public" && body.visibility !== "private") {
                    return NextResponse.json(
                        { message: "Visibility must be public or private" },
                        { status: 400 }
                    );
                }
                updates.visibility = body.visibility;
            }
        }

        if (Object.keys(updates).length === 0) {
            return NextResponse.json(
                { message: "No changes provided" },
                { status: 400 }
            );
        }

        const updatedPost = await Post.findByIdAndUpdate(id, updates, {
            new: true,
            runValidators: true,
        })
            .populate("author", "username email profileImage neighborhood")
            .lean();

        if (oldMediaToDelete) {
            await deleteCloudinaryMedia(oldMediaToDelete, oldMediaTypeToDelete);
        }

        return NextResponse.json({
            message: "Post updated successfully",
            data: updatedPost,
        });
    } catch (error) {
        console.error("Updating post failed:", error);
        return NextResponse.json(
            { message: "Could not update post" },
            { status: 500 }
        );
    }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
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

        const existingPost = await Post.findById(id).lean<{
            _id: mongoose.Types.ObjectId;
            author: mongoose.Types.ObjectId;
            image?: string;
            mediaType?: "" | "image" | "video";
        }>();

        if (!existingPost) {
            return NextResponse.json({ message: "Post not found" }, { status: 404 });
        }

        if (existingPost.author.toString() !== loggedUser.userId) {
            return NextResponse.json(
                { message: "Only the post owner can delete this post" },
                { status: 403 }
            );
        }

        await Comment.deleteMany({ post: id });
        await Notification.deleteMany({ post: id });
        await Post.findByIdAndDelete(id);

        if (existingPost.image) {
            await deleteCloudinaryMedia(existingPost.image, existingPost.mediaType);
        }

        return NextResponse.json({
            message: "Post deleted successfully",
        });
    } catch (error) {
        console.error("Deleting post failed:", error);
        return NextResponse.json(
            { message: "Could not delete post" },
            { status: 500 }
        );
    }
}
