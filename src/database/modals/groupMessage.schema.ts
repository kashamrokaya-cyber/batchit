import mongoose from "mongoose";

const groupMessageSchema = new mongoose.Schema(
    {
        group: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Group",
            required: true,
            index: true,
        },
        sender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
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
    },
    { timestamps: true }
);

groupMessageSchema.index({ group: 1, createdAt: 1 });

const GroupMessage =
    mongoose.models.GroupMessage ||
    mongoose.model("GroupMessage", groupMessageSchema);
export default GroupMessage;
