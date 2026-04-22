import cloudinary from "../config/cloudinary.js";
import User from "../models/User.js";
import Student from "../models/Student.js";
import Teacher from "../models/Teacher.js";
import Attendance from "../models/Attendance.js";
import Result from "../models/Result.js";
import Fee from "../models/Fee.js";
import StudyMaterial from "../models/StudyMaterial.js";
import ExamSchedule from "../models/ExamSchedule.js";
import Notice from "../models/Notice.js";
import AdmissionEnquiry from "../models/AdmissionEnquiry.js";
import Gallery from "../models/Gallery.js";
import CourseFee from "../models/CourseFee.js";
import Timetable, { DAYS } from "../models/Timetable.js";
import ClassCatalog from "../models/ClassCatalog.js";
import { queueAnnouncementNotifications, queueExamNotifications } from "../services/notification.service.js";

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const getPagination = (req) => {
  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 10);
  return { page, limit, skip: (page - 1) * limit };
};

const TIMETABLE_DURATION_MINUTES = 45;

const timeStringToMinutes = (value) => {
  const [hours, minutes] = String(value || "").split(":").map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  return hours * 60 + minutes;
};

const minutesToTimeString = (minutes) => {
  const normalized = ((minutes % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const mins = normalized % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
};

const calculateEndTime = (startTime) => {
  const startMinutes = timeStringToMinutes(startTime);
  if (startMinutes === null) return null;
  return minutesToTimeString(startMinutes + TIMETABLE_DURATION_MINUTES);
};

const hasTimeOverlap = (newStart, newEnd, existingStart, existingEnd) => newStart < existingEnd && newEnd > existingStart;

const getEligibleTeachers = async ({ className, subject }) =>
  Teacher.find({
    subjects: {
      $elemMatch: {
        class: className,
        subject,
      },
    },
  }).populate("userId", "name");

const getTimetableConflict = async ({ teacherId, className, day, startTime, endTime, excludeId }) => {
  const startMinutes = timeStringToMinutes(startTime);
  const endMinutes = timeStringToMinutes(endTime);
  const sharedQuery = {
    day,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  };

  const [teacherEntries, classEntries] = await Promise.all([
    Timetable.find({ ...sharedQuery, teacherId }).lean(),
    Timetable.find({ ...sharedQuery, className }).lean(),
  ]);

  const teacherConflict = teacherEntries.find((entry) =>
    hasTimeOverlap(startMinutes, endMinutes, timeStringToMinutes(entry.startTime), timeStringToMinutes(entry.endTime)),
  );
  if (teacherConflict) {
    return `Teacher already assigned on ${day} from ${teacherConflict.startTime} to ${teacherConflict.endTime}`;
  }

  const classConflict = classEntries.find((entry) =>
    hasTimeOverlap(startMinutes, endMinutes, timeStringToMinutes(entry.startTime), timeStringToMinutes(entry.endTime)),
  );
  if (classConflict) {
    return `Class already has ${classConflict.subject} on ${day} from ${classConflict.startTime} to ${classConflict.endTime}`;
  }

  return null;
};

const createStudentFeeRecord = async ({ studentId, className, session }) => {
  const courseFee = await CourseFee.findOne({ className, session, isActive: true });
  if (!courseFee) return null;

  const existingFee = await Fee.findOne({ studentId, session });
  if (existingFee) return existingFee;

  return Fee.create({
    studentId,
    courseFeeId: courseFee._id,
    session,
    dueDate: courseFee.dueDate,
    feeStructure: {
      tuition: Number(courseFee.academicFee || 0),
      exam: 0,
      sports: 0,
      misc: 0,
    },
  });
};

const syncCourseFeeForSession = async ({ className, session, courseFee }) => {
  const students = await Student.find({ class: className, session }).select("_id");

  await Promise.all(
    students.map(async (student) => {
      const existingFee = await Fee.findOne({ studentId: student._id, session });

      if (!existingFee) {
        await Fee.create({
          studentId: student._id,
          courseFeeId: courseFee._id,
          session,
          dueDate: courseFee.dueDate,
          feeStructure: {
            tuition: Number(courseFee.academicFee || 0),
            exam: 0,
            sports: 0,
            misc: 0,
          },
        });
        return;
      }

      existingFee.courseFeeId = courseFee._id;
      existingFee.dueDate = existingFee.dueDate || courseFee.dueDate;
      existingFee.feeStructure = {
        tuition: Number(courseFee.academicFee || 0),
        exam: Number(existingFee.feeStructure?.exam || 0),
        sports: Number(existingFee.feeStructure?.sports || 0),
        misc: Number(existingFee.feeStructure?.misc || 0),
      };
      await existingFee.save();
    }),
  );
};

export const getDashboard = asyncHandler(async (_req, res) => {
  const [totalStudents, totalTeachers, totalTimetableEntries, feeAgg, pendingFeesCount, activeNotices, newEnquiries, enquiries, attendanceAgg] =
    await Promise.all([
      Student.countDocuments(),
      Teacher.countDocuments(),
      Timetable.countDocuments(),
      Fee.aggregate([{ $group: { _id: null, feeCollected: { $sum: "$paidAmount" } } }]),
      Fee.countDocuments({ status: { $in: ["Partial", "Pending"] } }),
      Notice.countDocuments({ isActive: true }),
      AdmissionEnquiry.countDocuments({
        submittedAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      }),
      AdmissionEnquiry.find().sort({ submittedAt: -1 }).limit(5),
      Attendance.aggregate([
        {
          $match: {
            date: {
              $gte: new Date(new Date().setHours(0, 0, 0, 0)),
              $lte: new Date(new Date().setHours(23, 59, 59, 999)),
            },
          },
        },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
    ]);

  return res.json({
    success: true,
    data: {
      stats: {
        totalStudents,
        totalTeachers,
        totalTimetableEntries,
        feeCollected: feeAgg[0]?.feeCollected || 0,
        pendingFees: pendingFeesCount,
        activeNotices,
        newEnquiries,
      },
      recentEnquiries: enquiries,
      attendanceToday: attendanceAgg,
    },
    message: "Admin dashboard fetched successfully",
  });
});

export const getStudents = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req);
  const filter = {};
  if (req.query.class) filter.class = req.query.class;
  if (req.query.section) filter.section = req.query.section;

  const [students, total] = await Promise.all([
    Student.find(filter).populate("userId", "name email phone photo isActive").skip(skip).limit(limit).sort({ createdAt: -1 }),
    Student.countDocuments(filter),
  ]);

  const search = req.query.search?.toLowerCase();
  const filteredStudents = search
    ? students.filter(
        (s) =>
          s.rollNo.toLowerCase().includes(search) || s.userId?.name?.toLowerCase().includes(search),
      )
    : students;

  return res.json({
    success: true,
    data: filteredStudents,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    message: "Students fetched successfully",
  });
});

export const createStudent = asyncHandler(async (req, res) => {
  const { user, student } = req.body;
  const createdUser = await User.create({ ...user, role: "student" });
  const createdStudent = await Student.create({ ...student, userId: createdUser._id });
  await createStudentFeeRecord({
    studentId: createdStudent._id,
    className: createdStudent.class,
    session: createdStudent.session,
  });
  return res.status(201).json({ success: true, data: createdStudent, message: "Student created successfully" });
});

export const updateStudent = asyncHandler(async (req, res) => {
  const { user, student } = req.body;
  const existing = await Student.findById(req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, message: "Student not found", data: null });
  }
  if (user) await User.findByIdAndUpdate(existing.userId, user, { new: true, runValidators: true });
  const updated = await Student.findByIdAndUpdate(req.params.id, student, { new: true, runValidators: true });
  await createStudentFeeRecord({
    studentId: updated._id,
    className: updated.class,
    session: updated.session,
  });
  return res.json({ success: true, data: updated, message: "Student updated successfully" });
});

