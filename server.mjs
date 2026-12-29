import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";

const dev = process.env.NODE_ENV !== "production";
const hostname = "0.0.0.0";
const port = Number(process.env.PORT || 3000);

const app = next({ dev, hostname, port });
const handler = app.getRequestHandler();

// userId -> Set of active socketIds (supports multiple tabs per user)
const onlineUsers = new Map();

function getOnlineUserIds() {
    return Array.from(onlineUsers.keys());
}

function emitToUser(io, userId, event, payload) {
    const sockets = onlineUsers.get(String(userId));
    if (!sockets) return;
    for (const socketId of sockets) {
        io.to(socketId).emit(event, payload);
    }
}

app.prepare().then(() => {
    const httpServer = createServer(handler);

    const io = new Server(httpServer, {
        path: "/api/socket",
        cors: {
            origin: true,
            credentials: true,
        },
    });

    io.on("connection", (socket) => {
        socket.on("user:online", (userId) => {
            if (!userId) return;
            const id = String(userId);
            const prevId = socket.data.userId;

            // If this socket switched accounts, remove it from the previous user's set
            if (prevId && prevId !== id) {
                const prevSockets = onlineUsers.get(prevId);
                if (prevSockets) {
                    prevSockets.delete(socket.id);
                    if (prevSockets.size === 0) {
                        onlineUsers.delete(prevId);
                    }
                }
            }

            socket.data.userId = id;

            let userSockets = onlineUsers.get(id);
            if (!userSockets) {
                userSockets = new Set();
                onlineUsers.set(id, userSockets);
            }
            userSockets.add(socket.id);

            io.emit("users:online", getOnlineUserIds());
        });

        // Direct message relay (persisted via POST /api/messages first)
        socket.on("message:send", (message) => {
            if (!message || !message.receiver) return;
            emitToUser(io, message.receiver, "message:new", message);
            emitToUser(io, message.sender, "message:new", message);
        });

        socket.on("message:delete", (payload) => {
            if (!payload?._id || !payload?.sender || !payload?.receiver) return;
            emitToUser(io, payload.receiver, "message:deleted", payload);
            emitToUser(io, payload.sender, "message:deleted", payload);
        });

        // Typing indicators
        socket.on("typing:start", ({ to, from }) => {
            if (!to || !from) return;
            emitToUser(io, to, "typing:update", { from: String(from), isTyping: true });
        });

        socket.on("typing:stop", ({ to, from }) => {
            if (!to || !from) return;
            emitToUser(io, to, "typing:update", { from: String(from), isTyping: false });
        });

        // WebRTC audio / video call signaling
        socket.on("call:offer", (payload) => {
            if (!payload?.to) return;
            emitToUser(io, payload.to, "call:offer", payload);
        });

        socket.on("call:answer", (payload) => {
            if (!payload?.to) return;
            emitToUser(io, payload.to, "call:answer", payload);
        });

        socket.on("call:ice-candidate", (payload) => {
            if (!payload?.to) return;
            emitToUser(io, payload.to, "call:ice-candidate", payload);
        });

        socket.on("call:reject", (payload) => {
            if (!payload?.to) return;
            emitToUser(io, payload.to, "call:reject", payload);
        });

        socket.on("call:end", (payload) => {
            if (!payload?.to) return;
            emitToUser(io, payload.to, "call:end", payload);
        });

        // Group chat room events
        socket.on("group:join", (groupId) => {
            if (!groupId) return;
            socket.join(`group:${String(groupId)}`);
        });

        socket.on("group:leave", (groupId) => {
            if (!groupId) return;
            socket.leave(`group:${String(groupId)}`);
        });

        socket.on("group:message:send", ({ groupId, memberIds, message }) => {
            if (!groupId || !message) return;
            if (Array.isArray(memberIds) && memberIds.length > 0) {
                for (const memberId of memberIds) {
                    emitToUser(io, memberId, "group:message:new", message);
                }
            } else {
                io.to(`group:${String(groupId)}`).emit("group:message:new", message);
            }
        });

        socket.on("group:message:delete", ({ groupId, memberIds, messageId }) => {
            if (!groupId || !messageId) return;
            const payload = { groupId: String(groupId), messageId: String(messageId) };
            if (Array.isArray(memberIds) && memberIds.length > 0) {
                for (const memberId of memberIds) {
                    emitToUser(io, memberId, "group:message:deleted", payload);
                }
            } else {
                io.to(`group:${String(groupId)}`).emit("group:message:deleted", payload);
            }
        });

        socket.on("group:typing:start", ({ groupId, memberIds, fromUser }) => {
            if (!groupId || !fromUser?.id) return;
            const payload = {
                groupId: String(groupId),
                user: fromUser,
                isTyping: true,
            };
            if (Array.isArray(memberIds) && memberIds.length > 0) {
                for (const memberId of memberIds) {
                    if (String(memberId) !== String(fromUser.id)) {
                        emitToUser(io, memberId, "group:typing:update", payload);
                    }
                }
            } else {
                socket.to(`group:${String(groupId)}`).emit("group:typing:update", payload);
            }
        });

        socket.on("group:typing:stop", ({ groupId, memberIds, fromUser }) => {
            if (!groupId || !fromUser?.id) return;
            const payload = {
                groupId: String(groupId),
                user: fromUser,
                isTyping: false,
            };
            if (Array.isArray(memberIds) && memberIds.length > 0) {
                for (const memberId of memberIds) {
                    if (String(memberId) !== String(fromUser.id)) {
                        emitToUser(io, memberId, "group:typing:update", payload);
                    }
                }
            } else {
                socket.to(`group:${String(groupId)}`).emit("group:typing:update", payload);
            }
        });

        // Group WebRTC mesh call signaling
        socket.on("group:call:start", (payload) => {
            if (!payload?.groupId) return;
            if (Array.isArray(payload.memberIds) && payload.memberIds.length > 0) {
                for (const memberId of payload.memberIds) {
                    if (String(memberId) !== String(payload.fromUser?._id)) {
                        emitToUser(io, memberId, "group:call:incoming", payload);
                    }
                }
            } else {
                socket
                    .to(`group:${String(payload.groupId)}`)
                    .emit("group:call:incoming", payload);
            }
        });

        socket.on("group:call:join", (payload) => {
            if (!payload?.groupId || !payload?.userId) return;
            if (Array.isArray(payload.memberIds) && payload.memberIds.length > 0) {
                for (const memberId of payload.memberIds) {
                    if (String(memberId) !== String(payload.userId)) {
                        emitToUser(io, memberId, "group:call:peer-joined", payload);
                    }
                }
            } else {
                socket
                    .to(`group:${String(payload.groupId)}`)
                    .emit("group:call:peer-joined", payload);
            }
        });

        socket.on("group:call:signal", (payload) => {
            if (!payload?.to) return;
            emitToUser(io, payload.to, "group:call:signal", payload);
        });

        socket.on("group:call:leave", (payload) => {
            if (!payload?.groupId || !payload?.userId) return;
            if (Array.isArray(payload.memberIds) && payload.memberIds.length > 0) {
                for (const memberId of payload.memberIds) {
                    if (String(memberId) !== String(payload.userId)) {
                        emitToUser(io, memberId, "group:call:peer-left", payload);
                    }
                }
            } else {
                socket
                    .to(`group:${String(payload.groupId)}`)
                    .emit("group:call:peer-left", payload);
            }
        });

        socket.on("disconnect", () => {
            const id = socket.data.userId;
            if (!id) return;

            const userSockets = onlineUsers.get(id);
            if (userSockets) {
                userSockets.delete(socket.id);
                if (userSockets.size === 0) {
                    onlineUsers.delete(id);
                }
            }

            io.emit("users:online", getOnlineUserIds());
        });
    });

    httpServer.listen(port, hostname, () => {
        console.log(`> Ready on http://${hostname}:${port} (Next.js + Socket.io)`);
    });
});
