import mongoose from "mongoose";
import Student from "../models/Student.js";
import Attendance from "../models/Attendance.js";
import Result from "../models/Result.js";
import Fee from "../models/Fee.js";
import StudyMaterial from "../models/StudyMaterial.js";
import ExamSchedule from "../models/ExamSchedule.js";
import Notice from "../models/Notice.js";
import Timetable from "../models/Timetable.js";
import {
  createGatewayOrder,
  fetchRazorpayPayment,
  getPaymentProvider,
  verifyRazorpayPaymentSignature,
} from "../utils/paymentGateway.js";
import { generateFeeReceiptPdf } from "../utils/generatePDF.js";
import {
  finalizeCapturedPayment,
  loadFeeForOrder,
  sendReceiptForPayment,
  updatePaymentOrderStatus,
} from "../services/onlinePayment.service.js";

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const getStudentByUserId = async (userId) =>
  Student.findOne({ userId }).populate("userId", "name email phone photo role isActive");

export const getDashboard = asyncHandler(async (req, res) => {
  const student = await getStudentByUserId(req.user.id);
  if (!student) {
    return res.status(404).json({ success: false, message: "Student profile not found", data: null });
  }

  const [attendanceAgg, fee, upcomingExamsCount, newMaterialsCount, notices, timetablePreview] = await Promise.all([
    Attendance.aggregate([
      { $match: { studentId: student._id } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          present: { $sum: { $cond: [{ $eq: ["$status", "Present"] }, 1, 0] } },
        },
      },
    ]),
    Fee.findOne({ studentId: student._id }).sort({ createdAt: -1 }),
    ExamSchedule.countDocuments({ class: student.class, date: { $gte: new Date() } }),
    StudyMaterial.countDocuments({
      class: student.class,
      uploadedAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
    }),
    Notice.find({ isActive: true }).sort({ createdAt: -1 }).limit(5),
    Timetable.find({ className: student.class }).sort({ day: 1, startTime: 1 }).limit(12),
  ]);

  const attendanceTotal = attendanceAgg[0]?.total || 0;
  const attendancePresent = attendanceAgg[0]?.present || 0;
  const attendancePercentage = attendanceTotal ? Number(((attendancePresent / attendanceTotal) * 100).toFixed(2)) : 0;
  const pendingFees = fee ? Math.max(fee.totalFee - fee.paidAmount, 0) : 0;

  return res.json({
    success: true,
    data: {
      profile: student,
      stats: {
        attendancePercentage,
        pendingFees,
        upcomingExams: upcomingExamsCount,
        newMaterials: newMaterialsCount,
      },
      notices,
      timetablePreview,
    },
    message: "Student dashboard fetched successfully",
  });
});

export const getAttendance = asyncHandler(async (req, res) => {
  const student = await getStudentByUserId(req.user.id);
  if (!student) {
    return res.status(404).json({ success: false, message: "Student profile not found", data: null });
  }

  const { month, year } = req.query;
  const filter = { studentId: student._id };

  if (month && year) {
    const start = new Date(Number(year), Number(month) - 1, 1);
    const end = new Date(Number(year), Number(month), 0, 23, 59, 59, 999);
    filter.date = { $gte: start, $lte: end };
  }

  const attendance = await Attendance.find(filter).sort({ date: 1 });
  const summary = attendance.reduce(
    (acc, row) => {
      acc.total += 1;
      if (row.status === "Present") acc.present += 1;
      if (row.status === "Absent") acc.absent += 1;
      if (row.status === "Leave") acc.leave += 1;
      if (!acc.bySubject[row.subject]) {
        acc.bySubject[row.subject] = { total: 0, present: 0, absent: 0, leave: 0 };
      }
      acc.bySubject[row.subject].total += 1;
      acc.bySubject[row.subject][row.status.toLowerCase()] += 1;
      return acc;
    },
    { total: 0, present: 0, absent: 0, leave: 0, bySubject: {} },
  );
  summary.percentage = summary.total ? Number(((summary.present / summary.total) * 100).toFixed(2)) : 0;

  return res.json({
    success: true,
    data: { attendance, summary },
    message: "Attendance fetched successfully",
  });
});

