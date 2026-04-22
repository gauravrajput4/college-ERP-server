const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const renderFieldGrid = (items = []) =>
  items
    .map(
      (item) => `
        <div style="padding:12px 14px;border:1px solid #e6e8f2;border-radius:12px;background:#f8f9fe;">
          <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#6b7280;font-weight:700;">${escapeHtml(item.label)}</div>
          <div style="margin-top:6px;font-size:15px;color:#1f2937;font-weight:700;">${escapeHtml(item.value)}</div>
        </div>
      `,
    )
    .join("");

const renderBaseEmail = ({ title, preheader, intro, sections = [], footerNote }) => `
  <!doctype html>
  <html>
    <body style="margin:0;padding:0;background:#f4f6fb;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
      <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader || title)}</div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f6fb;padding:24px 0;">
        <tr>
          <td align="center">
            <table role="presentation" width="680" cellspacing="0" cellpadding="0" style="width:680px;max-width:94%;background:#ffffff;border-radius:24px;overflow:hidden;border:1px solid #e6e8f2;box-shadow:0 18px 50px rgba(27,39,94,0.08);">
              <tr>
                <td style="padding:24px 28px;border-bottom:1px solid #eceef6;background:linear-gradient(135deg,#ffffff 0%,#f7f8ff 100%);">
                  <table role="presentation" width="100%">
                    <tr>
                      <td width="72" valign="top">
                        <div style="width:56px;height:56px;border-radius:16px;background:#1a237e;color:#ffffff;font-weight:800;font-size:18px;display:flex;align-items:center;justify-content:center;text-align:center;line-height:56px;">BJP</div>
                      </td>
                      <td valign="top">
                        <div style="font-size:28px;line-height:1.15;font-weight:800;color:#1a237e;">BJP Memorial Inter College</div>
                        <div style="margin-top:6px;font-size:13px;color:#667085;">Civil Lines Campus, Prayagraj, Uttar Pradesh 211001</div>
                        <div style="margin-top:4px;font-size:13px;color:#667085;">erp@bjpmemorial.edu.in | +91 98765 43210</div>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td style="padding:28px;">
                  <div style="font-size:26px;line-height:1.2;font-weight:800;color:#1a237e;">${escapeHtml(title)}</div>
                  <div style="margin-top:12px;font-size:15px;line-height:1.7;color:#475467;">${intro}</div>
                  ${sections.join("")}
                </td>
              </tr>
              <tr>
                <td style="padding:20px 28px;border-top:1px solid #eceef6;background:#fafbff;">
                  <div style="font-size:12px;line-height:1.8;color:#667085;">${footerNote || "This is an automated email. Please do not reply directly to this message."}</div>
                  <div style="margin-top:8px;font-size:12px;color:#98a2b3;">Support: erp@bjpmemorial.edu.in | BJP Memorial Inter College ERP</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>
`;

export const buildFeesReceiptEmail = ({
  studentName,
  rollNo,
  className,
  amount,
  paymentDate,
  transactionId,
}) => {
  const intro = `
    Dear <strong>${escapeHtml(studentName)}</strong>,<br />
    Your payment has been successfully processed. Please find the attached receipt for your records.
  `;

  return {
    subject: "Payment Successful - Fees Receipt",
    text: [
      `Student Name: ${studentName}`,
      `Roll Number: ${rollNo}`,
      `Course/Class: ${className}`,
      `Amount Paid: ${amount}`,
      `Payment Date: ${paymentDate}`,
      `Transaction ID: ${transactionId}`,
      "",
      "Your payment has been successfully processed. Please find the attached receipt.",
    ].join("\n"),
    html: renderBaseEmail({
      title: "Payment Successful - Fees Receipt",
      preheader: "Your fee payment has been received successfully.",
      intro,
      sections: [
        `
          <div style="margin-top:24px;display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            ${renderFieldGrid([
              { label: "Student Name", value: studentName },
              { label: "Roll Number", value: rollNo },
              { label: "Course / Class", value: className },
              { label: "Amount Paid", value: amount },
              { label: "Payment Date", value: paymentDate },
              { label: "Transaction ID", value: transactionId || "-" },
            ])}
          </div>
        `,
      ],
      footerNote:
        "This is an automated email generated by the College ERP system. For payment support, please contact the accounts office.",
    }),
  };
};

