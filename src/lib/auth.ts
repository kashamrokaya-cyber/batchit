import { jwtVerify } from "jose";
import { cookies } from "next/headers";



export async function getLoggedUser() {

    try {

        const cookieStore = await cookies()
        const token = cookieStore.get("token")?.value;
        console.log("forrm auth", token)


        if (!token) {
            return null;
        }

        const secret = process.env.JWT_SECRET;
// console.log("Secret ",secret)
        if (!secret) {
            throw new Error("JWT_SECRET is missing");
        }

        const { payload } = await jwtVerify(
            token,
            new TextEncoder().encode(secret)
        );
        // console.log("paylodd", payload)

        if (typeof payload.userId !== "string") {
            return null;
        }

        return payload;
    } catch (error) {
        return null
    }
}