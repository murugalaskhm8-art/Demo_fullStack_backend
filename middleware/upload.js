import fs from "fs";
import path from "path";
import crypto from "crypto";
import multer from "multer";
import { fileURLToPath } from "url";

// Uploaded images are saved in server/uploads (created automatically)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, "..", "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

// Only these types are accepted. The file extension comes from HERE,
// never from the name the user's computer sends.
const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  // Random name: two sellers uploading "bag.jpg" never overwrite each other,
  // and a name like "../../evil.js" can never escape the uploads folder.
  filename: (req, file, cb) => cb(null, crypto.randomUUID() + MIME_TO_EXT[file.mimetype]),
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    if (MIME_TO_EXT[file.mimetype]) return cb(null, true);
    const err = new Error("Only JPG, PNG or WEBP images are allowed.");
    err.isUploadError = true;
    cb(err);
  },
});

// Use in a route:  router.post("/", protect, uploadProductImage, handler)
// Reads ONE file from the form field named "image" into req.file.
export function uploadProductImage(req, res, next) {
  upload.single("image")(req, res, (err) => {
    if (!err) return next();

    let message = null;
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") message = "Image is too large. Maximum size is 2 MB.";
      else if (err.code === "LIMIT_UNEXPECTED_FILE" || err.code === "LIMIT_FILE_COUNT") {
        message = "Upload only one image, in the field named 'image'.";
      } else message = "Could not read the upload. Please try again.";
    } else if (err.isUploadError) {
      message = err.message;
    }

    if (message) return res.status(400).json({ message, errors: { image: message } });
    next(err);
  });
}

// The browser can claim any type, so also look at the first bytes of the saved file.
export async function hasImageSignature(filePath) {
  const handle = await fs.promises.open(filePath, "r");
  try {
    const buf = Buffer.alloc(12);
    await handle.read(buf, 0, 12, 0);
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isWebp = buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
    return isJpeg || isPng || isWebp;
  } finally {
    await handle.close();
  }
}

// Deletes an uploaded file (used when the product could not be saved)
export async function removeFile(filePath) {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch {
    /* already gone */
  }
}
