import mongoose from "mongoose";

// Allowed values for "stage". The admin will change this later:
//   pending  -> waiting for admin (default for every new product)
//   accepted -> admin approved: customers can see it
//   rejected -> admin refused: customers cannot see it, the seller still can
export const PRODUCT_STAGES = ["pending", "accepted", "rejected"];

const productSchema = new mongoose.Schema(
  {
    // Which seller added this product (taken from the login token, never from the form)
    seller: { type: mongoose.Schema.Types.ObjectId, ref: "Seller", required: true, index: true },

    name: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0 },
    // Path of the uploaded picture, for example "/uploads/3f2a....jpg" (file is in server/uploads)
    image: { type: String, required: true, trim: true },

    stage: { type: String, enum: PRODUCT_STAGES, default: "pending", index: true },
  },
  { timestamps: true } // createdAt, updatedAt
);

export default mongoose.model("Product", productSchema);