export const getCourseFees = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.session) filter.session = req.query.session;
  if (req.query.className) filter.className = req.query.className;

  const courseFees = await CourseFee.find(filter).sort({ className: 1, session: -1, createdAt: -1 });
  return res.json({ success: true, data: courseFees, message: "Course fee master fetched successfully" });
});

export const upsertCourseFee = asyncHandler(async (req, res) => {
  const { className, session, academicFee, dueDate, isActive = true } = req.body;

  if (!className || !session || !dueDate) {
    return res.status(400).json({
      success: false,
      data: null,
      message: "Class, session and due date are required",
    });
  }

  const courseFee = await CourseFee.findOneAndUpdate(
    { className: className.trim(), session: session.trim() },
    {
      className: className.trim(),
      session: session.trim(),
      academicFee: Number(academicFee || 0),
      dueDate,
      isActive: Boolean(isActive),
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );

  await syncCourseFeeForSession({
    className: courseFee.className,
    session: courseFee.session,
    courseFee,
  });

  return res.status(201).json({
    success: true,
    data: courseFee,
    message: "Academic fee master saved successfully",
  });
});

export const deleteStudent = asyncHandler(async (req, res) => {
  const existing = await Student.findById(req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, message: "Student not found", data: null });
  }
  await Promise.all([
    User.findByIdAndDelete(existing.userId),
    Student.findByIdAndDelete(existing._id),
    Attendance.deleteMany({ studentId: existing._id }),
    Result.deleteMany({ studentId: existing._id }),
    Fee.deleteMany({ studentId: existing._id }),
  ]);
  return res.json({ success: true, data: null, message: "Student deleted successfully" });
});

