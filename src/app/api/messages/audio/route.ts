import { getLoggedUser } from "@/src/lib/auth";
import cloudinary from "@/src/lib/cloudinary";
import { NextResponse } from "next/server";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: Request) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const formData = await request.formData();
        const file = formData.get("audio");

        if (!(file instanceof File) || file.size === 0) {
            return NextResponse.json(
                { message: "Audio recording is required" },
                { status: 400 }
            );
        }

        if (file.size > MAX_AUDIO_BYTES) {
            return NextResponse.json(
                { message: "Voice message must be 10 MB or smaller" },
                { status: 400 }
            );
        }

        const mime = (file.type || "").toLowerCase();
        if (mime && !mime.startsWith("audio/") && !mime.startsWith("video/webm")) {
            return NextResponse.json(
                { message: "Unsupported audio format" },
                { status: 400 }
            );
        }

        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        const uploadResult = await new Promise<{
            secure_url: string;
            duration?: number;
        }>((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
                {
                    folder: "common/voice-messages",
                    resource_type: "video",
                },
                (error, result) => {
                    if (error || !result?.secure_url) {
                        reject(error || new Error("Cloudinary upload failed"));
                        return;
                    }
                    resolve({
                        secure_url: result.secure_url,
                        duration:
                            typeof result.duration === "number"
                                ? result.duration
                                : undefined,
                    });
                }
            );
            stream.end(buffer);
        });

        return NextResponse.json(
            {
                message: "Voice message uploaded",
                data: {
                    audioUrl: uploadResult.secure_url,
                    audioDuration: Math.round(uploadResult.duration ?? 0),
                },
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("Voice upload failed:", error);
        return NextResponse.json(
            { message: "Could not upload voice message" },
            { status: 500 }
        );
    }
}
