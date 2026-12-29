import mongoose from "mongoose";

const postSchema = new mongoose.Schema(
    {
        author: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        title: {
            type: String,
            trim: true,
            maxlength: 120,
            default: "",
        },
        content: {
            type: String,
            required: true,
            trim: true,
            maxlength: 1000,
        },
        image: {
            type: String,
            default: "",
        },
        mediaType: {
            type: String,
            enum: ["", "image", "video"],
            default: "",
        },
        visibility: {
            type: String,
            enum: ["public", "private"],
            default: "public",
        },
        likes: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
            },
        ],
        savedBy: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
            },
        ],
        sharedBy: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
            },
        ],
    },
    { timestamps: true }
);

const Post = mongoose.models.Post || mongoose.model("Post", postSchema);
export default Post;