export const getTeachers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req);
  const [teachers, total] = await Promise.all([
    Teacher.find().populate("userId", "name email phone photo isActive").skip(skip).limit(limit).sort({ createdAt: -1 }),
    Teacher.countDocuments(),
  ]);
  return res.json({
    success: true,
    data: teachers,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    message: "Teachers fetched successfully",
  });
});

export const createTeacher = asyncHandler(async (req, res) => {
  const { user, teacher } = req.body;
  const createdUser = await User.create({ ...user, role: "teacher" });
  const createdTeacher = await Teacher.create({ ...teacher, userId: createdUser._id });
  return res.status(201).json({ success: true, data: createdTeacher, message: "Teacher created successfully" });
});

export const updateTeacher = asyncHandler(async (req, res) => {
  const { user, teacher } = req.body;
  const existing = await Teacher.findById(req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, message: "Teacher not found", data: null });
  }
  if (user) await User.findByIdAndUpdate(existing.userId, user, { new: true, runValidators: true });
  const updated = await Teacher.findByIdAndUpdate(req.params.id, teacher, { new: true, runValidators: true });
  return res.json({ success: true, data: updated, message: "Teacher updated successfully" });
});

export const deleteTeacher = asyncHandler(async (req, res) => {
  const existing = await Teacher.findById(req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, message: "Teacher not found", data: null });
  }
  await Promise.all([
    User.findByIdAndDelete(existing.userId),
    Teacher.findByIdAndDelete(existing._id),
    StudyMaterial.deleteMany({ teacherId: existing._id }),
    Result.deleteMany({ teacherId: existing._id }),
  ]);
  return res.json({ success: true, data: null, message: "Teacher deleted successfully" });
});

export const getClassCatalog = asyncHandler(async (_req, res) => {
  const classes = await ClassCatalog.find().sort({ className: 1 });
  return res.json({ success: true, data: classes, message: "Class catalog fetched successfully" });
});

export const upsertClassCatalog = asyncHandler(async (req, res) => {
  const className = String(req.body.className || "").trim();
  const subjects = Array.isArray(req.body.subjects)
    ? [...new Set(req.body.subjects.map((item) => String(item || "").trim()).filter(Boolean))]
    : [];

  if (!className) {
    return res.status(400).json({ success: false, data: null, message: "Class name is required" });
  }
  if (!subjects.length) {
    return res.status(400).json({ success: false, data: null, message: "At least one subject is required" });
  }

  const classCatalog = await ClassCatalog.findOneAndUpdate(
    { className },
    { className, subjects },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );

  return res.status(201).json({
    success: true,
    data: classCatalog,
    message: "Class subjects saved successfully",
  });
});

