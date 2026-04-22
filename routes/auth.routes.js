import { Router } from "express";
import { body } from "express-validator";
import {
  changePassword,
  forgotPassword,
  getMe,
  login,
  register,
  resetPassword,
  updateProfilePhoto,
} from "../controllers/auth.controller.js";
import { verifyToken } from "../middleware/auth.middleware.js";
import { uploadMiddleware } from "../middleware/upload.middleware.js";

const router = Router();

router.post(
  "/register",
  [
    body("name").notEmpty().withMessage("Name is required"),
    body("email").isEmail().withMessage("Valid email is required"),
    body("password").isLength({ min: 6 }).withMessage("Password must be at least 6 characters"),
    body("role").isIn(["admin", "teacher", "student"]).withMessage("Invalid role"),
  ],
  register,
);
router.post("/login", login);
router.get("/me", verifyToken, getMe);
router.put("/photo", verifyToken, ...uploadMiddleware("photo", "bjp-memorial/profiles"), updateProfilePhoto);
router.put(
  "/change-password",
  verifyToken,
  [
    body("currentPassword").notEmpty().withMessage("Current password is required"),
    body("newPassword").isLength({ min: 6 }).withMessage("New password must be at least 6 characters"),
  ],
  changePassword,
);
router.post("/forgot-password", body("email").isEmail(), forgotPassword);
router.post("/reset-password", resetPassword);

export default router;
