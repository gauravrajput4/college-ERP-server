import nodemailer from "nodemailer";
import { createEmailQueue } from "./emailQueue.js";

const smtpHost = process.env.SMTP_HOST || process.env.EMAIL_HOST;
const smtpPort = Number(process.env.SMTP_PORT || process.env.EMAIL_PORT || 587);
const smtpSecure = String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || smtpPort === 465;

const transporter = nodemailer.createTransport({
  host: smtpHost,
  port: smtpPort,
  secure: smtpSecure,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

const queue = createEmailQueue({
  handler: async (mailOptions) => {
    await transporter.sendMail(mailOptions);
  },
});

const buildMailOptions = ({ to, subject, html, text, attachments = [], from }) => ({
  from: from || `"BJP Memorial Inter College" <${process.env.EMAIL_USER}>`,
  to,
  subject,
  text,
  html,
  attachments,
});

export const sendEmail = async (payload) => queue.enqueue(buildMailOptions(payload));

export const queueEmail = (payload) => queue.enqueue(buildMailOptions(payload));

export const getEmailQueueStats = () => queue.stats();

export default sendEmail;