export const deleteClassCatalog = asyncHandler(async (req, res) => {
  const classCatalog = await ClassCatalog.findById(req.params.id);
  if (!classCatalog) {
    return res.status(404).json({ success: false, data: null, message: "Class catalog not found" });
  }

  await classCatalog.deleteOne();
  return res.json({ success: true, data: null, message: "Class catalog deleted successfully" });
});

export const getTimetables = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.className) filter.className = req.query.className;
  if (req.query.day) filter.day = req.query.day;
  if (req.query.teacherId) filter.teacherId = req.query.teacherId;

  const entries = await Timetable.find(filter)
    .sort({ className: 1, day: 1, startTime: 1 })
    .populate({
      path: "teacherId",
      select: "employeeId userId",
      populate: { path: "userId", select: "name" },
    });

  return res.json({ success: true, data: entries, message: "Timetable fetched successfully" });
});

export const getAvailableTeachers = asyncHandler(async (req, res) => {
  const { className, subject, day, startTime, timetableId } = req.query;
  const endTime = calculateEndTime(startTime);

  if (!className || !subject || !day || !startTime || !endTime) {
    return res.status(400).json({
      success: false,
      data: null,
      message: "className, subject, day and valid startTime are required",
    });
  }

  const startMinutes = timeStringToMinutes(startTime);
  const endMinutes = timeStringToMinutes(endTime);
  const teachers = await getEligibleTeachers({ className, subject });

  const evaluatedTeachers = await Promise.all(
    teachers.map(async (teacher) => {
      const entries = await Timetable.find({
        teacherId: teacher._id,
        day,
        ...(timetableId ? { _id: { $ne: timetableId } } : {}),
      }).lean();

      const conflictEntry = entries.find((entry) =>
        hasTimeOverlap(startMinutes, endMinutes, timeStringToMinutes(entry.startTime), timeStringToMinutes(entry.endTime)),
      );

      return {
        _id: teacher._id,
        name: teacher.userId?.name || "Unknown Teacher",
        employeeId: teacher.employeeId,
        isAvailable: !conflictEntry,
        conflict: conflictEntry
          ? {
              className: conflictEntry.className,
              subject: conflictEntry.subject,
              startTime: conflictEntry.startTime,
              endTime: conflictEntry.endTime,
            }
          : null,
      };
    }),
  );

  return res.json({
    success: true,
    data: {
      endTime,
      availableTeachers: evaluatedTeachers.filter((teacher) => teacher.isAvailable),
      unavailableTeachers: evaluatedTeachers.filter((teacher) => !teacher.isAvailable),
    },
    message: "Teacher availability fetched successfully",
  });
});

export const createTimetable = asyncHandler(async (req, res) => {
  const { className, subject, teacherId, day, startTime } = req.body;
  const endTime = calculateEndTime(startTime);

  if (!className || !subject || !teacherId || !day || !startTime || !endTime) {
    return res.status(400).json({ success: false, data: null, message: "Invalid timetable payload" });
  }
  if (!DAYS.includes(day)) {
    return res.status(400).json({ success: false, data: null, message: "Invalid day selected" });
  }

  const teacher = await Teacher.findById(teacherId).populate("userId", "name");
  if (!teacher) {
    return res.status(404).json({ success: false, data: null, message: "Teacher not found" });
  }

  const isEligible = teacher.subjects.some((item) => item.class === className && item.subject === subject);
  if (!isEligible) {
    return res.status(400).json({
      success: false,
      data: null,
      message: "Teacher is not assigned to this class and subject",
    });
  }

  const conflictMessage = await getTimetableConflict({ teacherId, className, day, startTime, endTime });
  if (conflictMessage) {
    return res.status(409).json({ success: false, data: null, message: conflictMessage });
  }

  const entry = await Timetable.create({
    className,
    subject,
    teacherId,
    teacherName: teacher.userId?.name || "Unknown Teacher",
    day,
    startTime,
    endTime,
    durationMinutes: TIMETABLE_DURATION_MINUTES,
  });

  return res.status(201).json({ success: true, data: entry, message: "Timetable entry created successfully" });
});

