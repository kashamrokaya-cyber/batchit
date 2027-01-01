import mongoose from "mongoose";

const Schema = mongoose.Schema
const userSchema = new Schema({
    username: {
        type: String,
        require: true
    },
    email: {
        type: String,
        require: true,
        unique: true
    },
    password: {
        type: String,
        require: true
    },
    profileImage: {
        type: String,
        default: "/Avatar.svg"
    },
    description: {
        type: String,
        default: "",
        maxlength: 240,
        trim: true,
    },
    backgroundImage: {
        type: String,
        default: "",
    },
    neighborhood: {
        type: String,
        default: "",
        trim: true,
    },
    isDeactivated: {
        type: Boolean,
        default: false,
    },
    deactivatedAt: {
        type: Date,
        default: null,
    },
    expoPushTokens: {
        type: [String],
        default: [],
    },

})
const User = mongoose.models.User || mongoose.model("User", userSchema)
export default User