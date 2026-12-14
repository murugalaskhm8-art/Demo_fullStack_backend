import express from "express";
import Product from "../models/Product.js";
import { protect } from "../middleware/auth.js";
import { uploadProductImage, hasImageSignature, removeFile } from "../middleware/upload.js";

const router = express.Router();

// Keep this list the same as CATEGORIES in src/pages/seller/AddProduct.jsx
const CATEGORIES = [
  "Electronics",
  "Fashion",
  "Home & Kitchen",
  "Beauty",
  "Books",
  "Grocery",
  "Toys",
  "Sports",
  "Other",
];

const clean = (v) => (typeof v === "string" ? v.trim() : "");

/* =========================================================
   POST /api/seller/products   (seller must be logged in)
   The form is sent as multipart/form-data (text fields + the "image" file).
   Order matters: protect (login check) -> multer (saves the file) -> this handler.
   The product's stage is ALWAYS "pending" until an admin decides.
   ========================================================= */
router.post("/", protect, uploadProductImage, async (req, res, next) => {
  const file = req.file; // the saved image (multer), or undefined

  try {
    const name = clean(req.body.name);
    const description = clean(req.body.description);
    const category = clean(req.body.category);
    const price = Number(req.body.price);
    const stock = Number(req.body.stock);

    const errors = {};
    if (name.length < 3 || name.length > 100) errors.name = "Product name must be 3 to 100 characters.";
    if (!description) errors.description = "Description is required.";
    else if (description.length > 1000) errors.description = "Description can be at most 1000 characters.";
    if (!CATEGORIES.includes(category)) errors.category = "Please choose a category.";
    if (req.body.price === "" || req.body.price == null || !Number.isFinite(price) || price <= 0) {
      errors.price = "Enter a price greater than 0.";
    } else if (price > 10000000) {
      errors.price = "Price is too large.";
    }
    if (req.body.stock === "" || req.body.stock == null || !Number.isInteger(stock) || stock < 0) {
      errors.stock = "Stock must be a whole number (0 or more).";
    } else if (stock > 1000000) {
      errors.stock = "Stock is too large.";
    }
    if (!file) errors.image = "Product image is required.";
    else if (!(await hasImageSignature(file.path))) errors.image = "The file is not a valid JPG, PNG or WEBP image.";

    if (Object.keys(errors).length) {
      await removeFile(file?.path); // do not keep an image for a product that was not saved
      return res.status(400).json({ message: Object.values(errors)[0], errors });
    }

    const product = await Product.create({
      seller: req.sellerId, // from the login token
      name,
      description,
      category,
      price: Math.round(price * 100) / 100, // 2 decimal places
      stock,
      image: `/uploads/${file.filename}`, // the browser opens it at this address
      stage: "pending", // forced here: the browser can never choose the stage
    });

    res.status(201).json({
      message: "Product submitted. It is pending admin approval.",
      product: {
        id: product.id,
        name: product.name,
        description: product.description,
        category: product.category,
        price: product.price,
        stock: product.stock,
        image: product.image,
        stage: product.stage,
      },
    });
  } catch (err) {
    await removeFile(file?.path);
    next(err);
  }
});

export default router;
