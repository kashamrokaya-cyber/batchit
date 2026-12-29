import mongoose from "mongoose";


const Mongodb_cs = process.env.MONGODB_URI
const mongoConnect = async () => {
    try {
        if (!Mongodb_cs) {
            throw new Error("you must have to connect string of db");

        }
        if (mongoose.connection.readyState === 1) {
            console.log("db is already connected")
            return;
        }
        await mongoose.connect(Mongodb_cs)
        console.log("db is connected successfully")
    } catch (error) {
        console.log("db is not connected to", error)
    }
}
export default mongoConnect