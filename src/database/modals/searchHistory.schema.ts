import mongoose from "mongoose";

const searchHistorySchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        query: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
        },
    },
    { timestamps: true }
);

searchHistorySchema.index({ user: 1, query: 1 }, { unique: true });

const SearchHistory =
    mongoose.models.SearchHistory ||
    mongoose.model("SearchHistory", searchHistorySchema);
export default SearchHistory;
