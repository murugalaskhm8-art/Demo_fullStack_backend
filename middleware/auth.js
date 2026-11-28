import jwt from "jsonwebtoken";

// Put this before any route that needs a logged-in seller.
// The frontend sends:  Authorization: Bearer <token>
export function protect(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Please sign in." });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.purpose !== "login") throw new Error("wrong token type");
    req.sellerId = payload.sub;
    next();
  } catch {
    res.status(401).json({ message: "Session expired. Please sign in again." });
  }
}
