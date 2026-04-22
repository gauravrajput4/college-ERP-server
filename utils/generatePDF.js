const PAGE = {
  width: 595,
  height: 842,
  margin: 36,
};

const COLORS = {
  indigo: [0.1, 0.14, 0.49],
  indigoSoft: [0.18, 0.22, 0.65],
  amber: [0.95, 0.68, 0.16],
  border: [0.86, 0.88, 0.92],
  light: [0.97, 0.98, 0.99],
  lightAlt: [0.94, 0.96, 0.99],
  text: [0.16, 0.19, 0.26],
  muted: [0.44, 0.48, 0.57],
  success: [0.11, 0.55, 0.25],
  danger: [0.82, 0.2, 0.22],
  watermark: [0.9, 0.93, 0.98],
};

const escapePdfText = (text = "") =>
  String(text)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const formatDate = (value) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));

const numberToWords = (value) => {
  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  const twoDigits = (n) => {
    if (n < 20) return ones[n];
    return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ""}`.trim();
  };

  const threeDigits = (n) => {
    const hundred = Math.floor(n / 100);
    const remainder = n % 100;
    return `${hundred ? `${ones[hundred]} Hundred ` : ""}${remainder ? twoDigits(remainder) : ""}`.trim();
  };

  const number = Math.round(Number(value || 0));
  if (!number) return "Zero Rupees Only";

  const parts = [];
  const crore = Math.floor(number / 10000000);
  const lakh = Math.floor((number % 10000000) / 100000);
  const thousand = Math.floor((number % 100000) / 1000);
  const remainder = number % 1000;

  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${threeDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${threeDigits(thousand)} Thousand`);
  if (remainder) parts.push(threeDigits(remainder));

  return `${parts.join(" ").trim()} Rupees Only`;
};

const estimateTextWidth = (text, fontSize = 12) => String(text || "").length * fontSize * 0.5;

class PdfComposer {
  constructor() {
    this.commands = [];
  }

  push(command) {
    this.commands.push(command);
  }

  setStrokeColor([r, g, b]) {
    this.push(`${r} ${g} ${b} RG`);
  }

  setFillColor([r, g, b]) {
    this.push(`${r} ${g} ${b} rg`);
  }

  rect(x, y, width, height, { fillColor, strokeColor = COLORS.border, radius = 0, lineWidth = 1 } = {}) {
    this.push(`${lineWidth} w`);
    this.setStrokeColor(strokeColor);
    if (fillColor) this.setFillColor(fillColor);

    if (radius > 0) {
      const r = Math.min(radius, width / 2, height / 2);
      const x2 = x + width;
      const y2 = y + height;
      const c = 0.552284749831 * r;
      this.push(`${x + r} ${y} m`);
      this.push(`${x2 - r} ${y} l`);
      this.push(`${x2 - r + c} ${y} ${x2} ${y + r - c} ${x2} ${y + r} c`);
      this.push(`${x2} ${y2 - r} l`);
      this.push(`${x2} ${y2 - r + c} ${x2 - r + c} ${y2} ${x2 - r} ${y2} c`);
      this.push(`${x + r} ${y2} l`);
      this.push(`${x + r - c} ${y2} ${x} ${y2 - r + c} ${x} ${y2 - r} c`);
      this.push(`${x} ${y + r} l`);
      this.push(`${x} ${y + r - c} ${x + r - c} ${y} ${x + r} ${y} c`);
      this.push(fillColor ? "B" : "S");
      return;
    }

    this.push(`${x} ${y} ${width} ${height} re`);
    this.push(fillColor ? "B" : "S");
  }

  line(x1, y1, x2, y2, color = COLORS.border, lineWidth = 1) {
    this.push(`${lineWidth} w`);
    this.setStrokeColor(color);
    this.push(`${x1} ${y1} m ${x2} ${y2} l S`);
  }

  text(text, x, y, { font = "F1", size = 12, color = COLORS.text } = {}) {
    this.setFillColor(color);
    this.push(`BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${escapePdfText(text)}) Tj ET`);
  }

