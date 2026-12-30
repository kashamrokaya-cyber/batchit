export function getIceServers(): RTCConfiguration {
    const iceServers: RTCIceServer[] = [
        { urls: "stun:stun.l.google.com:19302" },
    ];

    const rawTurnUrls = process.env.NEXT_PUBLIC_TURN_URL || "";
    const turnUrls = rawTurnUrls
        .split(",")
        .map((url) => url.trim())
        .filter(Boolean);
    const username = process.env.NEXT_PUBLIC_TURN_USERNAME?.trim();
    const credential = process.env.NEXT_PUBLIC_TURN_CREDENTIAL?.trim();

    if (turnUrls.length > 0 && username && credential) {
        iceServers.push({
            urls: turnUrls,
            username,
            credential,
        });
    }

    return { iceServers };
}
