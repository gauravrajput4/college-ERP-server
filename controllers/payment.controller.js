import mongoose from "mongoose";
import {
  finalizeCapturedPayment,
  loadFeeForOrder,
  sendReceiptForPayment,
  updatePaymentOrderStatus,
} from "../services/onlinePayment.service.js";
import { parseAndVerifyWebhook } from "../utils/paymentGateway.js";

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const handlePaymentWebhook = asyncHandler(async (req, res) => {
  const parsed = parseAndVerifyWebhook({
    headers: req.headers,
    rawBody: req.rawBody,
    body: req.body,
  });

  if (parsed.transactionStatus === "ignored") {
    return res.json({ success: true, data: null, message: `Ignored webhook event: ${parsed.eventType}` });
  }

  const fee = await loadFeeForOrder({
    provider: parsed.provider,
    orderId: parsed.orderId,
    populateStudent: true,
  });
  if (!fee) {
    return res.status(404).json({
      success: false,
      data: null,
      message: `No fee record found for order/session: ${parsed.orderId}`,
    });
  }

  if (parsed.transactionStatus === "failed") {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await updatePaymentOrderStatus({
          fee,
          provider: parsed.provider,
          orderId: parsed.orderId,
          status: "failed",
          paymentId: parsed.paymentId,
          failureReason: parsed.failureReason || "Payment failed at gateway",
          session,
        });
      });
    } finally {
      await session.endSession();
    }

    return res.json({ success: true, data: null, message: "Failed payment recorded" });
  }

  let paymentResult;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      paymentResult = await finalizeCapturedPayment({
        fee,
        provider: parsed.provider,
        orderId: parsed.orderId,
        paymentId: parsed.paymentId,
        signature: parsed.signature,
        amount: parsed.amount,
        currency: parsed.currency,
        session,
      });
    });
  } finally {
    await session.endSession();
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
      receiptNo: payment.receiptNo,
      paymentId: parsed.paymentId,
      alreadyProcessed: Boolean(paymentResult?.alreadyProcessed),
    },
    message: paymentResult?.alreadyProcessed
      ? "Payment already processed; receipt status confirmed"
      : "Online payment captured and receipt emailed",
  });
});
