import mongoose from "mongoose";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const timetableSchema = new mongoose.Schema(
  {
    className: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher", required: true },
    teacherName: { type: String, required: true, trim: true },
    day: { type: String, enum: DAYS, required: true },
    startTime: { type: String, required: true, trim: true },
    endTime: { type: String, required: true, trim: true },
    durationMinutes: { type: Number, default: 45, min: 1 },
  },
  { timestamps: true },
);

timetableSchema.index({ className: 1, day: 1, startTime: 1 });
timetableSchema.index({ teacherId: 1, day: 1, startTime: 1 });

const Timetable = mongoose.model("Timetable", timetableSchema);

export { DAYS };
export default Timetable;
