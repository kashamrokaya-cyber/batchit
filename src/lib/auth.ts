import { jwtVerify } from "jose";
import { cookies, headers } from "next/headers";

export async function getLoggedUser() {
    try {
        const headerStore = await headers();
        const authHeader = headerStore.get("authorization");
        let token = "";

        if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
            token = authHeader.slice(7).trim();
        }

        if (!token) {
            const cookieStore = await cookies();
            token = cookieStore.get("token")?.value ?? "";
        }

        if (!token) {
            return null;
        }

        const secret = process.env.JWT_SECRET;
        if (!secret) {
            throw new Error("JWT_SECRET is missing");
        }

        const { payload } = await jwtVerify(
            token,
            new TextEncoder().encode(secret)
        );

        if (typeof payload.userId !== "string") {
            return null;
        }

        return payload;
    } catch {
        return null;
    }
}