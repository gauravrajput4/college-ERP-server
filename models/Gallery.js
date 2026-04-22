import mongoose from "mongoose";

const gallerySchema = new mongoose.Schema(
  {
    imageUrl: { type: String, required: true },
    imagePublicId: { type: String, default: "" },
    caption: { type: String, trim: true },
    category: {
      type: String,
      enum: ["Campus", "Events", "Sports", "Cultural", "Classrooms"],
      required: true,
    },
    uploadedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

const Gallery = mongoose.model("Gallery", gallerySchema);
export default Gallery;
