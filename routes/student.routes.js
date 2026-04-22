import { Router } from "express";
import {
  createPayNowOrder,
  getAttendance,
  getDashboard,
  getExams,
  getFees,
  getMaterials,
  getReceiptPdf,
  getResults,
  getTimetable,
} from "../controllers/student.controller.js";
import { requireRole, verifyToken } from "../middleware/auth.middleware.js";

const router = Router();

router.use(verifyToken, requireRole("student"));
router.get("/dashboard", getDashboard);
router.get("/attendance", getAttendance);
router.get("/results", getResults);
router.get("/fees", getFees);
router.post("/fees/pay-now", createPayNowOrder);
router.get("/fees/receipt/:receiptNo", getReceiptPdf);
router.get("/materials", getMaterials);
router.get("/exams", getExams);
router.get("/timetable", getTimetable);

export default router;
