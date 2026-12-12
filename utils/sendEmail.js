import nodemailer from "nodemailer";

// Email is "configured" when SMTP_USER and SMTP_PASS exist in .env
export function isEmailConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

// Builds the mail connection from .env values
function createTransporter() {
  const port = Number(process.env.SMTP_PORT) || 587;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port,
    secure: port === 465, // 465 = SSL, 587 = STARTTLS (upgrades after connecting)
    auth: {
      user: process.env.SMTP_USER,
      // Google shows app passwords with spaces ("abcd efgh ijkl mnop"): remove them
      pass: process.env.SMTP_PASS.replace(/\s+/g, ""),
    },
  });
}

// Sends the 6-digit OTP to the seller's email. Throws if sending fails.
export async function sendOtpEmail(to, otp, validMinutes) {
  const from = process.env.MAIL_FROM || `Seller Portal <${process.env.SMTP_USER}>`;

  await createTransporter().sendMail({
    from,
    to,
    subject: "Your Seller Portal password reset OTP",
    // Plain-text version (for email apps that do not show HTML)
    text:
      `Your OTP is ${otp}.\n` +
      `It is valid for ${validMinutes} minutes.\n\n` +
      `If you did not request a password reset, you can ignore this email.`,
    html: `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:420px;margin:auto;padding:24px;border:1px solid #e5e5f5;border-radius:12px">
        <h2 style="margin:0 0 8px;color:#4c1d95">Seller Portal</h2>
        <p style="color:#444">Use this OTP to reset your password:</p>
        <p style="font-size:32px;letter-spacing:8px;font-weight:700;color:#5b3df0;margin:16px 0">${otp}</p>
        <p style="color:#666;font-size:14px">Valid for ${validMinutes} minutes. Do not share it with anyone.</p>
        <p style="color:#999;font-size:12px">If you did not request this, you can ignore this email.</p>
      </div>`,
  });
}