export const updateTimetable = asyncHandler(async (req, res) => {
  const timetable = await Timetable.findById(req.params.id);
  if (!timetable) {
    return res.status(404).json({ success: false, data: null, message: "Timetable entry not found" });
  }

  const nextValues = {
    className: req.body.className ?? timetable.className,
    subject: req.body.subject ?? timetable.subject,
    teacherId: req.body.teacherId ?? timetable.teacherId.toString(),
    day: req.body.day ?? timetable.day,
    startTime: req.body.startTime ?? timetable.startTime,
  };
  const endTime = calculateEndTime(nextValues.startTime);
  if (!endTime) {
    return res.status(400).json({ success: false, data: null, message: "Invalid start time" });
  }

  const teacher = await Teacher.findById(nextValues.teacherId).populate("userId", "name");
  if (!teacher) {
    return res.status(404).json({ success: false, data: null, message: "Teacher not found" });
  }

  const isEligible = teacher.subjects.some((item) => item.class === nextValues.className && item.subject === nextValues.subject);
  if (!isEligible) {
    return res.status(400).json({
      success: false,
      data: null,
      message: "Teacher is not assigned to this class and subject",
    });
  }

  const conflictMessage = await getTimetableConflict({
    teacherId: nextValues.teacherId,
    className: nextValues.className,
    day: nextValues.day,
    startTime: nextValues.startTime,
    endTime,
    excludeId: timetable._id,
  });
  if (conflictMessage) {
    return res.status(409).json({ success: false, data: null, message: conflictMessage });
  }

  timetable.className = nextValues.className;
  timetable.subject = nextValues.subject;
  timetable.teacherId = nextValues.teacherId;
  timetable.teacherName = teacher.userId?.name || timetable.teacherName;
  timetable.day = nextValues.day;
  timetable.startTime = nextValues.startTime;
  timetable.endTime = endTime;
  timetable.durationMinutes = TIMETABLE_DURATION_MINUTES;

  await timetable.save();
  return res.json({ success: true, data: timetable, message: "Timetable entry updated successfully" });
});

export const deleteTimetable = asyncHandler(async (req, res) => {
  const timetable = await Timetable.findById(req.params.id);
  if (!timetable) {
    return res.status(404).json({ success: false, data: null, message: "Timetable entry not found" });
  }

  await timetable.deleteOne();
  return res.json({ success: true, data: null, message: "Timetable entry deleted successfully" });
});

export const getFees = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req);
  const filter = {};
  if (req.query.session) filter.session = req.query.session;
  if (req.query.status) filter.status = req.query.status;

  const [fees, total] = await Promise.all([
    Fee.find(filter)
      .populate({
        path: "studentId",
        select: "rollNo class section fatherName",
        populate: { path: "userId", select: "name phone" },
      })
      .populate("courseFeeId", "className session academicFee dueDate")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Fee.countDocuments(filter),
  ]);

  const filteredFees = req.query.class ? fees.filter((f) => f.studentId?.class === req.query.class) : fees;

  return res.json({
    success: true,
    data: filteredFees,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    message: "Fee records fetched successfully",
  });
});

