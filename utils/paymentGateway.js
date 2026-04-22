import crypto from "crypto";
import Razorpay from "razorpay";
import Stripe from "stripe";

let razorpayClient;
let stripeClient;

const ensureEnv = (name) => {
  if (!process.env[name]) {
    throw new Error(`${name} is not configured`);
  }
};

export const getPaymentProvider = () => (process.env.PAYMENT_PROVIDER || "razorpay").toLowerCase();

const signaturesMatch = (actual, expected) => {
  const actualBuffer = Buffer.from(String(actual || ""), "utf8");
  const expectedBuffer = Buffer.from(String(expected || ""), "utf8");
  if (actualBuffer.length !== expectedBuffer.length) return false;
  return crypto.timingSafeEqual(actualBuffer, expectedBuffer);
};

const getRazorpayClient = () => {
  if (!razorpayClient) {
    ensureEnv("RAZORPAY_KEY_ID");
    ensureEnv("RAZORPAY_KEY_SECRET");
    razorpayClient = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }
  return razorpayClient;
};

const getStripeClient = () => {
  if (!stripeClient) {
    ensureEnv("STRIPE_SECRET_KEY");
    stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
};

export const verifyRazorpayPaymentSignature = ({ orderId, paymentId, signature }) => {
  ensureEnv("RAZORPAY_KEY_SECRET");
  if (!orderId || !paymentId || !signature) {
    throw new Error("Missing Razorpay signature parameters");
  }

  const expected = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  if (!signaturesMatch(signature, expected)) {
    throw new Error("Invalid Razorpay payment signature");
  }

  return true;
};

export const fetchRazorpayPayment = async (paymentId) => {
  if (!paymentId) {
    throw new Error("Razorpay payment id is required");
  }
  const razorpay = getRazorpayClient();
  return razorpay.payments.fetch(paymentId);
};

export const createGatewayOrder = async ({ amount, feeId, student, receiptRef }) => {
  const provider = getPaymentProvider();
  if (provider === "razorpay") {
    const razorpay = getRazorpayClient();
    const order = await razorpay.orders.create({
      amount: Math.round(Number(amount) * 100),
      currency: "INR",
      receipt: receiptRef,
      notes: {
        feeId: String(feeId),
        studentId: String(student._id),
        studentName: student.userId?.name || "",
      },
    });

    return {
      provider: "razorpay",
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      name: "BJP Memorial Inter College",
      description: `Fee payment for ${student.userId?.name || "Student"}`,
      prefill: {
        name: student.userId?.name || "",
        email: student.userId?.email || "",
        contact: student.userId?.phone || "",
      },
    };
  }

  if (provider === "stripe") {
    const stripe = getStripeClient();
    ensureEnv("STRIPE_PUBLISHABLE_KEY");
    ensureEnv("CLIENT_URL");
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      customer_email: student.userId?.email || undefined,
      metadata: {
        feeId: String(feeId),
        studentId: String(student._id),
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "inr",
            unit_amount: Math.round(Number(amount) * 100),
            product_data: {
              name: "BJP Memorial Inter College Fee Payment",
              description: `Fee payment for ${student.userId?.name || "Student"}`,
            },
          },
        },
      ],
      success_url: `${process.env.CLIENT_URL}/student/fees?payment=success`,
      cancel_url: `${process.env.CLIENT_URL}/student/fees?payment=cancelled`,
    });

    return {
      provider: "stripe",
      checkoutUrl: session.url,
      sessionId: session.id,
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
      amount: session.amount_total,
      currency: String(session.currency || "INR").toUpperCase(),
    };
  }

  throw new Error(`Unsupported payment provider: ${provider}`);
};

export const parseAndVerifyWebhook = ({ headers, rawBody, body }) => {
  const provider = getPaymentProvider();

  if (provider === "razorpay") {
    ensureEnv("RAZORPAY_WEBHOOK_SECRET");
    const signature = headers["x-razorpay-signature"];
    if (!signature) {
      throw new Error("Missing Razorpay webhook signature");
    }
    if (!rawBody) {
      throw new Error("Missing raw webhook payload");
    }

    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest("hex");

    if (!signaturesMatch(signature, expectedSignature)) {
      throw new Error("Invalid Razorpay webhook signature");
    }

    const event = body.event;
    const payment = body.payload?.payment?.entity;
    if (!payment) {
      throw new Error("Razorpay webhook payload missing payment entity");
    }

    return {
      provider: "Razorpay",
      eventType: event,
      transactionStatus:
        event === "payment.captured" ? "captured" : event === "payment.failed" ? "failed" : "ignored",
      orderId: payment.order_id,
      paymentId: payment.id,
      amount: Number(payment.amount || 0) / 100,
      currency: payment.currency || "INR",
      signature,
      failureReason: payment.error_description || payment.error_reason || "",
    };
  }

  if (provider === "stripe") {
    ensureEnv("STRIPE_WEBHOOK_SECRET");
    const stripeSignature = headers["stripe-signature"];
    if (!stripeSignature) {
      throw new Error("Missing Stripe webhook signature");
    }

    const stripe = getStripeClient();
    const event = stripe.webhooks.constructEvent(rawBody, stripeSignature, process.env.STRIPE_WEBHOOK_SECRET);
    const session = event.data.object;

    if (!session) {
      throw new Error("Stripe webhook payload missing session");
    }

    const status =
      event.type === "checkout.session.completed"
        ? "captured"
        : event.type === "checkout.session.async_payment_failed"
          ? "failed"
          : "ignored";

    return {
      provider: "Stripe",
      eventType: event.type,
      transactionStatus: status,
      orderId: session.id,
      paymentId: session.payment_intent || "",
      amount: Number(session.amount_total || 0) / 100,
      currency: String(session.currency || "INR").toUpperCase(),
      signature: stripeSignature,
    };
  }

  throw new Error(`Unsupported payment provider: ${provider}`);
};
