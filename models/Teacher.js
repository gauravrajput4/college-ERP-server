import mongoose from "mongoose";

const subjectSchema = new mongoose.Schema(
  {
    subject: { type: String, required: true, trim: true },
    class: { type: String, required: true, trim: true },
    section: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const teacherSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    employeeId: { type: String, required: true, unique: true, trim: true },
    qualification: { type: String, trim: true },
    designation: { type: String, trim: true },
    joiningDate: { type: Date },
    subjects: { type: [subjectSchema], default: [] },
  },
  { timestamps: { createdAt: true, updatedAt: true } },
);

const Teacher = mongoose.model("Teacher", teacherSchema);
export default Teacher;