  rotatedText(text, x, y, angleDeg, { font = "F2", size = 64, color = COLORS.watermark } = {}) {
    const angle = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(angle).toFixed(4);
    const sin = Math.sin(angle).toFixed(4);
    this.setFillColor(color);
    this.push(`BT /${font} ${size} Tf ${cos} ${sin} ${(-Math.sin(angle)).toFixed(4)} ${cos} ${x} ${y} Tm (${escapePdfText(text)}) Tj ET`);
  }

  content() {
    return this.commands.join("\n");
  }
}

const buildPdf = (contentStream) => {
  const objects = [
    `1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj`,
    `2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj`,
    `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >> endobj`,
    `4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj`,
    `5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj`,
    `6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >> endobj`,
    `7 0 obj << /Length ${Buffer.byteLength(contentStream, "utf8")} >> stream
${contentStream}
endstream endobj`,
  ];

  let offset = 0;
  const lines = ["%PDF-1.4"];
  const offsets = ["0000000000 65535 f "];

  for (const object of objects) {
    offset += Buffer.byteLength(`${lines.at(-1)}\n`, "utf8");
    offsets.push(`${String(offset).padStart(10, "0")} 00000 n `);
    lines.push(object);
  }

  const xrefOffset = Buffer.byteLength(`${lines.join("\n")}\n`, "utf8");
  lines.push(`xref
0 ${objects.length + 1}
${offsets.join("\n")}
trailer << /Size ${objects.length + 1} /Root 1 0 R >>
startxref
${xrefOffset}
%%EOF`);

  return Buffer.from(lines.join("\n"));
};

const buildFeeRows = ({ feeBreakdown = [], fallbackAmount = 0 }) => {
  const rows = feeBreakdown
    .map((item) => ({
      feeType: item.feeType,
      amount: Number(item.amount || 0),
    }))
    .filter((item) => item.feeType && item.amount > 0);

  if (rows.length) return rows;
  return [{ feeType: "Fee Payment", amount: Number(fallbackAmount || 0) }];
};