export const createFee = asyncHandler(async (req, res) => {
  const { studentId, session, dueDate, feeStructure = {} } = req.body;

  if (!studentId || !session || !dueDate) {
    return res.status(400).json({ success: false, data: null, message: "Student, session and due date are required" });
  }

  const student = await Student.findById(studentId);
  if (!student) {
    return res.status(404).json({ success: false, data: null, message: "Student not found" });
  }

  const courseFee = await CourseFee.findOne({ className: student.class, session, isActive: true });
  const existingFee = await Fee.findOne({ studentId, session });

  if (!existingFee) {
    const fee = await Fee.create({
      studentId,
      courseFeeId: courseFee?._id || null,
      session: session.trim(),
      dueDate,
      feeStructure: {
        tuition: Number(courseFee?.academicFee || 0),
        exam: Number(feeStructure.exam || 0),
        sports: Number(feeStructure.sports || 0),
        misc: Number(feeStructure.misc || 0),
      },
    });
    return res.status(201).json({ success: true, data: fee, message: "Fee record created successfully" });
  }

  existingFee.courseFeeId = courseFee?._id || existingFee.courseFeeId || null;
  existingFee.dueDate = dueDate;
  existingFee.feeStructure = {
    tuition: Number(courseFee?.academicFee || existingFee.feeStructure?.tuition || 0),
    exam: Number(existingFee.feeStructure?.exam || 0) + Number(feeStructure.exam || 0),
    sports: Number(existingFee.feeStructure?.sports || 0) + Number(feeStructure.sports || 0),
    misc: Number(existingFee.feeStructure?.misc || 0) + Number(feeStructure.misc || 0),
  };
  await existingFee.save();

  return res.status(201).json({
    success: true,
    data: existingFee,
    message: "Extra fees added successfully",
  });
});

export const updateFee = asyncHandler(async (req, res) => {
  const fee = await Fee.findById(req.params.id);
  if (!fee) return res.status(404).json({ success: false, message: "Fee record not found", data: null });
  const nextStructure = req.body.feeStructure || {};
  const lockedTuition = Number(fee.feeStructure?.tuition || 0);

  Object.assign(fee, {
    ...req.body,
    feeStructure: {
      tuition: lockedTuition,
      exam: Number(nextStructure.exam ?? fee.feeStructure?.exam ?? 0),
      sports: Number(nextStructure.sports ?? fee.feeStructure?.sports ?? 0),
      misc: Number(nextStructure.misc ?? fee.feeStructure?.misc ?? 0),
    },
  });
  await fee.save();
  return res.json({ success: true, data: fee, message: "Fee record updated successfully" });
});

export const deleteFee = asyncHandler(async (req, res) => {
  const fee = await Fee.findById(req.params.id);
  if (!fee) return res.status(404).json({ success: false, message: "Fee record not found", data: null });
  await fee.deleteOne();
  return res.json({ success: true, data: null, message: "Fee record deleted successfully" });
});

export const recordPayment = asyncHandler(async (req, res) => {
  const { amount, date, mode, receiptNo } = req.body;
  const fee = await Fee.findById(req.params.id);
  if (!fee) return res.status(404).json({ success: false, message: "Fee record not found", data: null });
  fee.payments.push({
    amount,
    date,
    mode,
    receiptNo,
    gateway: "Manual",
    providerTransactionStatus: "captured",
    receiptEmailSent: false,
  });
  await fee.save();
  return res.json({ success: true, data: fee, message: "Payment recorded successfully" });
});

