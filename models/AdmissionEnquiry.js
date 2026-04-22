import mongoose from "mongoose";

const admissionEnquirySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    fatherName: { type: String, required: true, trim: true },
    dob: { type: Date, required: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    classApplying: { type: String, required: true, trim: true },
    previousSchool: { type: String, trim: true },
    message: { type: String, trim: true },
    status: {
      type: String,
      enum: ["Pending", "Contacted", "Enrolled", "Rejected"],
      default: "Pending",
    },
    submittedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

const AdmissionEnquiry = mongoose.model("AdmissionEnquiry", admissionEnquirySchema);
export default AdmissionEnquiry;
