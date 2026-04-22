import mongoose from "mongoose";

const getGrade = (marksObtained, maxMarks) => {
  if (!maxMarks || maxMarks <= 0) return "N/A";
  const percentage = (marksObtained / maxMarks) * 100;
  if (percentage >= 90) return "A+";
  if (percentage >= 80) return "A";
  if (percentage >= 70) return "B";
  if (percentage >= 60) return "C";
  if (percentage >= 50) return "D";
  return "F";
};

const resultSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", required: true },
    subject: { type: String, required: true, trim: true },
    class: { type: String, required: true, trim: true },
    examType: { type: String, enum: ["Unit Test", "Mid-Term", "Final"], required: true },
    marksObtained: { type: Number, required: true, min: 0 },
    maxMarks: { type: Number, required: true, min: 1 },
    grade: { type: String, default: "N/A" },
    session: { type: String, required: true, trim: true },
    remarks: { type: String, trim: true },
  },
  { timestamps: true },
);

resultSchema.pre("validate", function setGrade(next) {
  this.grade = getGrade(this.marksObtained, this.maxMarks);
  next();
});

const Result = mongoose.model("Result", resultSchema);
export default Result;
