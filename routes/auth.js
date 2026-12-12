import crypto from "crypto";
import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import Seller from "../models/Seller.js";
import { protect } from "../middleware/auth.js";
import { isEmailConfigured, sendOtpEmail } from "../utils/sendEmail.js";

const router = express.Router();

/* ---------- Same rules as the frontend (never trust the browser alone) ---------- */
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MOBILE_REGEX = /^[6-9]\d{9}$/;
const OTP_REGEX = /^\d{6}$/;

const OTP_VALID_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_SECONDS = 30;

const clean = (v) => (typeof v === "string" ? v.trim() : "");
const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");

function signLoginToken(sellerId) {
  return jwt.sign({ sub: sellerId, purpose: "login" }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

// Sends a 400 with { message, errors: { field: "text" } }
function badRequest(res, errors) {
  return res.status(400).json({ message: Object.values(errors)[0], errors });
}

/* =========================================================
   POST /api/seller/register
   ========================================================= */
router.post("/register", async (req, res, next) => {
  try {
    const sellerName = clean(req.body.sellerName);
    const businessName = clean(req.body.businessName);
    const email = clean(req.body.email).toLowerCase();
    const mobile = clean(req.body.mobile);
    const password = typeof req.body.password === "string" ? req.body.password : "";

    const errors = {};
    if (!sellerName) errors.sellerName = "Seller name is required.";
    if (!businessName) errors.businessName = "Business name is required.";
    if (!EMAIL_REGEX.test(email)) errors.email = "Enter a valid email address.";
    if (!MOBILE_REGEX.test(mobile)) errors.mobile = "Enter a valid 10-digit mobile number.";
    if (password.length < 8) errors.password = "Password must be at least 8 characters.";
    if (Object.keys(errors).length) return badRequest(res, errors);

    if (await Seller.findOne({ email })) {
      return res.status(409).json({
        message: "An account with this email already exists.",
        errors: { email: "An account with this email already exists." },
      });
    }

    const hashed = await bcrypt.hash(password, 10);
    await Seller.create({ sellerName, businessName, email, mobile, password: hashed });

    res.status(201).json({ message: "Account created. Please sign in." });
  } catch (err) {
    // 11000 = MongoDB "duplicate key" (two people registering the same email at once)
    if (err.code === 11000) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }
    next(err);
  }
});

/* =========================================================
   POST /api/seller/login
   ========================================================= */
router.post("/login", async (req, res, next) => {
  try {
    const email = clean(req.body.email).toLowerCase();
    const password = typeof req.body.password === "string" ? req.body.password : "";

    const errors = {};
    if (!EMAIL_REGEX.test(email)) errors.email = "Enter a valid email address.";
    if (!password) errors.password = "Password is required.";
    if (Object.keys(errors).length) return badRequest(res, errors);

    const seller = await Seller.findOne({ email }).select("+password");
    // Same message for "no such email" and "wrong password" so attackers learn nothing
    const ok = seller && (await bcrypt.compare(password, seller.password));
    if (!ok) return res.status(401).json({ message: "Invalid email or password." });

    res.json({
      message: "Signed in.",
      token: signLoginToken(seller.id),
      seller: { id: seller.id, sellerName: seller.sellerName, businessName: seller.businessName, email: seller.email },
    });
  } catch (err) {
    next(err);
  }
});

/* =========================================================
   POST /api/seller/forgot-password
   Creates a 6-digit OTP and emails it (Nodemailer, see utils/sendEmail.js).
   If SMTP_USER / SMTP_PASS are missing in .env, the OTP is printed in the
   SERVER terminal instead (development fallback).
   ========================================================= */
router.post("/forgot-password", async (req, res, next) => {
  try {
    const email = clean(req.body.email).toLowerCase();
    if (!EMAIL_REGEX.test(email)) return badRequest(res, { email: "Enter a valid email address." });

    // Same reply whether or not the email exists (prevents email guessing)
    // (the text depends only on server settings, never on whether the email exists)
    const reply = {
      message: isEmailConfigured()
        ? "If this email is registered, an OTP has been sent to it. Check your inbox and spam folder."
        : "If this email is registered, an OTP has been generated. Email is not configured on the server: the OTP is printed in the backend terminal.",
    };

    const seller = await Seller.findOne({ email }).select("+otpSentAt");
    if (!seller) return res.json(reply);

    if (seller.otpSentAt && Date.now() - seller.otpSentAt.getTime() < OTP_RESEND_SECONDS * 1000) {
      return res.status(429).json({ message: `Please wait ${OTP_RESEND_SECONDS} seconds before requesting another OTP.` });
    }

    const otp = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    seller.otpHash = sha256(otp);
    seller.otpExpires = new Date(Date.now() + OTP_VALID_MINUTES * 60 * 1000);
    seller.otpAttempts = 0;
    seller.otpSentAt = new Date();
    await seller.save();

    if (isEmailConfigured()) {
      try {
        await sendOtpEmail(email, otp, OTP_VALID_MINUTES);
      } catch (mailErr) {
        // Real reason stays in the server terminal. The user only sees a safe message.
        console.error("Could not send OTP email:", mailErr.message);
        // Forget this OTP so the seller can press "Send OTP" again straight away
        seller.otpHash = undefined;
        seller.otpExpires = undefined;
        seller.otpSentAt = undefined;
        await seller.save();
        return res.status(502).json({ message: "Could not send the OTP email. Please try again in a moment." });
      }
    } else {
      // Development fallback: no email settings in .env
      console.log(`[DEV ONLY] OTP for ${email}: ${otp} (valid ${OTP_VALID_MINUTES} min)`);
    }

    res.json(reply);
  } catch (err) {
    next(err);
  }
});

/* =========================================================
   POST /api/seller/verify-otp   -> returns a short-lived resetToken
   ========================================================= */
router.post("/verify-otp", async (req, res, next) => {
  try {
    const email = clean(req.body.email).toLowerCase();
    const otp = clean(req.body.otp);

    const errors = {};
    if (!EMAIL_REGEX.test(email)) errors.email = "Enter a valid email address.";
    if (!OTP_REGEX.test(otp)) errors.otp = "OTP must be exactly 6 digits.";
    if (Object.keys(errors).length) return badRequest(res, errors);

    const seller = await Seller.findOne({ email }).select("+otpHash +otpExpires +otpAttempts");
    const invalid = { message: "Invalid or expired OTP.", errors: { otp: "Invalid or expired OTP." } };

    if (!seller || !seller.otpHash || !seller.otpExpires || seller.otpExpires < new Date()) {
      return res.status(400).json(invalid);
    }
    if (seller.otpAttempts >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({ message: "Too many wrong attempts. Please request a new OTP." });
    }

    // timingSafeEqual avoids leaking information through response time
    const given = Buffer.from(sha256(otp));
    const saved = Buffer.from(seller.otpHash);
    if (!crypto.timingSafeEqual(given, saved)) {
      seller.otpAttempts += 1;
      await seller.save();
      return res.status(400).json(invalid);
    }

    // OTP is correct: burn it (single use) and issue a reset token
    const jti = crypto.randomUUID();
    seller.otpHash = undefined;
    seller.otpExpires = undefined;
    seller.otpAttempts = 0;
    seller.resetJti = jti;
    await seller.save();

    const resetToken = jwt.sign({ sub: seller.id, purpose: "reset", jti }, process.env.JWT_SECRET, {
      expiresIn: "10m",
    });
    res.json({ message: "OTP verified.", resetToken });
  } catch (err) {
    next(err);
  }
});

/* =========================================================
   POST /api/seller/reset-password   (needs the resetToken)
   ========================================================= */
router.post("/reset-password", async (req, res, next) => {
  try {
    const resetToken = clean(req.body.resetToken);
    const newPassword = typeof req.body.newPassword === "string" ? req.body.newPassword : "";
    if (newPassword.length < 8) {
      return badRequest(res, { newPassword: "Password must be at least 8 characters." });
    }

    let payload;
    try {
      payload = jwt.verify(resetToken, process.env.JWT_SECRET);
      if (payload.purpose !== "reset") throw new Error("wrong token type");
    } catch {
      return res.status(401).json({ message: "Reset session expired. Please start again." });
    }

    const seller = await Seller.findById(payload.sub).select("+resetJti");
    if (!seller || !seller.resetJti || seller.resetJti !== payload.jti) {
      return res.status(401).json({ message: "Reset session expired. Please start again." });
    }

    seller.password = await bcrypt.hash(newPassword, 10);
    seller.resetJti = undefined; // token cannot be used a second time
    await seller.save();

    res.json({ message: "Password updated. Please sign in." });
  } catch (err) {
    next(err);
  }
});

/* =========================================================
   GET /api/seller/me   (protected: needs login token)
   ========================================================= */
router.get("/me", protect, async (req, res, next) => {
  try {
    const seller = await Seller.findById(req.sellerId);
    if (!seller) return res.status(401).json({ message: "Please sign in." });
    res.json({
      seller: {
        id: seller.id,
        sellerName: seller.sellerName,
        businessName: seller.businessName,
        email: seller.email,
        mobile: seller.mobile,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
