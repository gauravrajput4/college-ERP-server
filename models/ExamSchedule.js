import mongoose from "mongoose";

const examScheduleSchema = new mongoose.Schema(
  {
    class: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    examType: { type: String, required: true, trim: true },
    date: { type: Date, required: true },
    time: { type: String, required: true, trim: true },
    syllabus: { type: String, trim: true },
    roomNo: { type: String, trim: true },
    session: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);

const ExamSchedule = mongoose.model("ExamSchedule", examScheduleSchema);
export default ExamSchedule;