export const getResults = asyncHandler(async (req, res) => {
  const student = await getStudentByUserId(req.user.id);
  if (!student) {
    return res.status(404).json({ success: false, message: "Student profile not found", data: null });
  }

  const filter = { studentId: student._id };
  if (req.query.examType) filter.examType = req.query.examType;

  const results = await Result.find(filter).sort({ createdAt: -1 });
  const totalMax = results.reduce((sum, item) => sum + item.maxMarks, 0);
  const totalObtained = results.reduce((sum, item) => sum + item.marksObtained, 0);
  const percentage = totalMax ? Number(((totalObtained / totalMax) * 100).toFixed(2)) : 0;

  return res.json({
    success: true,
    data: {
      results,
      summary: { totalMax, totalObtained, percentage },
    },
    message: "Results fetched successfully",
  });
});

export const getFees = asyncHandler(async (req, res) => {
  const student = await getStudentByUserId(req.user.id);
  if (!student) {
    return res.status(404).json({ success: false, message: "Student profile not found", data: null });
  }

  const fee = await Fee.findOne({ studentId: student._id }).sort({ createdAt: -1 });
  if (!fee) {
    return res.json({
      success: true,
      data: {
        totalFee: 0,
        paidAmount: 0,
        pendingAmount: 0,
        dueDate: null,
        status: "Pending",
        feeStructure: { tuition: 0, exam: 0, sports: 0, misc: 0 },
        payments: [],
        paymentProvider: getPaymentProvider(),
      },
      message: "No fee record found for student",
    });
  }

  return res.json({
    success: true,
    data: {
      ...fee.toObject(),
      pendingAmount: Math.max(fee.totalFee - fee.paidAmount, 0),
      paymentProvider: getPaymentProvider(),
    },
    message: "Fee details fetched successfully",
  });
});

export const createPayNowOrder = asyncHandler(async (req, res) => {
  const student = await getStudentByUserId(req.user.id);
  if (!student) {
    return res.status(404).json({ success: false, message: "Student profile not found", data: null });
  }
  if (!student.userId?.email) {
    return res.status(400).json({ success: false, message: "Student email is required for online payment", data: null });
  }

  const fee = req.body.feeId
    ? await Fee.findOne({ _id: req.body.feeId, studentId: student._id })
    : await Fee.findOne({ studentId: student._id }).sort({ createdAt: -1 });

  if (!fee) {
    return res.status(404).json({ success: false, message: "Fee record not found", data: null });
  }

  const pendingAmount = Math.max(Number(fee.totalFee) - Number(fee.paidAmount), 0);
  const requestedAmount = req.body.amount ? Number(req.body.amount) : pendingAmount;

  if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
    return res.status(400).json({ success: false, message: "Amount must be greater than zero", data: null });
  }
  if (requestedAmount > pendingAmount) {
    return res.status(400).json({
      success: false,
      message: "Requested amount exceeds pending fee amount",
      data: { pendingAmount },
    });
  }

  const orderData = await createGatewayOrder({
    amount: requestedAmount,
    feeId: fee._id,
    student,
    receiptRef: `fee-${fee._id}-${Date.now()}`,
  });

  fee.paymentOrders.push(
    orderData.provider === "razorpay"
      ? {
          provider: "Razorpay",
          orderId: orderData.orderId,
          amount: requestedAmount,
          currency: orderData.currency || "INR",
          status: "created",
        }
      : {
          provider: "Stripe",
          checkoutSessionId: orderData.sessionId,
          amount: requestedAmount,
          currency: orderData.currency || "INR",
          status: "created",
        },
  );
  await fee.save();

  return res.status(201).json({
    success: true,
    data: {
      ...orderData,
      feeId: fee._id,
      pendingAmount,
      requestedAmount,
    },
    message: "Payment order created successfully",
  });
});

