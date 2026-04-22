import jwt from "jsonwebtoken";
import { validationResult } from "express-validator";
import User from "../models/User.js";
import Student from "../models/Student.js";
import Teacher from "../models/Teacher.js";
import sendEmail from "../utils/sendEmail.js";
import { buildOtpEmail } from "../utils/emailTemplates.js";

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role, name: user.name }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || "7d",
  });

const buildAuthData = async (user) => {
  const [student, teacher] = await Promise.all([
    Student.findOne({ userId: user._id }),
    Teacher.findOne({ userId: user._id }),
  ]);

  return {
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      photo: user.photo,
      isActive: user.isActive,
      student,
      teacher,
    },
    token: signToken(user),
  };
};

export const register = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: "Validation error", data: errors.array() });
  }

  const { name, email, password, role, phone, photo, studentData, teacherData } = req.body;

  const existing = await User.findOne({ email: String(email).toLowerCase() });
  if (existing) {
    return res.status(409).json({ success: false, message: "Email already exists", data: null });
  }

  const user = await User.create({
    name,
    email: String(email).toLowerCase(),
    password,
    role,
    phone,
    photo,
  });

  if (role === "student") {
    await Student.create({
      userId: user._id,
      rollNo: studentData?.rollNo,
      class: studentData?.class,
      section: studentData?.section,
      fatherName: studentData?.fatherName,
      motherName: studentData?.motherName,
      dob: studentData?.dob,
      address: studentData?.address,
      session: studentData?.session || "2026-27",
    });
  }

  if (role === "teacher") {
    await Teacher.create({
      userId: user._id,
      employeeId: teacherData?.employeeId,
      qualification: teacherData?.qualification,
      designation: teacherData?.designation,
      joiningDate: teacherData?.joiningDate,
      subjects: teacherData?.subjects || [],
    });
  }

  const data = await buildAuthData(user);
  return res.status(201).json({ success: true, data, message: "Registration successful" });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password, role } = req.body;

  const user = await User.findOne({ email: String(email).toLowerCase(), role }).select("+password");

  if (!user) {
    return res.status(401).json({ success: false, message: "Invalid credentials", data: null });
  }

  const isMatch = await user.comparePassword(password);

  if (!isMatch) {
    return res.status(401).json({ success: false, message: "Invalid credentials", data: null });
  }

  const data = await buildAuthData(user);
  return res.json({ success: true, data, message: "Login successful" });
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) {
    return res.status(404).json({ success: false, message: "User not found", data: null });
  }
  const data = await buildAuthData(user);
  return res.json({ success: true, data: data.user, message: "Profile fetched successfully" });
});

export const updateProfilePhoto = asyncHandler(async (req, res) => {
  if (!req.fileUrl) {
    return res.status(400).json({ success: false, message: "Photo file is required", data: null });
  }

  const user = await User.findById(req.user.id);
  if (!user) {
    return res.status(404).json({ success: false, message: "User not found", data: null });
  }

  user.photo = req.fileUrl;
  await user.save();

  const data = await buildAuthData(user);
  return res.json({ success: true, data: data.user, message: "Profile photo updated successfully" });
});

export const changePassword = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: "Validation error", data: errors.array() });
  }

  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user.id).select("+password");

  if (!user) {
    return res.status(404).json({ success: false, message: "User not found", data: null });
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    return res.status(400).json({ success: false, message: "Current password is incorrect", data: null });
  }

  if (currentPassword === newPassword) {
    return res.status(400).json({ success: false, message: "New password must be different", data: null });
  }

  user.password = newPassword;
  await user.save();

  return res.json({ success: true, data: null, message: "Password changed successfully" });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email: String(email).toLowerCase() }).select("+resetOtp +resetOtpExpiry");

  if (!user) {
    return res.status(404).json({ success: false, message: "No user found with this email", data: null });
  }

  const otp = String(Math.floor(100000 + Math.random() * 900000));
  user.resetOtp = otp;
  user.resetOtpExpiry = new Date(Date.now() + 10 * 60 * 1000);
  await user.save();

  const template = buildOtpEmail({ otp });

  await sendEmail({
    to: user.email,
    subject: template.subject,
    text: template.text,
    html: template.html,
  });

  return res.json({ success: true, data: null, message: "OTP sent to your email" });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { email, otp, newPassword } = req.body;
  const user = await User.findOne({ email: String(email).toLowerCase() }).select(
    "+resetOtp +resetOtpExpiry +password",
  );

  if (!user || !user.resetOtp || !user.resetOtpExpiry) {
    return res.status(400).json({ success: false, message: "Invalid reset request", data: null });
  }

  if (user.resetOtp !== String(otp) || user.resetOtpExpiry < new Date()) {
    return res.status(400).json({ success: false, message: "Invalid or expired OTP", data: null });
  }

  user.password = newPassword;
  user.resetOtp = undefined;
  user.resetOtpExpiry = undefined;
  await user.save();

  return res.json({ success: true, data: null, message: "Password reset successful" });
});
