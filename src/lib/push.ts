import mongoConnect from "@/src/database/conntection";
import User from "@/src/database/modals/user.schema";

type ExpoPushPayload = {
    title: string;
    body: string;
    data?: Record<string, unknown>;
};

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

function isValidExpoPushToken(token: string): boolean {
    return (
        typeof token === "string" &&
        (token.startsWith("ExponentPushToken[") ||
            token.startsWith("ExpoPushToken["))
    );
}

export async function sendPushToUser(
    recipientId: string,
    payload: ExpoPushPayload
): Promise<void> {
    try {
        await mongoConnect();
        const user = await User.findById(recipientId)
            .select("expoPushTokens isDeactivated")
            .lean<{ expoPushTokens?: string[]; isDeactivated?: boolean }>();

        if (!user || user.isDeactivated) return;

        const tokens = (user.expoPushTokens ?? []).filter(isValidExpoPushToken);
        if (tokens.length === 0) return;

        const messages = tokens.map((to) => ({
            to,
            sound: "default",
            title: payload.title,
            body: payload.body,
            data: payload.data ?? {},
            priority: "high",
            channelId: "default",
        }));

        await fetch(EXPO_PUSH_URL, {
            method: "POST",
            headers: {
                Accept: "application/json",
                "Accept-Encoding": "gzip, deflate",
                "Content-Type": "application/json",
            },
            body: JSON.stringify(messages),
        });
    } catch (error) {
        console.error("Failed to send Expo push notification:", error);
    }
}
