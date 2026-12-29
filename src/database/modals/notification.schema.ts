import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
    {
        recipient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        actor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        post: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Post",
            required: false,
            default: null,
        },
        comment: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Comment",
            required: false,
            default: null,
        },
        type: {
            type: String,
            enum: [
                "new_post",
                "friend_request",
                "friend_accepted",
                "friend_declined",
                "friend_cancelled",
                "unfriended",
                "post_like",
                "post_comment",
                "comment_reply",
                "comment_like",
            ],
            default: "new_post",
        },
        isRead: {
            type: Boolean,
            default: false,
            index: true,
        },
    },
    { timestamps: true }
);

const Notification =
    mongoose.models.Notification ||
    mongoose.model("Notification", notificationSchema);
export default Notification;