export const buildOtpEmail = ({ otp }) => ({
  subject: "Password Reset OTP - BJP Memorial Inter College",
  text: `Your OTP is ${otp}. It is valid for 10 minutes.`,
  html: renderBaseEmail({
    title: "Password Reset OTP",
    preheader: "Use this OTP to reset your ERP account password.",
    intro: `Use the following one-time password to reset your ERP account. This OTP is valid for <strong>10 minutes</strong>.`,
    sections: [
      `
        <div style="margin-top:24px;border:1px solid #e6e8f2;border-radius:16px;background:#f8f9fe;padding:20px;text-align:center;">
          <div style="font-size:12px;letter-spacing:0.2em;text-transform:uppercase;color:#6b7280;font-weight:700;">One Time Password</div>
          <div style="margin-top:12px;font-size:34px;font-weight:800;letter-spacing:0.14em;color:#1a237e;">${escapeHtml(otp)}</div>
        </div>
      `,
    ],
  }),
});

export const buildAnnouncementEmail = ({ title, content, audience }) => ({
  subject: `Important Announcement - ${title}`,
  text: `${title}\nAudience: ${audience}\n\n${content}`,
  html: renderBaseEmail({
    title: "Important Announcement",
    preheader: title,
    intro: `<strong>${escapeHtml(title)}</strong> has been published for <strong>${escapeHtml(audience)}</strong>.`,
    sections: [
      `
        <div style="margin-top:24px;border:1px solid #e6e8f2;border-radius:16px;background:#ffffff;padding:18px;">
          <div style="font-size:15px;line-height:1.8;color:#344054;white-space:pre-line;">${escapeHtml(content)}</div>
        </div>
      `,
    ],
  }),
});

export const buildExamNotificationEmail = ({ studentName, className, subject, examType, date, time, roomNo }) => ({
  subject: `Exam Notification - ${subject}`,
  text: [
    `Dear ${studentName},`,
    `An exam has been scheduled for your class ${className}.`,
    `Subject: ${subject}`,
    `Exam Type: ${examType}`,
    `Date: ${date}`,
    `Time: ${time}`,
    `Room No: ${roomNo || "-"}`,
  ].join("\n"),
  html: renderBaseEmail({
    title: "Exam Notification",
    preheader: `${subject} exam details for ${className}`,
    intro: `Dear <strong>${escapeHtml(studentName)}</strong>, an examination has been scheduled for your class.`,
    sections: [
      `
        <div style="margin-top:24px;display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          ${renderFieldGrid([
            { label: "Class", value: className },
            { label: "Subject", value: subject },
            { label: "Exam Type", value: examType },
            { label: "Date", value: date },
            { label: "Time", value: time },
            { label: "Room No", value: roomNo || "-" },
          ])}
        </div>
      `,
    ],
  }),
});

export const buildLectureReminderEmail = ({ recipientName, className, subject, day, startTime, endTime, teacherName }) => ({
  subject: `Upcoming Lecture Reminder - ${subject}`,
  text: [
    `Hello ${recipientName},`,
    `This is a reminder for your upcoming lecture.`,
    `Class: ${className}`,
    `Subject: ${subject}`,
    `Teacher: ${teacherName}`,
    `Day: ${day}`,
    `Time: ${startTime} - ${endTime}`,
  ].join("\n"),
  html: renderBaseEmail({
    title: "Upcoming Lecture Reminder",
    preheader: `${subject} starts soon`,
    intro: `Hello <strong>${escapeHtml(recipientName)}</strong>, this is a reminder for your upcoming lecture.`,
    sections: [
      `
        <div style="margin-top:24px;display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          ${renderFieldGrid([
            { label: "Class", value: className },
            { label: "Subject", value: subject },
            { label: "Teacher", value: teacherName },
            { label: "Day", value: day },
            { label: "Start Time", value: startTime },
            { label: "End Time", value: endTime },
          ])}
        </div>
      `,
    ],
  }),
});

export const buildAdmissionEnquiryEmail = ({ name }) => ({
  subject: "Admission Enquiry Received - BJP Memorial Inter College",
  text: `Dear ${name}, we have received your admission enquiry and will contact you shortly.`,
  html: renderBaseEmail({
    title: "Admission Enquiry Received",
    preheader: "Your enquiry has been recorded successfully.",
    intro: `Dear <strong>${escapeHtml(name)}</strong>, we have received your admission enquiry and our admissions team will contact you shortly.`,
    sections: [],
  }),
});

export const buildContactNotificationEmail = ({ name, email, phone, message }) => ({
  subject: "New Contact Form Submission",
  text: `Name: ${name}\nEmail: ${email}\nPhone: ${phone}\nMessage: ${message}`,
  html: renderBaseEmail({
    title: "New Contact Form Submission",
    preheader: `New message from ${name}`,
    intro: "A new contact form submission has been received through the public website.",
    sections: [
      `
        <div style="margin-top:24px;display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          ${renderFieldGrid([
            { label: "Name", value: name },
            { label: "Email", value: email },
            { label: "Phone", value: phone || "-" },
            { label: "Message", value: message },
          ])}
        </div>
      `,
    ],
  }),
});