export const verifyPayNowOrder = asyncHandler(async (req, res) => {
  const provider = getPaymentProvider();
  if (provider !== "razorpay") {
    return res.status(400).json({
      success: false,
      data: null,
      message: "Frontend signature verification is only supported for Razorpay",
    });
  }

  const { orderId, paymentId, signature } = req.body;
  if (!orderId || !paymentId || !signature) {
    return res.status(400).json({
      success: false,
      data: null,
      message: "orderId, paymentId and signature are required",
    });
  }

  const student = await getStudentByUserId(req.user.id);
  if (!student) {
    return res.status(404).json({ success: false, message: "Student profile not found", data: null });
  }

  verifyRazorpayPaymentSignature({ orderId, paymentId, signature });

  const gatewayPayment = await fetchRazorpayPayment(paymentId);
  if (gatewayPayment.order_id !== orderId) {
    return res.status(400).json({
      success: false,
      data: null,
      message: "Payment does not match the requested order",
    });
  }

  const fee = await loadFeeForOrder({
    provider: "Razorpay",
    orderId,
    studentId: student._id,
    populateStudent: true,
  });
  if (!fee) {
    return res.status(404).json({
      success: false,
      data: null,
      message: "No fee record found for this payment order",
    });
  }

  const normalizedStatus = String(gatewayPayment.status || "").toLowerCase();
  const amount = Number(gatewayPayment.amount || 0) / 100;
  const currency = String(gatewayPayment.currency || "INR").toUpperCase();

  if (normalizedStatus === "failed") {
    const failureSession = await mongoose.startSession();
    try {
      await failureSession.withTransaction(async () => {
        await updatePaymentOrderStatus({
          fee,
          provider: "Razorpay",
          orderId,
          status: "failed",
          paymentId,
          failureReason: gatewayPayment.error_description || gatewayPayment.error_reason || "Payment failed at gateway",
          session: failureSession,
        });
      });
    } finally {
      await failureSession.endSession();
    }

    return res.status(400).json({
      success: false,
      data: null,
      message: "Payment failed at gateway",
    });
  }

  if (normalizedStatus !== "captured") {
    const pendingSession = await mongoose.startSession();
    try {
      await pendingSession.withTransaction(async () => {
        await updatePaymentOrderStatus({
          fee,
          provider: "Razorpay",
          orderId,
          status: "pending",
          paymentId,
          failureReason: `Gateway status: ${normalizedStatus || "unknown"}`,
          session: pendingSession,
        });
      });
    } finally {
      await pendingSession.endSession();
    }

    return res.status(202).json({
      success: true,
      data: {
        orderId,
        paymentId,
        status: "pending",
      },
      message: "Payment is received and awaiting capture confirmation",
    });
  }

  let paymentResult;
  const captureSession = await mongoose.startSession();
  try {
    await captureSession.withTransaction(async () => {
      paymentResult = await finalizeCapturedPayment({
        fee,
        provider: "Razorpay",
        orderId,
        paymentId,
        signature,
        amount,
        currency,
        session: captureSession,
      });
    });
  } finally {
    await captureSession.endSession();
  }

  const payment = paymentResult?.payment;
  if (!payment) {
    return res.status(500).json({
      success: false,
      data: null,
      message: "Payment could not be finalized",
    });
  }

  if (!payment.receiptEmailSent) {
    await sendReceiptForPayment(fee, payment);
    payment.receiptEmailSent = true;
    payment.receiptEmailSentAt = new Date();
    await fee.save();
  }

  return res.json({
    success: true,
    data: {
      feeId: fee._id,
      orderId,
      paymentId,
      receiptNo: payment.receiptNo,
      status: "paid",
      alreadyProcessed: Boolean(paymentResult?.alreadyProcessed),
    },
    message: paymentResult?.alreadyProcessed
      ? "Payment already verified earlier"
      : "Payment verified successfully and receipt generated",
  });
});

export const updatePayNowOrderStatus = asyncHandler(async (req, res) => {
  const provider = getPaymentProvider();
  if (provider !== "razorpay") {
    return res.status(400).json({
      success: false,
      data: null,
      message: "Order status endpoint is only applicable for Razorpay checkout flow",
    });
  }

  const { orderId, status, paymentId = "", reason = "" } = req.body;
  if (!orderId || !status) {
    return res.status(400).json({
      success: false,
      data: null,
      message: "orderId and status are required",
    });
  }

  if (!["pending", "failed"].includes(status)) {
    return res.status(400).json({
      success: false,
      data: null,
      message: "status must be either pending or failed",
    });
  }

  const student = await getStudentByUserId(req.user.id);
  if (!student) {
    return res.status(404).json({ success: false, message: "Student profile not found", data: null });
  }

  const fee = await loadFeeForOrder({
    provider: "Razorpay",
    orderId,
    studentId: student._id,
  });
  if (!fee) {
    return res.status(404).json({
      success: false,
      data: null,
      message: "No fee record found for this payment order",
    });
  }

  let result;
  const statusSession = await mongoose.startSession();
  try {
    await statusSession.withTransaction(async () => {
      result = await updatePaymentOrderStatus({
        fee,
        provider: "Razorpay",
        orderId,
        status,
        paymentId,
        failureReason: reason,
        session: statusSession,
      });
    });
  } finally {
    await statusSession.endSession();
  }

  return res.json({
    success: true,
    data: {
      orderId,
      status: result?.status || status,
      updated: Boolean(result?.changed),
    },
    message: result?.changed ? `Order marked as ${status}` : "Order state unchanged",
  });
});

