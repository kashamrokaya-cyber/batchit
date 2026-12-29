'use client'

import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

type VoiceRecorderButtonProps = {
    darkMode: boolean;
    disabled?: boolean;
    onSendVoice: (audioUrl: string, audioDuration: number) => Promise<void>;
};

function formatDuration(totalSeconds: number): string {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function getSupportedMimeType(): string {
    if (typeof MediaRecorder === "undefined") return "";
    const candidates = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
        "audio/mp4",
    ];
    for (const mime of candidates) {
        if (MediaRecorder.isTypeSupported(mime)) {
            return mime;
        }
    }
    return "";
}

export default function VoiceRecorderButton({
    darkMode,
    disabled = false,
    onSendVoice,
}: VoiceRecorderButtonProps) {
    const [isRecording, setIsRecording] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [seconds, setSeconds] = useState(0);

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const secondsRef = useRef(0);
    const cancelFlagRef = useRef(false);

    const stopTimer = () => {
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
    };

    const stopStream = () => {
        if (streamRef.current) {
            for (const track of streamRef.current.getTracks()) {
                track.stop();
            }
            streamRef.current = null;
        }
    };

    useEffect(() => {
        return () => {
            cancelFlagRef.current = true;
            stopTimer();
            if (
                mediaRecorderRef.current &&
                mediaRecorderRef.current.state !== "inactive"
            ) {
                mediaRecorderRef.current.stop();
            }
            stopStream();
        };
    }, []);

    const startRecording = async () => {
        if (disabled || isRecording || isUploading) return;
        if (
            typeof navigator === "undefined" ||
            !navigator.mediaDevices?.getUserMedia ||
            typeof MediaRecorder === "undefined"
        ) {
            toast.error("Voice recording is not supported in this browser.");
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;
            chunksRef.current = [];
            cancelFlagRef.current = false;
            secondsRef.current = 0;
            setSeconds(0);

            const mimeType = getSupportedMimeType();
            const recorder = mimeType
                ? new MediaRecorder(stream, { mimeType })
                : new MediaRecorder(stream);
            mediaRecorderRef.current = recorder;

            recorder.ondataavailable = (event) => {
                if (event.data && event.data.size > 0) {
                    chunksRef.current.push(event.data);
                }
            };

            recorder.onstop = async () => {
                stopTimer();
                stopStream();
                setIsRecording(false);

                const recordedDuration = secondsRef.current;
                const shouldCancel = cancelFlagRef.current;
                const chunks = chunksRef.current;
                chunksRef.current = [];
                mediaRecorderRef.current = null;

                if (shouldCancel || chunks.length === 0) {
                    setSeconds(0);
                    return;
                }

                const blobType = recorder.mimeType || mimeType || "audio/webm";
                const ext = blobType.includes("mp4")
                    ? "m4a"
                    : blobType.includes("ogg")
                      ? "ogg"
                      : "webm";
                const blob = new Blob(chunks, { type: blobType });
                const file = new File([blob], `voice-${Date.now()}.${ext}`, {
                    type: blobType,
                });

                setIsUploading(true);
                try {
                    const formData = new FormData();
                    formData.append("audio", file);

                    const res = await fetch("/api/messages/audio", {
                        method: "POST",
                        body: formData,
                    });
                    const json = (await res.json()) as {
                        data?: { audioUrl: string; audioDuration?: number };
                        message?: string;
                    };

                    if (!res.ok || !json.data?.audioUrl) {
                        toast.error(json.message || "Could not upload voice message.");
                        return;
                    }

                    const finalDuration =
                        json.data.audioDuration && json.data.audioDuration > 0
                            ? json.data.audioDuration
                            : recordedDuration;
                    await onSendVoice(json.data.audioUrl, finalDuration);
                } catch {
                    toast.error("Could not send voice message.");
                } finally {
                    setIsUploading(false);
                    setSeconds(0);
                }
            };

            recorder.start(250);
            setIsRecording(true);
            timerRef.current = setInterval(() => {
                secondsRef.current += 1;
                setSeconds(secondsRef.current);
            }, 1000);
        } catch (err) {
            stopStream();
            const name = err instanceof Error ? err.name : "";
            if (name === "NotAllowedError") {
                toast.error("Allow microphone permission to record a voice message.");
            } else {
                toast.error("Could not access your microphone.");
            }
        }
    };

    const cancelRecording = () => {
        cancelFlagRef.current = true;
        if (
            mediaRecorderRef.current &&
            mediaRecorderRef.current.state !== "inactive"
        ) {
            mediaRecorderRef.current.stop();
        } else {
            stopTimer();
            stopStream();
            setIsRecording(false);
            setSeconds(0);
        }
    };

    const sendRecording = () => {
        cancelFlagRef.current = false;
        if (
            mediaRecorderRef.current &&
            mediaRecorderRef.current.state !== "inactive"
        ) {
            mediaRecorderRef.current.stop();
        }
    };

    if (isRecording) {
        return (
            <div
                className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-3 text-xs font-medium ${
                    darkMode
                        ? "border-[#5a3a30] bg-[#31211c] text-[#f4eae4]"
                        : "border-[#e9cfc3] bg-[#fdf1eb] text-[#2b201c]"
                }`}
            >
                <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse" />
                <span className="tabular-nums min-w-[34px]">
                    {formatDuration(seconds)}
                </span>
                <button
                    type="button"
                    onClick={cancelRecording}
                    aria-label="Cancel voice recording"
                    title="Cancel"
                    className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
                        darkMode ? "hover:bg-[#442d26]" : "hover:bg-[#f2dfd6]"
                    }`}
                >
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                </button>
                <button
                    type="button"
                    onClick={sendRecording}
                    aria-label="Send voice message"
                    title="Send voice message"
                    className="inline-flex h-7 items-center rounded-full bg-[#8f2d14] px-2.5 text-[11px] font-semibold text-white hover:bg-[#762410] cursor-pointer"
                >
                    Send
                </button>
            </div>
        );
    }

    return (
        <button
            type="button"
            onClick={() => void startRecording()}
            disabled={disabled || isUploading}
            aria-label="Record voice message"
            title={isUploading ? "Uploading voice..." : "Record voice message"}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors disabled:opacity-50 cursor-pointer ${
                darkMode
                    ? "border-[#3c302c] bg-[#2c221f] text-[#f4eae4] hover:bg-[#3a2c27]"
                    : "border-[#eedfd7] bg-[#fbf4f0] text-[#5c453c] hover:bg-[#f3e6de]"
            }`}
        >
            {isUploading ? (
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="9" className="opacity-25" />
                    <path d="M21 12a9 9 0 0 1-9 9" />
                </svg>
            ) : (
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="2" width="6" height="12" rx="3" />
                    <path d="M5 10v2a7 7 0 0 0 14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="22" />
                    <line x1="8" y1="22" x2="16" y2="22" />
                </svg>
            )}
        </button>
    );
}
