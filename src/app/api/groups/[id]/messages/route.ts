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

type PopulatedGroupMessage = {
    _id: mongoose.Types.ObjectId;
    group: mongoose.Types.ObjectId;
    sender: {
        _id: mongoose.Types.ObjectId;
        username: string;
        profileImage?: string;
    } | null;
    text: string;
    audioUrl?: string;
    audioDuration?: number;
    createdAt: Date;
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
            .select("members")
            .lean<{ _id: mongoose.Types.ObjectId; members: mongoose.Types.ObjectId[] }>();

        if (!group) {
            return NextResponse.json({ message: "Group not found" }, { status: 404 });
        }

        const isMember = group.members.some((m) => m.toString() === myId);
        if (!isMember) {
            return NextResponse.json(
                { message: "You are not a member of this group" },
                { status: 403 }
            );
        }

        const messages = await GroupMessage.find({ group: id })
            .sort({ createdAt: 1 })
            .populate("sender", "username profileImage")
            .lean<PopulatedGroupMessage[]>();

        return NextResponse.json({
            message: "Group messages fetched",
            data: messages.map((msg) => ({
                _id: msg._id.toString(),
                group: msg.group.toString(),
                sender: msg.sender
                    ? {
                          _id: msg.sender._id.toString(),
                          username: msg.sender.username,
                          profileImage: msg.sender.profileImage || "/Avatar.svg",
                      }
                    : null,
                text: msg.text,
                audioUrl: msg.audioUrl || "",
                audioDuration: msg.audioDuration || 0,
                createdAt: msg.createdAt,
            })),
        });
    } catch (error) {
        console.error("Fetching group messages failed:", error);
        return NextResponse.json(
            { message: "Could not fetch group messages" },
            { status: 500 }
        );
    }
}

export async function POST(request: Request, { params }: RouteContext) {
    try {
        const loggedUser = await getLoggedUser();
        if (!loggedUser) {
            return NextResponse.json({ message: "Login required" }, { status: 401 });
        }

        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ message: "Invalid group id" }, { status: 400 });
        }

        const body = (await request.json()) as {
            text?: string;
            audioUrl?: string;
            audioDuration?: number;
        };
        const text = typeof body.text === "string" ? body.text.trim() : "";
        const audioUrl =
            typeof body.audioUrl === "string" ? body.audioUrl.trim() : "";
        const audioDuration =
            typeof body.audioDuration === "number" && Number.isFinite(body.audioDuration)
                ? Math.max(0, Math.round(body.audioDuration))
                : 0;

        if ((!text && !audioUrl) || text.length > 2000) {
            return NextResponse.json(
                { message: "Message text or voice recording is required (max 2000 characters)" },
                { status: 400 }
            );
        }

        if (audioUrl && !/^https?:\/\//i.test(audioUrl)) {
            return NextResponse.json(
                { message: "Invalid audio URL" },
                { status: 400 }
            );
        }

        await mongoConnect();
        const myId = String(loggedUser.userId);

        const group = await Group.findById(id)
            .select("members")
            .lean<{ _id: mongoose.Types.ObjectId; members: mongoose.Types.ObjectId[] }>();

        if (!group) {
            return NextResponse.json({ message: "Group not found" }, { status: 404 });
        }

        const isMember = group.members.some((m) => m.toString() === myId);
        if (!isMember) {
            return NextResponse.json(
                { message: "You are not a member of this group" },
                { status: 403 }
            );
        }

        const created = await GroupMessage.create({
            group: id,
            sender: myId,
            text,
            audioUrl,
            audioDuration,
        });

        await Group.findByIdAndUpdate(id, { updatedAt: new Date() });

        const populated = await GroupMessage.findById(created._id)
            .populate("sender", "username profileImage")
            .lean<PopulatedGroupMessage>();

        if (!populated) {
            return NextResponse.json(
                { message: "Could not load sent message" },
                { status: 500 }
            );
        }

        return NextResponse.json(
            {
                message: "Group message sent",
                data: {
                    _id: populated._id.toString(),
                    group: populated.group.toString(),
                    sender: populated.sender
                        ? {
                              _id: populated.sender._id.toString(),
                              username: populated.sender.username,
                              profileImage: populated.sender.profileImage || "/Avatar.svg",
                          }
                        : null,
                    text: populated.text,
                    audioUrl: populated.audioUrl || "",
                    audioDuration: populated.audioDuration || 0,
                    createdAt: populated.createdAt,
                },
            },
            { status: 201 }
        );
    } catch (error) {
        console.error("Sending group message failed:", error);
        return NextResponse.json(
            { message: "Could not send group message" },
            { status: 500 }
        );
    }
}
