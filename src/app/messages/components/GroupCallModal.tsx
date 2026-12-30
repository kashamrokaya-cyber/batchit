'use client'

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { getSocket } from "@/src/lib/socket";
import { getIceServers } from "@/src/lib/webrtc";

type PeerStream = {
    userId: string;
    username: string;
    stream: MediaStream;
};

const ICE_SERVERS: RTCConfiguration = getIceServers();

function RemoteTile({
    peer,
    callType,
}: {
    peer: PeerStream;
    callType: "audio" | "video";
}) {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);

    useEffect(() => {
        if (videoRef.current) videoRef.current.srcObject = peer.stream;
        if (audioRef.current) audioRef.current.srcObject = peer.stream;
    }, [peer.stream]);

    return (
        <div className="relative flex h-44 flex-col items-center justify-center overflow-hidden rounded-2xl bg-[#2a201c] text-white">
            {callType === "video" ? (
                <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    className="h-full w-full object-cover"
                />
            ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#8f2d14] text-lg font-bold">
                    {peer.username.slice(0, 2).toUpperCase()}
                </div>
            )}
            <audio ref={audioRef} autoPlay className="hidden" />
            <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2.5 py-0.5 text-[11px] font-medium">
                {peer.username}
            </span>
        </div>
    );
}

type GroupCallModalProps = {
    groupId: string;
    groupName: string;
    memberIds: string[];
    callType: "audio" | "video";
    currentUser: { _id: string; username: string };
    darkMode: boolean;
    onClose: () => void;
};

