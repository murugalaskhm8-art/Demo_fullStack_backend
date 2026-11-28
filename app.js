import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.js";

// Builds the Express app (kept separate from server.js so it is easy to test)
export function createApp() {
  const app = express();

  app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
  app.use(express.json({ limit: "10kb" }));

  app.get("/api/health", (req, res) => res.json({ ok: true }));
  app.use("/api/seller", authRoutes);

  // Unknown URL
  app.use((req, res) => res.status(404).json({ message: "Route not found." }));

  // Any unexpected error ends up here (details only in the server terminal)
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ message: "Something went wrong on the server." });
  });

  return app;
}
