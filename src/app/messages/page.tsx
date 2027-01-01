'use client'

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "react-toastify";
import NotificationBell from "../dashboard/components/NotificationBell";
import ProfileDropdown, { type UserProfile } from "../dashboard/components/ProfileDropdown";
import SearchBar from "../dashboard/components/SearchBar";
import CreateGroupModal, { type ChatGroup } from "./components/CreateGroupModal";
import GroupCallModal from "./components/GroupCallModal";
import GroupSettingsModal from "./components/GroupSettingsModal";
import VoiceRecorderButton from "./components/VoiceRecorderButton";
import MessageMenu from "./components/MessageMenu";
import { getSocket } from "@/src/lib/socket";
import { getIceServers } from "@/src/lib/webrtc";

type ChatUser = {
    _id: string;
    username: string;
    handle: string;
    profileImage?: string;
    neighborhood?: string;
};

type ChatThread = {
    user: ChatUser;
    lastMessage: {
        text: string;
        createdAt: string;
        senderId: string;
    } | null;
    unreadCount: number;
};

type ChatMessage = {
    _id: string;
    sender: string;
    receiver: string;
    text: string;
    audioUrl?: string;
    audioDuration?: number;
    callType?: "" | "audio" | "video";
    callStatus?: "" | "missed" | "declined" | "ended";
    callDuration?: number;
    isRead: boolean;
    createdAt: string;
};

type GroupChatMessage = {
    _id: string;
    group: string;
    sender: {
        _id: string;
        username: string;
        profileImage?: string;
    } | null;
    text: string;
    audioUrl?: string;
    audioDuration?: number;
    createdAt: string;
};

type IncomingGroupCall = {
    groupId: string;
    groupName: string;
    memberIds: string[];
    callType: "audio" | "video";
    callerId?: string;
    callerName: string;
};

type CallState = {
    status: "idle" | "calling" | "incoming" | "connected";
    callType: "audio" | "video";
    peer: ChatUser | null;
    offer?: RTCSessionDescriptionInit;
};

const ICE_SERVERS: RTCConfiguration = getIceServers();

function formatCallDuration(totalSeconds: number): string {
    if (!totalSeconds || totalSeconds < 1) return "";
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    if (mins === 0) return `${secs}s`;
    return `${mins}m ${secs}s`;
}

function formatCallLabel(
    callType?: "" | "audio" | "video",
    callStatus?: "" | "missed" | "declined" | "ended",
    callDuration?: number
): string {
    if (!callType || !callStatus) return "";
    const noun = callType === "video" ? "video call" : "voice call";
    if (callStatus === "missed") return `Missed ${noun}`;
    if (callStatus === "declined") return `Declined ${noun}`;
    const dur = formatCallDuration(callDuration || 0);
    return dur
        ? `${callType === "video" ? "Video" : "Voice"} call • ${dur}`
        : `${callType === "video" ? "Video" : "Voice"} call ended`;
}

function getSafeAvatarSrc(profileImage?: string): string {
    if (!profileImage || profileImage === "/default-avatar.svg") {
        return "/Avatar.svg";
    }
    return profileImage;
}

function formatClock(isoDate: string): string {
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatShortAge(isoDate?: string): string {
    if (!isoDate) return "";
    const diffSeconds = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
    if (diffSeconds < 60) return "now";
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes}m`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d`;
}

