import mongoConnect from "@/src/database/conntection";
import User from "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import cloudinary from "@/src/lib/cloudinary";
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
            return NextResponse.json(
                { message: "Choose a background image to upload" },
                { status: 400 }
            );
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
            .select("_id backgroundImage")
            .lean<{ _id: unknown; backgroundImage?: string }>();

        if (!existingUser) {
            return NextResponse.json({ message: "User not found" }, { status: 404 });
        }

        const oldPublicId = extractCloudinaryPublicId(existingUser.backgroundImage);

        const buffer = Buffer.from(await image.arrayBuffer());
        const targetPublicId = `background-${loggedUser.userId}`;
        const uploadResult = await new Promise<{ secure_url: string; public_id: string }>(
            (resolve, reject) => {
                cloudinary.uploader
                    .upload_stream(
                        {
                            folder: "user-backgrounds",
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
                    )
                    .end(buffer);
            }
        );

        const user = await User.findByIdAndUpdate(
            loggedUser.userId,
            { backgroundImage: uploadResult.secure_url },
            { new: true, select: "backgroundImage" }
        ).lean<{ backgroundImage?: string }>();

        if (!user) {
            return NextResponse.json({ message: "User not found" }, { status: 404 });
        }

        if (oldPublicId && oldPublicId !== uploadResult.public_id) {
            try {
                await cloudinary.uploader.destroy(oldPublicId, {
                    resource_type: "image",
                    invalidate: true,
                });
            } catch (cleanupError) {
                console.error("Could not delete old Cloudinary background:", cleanupError);
            }
        }

        return NextResponse.json({
            message: "Background image updated",
            data: { backgroundImage: user.backgroundImage },
        });
    } catch (error) {
        console.error("Background image upload failed:", error);
        return NextResponse.json(
            { message: "Could not upload background image" },
            { status: 500 }
        );
    }
}
