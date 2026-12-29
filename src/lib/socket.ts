'use client'

import { io, type Socket } from "socket.io-client";

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
    if (!socketInstance) {
        socketInstance = io({
            path: "/api/socket",
            transports: ["websocket", "polling"],
            withCredentials: true,
        });
    }
    return socketInstance;
}

export function disconnectSocket() {
    if (socketInstance) {
        socketInstance.disconnect();
        socketInstance = null;
    }
}