export const generateFeeReceiptPdf = ({
  receiptNo,
  studentName,
  rollNo,
  className,
  section,
  semester,
  amount,
  paymentDate,
  mode,
  transactionId,
  paymentStatus = "PAID",
  feeBreakdown = [],
}) => {
  const pdf = new PdfComposer();
  const outerX = PAGE.margin;
  const outerY = PAGE.margin;
  const outerWidth = PAGE.width - PAGE.margin * 2;
  const outerHeight = PAGE.height - PAGE.margin * 2;
  const contentTop = PAGE.height - PAGE.margin - 22;
  const contentLeft = outerX + 18;
  const contentRight = outerX + outerWidth - 18;

  const rows = buildFeeRows({ feeBreakdown, fallbackAmount: amount });
  const subtotal = rows.reduce((sum, row) => sum + row.amount, 0);
  const paidAmount = Number(amount || subtotal || 0);
  const amountInWords = numberToWords(paidAmount);
  const classCourse = `${className || "-"}${section ? `-${section}` : ""}`;
  const statusColor = String(paymentStatus).toUpperCase() === "PAID" ? COLORS.success : COLORS.danger;

  pdf.rect(outerX, outerY, outerWidth, outerHeight, {
    fillColor: [1, 1, 1],
    strokeColor: COLORS.border,
    radius: 18,
    lineWidth: 1.2,
  });

  pdf.rotatedText("PAID", PAGE.width / 2 - 70, PAGE.height / 2 - 10, 34, { size: 72, color: COLORS.watermark });

  pdf.rect(contentLeft, contentTop - 64, 54, 54, {
    fillColor: COLORS.lightAlt,
    strokeColor: COLORS.border,
    radius: 12,
  });
  pdf.text("BJP", contentLeft + 9, contentTop - 33, { font: "F2", size: 18, color: COLORS.indigo });
  pdf.text("IC", contentLeft + 16, contentTop - 51, { font: "F2", size: 16, color: COLORS.amber });

  pdf.text("BJP Memorial Inter College", contentLeft + 70, contentTop - 20, {
    font: "F2",
    size: 20,
    color: COLORS.indigo,
  });
  pdf.text("Civil Lines Campus, Prayagraj, Uttar Pradesh 211001", contentLeft + 70, contentTop - 38, {
    size: 10,
    color: COLORS.muted,
  });
  pdf.text("Phone: +91 98765 43210  |  Email: erp@bjpmemorial.edu.in", contentLeft + 70, contentTop - 53, {
    size: 10,
    color: COLORS.muted,
  });

  const title = "FEES RECEIPT";
  pdf.text(title, PAGE.width / 2 - estimateTextWidth(title, 18) / 2, contentTop - 92, {
    font: "F2",
    size: 18,
    color: COLORS.indigoSoft,
  });
  pdf.line(contentLeft, contentTop - 106, contentRight, contentTop - 106, COLORS.border, 1);

  const studentBoxTop = contentTop - 128;
  const studentBoxHeight = 110;
  pdf.rect(contentLeft, studentBoxTop - studentBoxHeight, outerWidth - 36, studentBoxHeight, {
    fillColor: COLORS.light,
    strokeColor: COLORS.border,
    radius: 14,
  });

  const labelX1 = contentLeft + 16;
  const valueX1 = contentLeft + 128;
  const labelX2 = contentLeft + 298;
  const valueX2 = contentLeft + 418;
  const detailRows = [
    ["Student Name", studentName || "Student", "Receipt Number", receiptNo || "-"],
    ["Roll Number", rollNo || "-", "Date of Payment", formatDate(paymentDate)],
    ["Class / Course", classCourse, "Semester", semester || "-"],
  ];

  detailRows.forEach((row, index) => {
    const y = studentBoxTop - 24 - index * 28;
    pdf.text(row[0], labelX1, y, { font: "F2", size: 10, color: COLORS.muted });
    pdf.text(row[1], valueX1, y, { size: 11, color: COLORS.text });
    pdf.text(row[2], labelX2, y, { font: "F2", size: 10, color: COLORS.muted });
    pdf.text(row[3], valueX2, y, { size: 11, color: COLORS.text });
  });

  const tableTop = studentBoxTop - studentBoxHeight - 22;
  const tableWidth = outerWidth - 36;
  const col1 = 44;
  const col2 = 275;
  const col3 = tableWidth - col1 - col2;
  const rowHeight = 28;

  pdf.text("Fees Details", contentLeft, tableTop - 6, { font: "F2", size: 13, color: COLORS.indigo });
  const headerY = tableTop - 34;
  pdf.rect(contentLeft, headerY, tableWidth, rowHeight, {
    fillColor: COLORS.lightAlt,
    strokeColor: COLORS.border,
  });
  pdf.text("Sr No", contentLeft + 12, headerY + 10, { font: "F2", size: 10, color: COLORS.muted });
  pdf.text("Fee Type", contentLeft + col1 + 12, headerY + 10, { font: "F2", size: 10, color: COLORS.muted });
  pdf.text("Amount (INR)", contentLeft + col1 + col2 + 12, headerY + 10, { font: "F2", size: 10, color: COLORS.muted });

  rows.forEach((row, index) => {
    const y = headerY - rowHeight * (index + 1);
    pdf.rect(contentLeft, y, tableWidth, rowHeight, {
      fillColor: index % 2 === 0 ? [1, 1, 1] : COLORS.light,
      strokeColor: COLORS.border,
    });
    pdf.text(String(index + 1), contentLeft + 14, y + 10, { size: 10 });
    pdf.text(row.feeType, contentLeft + col1 + 12, y + 10, { size: 10 });
    pdf.text(formatCurrency(row.amount), contentLeft + col1 + col2 + 12, y + 10, { font: "F2", size: 10 });
  });

  const subtotalY = headerY - rowHeight * (rows.length + 1);
  pdf.rect(contentLeft, subtotalY, tableWidth, rowHeight, {
    fillColor: COLORS.lightAlt,
    strokeColor: COLORS.border,
  });
  pdf.text("Subtotal", contentLeft + col1 + 12, subtotalY + 10, { font: "F2", size: 10, color: COLORS.text });
  pdf.text(formatCurrency(subtotal), contentLeft + col1 + col2 + 12, subtotalY + 10, {
    font: "F2",
    size: 10,
    color: COLORS.text,
  });

  pdf.line(contentLeft + col1, headerY, contentLeft + col1, subtotalY + rowHeight, COLORS.border);
  pdf.line(contentLeft + col1 + col2, headerY, contentLeft + col1 + col2, subtotalY + rowHeight, COLORS.border);

  const paymentBoxTop = subtotalY - 24;
  const paymentBoxHeight = 98;
  pdf.rect(contentLeft, paymentBoxTop - paymentBoxHeight, tableWidth, paymentBoxHeight, {
    fillColor: COLORS.light,
    strokeColor: COLORS.border,
    radius: 14,
  });
  pdf.text("Payment Details", contentLeft + 16, paymentBoxTop - 18, { font: "F2", size: 13, color: COLORS.indigo });
  pdf.text("Payment Method", contentLeft + 16, paymentBoxTop - 40, { font: "F2", size: 10, color: COLORS.muted });
  pdf.text(mode || "-", contentLeft + 120, paymentBoxTop - 40, { size: 10 });
  pdf.text("Transaction ID", contentLeft + 16, paymentBoxTop - 60, { font: "F2", size: 10, color: COLORS.muted });
  pdf.text(transactionId || "-", contentLeft + 120, paymentBoxTop - 60, { size: 10 });
  pdf.text("Payment Status", contentLeft + 320, paymentBoxTop - 40, { font: "F2", size: 10, color: COLORS.muted });
  pdf.text(String(paymentStatus || "PAID").toUpperCase(), contentLeft + 425, paymentBoxTop - 40, {
    font: "F2",
    size: 10,
    color: statusColor,
  });
  pdf.text("Total Amount", contentLeft + 320, paymentBoxTop - 60, { font: "F2", size: 10, color: COLORS.muted });
  pdf.text(formatCurrency(paidAmount), contentLeft + 425, paymentBoxTop - 60, {
    font: "F2",
    size: 10,
    color: COLORS.text,
  });

  const summaryTop = paymentBoxTop - paymentBoxHeight - 22;
  const summaryHeight = 88;
  pdf.rect(contentLeft, summaryTop - summaryHeight, tableWidth, summaryHeight, {
    fillColor: [1, 1, 1],
    strokeColor: COLORS.border,
    radius: 14,
  });
  pdf.text("Summary", contentLeft + 16, summaryTop - 18, { font: "F2", size: 13, color: COLORS.indigo });
  pdf.text("Total Paid Amount", contentLeft + 16, summaryTop - 42, { font: "F2", size: 10, color: COLORS.muted });
  pdf.text(formatCurrency(paidAmount), contentLeft + 142, summaryTop - 42, {
    font: "F2",
    size: 13,
    color: COLORS.indigo,
  });
  pdf.text("Amount in Words", contentLeft + 16, summaryTop - 64, { font: "F2", size: 10, color: COLORS.muted });
  pdf.text(amountInWords, contentLeft + 142, summaryTop - 64, { size: 10, color: COLORS.text });

  const footerTop = summaryTop - summaryHeight - 20;
  pdf.line(contentLeft, footerTop, contentRight, footerTop, COLORS.border, 1);
  pdf.text("Thank you for your payment.", contentLeft, footerTop - 18, { font: "F2", size: 11, color: COLORS.indigo });
  pdf.text("This is a system-generated receipt and does not require a signature.", contentLeft, footerTop - 36, {
    size: 9,
    color: COLORS.muted,
  });
  pdf.text("Authorized Signature", contentRight - 122, footerTop - 18, {
    font: "F2",
    size: 10,
    color: COLORS.text,
  });
  pdf.line(contentRight - 130, footerTop - 28, contentRight, footerTop - 28, COLORS.border, 1);
  pdf.text("ERP Verification Code", contentRight - 122, footerTop - 56, { font: "F2", size: 9, color: COLORS.muted });
  pdf.text(`ERP-${String(receiptNo || "").slice(-8) || "N/A"}`, contentRight - 122, footerTop - 70, {
    size: 10,
    color: COLORS.indigoSoft,
  });

  return buildPdf(pdf.content());
};