export default function GroupCallModal({
    groupId,
    groupName,
    memberIds,
    callType,
    currentUser,
    darkMode,
    onClose,
}: GroupCallModalProps) {
    const [peers, setPeers] = useState<PeerStream[]>([]);
    const [isMuted, setIsMuted] = useState(false);
    const [isCameraOff, setIsCameraOff] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [cameraFacing, setCameraFacing] = useState<"user" | "environment">("user");
    const [isSwitchingCamera, setIsSwitchingCamera] = useState(false);

    const localStreamRef = useRef<MediaStream | null>(null);
    const localVideoRef = useRef<HTMLVideoElement | null>(null);
    const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
    const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
    const currentUserRef = useRef(currentUser);
    const memberIdsRef = useRef(memberIds);
    const onCloseRef = useRef(onClose);

    useEffect(() => {
        currentUserRef.current = currentUser;
    }, [currentUser]);

    useEffect(() => {
        memberIdsRef.current = memberIds;
    }, [memberIds]);

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    const removePeer = useCallback((peerId: string) => {
        const pc = peerConnectionsRef.current.get(peerId);
        if (pc) {
            pc.close();
            peerConnectionsRef.current.delete(peerId);
        }
        pendingCandidatesRef.current.delete(peerId);
        setPeers((prev) => prev.filter((p) => p.userId !== peerId));
    }, []);

    const createPC = useCallback(
        (peerId: string, peerUsername: string) => {
            const existing = peerConnectionsRef.current.get(peerId);
            if (
                existing &&
                existing.connectionState !== "closed" &&
                existing.connectionState !== "failed"
            ) {
                return existing;
            }
            if (existing) {
                existing.close();
                peerConnectionsRef.current.delete(peerId);
            }

            const pc = new RTCPeerConnection(ICE_SERVERS);
            const socket = getSocket();

            if (localStreamRef.current) {
                for (const track of localStreamRef.current.getTracks()) {
                    pc.addTrack(track, localStreamRef.current);
                }
            }

            pc.onicecandidate = (event) => {
                if (event.candidate) {
                    socket.emit("group:call:signal", {
                        to: peerId,
                        from: currentUserRef.current._id,
                        fromUser: currentUserRef.current,
                        groupId,
                        callType,
                        signal: { type: "candidate", candidate: event.candidate },
                    });
                }
            };

            pc.ontrack = (event) => {
                const [stream] = event.streams;
                if (!stream) return;
                setPeers((prev) => {
                    const exists = prev.some((p) => p.userId === peerId);
                    if (exists) {
                        return prev.map((p) =>
                            p.userId === peerId ? { ...p, stream } : p
                        );
                    }
                    return [...prev, { userId: peerId, username: peerUsername, stream }];
                });
            };

            peerConnectionsRef.current.set(peerId, pc);
            return pc;
        },
        [callType, groupId]
    );

    useEffect(() => {
        const socket = getSocket();
        let active = true;
        let hasJoined = false;

        let resolveReady: (() => void) | null = null;
        const readyPromise = new Promise<void>((resolve) => {
            resolveReady = resolve;
        });

        const flushCandidates = async (peerId: string, pc: RTCPeerConnection) => {
            const queued = pendingCandidatesRef.current.get(peerId);
            if (!queued?.length) return;
            pendingCandidatesRef.current.delete(peerId);
            for (const candidate of queued) {
                try {
                    await pc.addIceCandidate(new RTCIceCandidate(candidate));
                } catch {
                    // Ignore stale candidate
                }
            }
        };

        const setup = async () => {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: true,
                    video: callType === "video",
                });

                if (!active) {
                    for (const t of stream.getTracks()) t.stop();
                    resolveReady?.();
                    return;
                }

                localStreamRef.current = stream;
                if (localVideoRef.current) {
                    localVideoRef.current.srcObject = stream;
                }

                resolveReady?.();

                hasJoined = true;
                socket.emit("group:call:join", {
                    groupId,
                    memberIds: memberIdsRef.current,
                    userId: currentUserRef.current._id,
                    user: currentUserRef.current,
                    callType,
                });
            } catch (err) {
                resolveReady?.();
                const name = err instanceof Error ? err.name : "";
                if (name === "NotReadableError") {
                    toast.error("Camera/microphone is already in use by another browser or app.");
                } else if (name === "NotFoundError") {
                    toast.error("No camera or microphone device found.");
                } else {
                    toast.error("Allow microphone/camera permission to join the group call.");
                }
                onCloseRef.current();
            }
        };

        void setup();

        const handlePeerJoined = async (payload: {
            groupId: string;
            userId: string;
            user?: { _id: string; username: string };
        }) => {
            await readyPromise;
            if (!active || !localStreamRef.current) return;
            const me = currentUserRef.current;
            if (payload.groupId !== groupId || payload.userId === me._id) return;
            const peerName = payload.user?.username || "Member";
            const pc = createPC(payload.userId, peerName);
            if (pc.signalingState !== "stable") return;

            try {
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                socket.emit("group:call:signal", {
                    to: payload.userId,
                    from: me._id,
                    fromUser: me,
                    groupId,
                    callType,
                    signal: { type: "offer", sdp: offer },
                });
            } catch (err) {
                console.error("Group offer error:", err);
            }
        };

        const handleSignal = async (payload: {
            from: string;
            fromUser?: { _id: string; username: string };
            groupId: string;
            signal:
                | { type: "offer"; sdp: RTCSessionDescriptionInit }
                | { type: "answer"; sdp: RTCSessionDescriptionInit }
                | { type: "candidate"; candidate: RTCIceCandidateInit };
        }) => {
            await readyPromise;
            if (!active || !localStreamRef.current) return;
            const me = currentUserRef.current;
            if (payload.groupId !== groupId || payload.from === me._id) return;
            const peerName = payload.fromUser?.username || "Member";
            const pc = createPC(payload.from, peerName);

            try {
                if (payload.signal.type === "offer") {
                    if (pc.signalingState !== "stable") {
                        const isPolite = me._id.localeCompare(payload.from) < 0;
                        if (!isPolite) return;
                        await pc.setLocalDescription({ type: "rollback" });
                    }
                    await pc.setRemoteDescription(
                        new RTCSessionDescription(payload.signal.sdp)
                    );
                    await flushCandidates(payload.from, pc);
                    const answer = await pc.createAnswer();
                    await pc.setLocalDescription(answer);
                    socket.emit("group:call:signal", {
                        to: payload.from,
                        from: me._id,
                        fromUser: me,
                        groupId,
                        callType,
                        signal: { type: "answer", sdp: answer },
                    });
                } else if (payload.signal.type === "answer") {
                    if (pc.signalingState !== "have-local-offer") return;
                    await pc.setRemoteDescription(
                        new RTCSessionDescription(payload.signal.sdp)
                    );
                    await flushCandidates(payload.from, pc);
                } else if (payload.signal.type === "candidate") {
                    if (!pc.remoteDescription) {
                        const list = pendingCandidatesRef.current.get(payload.from) || [];
                        list.push(payload.signal.candidate);
                        pendingCandidatesRef.current.set(payload.from, list);
                        return;
                    }
                    await pc.addIceCandidate(
                        new RTCIceCandidate(payload.signal.candidate)
                    );
                }
            } catch (err) {
                console.error("Group signal error:", err);
            }
        };

        const handlePeerLeft = (payload: { groupId: string; userId: string }) => {
            if (payload.groupId !== groupId) return;
            removePeer(payload.userId);
        };

        socket.on("group:call:peer-joined", handlePeerJoined);
        socket.on("group:call:signal", handleSignal);
        socket.on("group:call:peer-left", handlePeerLeft);

        return () => {
            active = false;
            socket.off("group:call:peer-joined", handlePeerJoined);
            socket.off("group:call:signal", handleSignal);
            socket.off("group:call:peer-left", handlePeerLeft);
            if (hasJoined) {
                socket.emit("group:call:leave", {
                    groupId,
                    memberIds: memberIdsRef.current,
                    userId: currentUserRef.current._id,
                });
            }

            for (const pc of peerConnectionsRef.current.values()) {
                pc.close();
            }
            peerConnectionsRef.current.clear();
            pendingCandidatesRef.current.clear();

            if (localStreamRef.current) {
                for (const track of localStreamRef.current.getTracks()) {
                    track.stop();
                }
                localStreamRef.current = null;
            }
        };
    }, [callType, createPC, groupId, removePeer]);

    const toggleMute = () => {
        const audioTrack = localStreamRef.current?.getAudioTracks()[0];
        if (!audioTrack) return;
        audioTrack.enabled = !audioTrack.enabled;
        setIsMuted(!audioTrack.enabled);
    };

    const toggleCamera = () => {
        const videoTrack = localStreamRef.current?.getVideoTracks()[0];
        if (!videoTrack) return;
        videoTrack.enabled = !videoTrack.enabled;
        setIsCameraOff(!videoTrack.enabled);
    };

    const switchCamera = async () => {
        if (callType !== "video" || isSwitchingCamera) return;
        const currentStream = localStreamRef.current;
        if (!currentStream) return;

        const prevFacing = cameraFacing;
        const nextFacing = prevFacing === "user" ? "environment" : "user";
        const oldVideoTrack = currentStream.getVideoTracks()[0];
        const oldDeviceId = oldVideoTrack?.getSettings?.().deviceId;

        setIsSwitchingCamera(true);
        try {
            // Mobile browsers require stopping the active camera track BEFORE opening the other lens
            if (oldVideoTrack) {
                currentStream.removeTrack(oldVideoTrack);
                oldVideoTrack.stop();
            }

            await new Promise((resolve) => setTimeout(resolve, 100));

            let newStream: MediaStream | null = null;
            try {
                newStream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: { exact: nextFacing } },
                    audio: false,
                });
            } catch {
                const devices = await navigator.mediaDevices.enumerateDevices();
                const videoInputs = devices.filter((d) => d.kind === "videoinput");
                const altDevice = videoInputs.find((d) => d.deviceId && d.deviceId !== oldDeviceId);
                if (altDevice) {
                    newStream = await navigator.mediaDevices.getUserMedia({
                        video: { deviceId: { exact: altDevice.deviceId } },
                        audio: false,
                    });
                } else {
                    newStream = await navigator.mediaDevices.getUserMedia({
                        video: { facingMode: nextFacing },
                        audio: false,
                    });
                }
            }

            const newVideoTrack = newStream?.getVideoTracks()[0];
            if (!newVideoTrack) {
                throw new Error("No video track returned");
            }

            newVideoTrack.enabled = !isCameraOff;
            currentStream.addTrack(newVideoTrack);

            for (const pc of peerConnectionsRef.current.values()) {
                const sender = pc
                    .getSenders()
                    .find((s) => s.track?.kind === "video" || s.track === null);
                if (sender) {
                    await sender.replaceTrack(newVideoTrack);
                }
            }

            if (localVideoRef.current) {
                localVideoRef.current.srcObject = null;
                localVideoRef.current.srcObject = currentStream;
                void localVideoRef.current.play().catch(() => {});
            }
            setCameraFacing(nextFacing);
        } catch {
            try {
                const fallbackStream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: prevFacing },
                    audio: false,
                });
                const fallbackTrack = fallbackStream.getVideoTracks()[0];
                if (fallbackTrack) {
                    fallbackTrack.enabled = !isCameraOff;
                    currentStream.addTrack(fallbackTrack);
                    for (const pc of peerConnectionsRef.current.values()) {
                        const sender = pc
                            .getSenders()
                            .find((s) => s.track?.kind === "video" || s.track === null);
                        if (sender) {
                            await sender.replaceTrack(fallbackTrack);
                        }
                    }
                    if (localVideoRef.current) {
                        localVideoRef.current.srcObject = currentStream;
                        void localVideoRef.current.play().catch(() => {});
                    }
                }
            } catch {
                // Ignore restore error
            }
            toast.error("Could not switch camera on this device.");
        } finally {
            setIsSwitchingCamera(false);
        }
    };

    const cardClass = darkMode
        ? "border-[#3a2f2b] bg-[#241c19] text-[#f4eae4]"
        : "border-[#efe2db] bg-white text-[#2b201c]";

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={`Group ${callType} call`}
            className={`fixed inset-0 z-50 flex items-center justify-center bg-black/75 ${
                isFullscreen ? "p-0" : "p-4"
            }`}
        >
            <div
                className={`flex flex-col overflow-hidden border shadow-2xl ${cardClass} ${
                    isFullscreen
                        ? "h-[100dvh] w-screen max-w-none rounded-none border-0"
                        : "w-full max-w-3xl rounded-3xl"
                }`}
            >
                <div className="flex shrink-0 items-center justify-between border-b border-[#f0e3dc] px-5 py-3.5">
                    <div>
                        <h3 className="font-serif text-[20px] font-semibold">
                            {groupName}
                        </h3>
                        <p className="text-xs text-[#7b665e]">
                            Group {callType} call • {peers.length + 1} connected
                        </p>
                    </div>
                    {callType === "video" ? (
                        <button
                            type="button"
                            onClick={() => setIsFullscreen((prev) => !prev)}
                            title={isFullscreen ? "Exit full screen" : "Full screen"}
                            aria-label={isFullscreen ? "Exit full screen" : "Full screen"}
                            className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                                darkMode ? "border-[#4b3831] hover:bg-[#332722]" : "border-[#e3d2c8] hover:bg-[#f7efe9]"
                            }`}
                        >
                            {isFullscreen ? (
                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                                    <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                                    <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                                    <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                                </svg>
                            ) : (
                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M15 3h6v6" />
                                    <path d="M9 21H3v-6" />
                                    <path d="M21 3l-7 7" />
                                    <path d="M3 21l7-7" />
                                </svg>
                            )}
                        </button>
                    ) : null}
                </div>

                <div
                    className={`grid grid-cols-1 gap-3 bg-[#1a1412] p-4 sm:grid-cols-2 ${
                        isFullscreen ? "flex-1 min-h-0 overflow-y-auto content-center" : ""
                    }`}
                >
                    {/* Local user tile */}
                    <div
                        className={`relative flex flex-col items-center justify-center overflow-hidden rounded-2xl bg-[#2a201c] text-white ${
                            isFullscreen ? "min-h-[220px]" : "h-44"
                        }`}
                    >
                        {callType === "video" ? (
                            <video
                                ref={localVideoRef}
                                autoPlay
                                playsInline
                                muted
                                className={`h-full w-full object-cover ${
                                    cameraFacing === "user" ? "scale-x-[-1]" : ""
                                }`}
                            />
                        ) : (
                            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#8f2d14] text-lg font-bold">
                                {currentUser.username.slice(0, 2).toUpperCase()}
                            </div>
                        )}
                        <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2.5 py-0.5 text-[11px] font-medium">
                            You ({currentUser.username})
                        </span>
                    </div>

                    {/* Remote group peers */}
                    {peers.map((peer) => (
                        <RemoteTile key={peer.userId} peer={peer} callType={callType} />
                    ))}
                </div>

                <div className="flex shrink-0 flex-wrap items-center justify-center gap-2.5 p-4">
                    <button
                        type="button"
                        onClick={toggleMute}
                        title={isMuted ? "Unmute microphone" : "Mute microphone"}
                        className={`rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer ${
                            darkMode ? "border-[#4b3831]" : "border-[#e3d2c8]"
                        }`}
                    >
                        {isMuted ? "Unmute" : "Mute"}
                    </button>
                    {callType === "video" ? (
                        <>
                            <button
                                type="button"
                                onClick={toggleCamera}
                                title={isCameraOff ? "Turn camera on" : "Turn camera off"}
                                className={`rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer ${
                                    darkMode ? "border-[#4b3831]" : "border-[#e3d2c8]"
                                }`}
                            >
                                {isCameraOff ? "Camera on" : "Camera off"}
                            </button>
                            <button
                                type="button"
                                onClick={() => void switchCamera()}
                                disabled={isSwitchingCamera}
                                title={cameraFacing === "user" ? "Switch to back camera" : "Switch to front camera"}
                                className={`rounded-full border px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer ${
                                    darkMode ? "border-[#4b3831]" : "border-[#e3d2c8]"
                                }`}
                            >
                                {cameraFacing === "user" ? "Back cam" : "Front cam"}
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsFullscreen((prev) => !prev)}
                                title={isFullscreen ? "Exit full screen" : "Full screen"}
                                className={`rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer ${
                                    darkMode ? "border-[#4b3831]" : "border-[#e3d2c8]"
                                }`}
                            >
                                {isFullscreen ? "Exit full" : "Full screen"}
                            </button>
                        </>
                    ) : null}
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-full bg-[#b42318] px-6 py-2 text-xs font-semibold text-white hover:bg-[#912018] cursor-pointer"
                    >
                        Leave call
                    </button>
                </div>
            </div>
        </div>
    );
}
