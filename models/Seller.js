import mongoose from "mongoose";

// A "schema" describes what one seller document looks like in MongoDB.
const sellerSchema = new mongoose.Schema(
  {
    sellerName: { type: String, required: true, trim: true },
    businessName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    mobile: { type: String, required: true, trim: true },

    // Only the bcrypt HASH is stored, never the real password.
    // select:false means queries do not return it unless we ask.
    password: { type: String, required: true, select: false },

    // Forgot-password fields (all hidden by default)
    otpHash: { type: String, select: false },
    otpExpires: { type: Date, select: false },
    otpAttempts: { type: Number, default: 0, select: false },
    otpSentAt: { type: Date, select: false },
    resetJti: { type: String, select: false }, // id of the one valid reset token
  },
  { timestamps: true } // adds createdAt and updatedAt automatically
);

export default mongoose.model("Seller", sellerSchema);
