import mongoose from "mongoose";

// Connects to MongoDB using the address in .env (MONGO_URI)
export async function connectDB(uri) {
  await mongoose.connect(uri);
  console.log("MongoDB connected");
}
