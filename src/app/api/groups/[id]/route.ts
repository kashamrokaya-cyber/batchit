import mongoConnect from "@/src/database/conntection";
import Group from "@/src/database/modals/group.schema";
import GroupMessage from "@/src/database/modals/groupMessage.schema";
import "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

type RouteContext = {
    params: Promise<{ id: string }>;
};

type PopulatedMember = {
    _id: mongoose.Types.ObjectId;
    username: string;
    profileImage?: string;
    neighborhood?: string;
};

type PopulatedGroup = {
    _id: mongoose.Types.ObjectId;
    name: string;
    creator: mongoose.Types.ObjectId;
    members: PopulatedMember[];
};

export async function GET(_request: Request, { params }: RouteContext) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ message: "Invalid group id" }, { status: 400 });
        }

        await mongoConnect();
        const myId = String(loggedUser.userId);

        const group = await Group.findById(id)
            .populate("members", "username profileImage neighborhood")
            .lean<PopulatedGroup>();

        if (!group) {
            return NextResponse.json({ message: "Group not found" }, { status: 404 });
        }

        const isMember =
            group.creator.toString() === myId ||
            group.members.some((m) => m._id.toString() === myId);
        if (!isMember) {
            return NextResponse.json(
                { message: "You are not a member of this group" },
                { status: 403 }
            );
        }

        return NextResponse.json({
            message: "Group fetched",
            data: {
                _id: group._id.toString(),
                name: group.name,
                creator: group.creator.toString(),
                members: group.members.map((m) => ({
                    _id: m._id.toString(),
                    username: m.username,
                    profileImage: m.profileImage || "/Avatar.svg",
                    neighborhood: m.neighborhood || "",
                })),
            },
        });
    } catch (error) {
        console.error("Fetching group failed:", error);
        return NextResponse.json(
            { message: "Could not fetch group" },
            { status: 500 }
        );
    }
}

export async function PATCH(request: Request, { params }: RouteContext) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ message: "Invalid group id" }, { status: 400 });
        }

        const body = (await request.json()) as { name?: string };
        const name = typeof body.name === "string" ? body.name.trim() : "";

        if (!name || name.length > 80) {
            return NextResponse.json(
                { message: "Group name is required (max 80 characters)" },
                { status: 400 }
            );
        }

        await mongoConnect();
        const myId = String(loggedUser.userId);

        const existing = await Group.findById(id)
            .select("_id creator")
            .lean<{ _id: mongoose.Types.ObjectId; creator: mongoose.Types.ObjectId }>();

        if (!existing) {
            return NextResponse.json({ message: "Group not found" }, { status: 404 });
        }

        if (existing.creator.toString() !== myId) {
            return NextResponse.json(
                { message: "Only the group creator can rename this group" },
                { status: 403 }
            );
        }

        const updated = await Group.findByIdAndUpdate(
            id,
            { name },
            { new: true }
        )
            .populate("members", "username profileImage neighborhood")
            .lean<PopulatedGroup>();

        if (!updated) {
            return NextResponse.json({ message: "Group not found" }, { status: 404 });
        }

        return NextResponse.json({
            message: "Group renamed",
            data: {
                _id: updated._id.toString(),
                name: updated.name,
                creator: updated.creator.toString(),
                members: updated.members.map((m) => ({
                    _id: m._id.toString(),
                    username: m.username,
                    profileImage: m.profileImage || "/Avatar.svg",
                    neighborhood: m.neighborhood || "",
                })),
            },
        });
    } catch (error) {
        console.error("Renaming group failed:", error);
        return NextResponse.json(
            { message: "Could not rename group" },
            { status: 500 }
        );
    }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ message: "Invalid group id" }, { status: 400 });
        }

        await mongoConnect();
        const myId = String(loggedUser.userId);

        const group = await Group.findById(id)
            .select("_id creator members")
            .lean<{
                _id: mongoose.Types.ObjectId;
                creator: mongoose.Types.ObjectId;
                members: mongoose.Types.ObjectId[];
            }>();

        if (!group) {
            return NextResponse.json({ message: "Group not found" }, { status: 404 });
        }

        const isCreator = group.creator.toString() === myId;
        const isMember = group.members.some((m) => m.toString() === myId);

        if (!isCreator && !isMember) {
            return NextResponse.json(
                { message: "You are not a member of this group" },
                { status: 403 }
            );
        }

        if (isCreator) {
            await Promise.all([
                GroupMessage.deleteMany({ group: id }),
                Group.deleteOne({ _id: id }),
            ]);
            return NextResponse.json({
                message: "Group deleted",
                data: { deleted: true },
            });
        }

        await Group.findByIdAndUpdate(id, { $pull: { members: myId } });
        return NextResponse.json({
            message: "Left group",
            data: { deleted: false, left: true },
        });
    } catch (error) {
        console.error("Deleting/leaving group failed:", error);
        return NextResponse.json(
            { message: "Could not update group" },
            { status: 500 }
        );
    }
}
