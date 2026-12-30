
import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const PUBLIC_AUTH_PATHS = new Set(["/", "/login", "/register"]);

export async function proxy(req: NextRequest) {
    const { pathname } = req.nextUrl;
    const isPublicAuthPage = PUBLIC_AUTH_PATHS.has(pathname);
    const token = req.cookies.get("token")?.value;

    // If visiting /, /login, or /register with a valid 1-day token, jump to /dashboard
    if (isPublicAuthPage) {
        if (!token) {
            return NextResponse.next();
        }
        try {
            const secret = process.env.JWT_SECRET;
            if (!secret) {
                return NextResponse.next();
            }
            await jwtVerify(token, new TextEncoder().encode(secret));
            return NextResponse.redirect(new URL("/dashboard", req.url));
        } catch {
            return NextResponse.next();
        }
    }

    // Protected route: require valid token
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
        "/",
        "/login",
        "/register",
        "/dashboard/:path*",
        "/profile/:path*",
        "/posts/:path*",
        "/users/:path*",
        "/settings/:path*",
        "/search/:path*",
        "/messages/:path*"
    ]
};
