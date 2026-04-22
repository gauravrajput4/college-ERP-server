import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 0 },
    date: { type: Date, default: Date.now },
    receiptNo: { type: String, required: true, trim: true },
    mode: { type: String, enum: ["Cash", "Online", "Cheque"], required: true },
    gateway: { type: String, enum: ["Razorpay", "Stripe", "Manual"], default: "Manual" },
    gatewayOrderId: { type: String, default: "" },
    gatewayPaymentId: { type: String, default: "" },
    gatewaySignature: { type: String, default: "" },
    providerTransactionStatus: { type: String, enum: ["captured", "failed", "pending"], default: "captured" },
    receiptEmailSent: { type: Boolean, default: false },
    receiptEmailSentAt: { type: Date },
  },
  { _id: false },
);

const paymentOrderSchema = new mongoose.Schema(
  {
    provider: { type: String, enum: ["Razorpay", "Stripe"], required: true },
    orderId: { type: String, default: "" },
    checkoutSessionId: { type: String, default: "" },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "INR" },
    status: { type: String, enum: ["created", "pending", "paid", "failed"], default: "created" },
    gatewayPaymentId: { type: String, default: "" },
    failureReason: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const feeStructureSchema = new mongoose.Schema(
  {
    tuition: { type: Number, default: 0 },
    exam: { type: Number, default: 0 },
    sports: { type: Number, default: 0 },
    misc: { type: Number, default: 0 },
  },
  { _id: false },
);

const feeSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    courseFeeId: { type: mongoose.Schema.Types.ObjectId, ref: "CourseFee", default: null },
    session: { type: String, required: true, trim: true },
    feeStructure: { type: feeStructureSchema, default: () => ({}) },
    totalFee: { type: Number, default: 0, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    dueDate: { type: Date, required: true },
    payments: { type: [paymentSchema], default: [] },
    paymentOrders: { type: [paymentOrderSchema], default: [] },
    status: { type: String, enum: ["Paid", "Partial", "Pending"], default: "Pending" },
  },
  { timestamps: true },
);

feeSchema.pre("validate", function computeTotals(next) {
  const { tuition, exam, sports, misc } = this.feeStructure || {};
  this.totalFee = Number(tuition || 0) + Number(exam || 0) + Number(sports || 0) + Number(misc || 0);
  this.paidAmount = (this.payments || []).reduce((sum, p) => sum + Number(p.amount || 0), 0);
  if (this.paidAmount <= 0) this.status = "Pending";
  else if (this.paidAmount < this.totalFee) this.status = "Partial";
  else this.status = "Paid";
  next();
});

const Fee = mongoose.model("Fee", feeSchema);
export default Fee;