export const getReceiptPdf = asyncHandler(async (req, res) => {
  const student = await getStudentByUserId(req.user.id);
  if (!student) {
    return res.status(404).json({ success: false, message: "Student profile not found", data: null });
  }

  const fee = await Fee.findOne({ studentId: student._id, "payments.receiptNo": req.params.receiptNo });
  if (!fee) {
    return res.status(404).json({ success: false, message: "Receipt not found", data: null });
  }

  const payment = fee.payments.find((item) => item.receiptNo === req.params.receiptNo);
  if (!payment) {
    return res.status(404).json({ success: false, message: "Receipt payment not found", data: null });
  }

  const feeBreakdown = [
    { feeType: "Tuition Fee", amount: fee.feeStructure?.tuition || 0 },
    { feeType: "Examination Fee", amount: fee.feeStructure?.exam || 0 },
    { feeType: "Sports Fee", amount: fee.feeStructure?.sports || 0 },
    { feeType: "Miscellaneous Fee", amount: fee.feeStructure?.misc || 0 },
  ].filter((item) => Number(item.amount || 0) > 0);

  const safeDate = new Date(payment.date);
  const datePart = `${safeDate.getFullYear()}-${String(safeDate.getMonth() + 1).padStart(2, "0")}-${String(
    safeDate.getDate(),
  ).padStart(2, "0")}`;
  const fileName = `receipt_${student.rollNo || "student"}_${datePart}.pdf`;

  const pdfBuffer = generateFeeReceiptPdf({
    receiptNo: payment.receiptNo,
    studentName: student.userId?.name || "Student",
    rollNo: student.rollNo,
    className: student.class,
    section: student.section,
    semester: student.session || "-",
    amount: payment.amount,
    paymentDate: payment.date,
    mode: payment.mode,
    transactionId: payment.gatewayPaymentId || payment.gatewayOrderId || payment.receiptNo,
    paymentStatus: payment.providerTransactionStatus === "failed" ? "PENDING" : "PAID",
    feeBreakdown,
  });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.send(pdfBuffer);
});

export const getMaterials = asyncHandler(async (req, res) => {
  const student = await getStudentByUserId(req.user.id);
  if (!student) {
    return res.status(404).json({ success: false, message: "Student profile not found", data: null });
  }

  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 10);
  const filter = { class: student.class };

  if (req.query.subject) filter.subject = req.query.subject;
  if (req.query.search) filter.title = { $regex: req.query.search, $options: "i" };

  const [items, total] = await Promise.all([
    StudyMaterial.find(filter)
      .sort({ uploadedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    StudyMaterial.countDocuments(filter),
  ]);

  return res.json({
    success: true,
    data: items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
    message: "Study materials fetched successfully",
  });
});

export const getExams = asyncHandler(async (req, res) => {
  const student = await getStudentByUserId(req.user.id);
  if (!student) {
    return res.status(404).json({ success: false, message: "Student profile not found", data: null });
  }

  const exams = await ExamSchedule.find({
    class: student.class,
    date: { $gte: new Date() },
  }).sort({ date: 1 });

  return res.json({
    success: true,
    data: exams,
    message: "Exam schedule fetched successfully",
  });
});

export const getTimetable = asyncHandler(async (req, res) => {
  const student = await getStudentByUserId(req.user.id);
  if (!student) {
    return res.status(404).json({ success: false, message: "Student profile not found", data: null });
  }

  const filter = { className: student.class };
  if (req.query.day) filter.day = req.query.day;

  const timetable = await Timetable.find(filter).sort({ day: 1, startTime: 1 });
  return res.json({ success: true, data: timetable, message: "Timetable fetched successfully" });
});
