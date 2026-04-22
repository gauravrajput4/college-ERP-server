import mongoose from "mongoose";

const classCatalogSchema = new mongoose.Schema(
  {
    className: { type: String, required: true, trim: true, unique: true },
    subjects: {
      type: [String],
      default: [],
      validate: {
        validator: (subjects) => Array.isArray(subjects) && subjects.every((item) => typeof item === "string" && item.trim()),
        message: "Subjects must be a list of non-empty strings",
      },
    },
  },
  { timestamps: true },
);

const ClassCatalog = mongoose.model("ClassCatalog", classCatalogSchema);
export default ClassCatalog;
