import mongoose from "mongoose";

const studentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    rollNo: { type: String, required: true, unique: true, trim: true },
    class: { type: String, required: true, trim: true },
    section: { type: String, required: true, trim: true },
    fatherName: { type: String, required: true, trim: true },
    motherName: { type: String, trim: true },
    dob: { type: Date },
    address: { type: String, trim: true },
    session: { type: String, required: true, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: true } },
);

const Student = mongoose.model("Student", studentSchema);
export default Student;
