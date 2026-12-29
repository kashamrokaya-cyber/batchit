
import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

export async function proxy(req: NextRequest) {
    const token = req.cookies.get("token")?.value;

    // Check whether the user is logged in
    if (!token) {
        return NextResponse.redirect(new URL("/login", req.url));
    }

    try {
        const secret = process.env.JWT_SECRET;

        if (!secret) {
            throw new Error("JWT_SECRET is missing");
        }

        await jwtVerify(
            token,
            new TextEncoder().encode(secret)
        );

        // Valid token: allow access
        return NextResponse.next();

    } catch {
        // Invalid or expired token
        return NextResponse.redirect(new URL("/login", req.url));
    }
}

export const config = {
    matcher: [
        "/dashboard/:path*",
        "/profile/:path*",
        "/posts/:path*",
        "/users/:path*",
        "/settings/:path*",
        "/search/:path*",
        "/messages/:path*"
    ]
};
