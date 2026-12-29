import mongoConnect from "@/src/database/conntection";
import Comment from "@/src/database/modals/comment.schema";
import Friendship from "@/src/database/modals/friendship.schema";
import Notification from "@/src/database/modals/notification.schema";
import Post from "@/src/database/modals/post.schema";
import SearchHistory from "@/src/database/modals/searchHistory.schema";
import User from "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import cloudinary from "@/src/lib/cloudinary";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";

function extractCloudinaryPublicId(mediaUrl?: string): string | null {
    if (!mediaUrl || !mediaUrl.includes("res.cloudinary.com")) {
        return null;
    }

    const match = mediaUrl.match(/\/upload\/(?:v\d+\/)?(.+?)\.[a-zA-Z0-9]+$/);
    return match?.[1] ?? null;
}

async function destroyCloudinaryAsset(mediaUrl?: string, mediaType?: string) {
    const publicId = extractCloudinaryPublicId(mediaUrl);
    if (!publicId) return;

    const resourceType =
        mediaType === "video" || mediaUrl?.includes("/video/upload/")
            ? "video"
            : "image";

    try {
        await cloudinary.uploader.destroy(publicId, {
            resource_type: resourceType,
            invalidate: true,
        });
    } catch (err) {
        console.error("Cloudinary cleanup error during account deletion:", err);
    }
}

type DeleteAccountBody = {
    mode?: "temporary" | "permanent";
    password?: string;
};

export async function DELETE(request: Request) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const body: DeleteAccountBody = await request.json();
        const mode = body.mode;
        const password = typeof body.password === "string" ? body.password : "";

        if (mode !== "temporary" && mode !== "permanent") {
            return NextResponse.json(
                { message: "Invalid account action" },
                { status: 400 }
            );
        }

        if (!password) {
            return NextResponse.json(
                { message: "Please enter your current password" },
                { status: 400 }
            );
        }

        await mongoConnect();
        const userId = String(loggedUser.userId);

        const user = await User.findById(userId)
            .select("_id password profileImage backgroundImage")
            .lean<{
                _id: unknown;
                password?: string;
                profileImage?: string;
                backgroundImage?: string;
            }>();

        if (!user || !user.password) {
            return NextResponse.json({ message: "User not found" }, { status: 404 });
        }

        const isPasswordCorrect = await bcrypt.compare(password, user.password);
        if (!isPasswordCorrect) {
            return NextResponse.json(
                { message: "Password does not match" },
                { status: 401 }
            );
        }

        if (mode === "temporary") {
            await User.findByIdAndUpdate(userId, {
                isDeactivated: true,
                deactivatedAt: new Date(),
            });

            const response = NextResponse.json({
                message: "Account temporarily deactivated",
            });
            response.cookies.set("token", "", {
                httpOnly: true,
                secure: process.env.NODE_ENV === "production",
                sameSite: "lax",
                path: "/",
                maxAge: 0,
            });
            return response;
        }

        // Permanent deletion: clean up related records and Cloudinary media
        const userPosts = await Post.find({ author: userId })
            .select("_id image mediaType")
            .lean<Array<{ _id: unknown; image?: string; mediaType?: string }>>();

        const userPostIds = userPosts.map((post) => post._id);

        for (const post of userPosts) {
            if (post.image) {
                await destroyCloudinaryAsset(post.image, post.mediaType);
            }
        }

        await Promise.all([
            userPostIds.length > 0
                ? Comment.deleteMany({ post: { $in: userPostIds } })
                : Promise.resolve(),
            Comment.deleteMany({ author: userId }),
            Post.deleteMany({ author: userId }),
            Post.updateMany(
                {},
                {
                    $pull: {
                        likes: userId,
                        savedBy: userId,
                        sharedBy: userId,
                    },
                }
            ),
            Comment.updateMany({}, { $pull: { likes: userId } }),
            Friendship.deleteMany({
                $or: [{ requester: userId }, { recipient: userId }],
            }),
            Notification.deleteMany({
                $or: [
                    { recipient: userId },
                    { actor: userId },
                    ...(userPostIds.length > 0
                        ? [{ post: { $in: userPostIds } }]
                        : []),
                ],
            }),
            SearchHistory.deleteMany({ user: userId }),
        ]);

        if (user.profileImage) {
            await destroyCloudinaryAsset(user.profileImage, "image");
        }
        if (user.backgroundImage) {
            await destroyCloudinaryAsset(user.backgroundImage, "image");
        }

        await User.findByIdAndDelete(userId);

        const response = NextResponse.json({
            message: "Account permanently deleted",
        });
        response.cookies.set("token", "", {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            maxAge: 0,
        });
        return response;
    } catch (error) {
        console.error("Account deletion failed:", error);
        return NextResponse.json(
            { message: "Could not process account request" },
            { status: 500 }
        );
    }
}
