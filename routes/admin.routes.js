import { Router } from "express";
import {
  createExamSchedule,
  createFee,
  createTimetable,
  deleteClassCatalog,
  getCourseFees,
  getClassCatalog,
  createGalleryItem,
  createNotice,
  createStudent,
  createTeacher,
  deleteExamSchedule,
  deleteFee,
  deleteGalleryItem,
  deleteNotice,
  deleteStudent,
  deleteTeacher,
  deleteTimetable,
  getAvailableTeachers,
  getAttendanceReport,
  getDashboard,
  getEnquiries,
  getExamSchedules,
  getFees,
  getGalleryAdmin,
  getPaymentReconciliation,
  getResultsReport,
  getStudents,
  getTeachers,
  getTimetables,
  listNotices,
  listResults,
  recordPayment,
  upsertClassCatalog,
  upsertCourseFee,
  updateEnquiryStatus,
  updateExamSchedule,
  updateFee,
  updateNotice,
  updateStudent,
  updateTeacher,
  updateTimetable,
} from "../controllers/admin.controller.js";
import { requireRole, verifyToken } from "../middleware/auth.middleware.js";
import { uploadMiddleware } from "../middleware/upload.middleware.js";

const router = Router();

router.use(verifyToken, requireRole("admin"));

router.get("/dashboard", getDashboard);

router.get("/students", getStudents);
router.post("/students", createStudent);
router.put("/students/:id", updateStudent);
router.delete("/students/:id", deleteStudent);

router.get("/teachers", getTeachers);
router.post("/teachers", createTeacher);
router.put("/teachers/:id", updateTeacher);
router.delete("/teachers/:id", deleteTeacher);

router.get("/fees", getFees);
router.get("/fees/reconciliation", getPaymentReconciliation);
router.post("/fees", createFee);
router.put("/fees/:id", updateFee);
router.delete("/fees/:id", deleteFee);
router.post("/fees/:id/payment", recordPayment);
router.get("/course-fees", getCourseFees);
router.post("/course-fees", upsertCourseFee);
router.get("/class-catalog", getClassCatalog);
router.post("/class-catalog", upsertClassCatalog);
router.delete("/class-catalog/:id", deleteClassCatalog);
router.get("/timetables", getTimetables);
router.get("/timetables/available-teachers", getAvailableTeachers);
router.post("/timetables", createTimetable);
router.put("/timetables/:id", updateTimetable);
router.delete("/timetables/:id", deleteTimetable);

router.get("/exams", getExamSchedules);
router.post("/exams", createExamSchedule);
router.put("/exams/:id", updateExamSchedule);
router.delete("/exams/:id", deleteExamSchedule);

router.get("/results", listResults);
router.get("/reports/attendance", getAttendanceReport);
router.get("/reports/results", getResultsReport);

router.get("/notices", listNotices);
router.post("/notices", createNotice);
router.put("/notices/:id", updateNotice);
router.delete("/notices/:id", deleteNotice);

router.get("/gallery", getGalleryAdmin);
router.post("/gallery", ...uploadMiddleware("file", "bjp-memorial/gallery"), createGalleryItem);
router.delete("/gallery/:id", deleteGalleryItem);

router.get("/enquiries", getEnquiries);
router.patch("/enquiries/:id/status", updateEnquiryStatus);

export default router;
