import mongoose from "mongoose";

const studyMaterialSchema = new mongoose.Schema(
  {
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    class: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    chapter: { type: String, trim: true },
    fileUrl: { type: String, required: true },
    filePublicId: { type: String, default: "" },
    fileType: { type: String, enum: ["PDF", "Video", "PPT", "Notes"], required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

const StudyMaterial = mongoose.model("StudyMaterial", studyMaterialSchema);
export default StudyMaterial;