export const getPaymentReconciliation = asyncHandler(async (req, res) => {
  const { page, limit } = getPagination(req);
  const skip = (page - 1) * limit;

  const fees = await Fee.find({ "payments.mode": "Online" })
    .populate({
      path: "studentId",
      select: "rollNo class section",
      populate: { path: "userId", select: "name email phone" },
    })
    .sort({ updatedAt: -1 });

  const startDate = req.query.startDate ? new Date(req.query.startDate) : null;
  const endDate = req.query.endDate ? new Date(req.query.endDate) : null;
  if (endDate) endDate.setHours(23, 59, 59, 999);

  const providerFilter = req.query.provider;
  const emailSentFilter = req.query.emailSent;

  const flattened = fees.flatMap((fee) =>
    (fee.payments || [])
      .filter((payment) => payment.mode === "Online")
      .filter((payment) => (providerFilter ? payment.gateway === providerFilter : true))
      .filter((payment) => {
        if (!startDate && !endDate) return true;
        const paymentDate = new Date(payment.date);
        if (startDate && paymentDate < startDate) return false;
        if (endDate && paymentDate > endDate) return false;
        return true;
      })
      .filter((payment) => {
        if (!emailSentFilter) return true;
        if (emailSentFilter === "yes") return payment.receiptEmailSent === true;
        if (emailSentFilter === "no") return payment.receiptEmailSent === false;
        return true;
      })
      .map((payment) => ({
        feeId: fee._id,
        studentName: fee.studentId?.userId?.name || "-",
        studentEmail: fee.studentId?.userId?.email || "-",
        class: fee.studentId?.class || "-",
        section: fee.studentId?.section || "-",
        rollNo: fee.studentId?.rollNo || "-",
        amount: payment.amount,
        date: payment.date,
        receiptNo: payment.receiptNo,
        provider: payment.gateway || "Manual",
        transactionStatus: payment.providerTransactionStatus || "captured",
        gatewayOrderId: payment.gatewayOrderId || "-",
        gatewayPaymentId: payment.gatewayPaymentId || "-",
        receiptEmailSent: Boolean(payment.receiptEmailSent),
        receiptEmailSentAt: payment.receiptEmailSentAt || null,
      })),
  );

  const total = flattened.length;
  const data = flattened.slice(skip, skip + limit);

  return res.json({
    success: true,
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    message: "Payment reconciliation data fetched successfully",
  });
});

export const getExamSchedules = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.class) filter.class = req.query.class;
  if (req.query.examType) filter.examType = req.query.examType;
  const exams = await ExamSchedule.find(filter).sort({ date: 1 });
  return res.json({ success: true, data: exams, message: "Exam schedules fetched successfully" });
});

export const createExamSchedule = asyncHandler(async (req, res) => {
  const exam = await ExamSchedule.create(req.body);
  queueExamNotifications({
    className: exam.class,
    subject: exam.subject,
    examType: exam.examType,
    date: exam.date,
    time: exam.time,
    roomNo: exam.roomNo,
  }).catch((error) => {
    console.error(`[notifications] exam notification queue failed: ${error.message}`);
  });
  return res.status(201).json({ success: true, data: exam, message: "Exam schedule created successfully" });
});

export const updateExamSchedule = asyncHandler(async (req, res) => {
  const exam = await ExamSchedule.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!exam) return res.status(404).json({ success: false, message: "Exam schedule not found", data: null });
  return res.json({ success: true, data: exam, message: "Exam schedule updated successfully" });
});

export const deleteExamSchedule = asyncHandler(async (req, res) => {
  const exam = await ExamSchedule.findById(req.params.id);
  if (!exam) return res.status(404).json({ success: false, message: "Exam schedule not found", data: null });
  await exam.deleteOne();
  return res.json({ success: true, data: null, message: "Exam schedule deleted successfully" });
});

export const listResults = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.class) filter.class = req.query.class;
  if (req.query.examType) filter.examType = req.query.examType;
  const results = await Result.find(filter).populate("studentId", "rollNo class section");
  return res.json({ success: true, data: results, message: "Results fetched successfully" });
});

export const listNotices = asyncHandler(async (_req, res) => {
  const notices = await Notice.find().sort({ createdAt: -1 });
  return res.json({ success: true, data: notices, message: "Notices fetched successfully" });
});

export const createNotice = asyncHandler(async (req, res) => {
  const notice = await Notice.create({ ...req.body, postedBy: req.user.id });
  queueAnnouncementNotifications({
    title: notice.title,
    content: notice.content,
    targetAudience: notice.targetAudience,
  }).catch((error) => {
    console.error(`[notifications] announcement queue failed: ${error.message}`);
  });
  return res.status(201).json({ success: true, data: notice, message: "Notice created successfully" });
});

