import cloudinary from "../config/cloudinary.js";
import Teacher from "../models/Teacher.js";
import Student from "../models/Student.js";
import Attendance from "../models/Attendance.js";
import Result from "../models/Result.js";
import StudyMaterial from "../models/StudyMaterial.js";
import Timetable from "../models/Timetable.js";

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const getTeacherByUserId = async (userId) =>
  Teacher.findOne({ userId }).populate("userId", "name email phone photo role");

export const getDashboard = asyncHandler(async (req, res) => {
  const teacher = await getTeacherByUserId(req.user.id);
  if (!teacher) {
    return res.status(404).json({ success: false, message: "Teacher profile not found", data: null });
  }

  const classFilters = teacher.subjects.map((item) => ({ class: item.class, section: item.section }));
  const [totalStudents, materialsUploaded, resultsUploaded, recentMaterials, timetable] = await Promise.all([
    classFilters.length ? Student.countDocuments({ $or: classFilters }) : 0,
    StudyMaterial.countDocuments({ teacherId: teacher._id }),
    Result.countDocuments({ teacherId: teacher._id }),
    StudyMaterial.find({ teacherId: teacher._id }).sort({ uploadedAt: -1 }).limit(5),
    Timetable.find({ teacherId: teacher._id }).sort({ day: 1, startTime: 1 }).limit(12),
  ]);

  return res.json({
    success: true,
    data: {
      profile: teacher,
      stats: {
        classesAssigned: teacher.subjects.length,
        totalStudents,
        materialsUploaded,
        resultsUploaded,
      },
      subjectAssignments: teacher.subjects,
      recentMaterials,
      timetable,
    },
    message: "Teacher dashboard fetched successfully",
  });
});

export const getStudentsByClass = asyncHandler(async (req, res) => {
  const { class: className, section } = req.query;
  if (!className || !section) {
    return res
      .status(400)
      .json({ success: false, message: "class and section query parameters are required", data: null });
  }

  const students = await Student.find({ class: className, section }).populate("userId", "name email phone photo");
  return res.json({ success: true, data: students, message: "Students fetched successfully" });
});

export const markAttendance = asyncHandler(async (req, res) => {
  const teacher = await getTeacherByUserId(req.user.id);
  if (!teacher) {
    return res.status(404).json({ success: false, message: "Teacher profile not found", data: null });
  }

  const { class: className, section, subject, date, entries } = req.body;
  if (!className || !section || !subject || !date || !Array.isArray(entries)) {
    return res.status(400).json({ success: false, message: "Invalid attendance payload", data: null });
  }

  const attendanceDate = new Date(date);
  const operations = entries.map((entry) => ({
    updateOne: {
      filter: {
        studentId: entry.studentId,
        date: attendanceDate,
        subject,
      },
      update: {
        $set: {
          studentId: entry.studentId,
          date: attendanceDate,
          status: entry.status,
          class: className,
          section,
          subject,
          markedBy: teacher._id,
        },
      },
      upsert: true,
    },
  }));

  const result = await Attendance.bulkWrite(operations);
  return res.json({
    success: true,
    data: {
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
      upsertedCount: result.upsertedCount,
    },
    message: "Attendance marked successfully",
  });
});

export const uploadResult = asyncHandler(async (req, res) => {
  const teacher = await getTeacherByUserId(req.user.id);
  if (!teacher) {
    return res.status(404).json({ success: false, message: "Teacher profile not found", data: null });
  }

  const { class: className, subject, examType, session, rows } = req.body;
  if (!className || !subject || !examType || !session || !Array.isArray(rows)) {
    return res.status(400).json({ success: false, message: "Invalid result payload", data: null });
  }

  for (const row of rows) {
    if (Number(row.marksObtained) > Number(row.maxMarks)) {
      return res.status(400).json({
        success: false,
        message: `Marks obtained cannot exceed max marks for student ${row.studentId}`,
        data: null,
      });
    }
  }

  const docs = rows.map((row) => ({
    studentId: row.studentId,
    teacherId: teacher._id,
    class: className,
    subject,
    examType,
    session,
    maxMarks: row.maxMarks,
    marksObtained: row.marksObtained,
    remarks: row.remarks,
  }));

  const inserted = await Result.insertMany(docs);
  return res.status(201).json({
    success: true,
    data: { count: inserted.length },
    message: "Results uploaded successfully",
  });
});

export const uploadMaterial = asyncHandler(async (req, res) => {
  const teacher = await getTeacherByUserId(req.user.id);
  if (!teacher) {
    return res.status(404).json({ success: false, message: "Teacher profile not found", data: null });
  }
  if (!req.fileUrl) {
    return res.status(400).json({ success: false, message: "File upload is required", data: null });
  }

  const material = await StudyMaterial.create({
    teacherId: teacher._id,
    title: req.body.title,
    description: req.body.description,
    class: req.body.class,
    subject: req.body.subject,
    chapter: req.body.chapter,
    fileType: req.body.fileType,
    fileUrl: req.fileUrl,
    filePublicId: req.filePublicId,
  });

  return res.status(201).json({ success: true, data: material, message: "Study material uploaded successfully" });
});

export const getMyMaterials = asyncHandler(async (req, res) => {
  const teacher = await getTeacherByUserId(req.user.id);
  if (!teacher) {
    return res.status(404).json({ success: false, message: "Teacher profile not found", data: null });
  }

  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 10);
  const filter = { teacherId: teacher._id };

  const [items, total] = await Promise.all([
    StudyMaterial.find(filter)
      .sort({ uploadedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    StudyMaterial.countDocuments(filter),
  ]);

  return res.json({
    success: true,
    data: items,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    message: "Materials fetched successfully",
  });
});

export const deleteMaterial = asyncHandler(async (req, res) => {
  const teacher = await getTeacherByUserId(req.user.id);
  if (!teacher) {
    return res.status(404).json({ success: false, message: "Teacher profile not found", data: null });
  }

  const material = await StudyMaterial.findOne({ _id: req.params.id, teacherId: teacher._id });
  if (!material) {
    return res.status(404).json({ success: false, message: "Material not found", data: null });
  }

  if (material.filePublicId) {
    await cloudinary.uploader.destroy(material.filePublicId, { resource_type: "auto" });
  }
  await material.deleteOne();

  return res.json({ success: true, data: null, message: "Material deleted successfully" });
});

export const getMyTimetable = asyncHandler(async (req, res) => {
  const teacher = await getTeacherByUserId(req.user.id);
  if (!teacher) {
    return res.status(404).json({ success: false, message: "Teacher profile not found", data: null });
  }

  const filter = { teacherId: teacher._id };
  if (req.query.day) filter.day = req.query.day;

  const timetable = await Timetable.find(filter).sort({ day: 1, startTime: 1 });
  return res.json({ success: true, data: timetable, message: "Teacher timetable fetched successfully" });
});
