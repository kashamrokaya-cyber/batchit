import mongoConnect from "@/src/database/conntection";
import User from "@/src/database/modals/user.schema";
import bcrypt from "bcryptjs";
import { SignJWT } from "jose";
import { NextRequest, NextResponse } from "next/server";


export async function POST(req: NextRequest) {
    await mongoConnect();
    try {

        const { email, password } = await req.json();
        console.log(email, password);
        if (!email || !password) {
            return Response.json({
                Wmessage: "all fields are required.."
            })
        }
        const user = await User.findOne({ email })


        if (!user || !user.password) {
            return Response.json(
                { Emessage: "Invalid email or password" },
                { status: 401 }
            );
        }
        const isPasswordCorrect = await bcrypt.compare(password, user.password);
console.log(isPasswordCorrect)
        if (!isPasswordCorrect) {
            return Response.json({
                Emessage: "Login failed",

            })
        }

        // Reactivate account if it was temporarily deactivated
        if (user.isDeactivated) {
            user.isDeactivated = false;
            user.deactivatedAt = null;
            await user.save();
        }
        //jwt creating for user authentication .....

        const secret = new TextEncoder().encode(
            process.env.JWT_SECRET!
        );
        if (!secret) {
            throw new Error("AUTH_SECRET is missing");
        }


        const token = await new SignJWT({
            userId: user._id.toString(), email: user.email
        })

            .setProtectedHeader({ alg: "HS256" })
            .setIssuedAt()
            .setExpirationTime("7d")
            .sign(secret);
        console.log(token)

        //create response to put token in cookie 

        const response = NextResponse.json({
            status: 200,
            message: "Login successfully",
            token,
            user: {
                id: user._id,
                username: user.username,
                email: user.email
            }
        })

        //store token HTTP-only cookie

        const oneWeekSeconds = 60 * 60 * 24 * 7;
        response.cookies.set("token", token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            maxAge: oneWeekSeconds,
            expires: new Date(Date.now() + oneWeekSeconds * 1000),
        });

        return(response)



        // return Response.json({

        //     message: "success to login",
        //     status: 200
        // })

    } catch (error) {
        return Response.json({
            message: "something went wrong"
        })
    }
}