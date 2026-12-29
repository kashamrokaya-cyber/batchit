import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
    {
        sender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        receiver: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        text: {
            type: String,
            default: "",
            trim: true,
            maxlength: 2000,
        },
        audioUrl: {
            type: String,
            default: "",
            trim: true,
        },
        audioDuration: {
            type: Number,
            default: 0,
            min: 0,
        },
        callType: {
            type: String,
            enum: ["", "audio", "video"],
            default: "",
        },
        callStatus: {
            type: String,
            enum: ["", "missed", "declined", "ended"],
            default: "",
        },
        callDuration: {
            type: Number,
            default: 0,
            min: 0,
        },
        isRead: {
            type: Boolean,
            default: false,
            index: true,
        },
    },
    { timestamps: true }
);

messageSchema.index({ sender: 1, receiver: 1, createdAt: 1 });

const Message =
    mongoose.models.Message || mongoose.model("Message", messageSchema);
export default Message;
