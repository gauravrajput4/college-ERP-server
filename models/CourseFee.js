import mongoose from "mongoose";

const courseFeeSchema = new mongoose.Schema(
  {
    className: { type: String, required: true, trim: true },
    session: { type: String, required: true, trim: true },
    academicFee: { type: Number, required: true, min: 0 },
    dueDate: { type: Date, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

courseFeeSchema.index({ className: 1, session: 1 }, { unique: true });

const CourseFee = mongoose.model("CourseFee", courseFeeSchema);
export default CourseFee;
