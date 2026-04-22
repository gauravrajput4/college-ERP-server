import Notice from "../models/Notice.js";
import Gallery from "../models/Gallery.js";
import AdmissionEnquiry from "../models/AdmissionEnquiry.js";
import sendEmail from "../utils/sendEmail.js";
import { buildAdmissionEnquiryEmail, buildContactNotificationEmail } from "../utils/emailTemplates.js";

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const getNotices = asyncHandler(async (_req, res) => {
  const notices = await Notice.find({ isActive: true }).sort({ createdAt: -1 });
  return res.json({ success: true, data: notices, message: "Notices fetched successfully" });
});

export const getGallery = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.category && req.query.category !== "All") {
    filter.category = req.query.category;
  }
  const galleryItems = await Gallery.find(filter).sort({ uploadedAt: -1 });
  return res.json({ success: true, data: galleryItems, message: "Gallery fetched successfully" });
});

export const submitEnquiry = asyncHandler(async (req, res) => {
  const enquiry = await AdmissionEnquiry.create(req.body);
  const template = buildAdmissionEnquiryEmail({ name: enquiry.name });

  await sendEmail({
    to: enquiry.email,
    subject: template.subject,
    text: template.text,
    html: template.html,
  });

  return res.status(201).json({
    success: true,
    data: enquiry,
    message: "Enquiry submitted successfully",
  });
});

export const submitContact = asyncHandler(async (req, res) => {
  const { name, email, phone, message } = req.body;
  const template = buildContactNotificationEmail({ name, email, phone, message });
  await sendEmail({
    to: process.env.EMAIL_USER,
    subject: template.subject,
    text: template.text,
    html: template.html,
  });

  return res.status(201).json({
    success: true,
    data: null,
    message: "Your message has been sent successfully",
  });
});
