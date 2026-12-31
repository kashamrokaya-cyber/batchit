import mongoConnect from "@/src/database/conntection";
import User from "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import cloudinary from "@/src/lib/cloudinary";
import { unlink } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const BLOCKED_EXTENSIONS = /\.(mp4|m4v|mov|avi|mkv|webm|wmv|flv|3gp)$/i;
const IMAGE_EXTENSIONS =
    /\.(jpe?g|jfif|png|webp|gif|avif|heic|heif|bmp|tiff?|svg|ico|pjpeg|pjp|jxl)$/i;

function isAllowedImageFile(file: File): boolean {
    const mime = (file.type || "").toLowerCase().trim();
    const name = (file.name || "").toLowerCase().trim();

    if (mime.startsWith("video/") || BLOCKED_EXTENSIONS.test(name)) {
        return false;
    }

    if (mime.startsWith("image/")) {
        return true;
    }

    // Fallback when a client omits MIME type or sends application/octet-stream
    if (!mime || mime === "application/octet-stream") {
        return IMAGE_EXTENSIONS.test(name);
    }

    return false;
}

function extractCloudinaryPublicId(imageUrl?: string): string | null {
    if (!imageUrl || !imageUrl.includes("res.cloudinary.com")) {
        return null;
    }

    const match = imageUrl.match(/\/upload\/(?:v\d+\/)?(.+?)\.[a-zA-Z0-9]+$/);
    return match?.[1] ?? null;
}

export async function POST(request: Request) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const formData = await request.formData();
        const image = formData.get("image");

        if (!(image instanceof File)) {
            return NextResponse.json({ message: "Choose an image to upload" }, { status: 400 });
        }

        if (!isAllowedImageFile(image)) {
            return NextResponse.json(
                { message: "Only image files are allowed (videos such as MP4 are not allowed)" },
                { status: 400 }
            );
        }

        if (image.size === 0 || image.size > MAX_IMAGE_SIZE) {
            return NextResponse.json(
                { message: "Image must be smaller than 5 MB" },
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

        await mongoConnect();
        const existingUser = await User.findById(loggedUser.userId)
            .select("_id profileImage")
            .lean<{ _id: unknown; profileImage?: string }>();
        if (!existingUser) {
            return NextResponse.json({ message: "User not found" }, { status: 404 });
        }

        const oldImageUrl = existingUser.profileImage;
        const oldPublicId = extractCloudinaryPublicId(oldImageUrl);

        const buffer = Buffer.from(await image.arrayBuffer());
        const targetPublicId = `profile-${loggedUser.userId}`;
        const uploadResult = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
            cloudinary.uploader.upload_stream(
                {
                    folder: "user-profiles",
                    public_id: targetPublicId,
                    overwrite: true,
                    invalidate: true,
                    resource_type: "image",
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
            ).end(buffer);
        });

        const user = await User.findByIdAndUpdate(
            loggedUser.userId,
            { profileImage: uploadResult.secure_url },
            { new: true, select: "profileImage" }
        ).lean();

        if (!user) {
            return NextResponse.json({ message: "User not found" }, { status: 404 });
        }

        // Remove the previous Cloudinary asset if its public_id differed
        if (oldPublicId && oldPublicId !== uploadResult.public_id) {
            try {
                await cloudinary.uploader.destroy(oldPublicId, {
                    resource_type: "image",
                    invalidate: true,
                });
            } catch (cleanupError) {
                console.error("Could not delete old Cloudinary image:", cleanupError);
            }
        }

        // Remove any previous local fallback file under /uploads/
        if (oldImageUrl?.startsWith("/uploads/")) {
            const safeName = path.basename(oldImageUrl);
            try {
                await unlink(path.join(process.cwd(), "public", "uploads", safeName));
            } catch {
                // Ignore if already removed
            }
        }

        return NextResponse.json({
            message: "Profile image updated",
            data: { profileImage: user.profileImage },
        });
    } catch (error) {
        console.error("Profile image upload failed:", error);
        return NextResponse.json(
            { message: "Could not upload profile image" },
            { status: 500 }
        );
    }
}
