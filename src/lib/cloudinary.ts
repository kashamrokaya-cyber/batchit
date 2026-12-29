import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

export function extractCloudinaryPublicId(url: string): string | null {
    if (!url || !url.includes("res.cloudinary.com")) return null;
    const match = url.match(/\/upload\/(?:v\d+\/)?(.+?)(?:\.[^./?#]+)?(?:\?.*)?$/);
    return match?.[1] ?? null;
}

export async function deleteCloudinaryAudio(audioUrl?: string): Promise<void> {
    if (!audioUrl) return;
    const publicId = extractCloudinaryPublicId(audioUrl);
    if (!publicId) return;
    try {
        await cloudinary.uploader.destroy(publicId, { resource_type: "video" });
    } catch (error) {
        console.warn("Could not delete voice message from Cloudinary:", error);
    }
}

export default cloudinary;