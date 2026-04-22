import Fee from "../models/Fee.js";
import { generateFeeReceiptPdf } from "../utils/generatePDF.js";
import { sendFeesReceiptNotification } from "./notification.service.js";

const getOrderQuery = (provider, orderId) =>
  provider === "Razorpay" ? { "paymentOrders.orderId": orderId } : { "paymentOrders.checkoutSessionId": orderId };

const getOrderIdFromRecord = (provider, orderRecord) =>
  provider === "Razorpay" ? orderRecord.orderId : orderRecord.checkoutSessionId;

export const generateReceiptNo = () => `ONL-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

export const loadFeeForOrder = async ({ provider, orderId, studentId, populateStudent = false }) => {
  const query = { ...getOrderQuery(provider, orderId) };
  if (studentId) query.studentId = studentId;

  const feeQuery = Fee.findOne(query);
  if (populateStudent) {
    feeQuery.populate({
      path: "studentId",
      select: "rollNo class section",
      populate: { path: "userId", select: "name email phone" },
    });
  }
  return feeQuery;
};

export const getPaymentOrderIndex = (fee, provider, orderId) =>
  fee.paymentOrders.findIndex((order) => getOrderIdFromRecord(provider, order) === orderId);

export const updatePaymentOrderStatus = async ({ fee, provider, orderId, status, paymentId = "", failureReason = "", session }) => {
  const orderIndex = getPaymentOrderIndex(fee, provider, orderId);
  if (orderIndex < 0) {
    const error = new Error("Payment order not found in fee record");
    error.statusCode = 404;
    throw error;
  }

  const order = fee.paymentOrders[orderIndex];
  if (order.status === "paid") {
    return { changed: false, status: "paid" };
  }

  order.status = status;
  order.updatedAt = new Date();
  if (paymentId) order.gatewayPaymentId = paymentId;
  if (failureReason) order.failureReason = failureReason;
  fee.markModified("paymentOrders");
  await fee.save({ session });
  return { changed: true, status: order.status };
};

export const finalizeCapturedPayment = async ({
  fee,
  provider,
  orderId,
  paymentId,
  signature = "",
  amount,
  currency = "INR",
  session,
}) => {
  const orderIndex = getPaymentOrderIndex(fee, provider, orderId);
  if (orderIndex < 0) {
    const error = new Error("Payment order not found in fee record");
    error.statusCode = 404;
    throw error;
  }

  const order = fee.paymentOrders[orderIndex];
  if (Math.abs(Number(order.amount) - Number(amount)) > 0.01) {
    const error = new Error(`Amount mismatch for order ${orderId}`);
    error.statusCode = 400;
    throw error;
  }

  const existingPayment = fee.payments.find((payment) => payment.gatewayPaymentId && payment.gatewayPaymentId === paymentId);
  if (existingPayment) {
    return { alreadyProcessed: true, payment: existingPayment };
  }

  if (order.status === "paid" && order.gatewayPaymentId && order.gatewayPaymentId !== paymentId) {
    const error = new Error("Order already marked as paid with a different payment id");
    error.statusCode = 409;
    throw error;
  }

  const receiptNo = generateReceiptNo();
  fee.payments.push({
    amount: Number(amount),
    date: new Date(),
    receiptNo,
    mode: "Online",
    gateway: provider,
    gatewayOrderId: orderId,
    gatewayPaymentId: paymentId,
    gatewaySignature: signature,
    providerTransactionStatus: "captured",
    receiptEmailSent: false,
  });
  order.status = "paid";
  order.gatewayPaymentId = paymentId;
  order.currency = currency || order.currency || "INR";
  order.updatedAt = new Date();
  order.failureReason = "";
  fee.markModified("paymentOrders");
  await fee.save({ session });

  const payment = fee.payments.find((item) => item.gatewayPaymentId === paymentId);
  return { alreadyProcessed: false, payment };
};

const buildFeeBreakdown = (fee) =>
  [
    { feeType: "Tuition Fee", amount: fee.feeStructure?.tuition || 0 },
    { feeType: "Examination Fee", amount: fee.feeStructure?.exam || 0 },
    { feeType: "Sports Fee", amount: fee.feeStructure?.sports || 0 },
    { feeType: "Miscellaneous Fee", amount: fee.feeStructure?.misc || 0 },
  ].filter((item) => Number(item.amount || 0) > 0);

export const sendReceiptForPayment = async (fee, payment) => {
  const student = fee.studentId;
  const email = student?.userId?.email;
  if (!email) {
    throw new Error("Student email is missing; receipt email cannot be sent");
  }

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
    feeBreakdown: buildFeeBreakdown(fee),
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
