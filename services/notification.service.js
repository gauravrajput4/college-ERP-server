import Student from "../models/Student.js";
import Teacher from "../models/Teacher.js";
import User from "../models/User.js";
import Timetable from "../models/Timetable.js";
import { queueEmail, sendEmail } from "../utils/sendEmail.js";
import {
  buildAnnouncementEmail,
  buildExamNotificationEmail,
  buildFeesReceiptEmail,
  buildLectureReminderEmail,
} from "../utils/emailTemplates.js";

const lectureReminderState = new Set();

const formatDate = (value) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));

const getTodayName = (date = new Date()) =>
  ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][date.getDay()];

const timeToMinutes = (value) => {
  const [hours, minutes] = String(value || "").split(":").map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  return hours * 60 + minutes;
};

export const sendFeesReceiptNotification = async ({
  to,
  studentName,
  rollNo,
  className,
  amount,
  paymentDate,
  transactionId,
  attachments = [],
}) => {
  const template = buildFeesReceiptEmail({
    studentName,
    rollNo,
    className,
    amount,
    paymentDate: formatDate(paymentDate),
    transactionId,
  });

  return sendEmail({
    to,
    subject: template.subject,
    text: template.text,
    html: template.html,
    attachments,
  });
};

export const queueAnnouncementNotifications = async ({ title, content, targetAudience = "All" }) => {
  const userFilter =
    targetAudience === "Students"
      ? { role: "student", isActive: true }
      : targetAudience === "Teachers"
        ? { role: "teacher", isActive: true }
        : { role: { $in: ["student", "teacher", "admin"] }, isActive: true };

  const users = await User.find(userFilter).select("email name");
  const template = buildAnnouncementEmail({ title, content, audience: targetAudience });

  users.forEach((user) => {
    if (!user.email) return;
    queueEmail({
      to: user.email,
      subject: template.subject,
      text: template.text,
      html: template.html,
    }).catch((error) => {
      console.error(`[notifications] announcement email failed for ${user.email}: ${error.message}`);
    });
  });
};

export const queueExamNotifications = async ({ className, subject, examType, date, time, roomNo }) => {
  const students = await Student.find({ class: className }).populate("userId", "name email");

  students.forEach((student) => {
    if (!student.userId?.email) return;
    const template = buildExamNotificationEmail({
      studentName: student.userId?.name || "Student",
      className,
      subject,
      examType,
      date: formatDate(date),
      time,
      roomNo,
    });

    queueEmail({
      to: student.userId.email,
      subject: template.subject,
      text: template.text,
      html: template.html,
    }).catch((error) => {
      console.error(`[notifications] exam email failed for ${student.userId.email}: ${error.message}`);
    });
  });
};

const queueLectureReminderEmail = ({ to, recipientName, className, subject, day, startTime, endTime, teacherName, dedupeKey }) => {
  if (lectureReminderState.has(dedupeKey)) return;
  lectureReminderState.add(dedupeKey);

  const template = buildLectureReminderEmail({
    recipientName,
    className,
    subject,
    day,
    startTime,
    endTime,
    teacherName,
  });

  queueEmail({
    to,
    subject: template.subject,
    text: template.text,
    html: template.html,
  }).catch((error) => {
    lectureReminderState.delete(dedupeKey);
    console.error(`[notifications] lecture reminder failed for ${to}: ${error.message}`);
  });
};

export const processUpcomingLectureReminders = async () => {
  const now = new Date();
  const day = getTodayName(now);
  if (day === "Sunday") return;

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const reminderWindowStart = currentMinutes + 25;
  const reminderWindowEnd = currentMinutes + 35;

  const lectures = await Timetable.find({ day }).populate({
    path: "teacherId",
    select: "userId",
    populate: { path: "userId", select: "name email" },
  });

  for (const lecture of lectures) {
    const lectureStart = timeToMinutes(lecture.startTime);
    if (lectureStart === null || lectureStart < reminderWindowStart || lectureStart > reminderWindowEnd) {
      continue;
    }

    const dedupeBase = `${lecture._id}-${day}-${lecture.startTime}`;

    const students = await Student.find({ class: lecture.className }).populate("userId", "name email");
    students.forEach((student) => {
      if (!student.userId?.email) return;
      queueLectureReminderEmail({
        to: student.userId.email,
        recipientName: student.userId.name || "Student",
        className: lecture.className,
        subject: lecture.subject,
        day: lecture.day,
        startTime: lecture.startTime,
        endTime: lecture.endTime,
        teacherName: lecture.teacherName,
        dedupeKey: `${dedupeBase}-student-${student._id}`,
      });
    });

    if (lecture.teacherId?.userId?.email) {
      queueLectureReminderEmail({
        to: lecture.teacherId.userId.email,
        recipientName: lecture.teacherId.userId.name || lecture.teacherName,
        className: lecture.className,
        subject: lecture.subject,
        day: lecture.day,
        startTime: lecture.startTime,
        endTime: lecture.endTime,
        teacherName: lecture.teacherName,
        dedupeKey: `${dedupeBase}-teacher-${lecture.teacherId._id}`,
      });
    }
  }
};

export const startLectureReminderScheduler = () => {
  const intervalMs = Number(process.env.LECTURE_REMINDER_INTERVAL_MS || 5 * 60 * 1000);
  processUpcomingLectureReminders().catch((error) => {
    console.error(`[notifications] initial lecture reminder scan failed: ${error.message}`);
  });

  return setInterval(() => {
    processUpcomingLectureReminders().catch((error) => {
      console.error(`[notifications] lecture reminder scan failed: ${error.message}`);
    });
  }, intervalMs);
};