export const updateNotice = asyncHandler(async (req, res) => {
  const notice = await Notice.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!notice) return res.status(404).json({ success: false, message: "Notice not found", data: null });
  return res.json({ success: true, data: notice, message: "Notice updated successfully" });
});

export const deleteNotice = asyncHandler(async (req, res) => {
  const notice = await Notice.findById(req.params.id);
  if (!notice) return res.status(404).json({ success: false, message: "Notice not found", data: null });
  await notice.deleteOne();
  return res.json({ success: true, data: null, message: "Notice deleted successfully" });
});

export const getGalleryAdmin = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.category) filter.category = req.query.category;
  const items = await Gallery.find(filter).sort({ uploadedAt: -1 });
  return res.json({ success: true, data: items, message: "Gallery items fetched successfully" });
});

export const createGalleryItem = asyncHandler(async (req, res) => {
  const imageUrl = req.fileUrl || req.body.imageUrl;
  if (!imageUrl) {
    return res.status(400).json({ success: false, message: "Image is required", data: null });
  }
  const item = await Gallery.create({
    imageUrl,
    imagePublicId: req.filePublicId || "",
    caption: req.body.caption,
    category: req.body.category,
  });
  return res.status(201).json({ success: true, data: item, message: "Gallery item created successfully" });
});

export const deleteGalleryItem = asyncHandler(async (req, res) => {
  const item = await Gallery.findById(req.params.id);
  if (!item) return res.status(404).json({ success: false, message: "Gallery item not found", data: null });
  if (item.imagePublicId) {
    await cloudinary.uploader.destroy(item.imagePublicId, { resource_type: "image" });
  }
  await item.deleteOne();
  return res.json({ success: true, data: null, message: "Gallery item deleted successfully" });
});

export const getAttendanceReport = asyncHandler(async (req, res) => {
  const match = {};
  if (req.query.class) match.class = req.query.class;
  if (req.query.startDate || req.query.endDate) {
    match.date = {};
    if (req.query.startDate) match.date.$gte = new Date(req.query.startDate);
    if (req.query.endDate) match.date.$lte = new Date(req.query.endDate);
  }

  const report = await Attendance.aggregate([
    { $match: match },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
      },
    },
  ]);

  return res.json({ success: true, data: report, message: "Attendance report fetched successfully" });
});

export const getResultsReport = asyncHandler(async (req, res) => {
  const match = {};
  if (req.query.class) match.class = req.query.class;
  if (req.query.examType) match.examType = req.query.examType;
  if (req.query.session) match.session = req.query.session;

  const report = await Result.aggregate([
    { $match: match },
    {
      $group: {
        _id: "$studentId",
        totalObtained: { $sum: "$marksObtained" },
        totalMax: { $sum: "$maxMarks" },
      },
    },
    {
      $addFields: {
        percentage: {
          $cond: [{ $eq: ["$totalMax", 0] }, 0, { $multiply: [{ $divide: ["$totalObtained", "$totalMax"] }, 100] }],
        },
      },
    },
    { $sort: { percentage: -1 } },
  ]);

  const ranked = report.map((row, index) => ({ ...row, rank: index + 1 }));
  return res.json({ success: true, data: ranked, message: "Results report fetched successfully" });
});

export const getEnquiries = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;

  const [enquiries, total] = await Promise.all([
    AdmissionEnquiry.find(filter).sort({ submittedAt: -1 }).skip(skip).limit(limit),
    AdmissionEnquiry.countDocuments(filter),
  ]);

  return res.json({
    success: true,
    data: enquiries,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    message: "Enquiries fetched successfully",
  });
});

export const updateEnquiryStatus = asyncHandler(async (req, res) => {
  const enquiry = await AdmissionEnquiry.findByIdAndUpdate(
    req.params.id,
    { status: req.body.status },
    { new: true, runValidators: true },
  );
  if (!enquiry) {
    return res.status(404).json({ success: false, message: "Enquiry not found", data: null });
  }
  return res.json({ success: true, data: enquiry, message: "Enquiry status updated successfully" });
});
