import mongoConnect from "@/src/database/conntection";
import User from "@/src/database/modals/user.schema";
import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";

//for register
export async function POST(req: NextRequest) {
    try {

        await mongoConnect();

        const { username, email, password } = await req.json();
        const existEmail = await User.findOne({ email });
        if (existEmail) {
            return Response.json({
                Emessage: "User is already exist..."
            })
        }
        if (!username || !email || !password) {
            return Response.json({
                Wmessage: "all field are required.."
            })
        }
        const hashedPassword = await bcrypt.hash(password, 10)
        const newUser = await User.create({
            username,
            email,
            password:hashedPassword
        })

        return Response.json({
            message: "user is created successfully",
            status:201,
            data: newUser
        }, { status: 200 })
    } catch (error) {
        Response.json({
            message: "something went wrong"
        })
        throw new Error("system error")

    }
}

//for login

