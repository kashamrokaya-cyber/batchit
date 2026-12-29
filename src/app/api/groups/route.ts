import mongoConnect from "@/src/database/conntection";
import Group from "@/src/database/modals/group.schema";
import GroupMessage from "@/src/database/modals/groupMessage.schema";
import "@/src/database/modals/user.schema";
import { getLoggedUser } from "@/src/lib/auth";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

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
    updatedAt: Date;
};

export async function GET() {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        await mongoConnect();
        const myId = String(loggedUser.userId);

        const groups = await Group.find({ members: myId })
            .sort({ updatedAt: -1 })
            .populate("members", "username profileImage neighborhood")
            .lean<PopulatedGroup[]>();

        const groupIds = groups.map((g) => g._id);
        const lastMessages = groupIds.length
            ? await GroupMessage.aggregate<{
                  _id: mongoose.Types.ObjectId;
                  text: string;
                  createdAt: Date;
              }>([
                  { $match: { group: { $in: groupIds } } },
                  { $sort: { createdAt: -1 } },
                  {
                      $group: {
                          _id: "$group",
                          text: { $first: "$text" },
                          createdAt: { $first: "$createdAt" },
                      },
                  },
              ])
            : [];

        const lastMap = new Map(
            lastMessages.map((entry) => [
                entry._id.toString(),
                { text: entry.text, createdAt: entry.createdAt },
            ])
        );

        const result = groups.map((g) => ({
            _id: g._id.toString(),
            name: g.name,
            creator: g.creator.toString(),
            members: (g.members ?? []).map((m) => ({
                _id: m._id.toString(),
                username: m.username,
                profileImage: m.profileImage || "/Avatar.svg",
                neighborhood: m.neighborhood || "",
            })),
            lastMessage: lastMap.get(g._id.toString()) ?? null,
        }));

        return NextResponse.json({
            message: "Groups fetched",
            data: result,
        });
    } catch (error) {
        console.error("Fetching groups failed:", error);
        return NextResponse.json(
            { message: "Could not fetch groups" },
            { status: 500 }
        );
    }
}

export async function POST(request: Request) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const body = (await request.json()) as {
            name?: string;
            memberIds?: string[];
        };

        const name = typeof body.name === "string" ? body.name.trim() : "";
        const rawMembers = Array.isArray(body.memberIds) ? body.memberIds : [];

        if (!name || name.length > 80) {
            return NextResponse.json(
                { message: "Group name is required (max 80 characters)" },
                { status: 400 }
            );
        }

        const myId = String(loggedUser.userId);
        const validMemberIds = Array.from(
            new Set([
                myId,
                ...rawMembers.filter(
                    (id): id is string =>
                        typeof id === "string" && mongoose.Types.ObjectId.isValid(id)
                ),
            ])
        );

        if (validMemberIds.length < 2) {
            return NextResponse.json(
                { message: "Select at least one friend to create a group" },
                { status: 400 }
            );
        }

        await mongoConnect();

        const created = await Group.create({
            name,
            creator: myId,
            members: validMemberIds,
        });

        const populated = await Group.findById(created._id)
            .populate("members", "username profileImage neighborhood")
            .lean<PopulatedGroup>();

        if (!populated) {
            return NextResponse.json(
                { message: "Could not load created group" },
                { status: 500 }
            );
        }

        return NextResponse.json(
            {
                message: "Group created",
                data: {
                    _id: populated._id.toString(),
                    name: populated.name,
                    creator: populated.creator.toString(),
                    members: populated.members.map((m) => ({
                        _id: m._id.toString(),
                        username: m.username,
                        profileImage: m.profileImage || "/Avatar.svg",
                        neighborhood: m.neighborhood || "",
                    })),
                    lastMessage: null,
                },
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("Creating group failed:", error);
        return NextResponse.json(
            { message: "Could not create group" },
            { status: 500 }
        );
    }
}
