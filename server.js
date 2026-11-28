import "dotenv/config"; // reads server/.env into process.env
import { createApp } from "./app.js";
import { connectDB } from "./config/db.js";

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || "mongodb+srv://murugalaskhm8_db_user:ZOiJ42lFna9yuBdq@cluster0.bqhuvmq.mongodb.net/";
if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET is missing. Copy .env.example to .env and set it.");
  process.exit(1);
}

try {
  await connectDB(MONGO_URI);
  createApp().listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
} catch (err) {
  console.error("Could not start server:", err.message);
  process.exit(1);
}