export default function MessagesPage() {
    const router = useRouter();

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [isLoadingProfile, setIsLoadingProfile] = useState(true);
    const [darkMode, setDarkMode] = useState(false);

    const [threads, setThreads] = useState<ChatThread[]>([]);
    const [isLoadingThreads, setIsLoadingThreads] = useState(true);
    const [threadSearch, setThreadSearch] = useState("");
    const [selectedPeer, setSelectedPeer] = useState<ChatUser | null>(null);
    const [groups, setGroups] = useState<ChatGroup[]>([]);
    const [selectedGroup, setSelectedGroup] = useState<ChatGroup | null>(null);
    const [showGroupSettings, setShowGroupSettings] = useState(false);
    const [groupMessages, setGroupMessages] = useState<GroupChatMessage[]>([]);
    const [isLoadingGroupMessages, setIsLoadingGroupMessages] = useState(false);
    const [groupTypingUsers, setGroupTypingUsers] = useState<Record<string, string>>({});
    const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
    const [activeGroupCall, setActiveGroupCall] = useState<{
        groupId: string;
        groupName: string;
        memberIds: string[];
        callType: "audio" | "video";
    } | null>(null);
    const [incomingGroupCall, setIncomingGroupCall] = useState<IncomingGroupCall | null>(null);

    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [isLoadingMessages, setIsLoadingMessages] = useState(false);
    const [draft, setDraft] = useState("");
    const [isSending, setIsSending] = useState(false);
    const [audioPlaybackRates, setAudioPlaybackRates] = useState<Record<string, number>>({});
    const audioElementRefs = useRef<Map<string, HTMLAudioElement>>(new Map());

    // Real-time presence & typing
    const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
    const [typingUserIds, setTypingUserIds] = useState<Set<string>>(new Set());
    const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isTypingSentRef = useRef(false);
    const messagesEndRef = useRef<HTMLDivElement | null>(null);

    // WebRTC call state
    const [callState, setCallState] = useState<CallState>({
        status: "idle",
        callType: "audio",
        peer: null,
    });
    const [isMuted, setIsMuted] = useState(false);
    const [isCameraOff, setIsCameraOff] = useState(false);
    const [isCallFullscreen, setIsCallFullscreen] = useState(false);
    const [cameraFacing, setCameraFacing] = useState<"user" | "environment">("user");
    const [isSwitchingCamera, setIsSwitchingCamera] = useState(false);
    const peerConnRef = useRef<RTCPeerConnection | null>(null);
    const localStreamRef = useRef<MediaStream | null>(null);
    const localVideoRef = useRef<HTMLVideoElement | null>(null);
    const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
    const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
    const remoteStreamRef = useRef<MediaStream | null>(null);
    const callConnectedAtRef = useRef<number | null>(null);
    const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);

    const selectedPeerRef = useRef<ChatUser | null>(null);
    const selectedGroupRef = useRef<ChatGroup | null>(null);
    const threadsRef = useRef<ChatThread[]>([]);
    const profileRef = useRef<UserProfile | null>(null);
    const callStateRef = useRef<CallState>(callState);

    useEffect(() => {
        selectedPeerRef.current = selectedPeer;
    }, [selectedPeer]);

    useEffect(() => {
        selectedGroupRef.current = selectedGroup;
    }, [selectedGroup]);

    useEffect(() => {
        callStateRef.current = callState;
    }, [callState]);

    // Ensure local video preview always attaches once the call modal mounts
    useEffect(() => {
        if (
            callState.status !== "idle" &&
            callState.callType === "video" &&
            localVideoRef.current &&
            localStreamRef.current
        ) {
            localVideoRef.current.srcObject = localStreamRef.current;
        }
        if (callState.status !== "idle" && remoteStreamRef.current) {
            if (remoteVideoRef.current) {
                remoteVideoRef.current.srcObject = remoteStreamRef.current;
                void remoteVideoRef.current.play().catch(() => {});
            }
            if (remoteAudioRef.current) {
                remoteAudioRef.current.srcObject = remoteStreamRef.current;
                void remoteAudioRef.current.play().catch(() => {});
            }
        }
    }, [callState.status, callState.callType]);

    useEffect(() => {
        threadsRef.current = threads;
    }, [threads]);

    useEffect(() => {
        profileRef.current = profile;
    }, [profile]);

    const fetchThreads = useCallback(async () => {
        try {
            const response = await fetch("/api/messages");
            if (!response.ok) return;
            const result = (await response.json()) as {
                data?: { threads: ChatThread[] };
            };
            if (result.data?.threads) {
                setThreads(result.data.threads);
                setSelectedPeer((current) =>
                    current ? current : result.data!.threads[0]?.user ?? null
                );
            }
        } catch {
            // Keep current threads
        } finally {
            setIsLoadingThreads(false);
        }
    }, []);

    const fetchGroups = useCallback(async () => {
        try {
            const response = await fetch("/api/groups");
            if (!response.ok) return;
            const result = (await response.json()) as { data?: ChatGroup[] };
            if (Array.isArray(result.data)) {
                setGroups(result.data);
                const socket = getSocket();
                for (const g of result.data) {
                    socket.emit("group:join", g._id);
                }
            }
        } catch {
            // Keep existing groups
        }
    }, []);

    // Load logged-in profile & threads & groups
    useEffect(() => {
        let isMounted = true;

        const init = async () => {
            try {
                const response = await fetch("/api/profile");
                const result = (await response.json()) as { data?: UserProfile };
                if (!isMounted) return;
                if (!result.data) {
                    router.replace("/login");
                    return;
                }
                setProfile(result.data);
                await Promise.all([fetchThreads(), fetchGroups()]);
            } catch {
                if (isMounted) router.replace("/login");
            } finally {
                if (isMounted) setIsLoadingProfile(false);
            }
        };

        void init();

        return () => {
            isMounted = false;
        };
    }, [router, fetchThreads, fetchGroups]);

    // Load selected group messages
    useEffect(() => {
        if (!selectedGroup?._id) {
            setGroupMessages([]);
            return;
        }

        let isMounted = true;

        const loadGroupMsgs = async () => {
            setIsLoadingGroupMessages(true);
            try {
                const response = await fetch(`/api/groups/${selectedGroup._id}/messages`);
                if (!response.ok) return;
                const result = (await response.json()) as { data?: GroupChatMessage[] };
                if (isMounted && Array.isArray(result.data)) {
                    setGroupMessages(result.data);
                }
            } finally {
                if (isMounted) setIsLoadingGroupMessages(false);
            }
        };

        void loadGroupMsgs();
        getSocket().emit("group:join", selectedGroup._id);

        return () => {
            isMounted = false;
        };
    }, [selectedGroup?._id]);

    // Load selected conversation
    useEffect(() => {
        if (!selectedPeer?._id) {
            setMessages([]);
            return;
        }

        let isMounted = true;

        const loadConversation = async () => {
            setIsLoadingMessages(true);
            try {
                const response = await fetch(`/api/messages/${selectedPeer._id}`);
                if (!response.ok) return;
                const result = (await response.json()) as { data?: ChatMessage[] };
                if (isMounted && Array.isArray(result.data)) {
                    setMessages(result.data);
                    setThreads((prev) =>
                        prev.map((t) =>
                            t.user._id === selectedPeer._id
                                ? { ...t, unreadCount: 0 }
                                : t
                        )
                    );
                }
            } finally {
                if (isMounted) setIsLoadingMessages(false);
            }
        };

        void loadConversation();

        return () => {
            isMounted = false;
        };
    }, [selectedPeer?._id]);

    // Scroll to bottom when messages change
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, [messages, groupMessages, typingUserIds, groupTypingUsers]);

    const cleanupCall = useCallback(() => {
        if (peerConnRef.current) {
            peerConnRef.current.close();
            peerConnRef.current = null;
        }
        if (localStreamRef.current) {
            for (const track of localStreamRef.current.getTracks()) {
                track.stop();
            }
            localStreamRef.current = null;
        }
        if (localVideoRef.current) {
            localVideoRef.current.srcObject = null;
        }
        if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = null;
        }
        if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = null;
        }
        remoteStreamRef.current = null;
        setIsMuted(false);
        setIsCameraOff(false);
        setIsCallFullscreen(false);
        setCameraFacing("user");
        setIsSwitchingCamera(false);
        callConnectedAtRef.current = null;
        pendingIceCandidatesRef.current = [];
        setCallState({ status: "idle", callType: "audio", peer: null });
    }, []);

    const flushPendingIceCandidates = useCallback(async (pc: RTCPeerConnection) => {
        const queued = pendingIceCandidatesRef.current;
        if (!queued.length) return;
        pendingIceCandidatesRef.current = [];
        for (const candidate of queued) {
            try {
                await pc.addIceCandidate(new RTCIceCandidate(candidate));
            } catch {
                // Ignore stale ICE candidate
            }
        }
    }, []);

    const logCallEvent = useCallback(
        async (
            peerId: string,
            callType: "audio" | "video",
            callStatus: "missed" | "declined" | "ended",
            callDuration = 0
        ) => {
            try {
                const response = await fetch("/api/messages", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        receiverId: peerId,
                        callType,
                        callStatus,
                        callDuration,
                    }),
                });
                const result = (await response.json()) as { data?: ChatMessage };
                if (!response.ok || !result.data) return;
                const saved = result.data;
                setMessages((prev) =>
                    prev.some((m) => m._id === saved._id) ? prev : [...prev, saved]
                );
                getSocket().emit("message:send", saved);
            } catch {
                // Non-blocking call log
            }
        },
        []
    );

    const createPeerConnection = useCallback(
        (peerId: string) => {
            const pc = new RTCPeerConnection(ICE_SERVERS);
            const socket = getSocket();

            pc.onicecandidate = (event) => {
                if (event.candidate && profileRef.current?._id) {
                    socket.emit("call:ice-candidate", {
                        to: peerId,
                        from: profileRef.current._id,
                        candidate: event.candidate,
                    });
                }
            };

            pc.ontrack = (event) => {
                const [stream] = event.streams;
                if (!stream) return;
                remoteStreamRef.current = stream;
                if (remoteVideoRef.current) {
                    remoteVideoRef.current.srcObject = stream;
                    void remoteVideoRef.current.play().catch(() => {});
                }
                if (remoteAudioRef.current) {
                    remoteAudioRef.current.srcObject = stream;
                    void remoteAudioRef.current.play().catch(() => {});
                }
            };

            pc.onconnectionstatechange = () => {
                if (
                    pc.connectionState === "failed" ||
                    pc.connectionState === "closed"
                ) {
                    cleanupCall();
                }
            };

            peerConnRef.current = pc;
            return pc;
        },
        [cleanupCall]
    );

    // Socket.io connection + event listeners
    useEffect(() => {
        if (!profile?._id) return;

        const socket = getSocket();
        socket.emit("user:online", profile._id);

        const handleOnlineUsers = (ids: string[]) => {
            const onlineSet = new Set(ids.map((id) => String(id)));
            setOnlineUserIds(onlineSet);

            // If the active call peer went offline unexpectedly, end the call cleanly
            const currentCall = callStateRef.current;
            if (
                currentCall.status !== "idle" &&
                currentCall.peer?._id &&
                !onlineSet.has(currentCall.peer._id)
            ) {
                toast.info(`${currentCall.peer.username} disconnected`);
                cleanupCall();
            }
        };

        const handleNewMessage = (msg: ChatMessage) => {
            const myId = profile._id;
            const currentPeerId = selectedPeerRef.current?._id;
            const otherId = msg.sender === myId ? msg.receiver : msg.sender;

            if (currentPeerId === otherId) {
                setMessages((prev) =>
                    prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]
                );
            }

            setThreads((prev) => {
                const existing = prev.find((t) => t.user._id === otherId);
                if (!existing) {
                    void fetchThreads();
                    return prev;
                }

                const updatedThread: ChatThread = {
                    ...existing,
                    lastMessage: {
                        text:
                            msg.text ||
                            (msg.audioUrl ? "Voice message" : "") ||
                            formatCallLabel(msg.callType, msg.callStatus, msg.callDuration),
                        createdAt: msg.createdAt,
                        senderId: msg.sender,
                    },
                    unreadCount:
                        msg.receiver === myId && currentPeerId !== otherId
                            ? existing.unreadCount + 1
                            : existing.unreadCount,
                };

                return [
                    updatedThread,
                    ...prev.filter((t) => t.user._id !== otherId),
                ];
            });
        };

        const handleTypingUpdate = ({
            from,
            isTyping,
        }: {
            from: string;
            isTyping: boolean;
        }) => {
            setTypingUserIds((prev) => {
                const next = new Set(prev);
                if (isTyping) next.add(from);
                else next.delete(from);
                return next;
            });
        };

        const handleIncomingOffer = (payload: {
            from: string;
            fromUser?: ChatUser;
            callType: "audio" | "video";
            offer: RTCSessionDescriptionInit;
        }) => {
            if (callStateRef.current.status !== "idle") {
                socket.emit("call:reject", { to: payload.from, from: profile._id });
                return;
            }
            pendingIceCandidatesRef.current = [];
            const caller =
                payload.fromUser ||
                threadsRef.current.find((t) => t.user._id === payload.from)?.user || {
                    _id: payload.from,
                    username: "Neighbor",
                    handle: "@member",
                    profileImage: "/Avatar.svg",
                };

            setCallState({
                status: "incoming",
                callType: payload.callType,
                peer: caller,
                offer: payload.offer,
            });
        };

        const handleCallAnswer = async (payload: {
            from?: string;
            answer: RTCSessionDescriptionInit;
        }) => {
            const pc = peerConnRef.current;
            if (!pc) return;
            const currentPeerId = callStateRef.current.peer?._id;
            if (payload.from && currentPeerId && payload.from !== currentPeerId) {
                return;
            }
            if (pc.signalingState !== "have-local-offer") {
                return;
            }
            try {
                await pc.setRemoteDescription(
                    new RTCSessionDescription(payload.answer)
                );
                await flushPendingIceCandidates(pc);
                callConnectedAtRef.current = Date.now();
                setCallState((prev) => ({ ...prev, status: "connected" }));
            } catch (err) {
                console.error("Failed to apply call answer:", err);
                cleanupCall();
            }
        };

        const handleIceCandidate = async (payload: {
            from?: string;
            candidate: RTCIceCandidateInit;
        }) => {
            const currentPeerId = callStateRef.current.peer?._id;
            if (payload.from && currentPeerId && payload.from !== currentPeerId) {
                return;
            }
            const pc = peerConnRef.current;
            if (!pc || !pc.remoteDescription) {
                pendingIceCandidatesRef.current.push(payload.candidate);
                return;
            }
            try {
                await pc.addIceCandidate(
                    new RTCIceCandidate(payload.candidate)
                );
            } catch {
                // Ignore late ICE candidates
            }
        };

        const handleCallRejected = (payload?: { from?: string }) => {
            const currentPeerId = callStateRef.current.peer?._id;
            if (payload?.from && currentPeerId && payload.from !== currentPeerId) {
                return;
            }
            toast.info("Call was declined");
            cleanupCall();
        };

        const handleCallEnded = (payload?: { from?: string }) => {
            const currentCall = callStateRef.current;
            if (currentCall.status === "idle") return;
            if (
                payload?.from &&
                currentCall.peer?._id &&
                payload.from !== currentCall.peer._id
            ) {
                return;
            }
            toast.info(
                currentCall.status === "incoming" ? "Call cancelled" : "Call ended"
            );
            cleanupCall();
        };

        const handleGroupMessageNew = (msg: GroupChatMessage) => {
            if (selectedGroupRef.current?._id === msg.group) {
                setGroupMessages((prev) =>
                    prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]
                );
            }
            setGroups((prev) => {
                const existing = prev.find((g) => g._id === msg.group);
                if (!existing) {
                    void fetchGroups();
                    return prev;
                }
                const updated: ChatGroup = {
                    ...existing,
                    lastMessage: {
                        text: msg.text || (msg.audioUrl ? "Voice message" : ""),
                        createdAt: msg.createdAt,
                    },
                };
                return [updated, ...prev.filter((g) => g._id !== msg.group)];
            });
        };

        const handleGroupTyping = (payload: {
            groupId: string;
            user: { id: string; username: string };
            isTyping: boolean;
        }) => {
            if (payload.user.id === profile._id) return;
            setGroupTypingUsers((prev) => {
                const next = { ...prev };
                if (payload.isTyping) {
                    next[payload.groupId] = payload.user.username;
                } else if (next[payload.groupId] === payload.user.username) {
                    delete next[payload.groupId];
                }
                return next;
            });
        };

        const handleGroupCallIncoming = (payload: {
            groupId: string;
            groupName: string;
            memberIds?: string[];
            callType: "audio" | "video";
            fromUser?: { _id: string; username: string };
        }) => {
            if (payload.fromUser?._id === profile._id) return;
            setIncomingGroupCall({
                groupId: payload.groupId,
                groupName: payload.groupName,
                memberIds: Array.isArray(payload.memberIds) ? payload.memberIds : [],
                callType: payload.callType,
                callerId: payload.fromUser?._id,
                callerName: payload.fromUser?.username || "A friend",
            });
        };

        const handleMessageDeleted = (payload: {
            _id: string;
            sender: string;
            receiver: string;
        }) => {
            if (!payload?._id) return;
            setMessages((prev) => prev.filter((m) => m._id !== payload._id));
            void fetchThreads();
        };

        const handleGroupMessageDeleted = (payload: {
            groupId: string;
            messageId: string;
        }) => {
            if (!payload?.groupId || !payload?.messageId) return;
            if (selectedGroupRef.current?._id === payload.groupId) {
                setGroupMessages((prev) =>
                    prev.filter((m) => m._id !== payload.messageId)
                );
            }
            void fetchGroups();
        };

        socket.on("users:online", handleOnlineUsers);
        socket.on("message:new", handleNewMessage);
        socket.on("message:deleted", handleMessageDeleted);
        socket.on("typing:update", handleTypingUpdate);
        socket.on("call:offer", handleIncomingOffer);
        socket.on("call:answer", handleCallAnswer);
        socket.on("call:ice-candidate", handleIceCandidate);
        socket.on("call:reject", handleCallRejected);
        socket.on("call:end", handleCallEnded);
        socket.on("group:message:new", handleGroupMessageNew);
        socket.on("group:message:deleted", handleGroupMessageDeleted);
        socket.on("group:typing:update", handleGroupTyping);
        socket.on("group:call:incoming", handleGroupCallIncoming);

        const handleGroupCallPeerLeft = (payload: {
            groupId: string;
            userId: string;
        }) => {
            setIncomingGroupCall((prev) => {
                if (!prev || prev.groupId !== payload.groupId) return prev;
                if (prev.callerId && payload.userId !== prev.callerId) return prev;
                return null;
            });
        };
        socket.on("group:call:peer-left", handleGroupCallPeerLeft);

        const handleConnect = () => {
            socket.emit("user:online", profile._id);
            void fetchGroups();
        };
        socket.on("connect", handleConnect);

        return () => {
            socket.off("connect", handleConnect);
            socket.off("group:call:peer-left", handleGroupCallPeerLeft);
            socket.off("users:online", handleOnlineUsers);
            socket.off("message:new", handleNewMessage);
            socket.off("message:deleted", handleMessageDeleted);
            socket.off("typing:update", handleTypingUpdate);
            socket.off("call:offer", handleIncomingOffer);
            socket.off("call:answer", handleCallAnswer);
            socket.off("call:ice-candidate", handleIceCandidate);
            socket.off("call:reject", handleCallRejected);
            socket.off("call:end", handleCallEnded);
            socket.off("group:message:new", handleGroupMessageNew);
            socket.off("group:message:deleted", handleGroupMessageDeleted);
            socket.off("group:typing:update", handleGroupTyping);
            socket.off("group:call:incoming", handleGroupCallIncoming);
        };
    }, [profile?._id, fetchThreads, fetchGroups, cleanupCall, flushPendingIceCandidates]);

    const startCall = async (callType: "audio" | "video") => {
        if (!selectedPeer || !profile?._id) return;
        if (callStateRef.current.status !== "idle") return;
        if (!onlineUserIds.has(String(selectedPeer._id))) {
            toast.info(`${selectedPeer.username} is offline right now.`);
            return;
        }
        pendingIceCandidatesRef.current = [];

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: callType === "video",
            });
            localStreamRef.current = stream;
            if (localVideoRef.current) {
                localVideoRef.current.srcObject = stream;
            }

            const pc = createPeerConnection(selectedPeer._id);
            for (const track of stream.getTracks()) {
                pc.addTrack(track, stream);
            }

            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);

            setCallState({
                status: "calling",
                callType,
                peer: selectedPeer,
            });

            getSocket().emit("call:offer", {
                to: selectedPeer._id,
                from: profile._id,
                fromUser: {
                    _id: profile._id,
                    username: profile.username,
                    handle: `@${profile.username.toLowerCase().replace(/\s+/g, ".")}`,
                    profileImage: profile.profileImage || "/Avatar.svg",
                },
                callType,
                offer,
            });
        } catch {
            toast.error("Allow microphone/camera access to start a call.");
            cleanupCall();
        }
    };

    const acceptIncomingCall = async () => {
        if (
            !callState.peer ||
            !callState.offer ||
            !profile?._id ||
            callStateRef.current.status !== "incoming" ||
            peerConnRef.current
        ) {
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: callState.callType === "video",
            });
            if (callStateRef.current.status !== "incoming" || peerConnRef.current) {
                for (const track of stream.getTracks()) track.stop();
                return;
            }
            localStreamRef.current = stream;
            if (localVideoRef.current) {
                localVideoRef.current.srcObject = stream;
            }

            const pc = createPeerConnection(callState.peer._id);
            for (const track of stream.getTracks()) {
                pc.addTrack(track, stream);
            }

            await pc.setRemoteDescription(new RTCSessionDescription(callState.offer));
            await flushPendingIceCandidates(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);

            getSocket().emit("call:answer", {
                to: callState.peer._id,
                from: profile._id,
                answer,
            });

            callConnectedAtRef.current = Date.now();
            setCallState((prev) => ({ ...prev, status: "connected" }));
        } catch {
            toast.error("Could not access microphone/camera.");
            rejectIncomingCall();
        }
    };

    const rejectIncomingCall = () => {
        const current = callStateRef.current;
        const peerId = current.peer?._id ?? callState.peer?._id;
        if (peerId && profile?._id) {
            getSocket().emit("call:reject", {
                to: peerId,
                from: profile._id,
            });
            void logCallEvent(peerId, current.callType, "declined", 0);
        }
        cleanupCall();
    };

    const endActiveCall = () => {
        const current = callStateRef.current;
        const peerId = current.peer?._id ?? callState.peer?._id;
        if (peerId && profile?._id) {
            getSocket().emit("call:end", {
                to: peerId,
                from: profile._id,
            });
            if (current.status === "connected") {
                const durationSec = callConnectedAtRef.current
                    ? Math.max(
                          1,
                          Math.round((Date.now() - callConnectedAtRef.current) / 1000)
                      )
                    : 0;
                void logCallEvent(peerId, current.callType, "ended", durationSec);
            } else if (current.status === "calling") {
                void logCallEvent(peerId, current.callType, "missed", 0);
            }
        }
        cleanupCall();
    };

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
        if (callStateRef.current.callType !== "video" || isSwitchingCamera) return;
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
                // Fallback: pick another videoinput device by deviceId (helps on some Android phones)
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

            const sender = peerConnRef.current
                ?.getSenders()
                .find((s) => s.track?.kind === "video" || s.track === null);
            if (sender) {
                await sender.replaceTrack(newVideoTrack);
            }

            if (localVideoRef.current) {
                localVideoRef.current.srcObject = null;
                localVideoRef.current.srcObject = currentStream;
                void localVideoRef.current.play().catch(() => {});
            }
            setCameraFacing(nextFacing);
        } catch {
            // Attempt to restore previous camera so the call doesn't go blank
            try {
                const fallbackStream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: prevFacing },
                    audio: false,
                });
                const fallbackTrack = fallbackStream.getVideoTracks()[0];
                if (fallbackTrack) {
                    fallbackTrack.enabled = !isCameraOff;
                    currentStream.addTrack(fallbackTrack);
                    const sender = peerConnRef.current
                        ?.getSenders()
                        .find((s) => s.track?.kind === "video" || s.track === null);
                    if (sender) {
                        await sender.replaceTrack(fallbackTrack);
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

    const emitTyping = (isTyping: boolean) => {
        if (!profile?._id) return;
        const socket = getSocket();

        if (selectedGroup?._id) {
            socket.emit(isTyping ? "group:typing:start" : "group:typing:stop", {
                groupId: selectedGroup._id,
                memberIds: selectedGroup.members.map((m) => m._id),
                fromUser: { id: profile._id, username: profile.username },
            });
            isTypingSentRef.current = isTyping;
            return;
        }

        if (!selectedPeer?._id) return;
        socket.emit(isTyping ? "typing:start" : "typing:stop", {
            to: selectedPeer._id,
            from: profile._id,
        });
        isTypingSentRef.current = isTyping;
    };

    const handleStartGroupCall = (callType: "audio" | "video") => {
        if (!selectedGroup || !profile?._id) return;
        const memberIds = selectedGroup.members.map((m) => m._id);
        getSocket().emit("group:call:start", {
            groupId: selectedGroup._id,
            groupName: selectedGroup.name,
            memberIds,
            callType,
            fromUser: { _id: profile._id, username: profile.username },
        });
        setActiveGroupCall({
            groupId: selectedGroup._id,
            groupName: selectedGroup.name,
            memberIds,
            callType,
        });
    };

    const handleDraftChange = (value: string) => {
        setDraft(value);

        if (value.trim() && !isTypingSentRef.current) {
            emitTyping(true);
        }

        if (typingTimeoutRef.current) {
            clearTimeout(typingTimeoutRef.current);
        }

        typingTimeoutRef.current = setTimeout(() => {
            if (isTypingSentRef.current) {
                emitTyping(false);
            }
        }, 1500);
    };

    const handleSendMessage = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!draft.trim() || isSending) return;

        if (selectedGroup) {
            const text = draft.trim();
            setDraft("");
            setIsSending(true);
            if (isTypingSentRef.current) emitTyping(false);

            try {
                const response = await fetch(
                    `/api/groups/${selectedGroup._id}/messages`,
                    {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ text }),
                    }
                );
                const result = (await response.json()) as {
                    data?: GroupChatMessage;
                    message?: string;
                };

                if (!response.ok || !result.data) {
                    toast.error(result.message || "Could not send message");
                    setDraft(text);
                    return;
                }

                const saved = result.data;
                setGroupMessages((prev) =>
                    prev.some((m) => m._id === saved._id) ? prev : [...prev, saved]
                );
                getSocket().emit("group:message:send", {
                    groupId: selectedGroup._id,
                    memberIds: selectedGroup.members.map((m) => m._id),
                    message: saved,
                });
            } catch {
                toast.error("Could not send message. Please try again.");
                setDraft(text);
            } finally {
                setIsSending(false);
            }
            return;
        }

        if (!selectedPeer) return;

        const text = draft.trim();
        setDraft("");
        setIsSending(true);
        if (isTypingSentRef.current) {
            emitTyping(false);
        }

        try {
            const response = await fetch("/api/messages", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    receiverId: selectedPeer._id,
                    text,
                }),
            });
            const result = (await response.json()) as {
                data?: ChatMessage;
                message?: string;
            };

            if (!response.ok || !result.data) {
                toast.error(result.message || "Could not send message");
                setDraft(text);
                return;
            }

            const savedMessage = result.data;
            setMessages((prev) =>
                prev.some((m) => m._id === savedMessage._id)
                    ? prev
                    : [...prev, savedMessage]
            );
            getSocket().emit("message:send", savedMessage);
        } catch {
            toast.error("Could not send message. Please try again.");
            setDraft(text);
        } finally {
            setIsSending(false);
        }
    };

    const handleSendVoiceMessage = async (
        audioUrl: string,
        audioDuration: number
    ) => {
        if (selectedGroup) {
            const response = await fetch(
                `/api/groups/${selectedGroup._id}/messages`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ audioUrl, audioDuration }),
                }
            );
            const result = (await response.json()) as {
                data?: GroupChatMessage;
                message?: string;
            };

            if (!response.ok || !result.data) {
                toast.error(result.message || "Could not send voice message");
                return;
            }

            const saved = result.data;
            setGroupMessages((prev) =>
                prev.some((m) => m._id === saved._id) ? prev : [...prev, saved]
            );
            getSocket().emit("group:message:send", {
                groupId: selectedGroup._id,
                memberIds: selectedGroup.members.map((m) => m._id),
                message: saved,
            });
            return;
        }

        if (!selectedPeer) return;

        const response = await fetch("/api/messages", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                receiverId: selectedPeer._id,
                audioUrl,
                audioDuration,
            }),
        });
        const result = (await response.json()) as {
            data?: ChatMessage;
            message?: string;
        };

        if (!response.ok || !result.data) {
            toast.error(result.message || "Could not send voice message");
            return;
        }

        const savedMessage = result.data;
        setMessages((prev) =>
            prev.some((m) => m._id === savedMessage._id)
                ? prev
                : [...prev, savedMessage]
        );
        getSocket().emit("message:send", savedMessage);
    };

    const handleDeleteDirectMessage = async (msg: ChatMessage) => {
        if (msg.sender !== profile?._id) return;
        if (!window.confirm("Delete this message?")) return;
        try {
            const response = await fetch(`/api/messages/delete/${msg._id}`, {
                method: "DELETE",
            });
            const result = (await response.json()) as {
                data?: { _id: string; sender: string; receiver: string };
                message?: string;
            };
            if (!response.ok || !result.data) {
                toast.error(result.message || "Could not delete message");
                return;
            }
            setMessages((prev) => prev.filter((m) => m._id !== msg._id));
            getSocket().emit("message:delete", result.data);
            void fetchThreads();
        } catch {
            toast.error("Could not delete message");
        }
    };

    const handleDeleteGroupMessage = async (msg: GroupChatMessage) => {
        if (!selectedGroup || msg.sender?._id !== profile?._id) return;
        if (!window.confirm("Delete this message?")) return;
        try {
            const response = await fetch(
                `/api/groups/${selectedGroup._id}/messages/${msg._id}`,
                { method: "DELETE" }
            );
            const result = (await response.json()) as { message?: string };
            if (!response.ok) {
                toast.error(result.message || "Could not delete message");
                return;
            }
            setGroupMessages((prev) => prev.filter((m) => m._id !== msg._id));
            getSocket().emit("group:message:delete", {
                groupId: selectedGroup._id,
                memberIds: selectedGroup.members.map((m) => m._id),
                messageId: msg._id,
            });
            void fetchGroups();
        } catch {
            toast.error("Could not delete message");
        }
    };

    const handleChangeAudioSpeed = (messageId: string, rate: number) => {
        setAudioPlaybackRates((prev) => ({ ...prev, [messageId]: rate }));
        const audioEl = audioElementRefs.current.get(messageId);
        if (audioEl) {
            audioEl.playbackRate = rate;
        }
    };

    const filteredThreads = useMemo(() => {
        const q = threadSearch.trim().toLowerCase();
        if (!q) return threads;
        return threads.filter(
            (t) =>
                t.user.username.toLowerCase().includes(q) ||
                t.user.handle.toLowerCase().includes(q)
        );
    }, [threads, threadSearch]);

    const totalUnread = useMemo(
        () => threads.reduce((sum, t) => sum + t.unreadCount, 0),
        [threads]
    );

    const isSelectedOnline = Boolean(
        selectedPeer && onlineUserIds.has(selectedPeer._id)
    );
    const isSelectedTyping = Boolean(
        selectedPeer && typingUserIds.has(selectedPeer._id)
    );

    const cardClass = darkMode
        ? "border-[#3a2f2b] bg-[#241c19] text-[#f4eae4]"
        : "border-[#efe2db] bg-white text-[#2b201c]";
    const mutedText = darkMode ? "text-[#b6a096]" : "text-[#7b665e]";

    return (
        <div
            className={`min-h-screen transition-colors duration-200 ${
                darkMode
                    ? "bg-[#1a1412] text-[#f4eae4]"
                    : "bg-[#fbf6f3] text-[#2b201c]"
            }`}
        >
            {/* Header */}
            <header
                className={`sticky top-0 z-50 border-b ${
                    darkMode
                        ? "border-[#332925] bg-[#1f1815]"
                        : "border-[#f0e3dc] bg-white"
                }`}
            >
                <div className="mx-auto flex h-[68px] max-w-[1320px] items-center justify-between gap-4 px-5 sm:px-7">
                    <Link href="/dashboard" className="flex items-center gap-3 shrink-0">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#8f2d14] text-white shadow-sm">
                            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                <circle cx="12" cy="7.5" r="2.6" />
                                <circle cx="7.5" cy="14.5" r="2.6" />
                                <circle cx="16.5" cy="14.5" r="2.6" />
                            </svg>
                        </div>
                        <span className="font-serif text-[23px] font-semibold tracking-tight">
                            Batchit
                        </span>
                    </Link>

                    <div className="hidden flex-1 justify-center px-6 md:flex">
                        <SearchBar darkMode={darkMode} currentUserId={profile?._id} />
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                        <Link
                            href="/messages"
                            aria-label="Messages"
                            title="Messages"
                            className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[#fbebe5] text-[#8f2d14]"
                        >
                            <svg className="h-[20px] w-[20px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 3C6.8 3 2.5 6.8 2.5 11.4c0 2.6 1.3 4.9 3.4 6.5V21l3-1.7c1 .3 2 .4 3.1.4 5.2 0 9.5-3.8 9.5-8.3S17.2 3 12 3z" />
                                <path d="M7.5 13.8l3.2-3.4 2.1 2.2 3.7-3.4-3.2 3.5-2.1-2.2-3.7 3.3z" fill="currentColor" stroke="none" />
                            </svg>
                        </Link>
                        <NotificationBell darkMode={darkMode} />
                        <ProfileDropdown
                            profile={profile}
                            isLoading={isLoadingProfile}
                            darkMode={darkMode}
                            onToggleDarkMode={() => setDarkMode((prev) => !prev)}
                        />
                    </div>
                </div>
            </header>

            {/* Main layout matching mockup */}
            <main className="mx-auto grid max-w-[1320px] grid-cols-1 gap-0 px-0 py-0 md:gap-7 md:px-7 md:py-8 lg:grid-cols-[240px_minmax(0,1fr)]">
                {/* Left Sidebar (desktop only) */}
                <aside className="hidden space-y-4 lg:sticky lg:top-[100px] lg:block lg:self-start">
                    <nav className={`rounded-2xl border p-3 shadow-[0_2px_12px_rgba(48,29,21,0.03)] ${cardClass}`}>
                        <ul className="space-y-1">
                            <li>
                                <Link
                                    href="/dashboard"
                                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-medium transition-colors ${
                                        darkMode ? "hover:bg-[#2f2521]" : "hover:bg-[#faf2ee]"
                                    }`}
                                >
                                    <span>Home feed</span>
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/messages"
                                    className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-[14px] font-medium ${
                                        darkMode
                                            ? "bg-[#3d2922] text-[#f4a58d]"
                                            : "bg-[#fbebe5] text-[#8f2d14]"
                                    }`}
                                >
                                    <span>Messages</span>
                                    {totalUnread > 0 ? (
                                        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#8f2d14] px-1.5 text-[11px] font-semibold text-white">
                                            {totalUnread}
                                        </span>
                                    ) : null}
                                </Link>
                            </li>
                            <li>
                                <Link
                                    href="/profile"
                                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-medium transition-colors ${
                                        darkMode ? "hover:bg-[#2f2521]" : "hover:bg-[#faf2ee]"
                                    }`}
                                >
                                    <span>Profile</span>
                                </Link>
                            </li>
                        </ul>
                    </nav>

                    <Link
                        href="/dashboard"
                        className={`flex w-full items-center gap-2.5 rounded-2xl border px-4 py-3 text-[14px] font-semibold transition-colors ${
                            darkMode
                                ? "border-[#4b3831] bg-[#2d211d] text-[#f0a58d] hover:bg-[#382924]"
                                : "border-[#f1e1d8] bg-[#fdf2ec] text-[#8f2d14] hover:bg-[#f8e6dd]"
                        }`}
                    >
                        <span>← Back to feed</span>
                    </Link>
                </aside>

                {/* Messages Main Container */}
                <section className="min-w-0 md:space-y-5">
                    <div className="hidden flex-wrap items-center justify-between gap-4 md:flex">
                        <div>
                            <h1 className="font-serif text-[30px] font-semibold leading-tight tracking-tight">
                                Messages
                            </h1>
                            <p className={`mt-0.5 text-sm ${mutedText}`}>
                                Real-time chats with your mutual friends
                            </p>
                        </div>
                    </div>

                    <div
                        className={`flex h-[calc(100dvh-68px)] flex-col overflow-hidden border-t shadow-[0_2px_16px_rgba(48,29,21,0.04)] md:grid md:h-[calc(100dvh-215px)] md:min-h-[520px] md:grid-cols-[290px_minmax(0,1fr)] md:rounded-3xl md:border ${cardClass}`}
                    >
                        {/* Mobile top bar: back arrow + horizontal avatars & groups strip */}
                        <div
                            className={`flex shrink-0 items-center gap-3 overflow-x-auto border-b px-3 py-2.5 md:hidden ${
                                darkMode ? "border-[#3a2f2b]" : "border-[#f0e3dc]"
                            }`}
                        >
                            <Link
                                href="/dashboard"
                                aria-label="Back to home"
                                title="Back to home"
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                                    darkMode
                                        ? "bg-[#332722] text-[#f4eae4] hover:bg-[#40312b]"
                                        : "bg-[#f8eee8] text-[#2b201c] hover:bg-[#efe0d7]"
                                }`}
                            >
                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M19 12H5" />
                                    <path d="M12 19l-7-7 7-7" />
                                </svg>
                            </Link>
                            {threads.map((thread) => {
                                const isActive =
                                    !selectedGroup && selectedPeer?._id === thread.user._id;
                                const isOnline = onlineUserIds.has(String(thread.user._id));
                                return (
                                    <button
                                        key={thread.user._id}
                                        type="button"
                                        onClick={() => {
                                            setSelectedGroup(null);
                                            setSelectedPeer(thread.user);
                                        }}
                                        title={thread.user.username}
                                        className="relative flex shrink-0 flex-col items-center cursor-pointer"
                                    >
                                        <span
                                            className={`relative rounded-full transition-all ${
                                                isActive
                                                    ? "ring-2 ring-[#8f2d14] ring-offset-2"
                                                    : ""
                                            }`}
                                        >
                                            <img
                                                src={getSafeAvatarSrc(thread.user.profileImage)}
                                                onError={(e) => {
                                                    e.currentTarget.onerror = null;
                                                    e.currentTarget.src = "/Avatar.svg";
                                                }}
                                                alt={thread.user.username}
                                                className="h-12 w-12 rounded-full object-cover bg-[#efe2db]"
                                            />
                                            {thread.unreadCount > 0 ? (
                                                <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-[#8f2d14] ring-2 ring-white" />
                                            ) : isOnline ? (
                                                <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white" />
                                            ) : null}
                                        </span>
                                    </button>
                                );
                            })}

                            {groups.map((group) => {
                                const isActive = selectedGroup?._id === group._id;
                                const initials = group.name
                                    .split(/\s+/)
                                    .map((w) => w[0])
                                    .join("")
                                    .slice(0, 2)
                                    .toUpperCase();
                                return (
                                    <button
                                        key={group._id}
                                        type="button"
                                        onClick={() => {
                                            setSelectedPeer(null);
                                            setSelectedGroup(group);
                                            getSocket().emit("group:join", group._id);
                                        }}
                                        title={group.name}
                                        className="relative flex shrink-0 flex-col items-center cursor-pointer"
                                    >
                                        <span
                                            className={`flex h-12 w-12 items-center justify-center rounded-full bg-[#b5482b] text-xs font-bold text-white transition-all ${
                                                isActive
                                                    ? "ring-2 ring-[#8f2d14] ring-offset-2"
                                                    : ""
                                            }`}
                                        >
                                            {initials || "G"}
                                        </span>
                                    </button>
                                );
                            })}

                            <button
                                type="button"
                                onClick={() => setShowCreateGroupModal(true)}
                                aria-label="Create group chat"
                                title="Create group"
                                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                                    darkMode
                                        ? "border-[#4b3831] bg-[#332722] text-[#f0a58d] hover:bg-[#40312b]"
                                        : "border-[#f1e1d8] bg-[#fdf2ec] text-[#8f2d14] hover:bg-[#f6e4db]"
                                }`}
                            >
                                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                    <circle cx="9" cy="8" r="3" />
                                    <path d="M3 19c0-3 2.7-5 6-5s6 2 6 5" />
                                    <path d="M16 5.5a3 3 0 0 1 0 5.5" />
                                    <path d="M18 14c2.1.5 3.5 2.2 3.5 5" />
                                </svg>
                            </button>
                        </div>

                        {/* Threads List (desktop only) */}
                        <div
                            className={`hidden min-h-0 flex-col overflow-hidden border-b md:flex md:border-b-0 md:border-r ${
                                darkMode ? "border-[#3a2f2b]" : "border-[#f0e3dc]"
                            }`}
                        >
                            <div className="p-4">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-baseline gap-2">
                                        <h2 className="text-[16px] font-semibold">Chats</h2>
                                        <span className={`text-xs ${mutedText}`}>
                                            {threads.length + groups.length}
                                        </span>
                                    </div>

                                    {/* Create Group icon at top of Chats section */}
                                    <button
                                        type="button"
                                        onClick={() => setShowCreateGroupModal(true)}
                                        aria-label="Create group chat"
                                        title="Create group"
                                        className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer ${
                                            darkMode
                                                ? "bg-[#3d2922] text-[#f0a58d] hover:bg-[#4c342b]"
                                                : "bg-[#fbebe5] text-[#8f2d14] hover:bg-[#f4ddd4]"
                                        }`}
                                    >
                                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                            <circle cx="9" cy="7" r="3" />
                                            <path d="M3 19c0-3 2.7-5 6-5s6 2 6 5" />
                                            <line x1="19" y1="8" x2="19" y2="14" />
                                            <line x1="16" y1="11" x2="22" y2="11" />
                                        </svg>
                                    </button>
                                </div>
                                <input
                                    type="search"
                                    value={threadSearch}
                                    onChange={(e) => setThreadSearch(e.target.value)}
                                    placeholder="Search people..."
                                    className={`mt-3 h-9 w-full rounded-full border px-3.5 text-xs outline-none ${
                                        darkMode
                                            ? "border-[#3c302c] bg-[#2c221f] text-[#f4eae4] placeholder:text-[#9c877f]"
                                            : "border-[#eedfd7] bg-[#fbf4f0] text-[#2b201c] placeholder:text-[#8f7970]"
                                    }`}
                                />
                            </div>

                            <div className="flex-1 overflow-y-auto">
                                {isLoadingThreads ? (
                                    <p className={`px-4 py-6 text-center text-xs ${mutedText}`}>
                                        Loading chats...
                                    </p>
                                ) : filteredThreads.length === 0 ? (
                                    <p className={`px-4 py-6 text-center text-xs ${mutedText}`}>
                                        Add mutual friends to start chatting.
                                    </p>
                                ) : (
                                    filteredThreads.map((thread) => {
                                        const isSelected =
                                            !selectedGroup && selectedPeer?._id === thread.user._id;
                                        const isOnline = onlineUserIds.has(thread.user._id);
                                        const isTyping = typingUserIds.has(thread.user._id);

                                        return (
                                            <button
                                                key={thread.user._id}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedGroup(null);
                                                    setSelectedPeer(thread.user);
                                                }}
                                                className={`flex w-full items-center gap-3 border-t px-4 py-3 text-left transition-colors cursor-pointer ${
                                                    darkMode ? "border-[#332925]" : "border-[#f6ece6]"
                                                } ${
                                                    isSelected
                                                        ? darkMode
                                                            ? "bg-[#382721]"
                                                            : "bg-[#fdf1eb]"
                                                        : darkMode
                                                          ? "hover:bg-[#2d2320]"
                                                          : "hover:bg-[#fcf6f2]"
                                                }`}
                                            >
                                                <div className="relative shrink-0">
                                                    <img
                                                        src={getSafeAvatarSrc(thread.user.profileImage)}
                                                        onError={(e) => {
                                                            e.currentTarget.onerror = null;
                                                            e.currentTarget.src = "/Avatar.svg";
                                                        }}
                                                        alt={thread.user.username}
                                                        className="h-10 w-10 rounded-full object-cover bg-[#efe2db]"
                                                    />
                                                    <span
                                                        className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                                                            isOnline ? "bg-emerald-500" : "bg-[#b9aaa3]"
                                                        }`}
                                                    />
                                                </div>

                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <p className="truncate text-[13px] font-semibold">
                                                            {thread.user.username}
                                                        </p>
                                                        <span className={`shrink-0 text-[11px] ${mutedText}`}>
                                                            {formatShortAge(thread.lastMessage?.createdAt)}
                                                        </span>
                                                    </div>
                                                    <div className="mt-0.5 flex items-center justify-between gap-2">
                                                        <p
                                                            className={`truncate text-xs ${
                                                                isTyping
                                                                    ? "font-medium text-emerald-600"
                                                                    : mutedText
                                                            }`}
                                                        >
                                                            {isTyping
                                                                ? "typing..."
                                                                : thread.lastMessage?.text ||
                                                                  "Say hello!"}
                                                        </p>
                                                        {thread.unreadCount > 0 ? (
                                                            <span className="h-2 w-2 shrink-0 rounded-full bg-[#8f2d14]" />
                                                        ) : null}
                                                    </div>
                                                </div>
                                            </button>
                                        );
                                    })
                                )}

                                {/* Groups list inside Chats section */}
                                {groups
                                    .filter((g) =>
                                        g.name.toLowerCase().includes(threadSearch.trim().toLowerCase())
                                    )
                                    .map((group) => {
                                        const isSelected = selectedGroup?._id === group._id;
                                        const typingName = groupTypingUsers[group._id];
                                        return (
                                            <button
                                                key={group._id}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedPeer(null);
                                                    setSelectedGroup(group);
                                                }}
                                                className={`flex w-full items-center gap-3 border-t px-4 py-3 text-left transition-colors cursor-pointer ${
                                                    darkMode ? "border-[#332925]" : "border-[#f6ece6]"
                                                } ${
                                                    isSelected
                                                        ? darkMode
                                                            ? "bg-[#382721]"
                                                            : "bg-[#fdf1eb]"
                                                        : darkMode
                                                          ? "hover:bg-[#2d2320]"
                                                          : "hover:bg-[#fcf6f2]"
                                                }`}
                                            >
                                                <div
                                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                                                        darkMode
                                                            ? "bg-[#3d2922] text-[#f0a58d]"
                                                            : "bg-[#f8ebe6] text-[#8f2d14]"
                                                    }`}
                                                >
                                                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                                        <circle cx="9" cy="8" r="3" />
                                                        <path d="M3 19c0-3 2.7-5 6-5s6 2 6 5" />
                                                        <path d="M16 5.5a3 3 0 0 1 0 5.5" />
                                                        <path d="M18 14c2.1.5 3.5 2.2 3.5 5" />
                                                    </svg>
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <p className="truncate text-[13px] font-semibold">
                                                            {group.name}
                                                        </p>
                                                        <span className={`shrink-0 text-[11px] ${mutedText}`}>
                                                            {group.members.length}
                                                        </span>
                                                    </div>
                                                    <p
                                                        className={`mt-0.5 truncate text-xs ${
                                                            typingName
                                                                ? "font-medium text-emerald-600"
                                                                : mutedText
                                                        }`}
                                                    >
                                                        {typingName
                                                            ? `${typingName} is typing...`
                                                            : group.lastMessage?.text || "Group chat"}
                                                    </p>
                                                </div>
                                            </button>
                                        );
                                    })}
                            </div>
                        </div>

                        {/* Active Chat Pane */}
                        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                            {selectedGroup ? (
                                <>
                                    {/* Group Header */}
                                    <div
                                        className={`flex shrink-0 items-center justify-between gap-3 border-b px-5 py-3.5 ${
                                            darkMode ? "border-[#3a2f2b]" : "border-[#f0e3dc]"
                                        }`}
                                    >
                                        <div className="flex min-w-0 items-center gap-3">
                                            <div
                                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                                                    darkMode
                                                        ? "bg-[#3d2922] text-[#f0a58d]"
                                                        : "bg-[#f8ebe6] text-[#8f2d14]"
                                                }`}
                                            >
                                                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                                    <circle cx="9" cy="8" r="3" />
                                                    <path d="M3 19c0-3 2.7-5 6-5s6 2 6 5" />
                                                    <path d="M16 5.5a3 3 0 0 1 0 5.5" />
                                                    <path d="M18 14c2.1.5 3.5 2.2 3.5 5" />
                                                </svg>
                                            </div>
                                            <div className="min-w-0">
                                                <p className="truncate text-[14px] font-semibold">
                                                    {selectedGroup.name}
                                                </p>
                                                <p className={`truncate text-xs ${mutedText}`}>
                                                    {groupTypingUsers[selectedGroup._id]
                                                        ? `${groupTypingUsers[selectedGroup._id]} is typing...`
                                                        : `${selectedGroup.members.length} members`}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleStartGroupCall("audio")}
                                                aria-label="Group voice call"
                                                title="Group voice call"
                                                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors cursor-pointer ${
                                                    darkMode ? "hover:bg-[#332722]" : "hover:bg-[#f7efe9]"
                                                }`}
                                            >
                                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z" />
                                                </svg>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleStartGroupCall("video")}
                                                aria-label="Group video call"
                                                title="Group video call"
                                                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors cursor-pointer ${
                                                    darkMode ? "hover:bg-[#332722]" : "hover:bg-[#f7efe9]"
                                                }`}
                                            >
                                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                                    <polygon points="23 7 16 12 23 17 23 7" />
                                                    <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                                                </svg>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setShowGroupSettings(true)}
                                                aria-label="Group settings"
                                                title="Group settings"
                                                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors cursor-pointer ${
                                                    darkMode ? "hover:bg-[#332722]" : "hover:bg-[#f7efe9]"
                                                }`}
                                            >
                                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                                    <circle cx="12" cy="12" r="1" />
                                                    <circle cx="12" cy="5" r="1" />
                                                    <circle cx="12" cy="19" r="1" />
                                                </svg>
                                            </button>
                                        </div>
                                    </div>

                                    {/* Group Messages */}
                                    <div
                                        className={`min-h-0 flex-1 space-y-3 overflow-y-auto p-5 ${
                                            darkMode ? "bg-[#1e1714]" : "bg-[#fcf8f5]"
                                        }`}
                                    >
                                        {isLoadingGroupMessages ? (
                                            <p className={`py-8 text-center text-xs ${mutedText}`}>
                                                Loading messages...
                                            </p>
                                        ) : groupMessages.length === 0 ? (
                                            <p className={`py-8 text-center text-xs ${mutedText}`}>
                                                Start the conversation in {selectedGroup.name}!
                                            </p>
                                        ) : (
                                            groupMessages.map((msg) => {
                                                const isMine = msg.sender?._id === profile?._id;
                                                return (
                                                    <div
                                                        key={msg._id}
                                                        className={`flex items-end gap-2 ${
                                                            isMine ? "justify-end" : "justify-start"
                                                        }`}
                                                    >
                                                        {!isMine ? (
                                                            <img
                                                                src={getSafeAvatarSrc(msg.sender?.profileImage)}
                                                                onError={(e) => {
                                                                    e.currentTarget.onerror = null;
                                                                    e.currentTarget.src = "/Avatar.svg";
                                                                }}
                                                                alt={msg.sender?.username || "Member"}
                                                                className="h-7 w-7 shrink-0 rounded-full object-cover bg-[#efe2db]"
                                                            />
                                                        ) : null}

                                                        {isMine ? (
                                                            <MessageMenu
                                                                isMine={isMine}
                                                                hasAudio={Boolean(msg.audioUrl)}
                                                                playbackRate={audioPlaybackRates[msg._id] ?? 1}
                                                                darkMode={darkMode}
                                                                onSpeedChange={(rate) =>
                                                                    handleChangeAudioSpeed(msg._id, rate)
                                                                }
                                                                onDelete={() => void handleDeleteGroupMessage(msg)}
                                                            />
                                                        ) : null}

                                                        <div
                                                            className={`max-w-[72%] rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed shadow-sm ${
                                                                isMine
                                                                    ? "rounded-br-md bg-[#8f2d14] text-white"
                                                                    : darkMode
                                                                      ? "rounded-bl-md border border-[#3a2f2b] bg-[#2a211e] text-[#f4eae4]"
                                                                      : "rounded-bl-md border border-[#efe2db] bg-white text-[#2b201c]"
                                                            }`}
                                                        >
                                                            {!isMine && msg.sender?.username ? (
                                                                <p className="mb-0.5 text-[11px] font-semibold text-[#8f2d14]">
                                                                    {msg.sender.username}
                                                                </p>
                                                            ) : null}
                                                            {msg.audioUrl ? (
                                                                <div className="my-1">
                                                                    <audio
                                                                        ref={(el) => {
                                                                            if (el) {
                                                                                el.playbackRate =
                                                                                    audioPlaybackRates[msg._id] ?? 1;
                                                                                audioElementRefs.current.set(
                                                                                    msg._id,
                                                                                    el
                                                                                );
                                                                            } else {
                                                                                audioElementRefs.current.delete(
                                                                                    msg._id
                                                                                );
                                                                            }
                                                                        }}
                                                                        controls
                                                                        preload="metadata"
                                                                        src={msg.audioUrl}
                                                                        className="h-9 max-w-[230px]"
                                                                    />
                                                                    {msg.audioDuration ||
                                                                    (audioPlaybackRates[msg._id] ?? 1) !== 1 ? (
                                                                        <p
                                                                            className={`mt-0.5 text-[10px] ${
                                                                                isMine ? "text-white/75" : mutedText
                                                                            }`}
                                                                        >
                                                                            Voice message
                                                                            {msg.audioDuration
                                                                                ? ` • ${Math.floor(msg.audioDuration / 60)}:${(msg.audioDuration % 60).toString().padStart(2, "0")}`
                                                                                : ""}
                                                                            {(audioPlaybackRates[msg._id] ?? 1) !== 1
                                                                                ? ` • ${audioPlaybackRates[msg._id]}x`
                                                                                : ""}
                                                                        </p>
                                                                    ) : null}
                                                                </div>
                                                            ) : null}
                                                            {msg.text ? (
                                                                <p className="whitespace-pre-wrap">{msg.text}</p>
                                                            ) : null}
                                                            <p
                                                                className={`mt-1 text-[10px] ${
                                                                    isMine ? "text-right text-white/75" : mutedText
                                                                }`}
                                                            >
                                                                {formatClock(msg.createdAt)}
                                                            </p>
                                                        </div>

                                                        {!isMine && msg.audioUrl ? (
                                                            <MessageMenu
                                                                isMine={false}
                                                                hasAudio={true}
                                                                playbackRate={audioPlaybackRates[msg._id] ?? 1}
                                                                darkMode={darkMode}
                                                                onSpeedChange={(rate) =>
                                                                    handleChangeAudioSpeed(msg._id, rate)
                                                                }
                                                            />
                                                        ) : null}
                                                    </div>
                                                );
                                            })
                                        )}
                                        {groupTypingUsers[selectedGroup._id] ? (
                                            <div className="flex items-center gap-2">
                                                <div
                                                    className={`rounded-2xl px-4 py-2 text-xs italic ${
                                                        darkMode
                                                            ? "bg-[#2a211e] text-[#b6a096]"
                                                            : "border border-[#efe2db] bg-white text-[#7b665e]"
                                                    }`}
                                                >
                                                    {groupTypingUsers[selectedGroup._id]} is typing...
                                                </div>
                                            </div>
                                        ) : null}
                                        <div ref={messagesEndRef} />
                                    </div>

                                    {/* Group Composer */}
                                    <form
                                        onSubmit={handleSendMessage}
                                        className={`flex shrink-0 items-center gap-2.5 border-t px-4 py-3 ${
                                            darkMode ? "border-[#3a2f2b]" : "border-[#f0e3dc]"
                                        }`}
                                    >
                                        <input
                                            type="text"
                                            value={draft}
                                            onChange={(e) => handleDraftChange(e.target.value)}
                                            placeholder={`Write a message to ${selectedGroup.name}...`}
                                            maxLength={2000}
                                            className={`h-10 flex-1 rounded-full border px-4 text-sm outline-none transition-colors ${
                                                darkMode
                                                    ? "border-[#3c302c] bg-[#2c221f] text-[#f4eae4] placeholder:text-[#9c877f] focus:border-[#8f2d14]"
                                                    : "border-[#eedfd7] bg-[#fbf4f0] text-[#2b201c] placeholder:text-[#8f7970] focus:border-[#d5b5a7]"
                                            }`}
                                        />
                                        <VoiceRecorderButton
                                            darkMode={darkMode}
                                            disabled={isSending}
                                            onSendVoice={handleSendVoiceMessage}
                                        />
                                        <button
                                            type="submit"
                                            disabled={!draft.trim() || isSending}
                                            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#8f2d14] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#762410] disabled:opacity-50 cursor-pointer"
                                        >
                                            <span>Send</span>
                                        </button>
                                    </form>
                                </>
                            ) : !selectedPeer ? (
                                <div className="flex flex-1 items-center justify-center p-8 text-center">
                                    <div>
                                        <p className="font-serif text-[22px] font-semibold">
                                            Select a conversation
                                        </p>
                                        <p className={`mt-1 text-sm ${mutedText}`}>
                                            Pick a friend on the left to chat, call, or video call.
                                        </p>
                                    </div>
                                </div>
                            ) : (
                                <>
                                    {/* Chat Header */}
                                    <div
                                        className={`flex shrink-0 items-center justify-between gap-3 border-b px-5 py-3.5 ${
                                            darkMode ? "border-[#3a2f2b]" : "border-[#f0e3dc]"
                                        }`}
                                    >
                                        <div className="flex min-w-0 items-center gap-3">
                                            <div className="relative shrink-0">
                                                <img
                                                    src={getSafeAvatarSrc(selectedPeer.profileImage)}
                                                    onError={(e) => {
                                                        e.currentTarget.onerror = null;
                                                        e.currentTarget.src = "/Avatar.svg";
                                                    }}
                                                    alt={selectedPeer.username}
                                                    className="h-10 w-10 rounded-full object-cover bg-[#efe2db]"
                                                />
                                                <span
                                                    className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                                                        isSelectedOnline ? "bg-emerald-500" : "bg-[#b9aaa3]"
                                                    }`}
                                                />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="truncate text-[14px] font-semibold">
                                                    {selectedPeer.username}
                                                </p>
                                                <p
                                                    className={`truncate text-xs ${
                                                        isSelectedTyping || isSelectedOnline
                                                            ? "text-emerald-600 font-medium"
                                                            : mutedText
                                                    }`}
                                                >
                                                    {isSelectedTyping
                                                        ? "typing..."
                                                        : isSelectedOnline
                                                          ? `${selectedPeer.handle} • Online`
                                                          : `${selectedPeer.handle} • Offline`}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => void startCall("audio")}
                                                aria-label="Voice call"
                                                title="Voice call"
                                                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors cursor-pointer ${
                                                    darkMode
                                                        ? "hover:bg-[#332722]"
                                                        : "hover:bg-[#f7efe9]"
                                                }`}
                                            >
                                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z" />
                                                </svg>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => void startCall("video")}
                                                aria-label="Video call"
                                                title="Video call"
                                                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors cursor-pointer ${
                                                    darkMode
                                                        ? "hover:bg-[#332722]"
                                                        : "hover:bg-[#f7efe9]"
                                                }`}
                                            >
                                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                                    <polygon points="23 7 16 12 23 17 23 7" />
                                                    <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                                                </svg>
                                            </button>

                                            <Link
                                                href={`/users/${selectedPeer._id}`}
                                                className={`ml-1 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                                                    darkMode
                                                        ? "border-[#4b3831] hover:bg-[#332722]"
                                                        : "border-[#e8d6cc] hover:bg-[#faf2ee]"
                                                }`}
                                            >
                                                View profile
                                            </Link>
                                        </div>
                                    </div>

                                    {/* Messages Stream */}
                                    <div
                                        className={`min-h-0 flex-1 space-y-3 overflow-y-auto p-5 ${
                                            darkMode ? "bg-[#1e1714]" : "bg-[#fcf8f5]"
                                        }`}
                                    >
                                        {isLoadingMessages ? (
                                            <p className={`py-8 text-center text-xs ${mutedText}`}>
                                                Loading messages...
                                            </p>
                                        ) : messages.length === 0 ? (
                                            <p className={`py-8 text-center text-xs ${mutedText}`}>
                                                No messages yet. Send the first message to {selectedPeer.username}!
                                            </p>
                                        ) : (
                                            messages.map((msg) => {
                                                const isMine = msg.sender === profile?._id;
                                                if (msg.callType && msg.callStatus) {
                                                    const isMissedOrDeclined =
                                                        msg.callStatus === "missed" ||
                                                        msg.callStatus === "declined";
                                                    return (
                                                        <div
                                                            key={msg._id}
                                                            className="flex justify-center py-1"
                                                        >
                                                            <div
                                                                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                                                                    isMissedOrDeclined
                                                                        ? darkMode
                                                                            ? "border-[#5a2f2b] bg-[#361f1d] text-[#f4a59d]"
                                                                            : "border-[#f3d1cd] bg-[#fef3f2] text-[#b42318]"
                                                                        : darkMode
                                                                          ? "border-[#3a2f2b] bg-[#2a211e] text-[#dfd0c9]"
                                                                          : "border-[#efe2db] bg-white text-[#5c453c]"
                                                                }`}
                                                            >
                                                                {msg.callType === "video" ? (
                                                                    <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                                                        <polygon points="23 7 16 12 23 17 23 7" />
                                                                        <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                                                                    </svg>
                                                                ) : (
                                                                    <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                                                                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z" />
                                                                    </svg>
                                                                )}
                                                                <span>
                                                                    {formatCallLabel(
                                                                        msg.callType,
                                                                        msg.callStatus,
                                                                        msg.callDuration
                                                                    )}
                                                                </span>
                                                                <span className="opacity-70">
                                                                    {formatClock(msg.createdAt)}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    );
                                                }
                                                return (
                                                    <div
                                                        key={msg._id}
                                                        className={`flex items-end gap-2 ${
                                                            isMine ? "justify-end" : "justify-start"
                                                        }`}
                                                    >
                                                        {!isMine ? (
                                                            <img
                                                                src={getSafeAvatarSrc(selectedPeer.profileImage)}
                                                                onError={(e) => {
                                                                    e.currentTarget.onerror = null;
                                                                    e.currentTarget.src = "/Avatar.svg";
                                                                }}
                                                                alt={selectedPeer.username}
                                                                className="h-7 w-7 shrink-0 rounded-full object-cover bg-[#efe2db]"
                                                            />
                                                        ) : null}

                                                        {isMine ? (
                                                            <MessageMenu
                                                                isMine={isMine}
                                                                hasAudio={Boolean(msg.audioUrl)}
                                                                playbackRate={audioPlaybackRates[msg._id] ?? 1}
                                                                darkMode={darkMode}
                                                                onSpeedChange={(rate) =>
                                                                    handleChangeAudioSpeed(msg._id, rate)
                                                                }
                                                                onDelete={() => void handleDeleteDirectMessage(msg)}
                                                            />
                                                        ) : null}

                                                        <div
                                                            className={`max-w-[72%] rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed shadow-sm ${
                                                                isMine
                                                                    ? "rounded-br-md bg-[#8f2d14] text-white"
                                                                    : darkMode
                                                                      ? "rounded-bl-md border border-[#3a2f2b] bg-[#2a211e] text-[#f4eae4]"
                                                                      : "rounded-bl-md border border-[#efe2db] bg-white text-[#2b201c]"
                                                            }`}
                                                        >
                                                            {msg.audioUrl ? (
                                                                <div className="my-1">
                                                                    <audio
                                                                        ref={(el) => {
                                                                            if (el) {
                                                                                el.playbackRate =
                                                                                    audioPlaybackRates[msg._id] ?? 1;
                                                                                audioElementRefs.current.set(
                                                                                    msg._id,
                                                                                    el
                                                                                );
                                                                            } else {
                                                                                audioElementRefs.current.delete(
                                                                                    msg._id
                                                                                );
                                                                            }
                                                                        }}
                                                                        controls
                                                                        preload="metadata"
                                                                        src={msg.audioUrl}
                                                                        className="h-9 max-w-[230px]"
                                                                    />
                                                                    {msg.audioDuration ||
                                                                    (audioPlaybackRates[msg._id] ?? 1) !== 1 ? (
                                                                        <p
                                                                            className={`mt-0.5 text-[10px] ${
                                                                                isMine ? "text-white/75" : mutedText
                                                                            }`}
                                                                        >
                                                                            Voice message
                                                                            {msg.audioDuration
                                                                                ? ` • ${Math.floor(msg.audioDuration / 60)}:${(msg.audioDuration % 60).toString().padStart(2, "0")}`
                                                                                : ""}
                                                                            {(audioPlaybackRates[msg._id] ?? 1) !== 1
                                                                                ? ` • ${audioPlaybackRates[msg._id]}x`
                                                                                : ""}
                                                                        </p>
                                                                    ) : null}
                                                                </div>
                                                            ) : null}
                                                            {msg.text ? (
                                                                <p className="whitespace-pre-wrap">{msg.text}</p>
                                                            ) : null}
                                                            <p
                                                                className={`mt-1 text-[10px] ${
                                                                    isMine
                                                                        ? "text-right text-white/75"
                                                                        : mutedText
                                                                }`}
                                                            >
                                                                {formatClock(msg.createdAt)}
                                                            </p>
                                                        </div>

                                                        {!isMine && msg.audioUrl ? (
                                                            <MessageMenu
                                                                isMine={false}
                                                                hasAudio={true}
                                                                playbackRate={audioPlaybackRates[msg._id] ?? 1}
                                                                darkMode={darkMode}
                                                                onSpeedChange={(rate) =>
                                                                    handleChangeAudioSpeed(msg._id, rate)
                                                                }
                                                            />
                                                        ) : null}
                                                    </div>
                                                );
                                            })
                                        )}

                                        {isSelectedTyping ? (
                                            <div className="flex items-center gap-2">
                                                <img
                                                    src={getSafeAvatarSrc(selectedPeer.profileImage)}
                                                    onError={(e) => {
                                                        e.currentTarget.onerror = null;
                                                        e.currentTarget.src = "/Avatar.svg";
                                                    }}
                                                    alt={selectedPeer.username}
                                                    className="h-7 w-7 shrink-0 rounded-full object-cover bg-[#efe2db]"
                                                />
                                                <div
                                                    className={`rounded-2xl px-4 py-2 text-xs italic ${
                                                        darkMode
                                                            ? "bg-[#2a211e] text-[#b6a096]"
                                                            : "border border-[#efe2db] bg-white text-[#7b665e]"
                                                    }`}
                                                >
                                                    {selectedPeer.username} is typing...
                                                </div>
                                            </div>
                                        ) : null}
                                        <div ref={messagesEndRef} />
                                    </div>

                                    {/* Message Composer */}
                                    <form
                                        onSubmit={handleSendMessage}
                                        className={`flex shrink-0 items-center gap-2.5 border-t px-4 py-3 ${
                                            darkMode ? "border-[#3a2f2b]" : "border-[#f0e3dc]"
                                        }`}
                                    >
                                        <input
                                            type="text"
                                            value={draft}
                                            onChange={(e) => handleDraftChange(e.target.value)}
                                            placeholder={`Write a message to ${selectedPeer.username}...`}
                                            maxLength={2000}
                                            className={`h-10 flex-1 rounded-full border px-4 text-sm outline-none transition-colors ${
                                                darkMode
                                                    ? "border-[#3c302c] bg-[#2c221f] text-[#f4eae4] placeholder:text-[#9c877f] focus:border-[#8f2d14]"
                                                    : "border-[#eedfd7] bg-[#fbf4f0] text-[#2b201c] placeholder:text-[#8f7970] focus:border-[#d5b5a7]"
                                            }`}
                                        />
                                        <VoiceRecorderButton
                                            darkMode={darkMode}
                                            disabled={isSending}
                                            onSendVoice={handleSendVoiceMessage}
                                        />
                                        <button
                                            type="submit"
                                            disabled={!draft.trim() || isSending}
                                            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#8f2d14] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#762410] disabled:opacity-50 cursor-pointer"
                                        >
                                            <span>Send</span>
                                        </button>
                                    </form>
                                </>
                            )}
                        </div>
                    </div>
                </section>
            </main>

            {/* Create Group Modal */}
            {showCreateGroupModal ? (
                <CreateGroupModal
                    friends={threads.map((t) => t.user)}
                    darkMode={darkMode}
                    onClose={() => setShowCreateGroupModal(false)}
                    onCreated={(group) => {
                        setGroups((prev) => [group, ...prev]);
                        setSelectedPeer(null);
                        setSelectedGroup(group);
                        getSocket().emit("group:join", group._id);
                    }}
                />
            ) : null}

            {/* Incoming Group Call Banner */}
            {incomingGroupCall && !activeGroupCall ? (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                >
                    <div className={`w-full max-w-sm rounded-2xl border p-6 text-center shadow-xl ${cardClass}`}>
                        <h3 className="font-serif text-[22px] font-semibold">
                            {incomingGroupCall.groupName}
                        </h3>
                        <p className={`mt-1 text-sm ${mutedText}`}>
                            {incomingGroupCall.callerName} started a group {incomingGroupCall.callType} call
                        </p>
                        <div className="mt-5 flex justify-center gap-3">
                            <button
                                type="button"
                                onClick={() => {
                                    setActiveGroupCall({
                                        groupId: incomingGroupCall.groupId,
                                        groupName: incomingGroupCall.groupName,
                                        memberIds: incomingGroupCall.memberIds,
                                        callType: incomingGroupCall.callType,
                                    });
                                    setIncomingGroupCall(null);
                                }}
                                className="rounded-full bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                            >
                                Join call
                            </button>
                            <button
                                type="button"
                                onClick={() => setIncomingGroupCall(null)}
                                className="rounded-full bg-[#b42318] px-5 py-2 text-sm font-semibold text-white hover:bg-[#912018] cursor-pointer"
                            >
                                Dismiss
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

            {/* Active Group Call Modal */}
            {activeGroupCall && profile?._id ? (
                <GroupCallModal
                    groupId={activeGroupCall.groupId}
                    groupName={activeGroupCall.groupName}
                    memberIds={activeGroupCall.memberIds}
                    callType={activeGroupCall.callType}
                    currentUser={{ _id: profile._id, username: profile.username }}
                    darkMode={darkMode}
                    onClose={() => setActiveGroupCall(null)}
                />
            ) : null}

            {/* Hidden remote audio element for voice calls */}
            <audio ref={remoteAudioRef} autoPlay className="hidden" />

            {/* Incoming Call / Active Call Modal */}
            {callState.status !== "idle" && callState.peer ? (
                <div
                    role="dialog"
                    aria-modal="true"
                    className={`fixed inset-0 z-50 flex items-center justify-center bg-black/75 ${
                        isCallFullscreen ? "p-0" : "p-4"
                    }`}
                >
                    <div
                        className={`relative flex flex-col overflow-hidden shadow-2xl ${
                            callState.callType === "video"
                                ? isCallFullscreen
                                    ? "h-[100dvh] w-screen max-w-none rounded-none border-0 bg-black"
                                    : "h-[540px] w-full max-w-lg rounded-3xl border border-white/15 bg-black"
                                : `border ${cardClass} ${
                                      isCallFullscreen
                                          ? "h-[100dvh] w-screen max-w-none rounded-none border-0"
                                          : "w-full max-w-lg rounded-3xl"
                                  }`
                        }`}
                    >
                        {callState.callType === "video" ? (
                            <div className="relative h-full w-full flex-1 bg-[#1a1412]">
                                <video
                                    ref={remoteVideoRef}
                                    autoPlay
                                    playsInline
                                    className="h-full w-full object-cover"
                                />
                                <video
                                    ref={localVideoRef}
                                    autoPlay
                                    playsInline
                                    muted
                                    className={`absolute left-3 top-3 h-28 w-24 rounded-2xl border border-white/30 bg-black object-cover shadow-lg sm:h-24 sm:w-32 ${
                                        cameraFacing === "user" ? "scale-x-[-1]" : ""
                                    }`}
                                />
                                <button
                                    type="button"
                                    onClick={() => setIsCallFullscreen((prev) => !prev)}
                                    aria-label={isCallFullscreen ? "Exit full screen" : "Full screen"}
                                    title={isCallFullscreen ? "Exit full screen" : "Full screen"}
                                    className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-black/75 cursor-pointer"
                                >
                                    {isCallFullscreen ? (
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
                            </div>
                        ) : (
                            <div className="flex flex-col items-center py-8">
                                <img
                                    src={getSafeAvatarSrc(callState.peer.profileImage)}
                                    onError={(e) => {
                                        e.currentTarget.onerror = null;
                                        e.currentTarget.src = "/Avatar.svg";
                                    }}
                                    alt={callState.peer.username}
                                    className="h-20 w-20 rounded-full object-cover ring-4 ring-[#8f2d14]/20"
                                />
                            </div>
                        )}

                        <div
                            className={`shrink-0 p-5 text-center ${
                                callState.callType === "video"
                                    ? "absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent pt-12 text-white"
                                    : ""
                            }`}
                        >
                            <h3 className="font-serif text-[22px] font-semibold drop-shadow-sm">
                                {callState.peer.username}
                            </h3>
                            <p
                                className={`mt-1 text-sm ${
                                    callState.callType === "video"
                                        ? "text-white/85"
                                        : mutedText
                                }`}
                            >
                                {callState.status === "incoming"
                                    ? `Incoming ${callState.callType} call...`
                                    : callState.status === "calling"
                                      ? `Calling (${callState.callType})...`
                                      : `${callState.callType === "video" ? "Video" : "Voice"} call connected`}
                            </p>

                            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                                {callState.status === "incoming" ? (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => void acceptIncomingCall()}
                                            className="rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                                        >
                                            Accept
                                        </button>
                                        <button
                                            type="button"
                                            onClick={rejectIncomingCall}
                                            className="rounded-full bg-[#b42318] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#912018] cursor-pointer"
                                        >
                                            Decline
                                        </button>
                                    </>
                                ) : (
                                    <>
                                        <button
                                            type="button"
                                            onClick={toggleMute}
                                            title={isMuted ? "Unmute microphone" : "Mute microphone"}
                                            className={`rounded-full border px-4 py-2 text-xs font-semibold cursor-pointer ${
                                                callState.callType === "video"
                                                    ? "border-white/25 bg-black/45 text-white backdrop-blur-sm hover:bg-black/65"
                                                    : darkMode
                                                      ? "border-[#4b3831]"
                                                      : "border-[#e3d2c8]"
                                            }`}
                                        >
                                            {isMuted ? "Unmute" : "Mute"}
                                        </button>
                                        {callState.callType === "video" ? (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={toggleCamera}
                                                    title={isCameraOff ? "Turn camera on" : "Turn camera off"}
                                                    className="rounded-full border border-white/25 bg-black/45 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm hover:bg-black/65 cursor-pointer"
                                                >
                                                    {isCameraOff ? "Camera on" : "Camera off"}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => void switchCamera()}
                                                    disabled={isSwitchingCamera}
                                                    title={cameraFacing === "user" ? "Switch to back camera" : "Switch to front camera"}
                                                    className="rounded-full border border-white/25 bg-black/45 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm hover:bg-black/65 disabled:opacity-50 cursor-pointer"
                                                >
                                                    {cameraFacing === "user" ? "Back cam" : "Front cam"}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setIsCallFullscreen((prev) => !prev)}
                                                    title={isCallFullscreen ? "Exit full screen" : "Full screen"}
                                                    className="rounded-full border border-white/25 bg-black/45 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm hover:bg-black/65 cursor-pointer"
                                                >
                                                    {isCallFullscreen ? "Exit full" : "Full screen"}
                                                </button>
                                            </>
                                        ) : null}
                                        <button
                                            type="button"
                                            onClick={endActiveCall}
                                            className="rounded-full bg-[#b42318] px-6 py-2 text-xs font-semibold text-white hover:bg-[#912018] cursor-pointer"
                                        >
                                            End call
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            ) : null}
            {showGroupSettings && selectedGroup && profile?._id ? (
                <GroupSettingsModal
                    group={selectedGroup}
                    currentUserId={profile._id}
                    darkMode={darkMode}
                    onClose={() => setShowGroupSettings(false)}
                    onRenamed={(groupId, newName) => {
                        setGroups((prev) =>
                            prev.map((g) => (g._id === groupId ? { ...g, name: newName } : g))
                        );
                        setSelectedGroup((prev) =>
                            prev && prev._id === groupId ? { ...prev, name: newName } : prev
                        );
                    }}
                    onRemoved={(groupId) => {
                        setGroups((prev) => prev.filter((g) => g._id !== groupId));
                        setSelectedGroup((prev) => (prev && prev._id === groupId ? null : prev));
                        setGroupMessages([]);
                    }}
                />
            ) : null}
        </div>
    );
}
