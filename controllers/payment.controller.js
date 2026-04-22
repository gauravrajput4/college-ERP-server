import Fee from "../models/Fee.js";
import { generateFeeReceiptPdf } from "../utils/generatePDF.js";
import { sendFeesReceiptNotification } from "../services/notification.service.js";
import { parseAndVerifyWebhook } from "../utils/paymentGateway.js";

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const generateReceiptNo = () => `ONL-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

const loadFeeForOrder = async (provider, orderId) => {
  const isRazorpay = provider === "Razorpay";
  const query = isRazorpay
    ? { "paymentOrders.orderId": orderId }
    : { "paymentOrders.checkoutSessionId": orderId };
  return Fee.findOne(query).populate({
    path: "studentId",
    select: "rollNo class section",
    populate: { path: "userId", select: "name email phone" },
  });
};

const getOrderIndex = (fee, provider, orderId) =>
  fee.paymentOrders.findIndex((order) =>
    provider === "Razorpay" ? order.orderId === orderId : order.checkoutSessionId === orderId,
  );

const sendReceiptForPayment = async (fee, payment) => {
  const student = fee.studentId;
  const email = student?.userId?.email;
  if (!email) {
    throw new Error("Student email is missing; receipt email cannot be sent");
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

  const receiptPdf = generateFeeReceiptPdf({
    receiptNo: payment.receiptNo,
    studentName: student.userId?.name || "Student",
    rollNo: student.rollNo,
    className: student.class,
    section: student.section,
    semester: fee.session || "-",
    amount: payment.amount,
    paymentDate: payment.date,
    mode: payment.mode,
    transactionId: payment.gatewayPaymentId || payment.gatewayOrderId || payment.receiptNo,
    paymentStatus: payment.providerTransactionStatus === "failed" ? "PENDING" : "PAID",
    feeBreakdown,
  });

  await sendFeesReceiptNotification({
    to: email,
    studentName: student.userId?.name || "Student",
    rollNo: student.rollNo || "-",
    className: `${student.class || "-"}${student.section ? `-${student.section}` : ""}`,
    amount: `INR ${payment.amount}`,
    paymentDate: payment.date,
    transactionId: payment.gatewayPaymentId || payment.gatewayOrderId || payment.receiptNo,
    attachments: [{ filename: fileName, content: receiptPdf }],
  });
};

export const handlePaymentWebhook = asyncHandler(async (req, res) => {
  const parsed = parseAndVerifyWebhook({
    headers: req.headers,
    rawBody: req.rawBody,
    body: req.body,
  });

  if (parsed.transactionStatus === "ignored") {
    return res.json({ success: true, data: null, message: `Ignored webhook event: ${parsed.eventType}` });
  }

  const fee = await loadFeeForOrder(parsed.provider, parsed.orderId);
  if (!fee) {
    return res.status(404).json({
      success: false,
      data: null,
      message: `No fee record found for order/session: ${parsed.orderId}`,
    });
  }

  const orderIndex = getOrderIndex(fee, parsed.provider, parsed.orderId);
  if (orderIndex < 0) {
    return res.status(404).json({ success: false, data: null, message: "Payment order not found in fee record" });
  }

  const order = fee.paymentOrders[orderIndex];
  if (Math.abs(Number(order.amount) - Number(parsed.amount)) > 0.01) {
    return res.status(400).json({
      success: false,
      data: null,
      message: `Amount mismatch for order ${parsed.orderId}`,
    });
  }

  if (parsed.transactionStatus === "failed") {
    order.status = "failed";
    order.updatedAt = new Date();
    fee.markModified("paymentOrders");
    await fee.save();
    return res.json({ success: true, data: null, message: "Failed payment recorded" });
  }

  const existingPaymentIndex = fee.payments.findIndex(
    (payment) => payment.gatewayPaymentId && payment.gatewayPaymentId === parsed.paymentId,
  );

  if (existingPaymentIndex >= 0) {
    const existingPayment = fee.payments[existingPaymentIndex];
    if (!existingPayment.receiptEmailSent) {
      await sendReceiptForPayment(fee, existingPayment);
      existingPayment.receiptEmailSent = true;
      existingPayment.receiptEmailSentAt = new Date();
      await fee.save();
    }
    return res.json({ success: true, data: null, message: "Payment already processed" });
  }

  const receiptNo = generateReceiptNo();
  fee.payments.push({
    amount: Number(parsed.amount),
    date: new Date(),
    receiptNo,
    mode: "Online",
    gateway: parsed.provider,
    gatewayOrderId: parsed.orderId,
    gatewayPaymentId: parsed.paymentId,
    gatewaySignature: parsed.signature,
    providerTransactionStatus: "captured",
    receiptEmailSent: false,
  });
  order.status = "paid";
  order.gatewayPaymentId = parsed.paymentId;
  order.updatedAt = new Date();
  fee.markModified("paymentOrders");
  await fee.save();

  const payment = fee.payments.find((item) => item.gatewayPaymentId === parsed.paymentId);
  await sendReceiptForPayment(fee, payment);
  payment.receiptEmailSent = true;
  payment.receiptEmailSentAt = new Date();
  await fee.save();

  return res.json({
    success: true,
    data: {
      feeId: fee._id,
      receiptNo,
      paymentId: parsed.paymentId,
    },
    message: "Online payment captured and receipt emailed",
  });
});
