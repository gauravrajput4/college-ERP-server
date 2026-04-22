import { Router } from "express";
import {
  deleteMaterial,
  getDashboard,
  getMyMaterials,
  getMyTimetable,
  getStudentsByClass,
  markAttendance,
  uploadMaterial,
  uploadResult,
} from "../controllers/teacher.controller.js";
import { requireRole, verifyToken } from "../middleware/auth.middleware.js";
import { uploadMiddleware } from "../middleware/upload.middleware.js";

const router = Router();

router.use(verifyToken, requireRole("teacher"));
router.get("/dashboard", getDashboard);
router.get("/students", getStudentsByClass);
router.post("/attendance", markAttendance);
router.post("/result", uploadResult);
router.post("/material", ...uploadMiddleware("file", "bjp-memorial/materials"), uploadMaterial);
router.get("/materials", getMyMaterials);
router.delete("/material/:id", deleteMaterial);
router.get("/timetable", getMyTimetable);

export default router;
