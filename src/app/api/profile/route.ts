import mongoConnect from "@/src/database/conntection";
import User from "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";

export async function GET() {
    await mongoConnect();
    try {

        const user = await getLoggedUser()
        // console.log("users data", user)
        if (!user) {
            return NextResponse.json({
                message: "Login required "
            })
        }

        const userData = await User.findOne({ _id: user.userId }).select("-password").lean()
        // console.log(userData)
        if (!userData) {
            return NextResponse.json({
                message: "user not Found"
            })
        }
        return NextResponse.json({
            message: "users data is fetched",
            data: userData

        })
    } catch (error) {
        throw new Error("something went wrong ");
    }


}

type UpdateProfileBody = {
    username?: string;
    neighborhood?: string;
    description?: string;
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
};

export async function PATCH(request: Request) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const body: UpdateProfileBody = await request.json();

        const updates: Record<string, string> = {};

        if (typeof body.username === "string") {
            const trimmedUsername = body.username.trim();
            if (trimmedUsername.length < 2 || trimmedUsername.length > 60) {
                return NextResponse.json(
                    { message: "Full name must be between 2 and 60 characters" },
                    { status: 400 }
                );
            }
            updates.username = trimmedUsername;
        }

        if (typeof body.neighborhood === "string") {
            const trimmedNeighborhood = body.neighborhood.trim();
            if (trimmedNeighborhood.length > 80) {
                return NextResponse.json(
                    { message: "Neighborhood must be 80 characters or fewer" },
                    { status: 400 }
                );
            }
            updates.neighborhood = trimmedNeighborhood;
        }

        if (typeof body.description === "string") {
            const trimmedDescription = body.description.trim();
            if (trimmedDescription.length > 240) {
                return NextResponse.json(
                    { message: "Description must be 240 characters or fewer" },
                    { status: 400 }
                );
            }
            updates.description = trimmedDescription;
        }

        await mongoConnect();

        const wantsPasswordChange = Boolean(
            body.currentPassword || body.newPassword || body.confirmPassword
        );

        if (wantsPasswordChange) {
            if (!body.currentPassword || !body.newPassword || !body.confirmPassword) {
                return NextResponse.json(
                    { message: "Fill in current, new, and confirm password fields" },
                    { status: 400 }
                );
            }

            if (body.newPassword.length < 8) {
                return NextResponse.json(
                    { message: "New password must be at least 8 characters" },
                    { status: 400 }
                );
            }

            if (body.newPassword !== body.confirmPassword) {
                return NextResponse.json(
                    { message: "New password and confirm password do not match" },
                    { status: 400 }
                );
            }

            const existingUser = await User.findById(loggedUser.userId)
                .select("password")
                .lean<{ password?: string }>();

            if (!existingUser || !existingUser.password) {
                return NextResponse.json({ message: "User not found" }, { status: 404 });
            }

            const isPasswordCorrect = await bcrypt.compare(
                body.currentPassword,
                existingUser.password
            );

            if (!isPasswordCorrect) {
                return NextResponse.json(
                    { message: "Current password is incorrect" },
                    { status: 400 }
                );
            }

            updates.password = await bcrypt.hash(body.newPassword, 10);
        }

        if (Object.keys(updates).length === 0) {
            return NextResponse.json(
                { message: "No changes provided" },
                { status: 400 }
            );
        }

        const updatedUser = await User.findByIdAndUpdate(
            loggedUser.userId,
            updates,
            { new: true, runValidators: true }
        )
            .select("-password")
            .lean();

        if (!updatedUser) {
            return NextResponse.json({ message: "User not found" }, { status: 404 });
        }

        return NextResponse.json({
            message: wantsPasswordChange
                ? "Profile and password updated"
                : "Profile updated successfully",
            data: updatedUser,
        });
    } catch (error) {
        console.error("Profile update failed:", error);
        return NextResponse.json(
            { message: "Could not update profile" },
            { status: 500 }
        );
    }
}