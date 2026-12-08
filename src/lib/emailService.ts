import nodemailer from "nodemailer";
import { escapeHtml } from "@/lib/actionGuards";

export type OtpPurpose = "REGISTER" | "RESET_PASSWORD";

interface SendOtpEmailParams {
  to: string;
  otp: string;
  purpose: OtpPurpose;
  studentName?: string | null;
}

export async function sendOtpEmail({
  to,
  otp,
  purpose,
  studentName,
}: SendOtpEmailParams): Promise<{ delivered: boolean; driver: "console" | "smtp"; error?: string }> {
  const driver =
    (process.env.EMAIL_DRIVER || "console").trim().toLowerCase() === "smtp"
      ? "smtp"
      : "console";

  const subject =
    purpose === "REGISTER"
      ? `รหัสยืนยันการลงทะเบียน (OTP): ${otp} — ระบบบริหารจัดการวิชาโครงการ`
      : `รหัสยืนยันตั้งรหัสผ่านใหม่ (OTP): ${otp} — ระบบบริหารจัดการวิชาโครงการ`;

  const actionLabel =
    purpose === "REGISTER" ? "ยืนยันการลงทะเบียนเข้าใช้งาน" : "ตั้งรหัสผ่านใหม่";
  const greeting = studentName ? `สวัสดี ${studentName}` : "สวัสดีนักศึกษา";

  const textBody = [
    greeting,
    "",
    `รหัสผ่านใช้ครั้งเดียว (OTP) สำหรับ${actionLabel} คือ: ${otp}`,
    "รหัสนี้มีอายุการใช้งาน 10 นาที กรุณาอย่าเปิดเผยรหัสนี้ให้ผู้อื่นทราบ",
    "",
    "หากคุณไม่ได้เป็นผู้ดำเนินการ กรุณาเพิกเฉยต่ออีเมลฉบับนี้",
  ].join("\n");

  const htmlBody = `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; color: #0f172a;">
      <h2 style="margin: 0 0 8px; font-size: 18px; color: #047857;">ระบบบริหารจัดการวิชาโครงการ</h2>
      <p style="margin: 0 0 16px; font-size: 14px; color: #475569;">${escapeHtml(greeting)}</p>
      <p style="margin: 0 0 12px; font-size: 14px;">รหัสยืนยันตัวตน (OTP) สำหรับ${actionLabel}ของคุณคือ:</p>
      <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 12px; padding: 16px; text-align: center; margin: 16px 0;">
        <span style="font-family: monospace; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #065f46;">${otp}</span>
      </div>
      <p style="margin: 0 0 8px; font-size: 13px; color: #475569;">รหัสนี้มีอายุการใช้งาน <strong>10 นาที</strong> และใช้ได้เพียงครั้งเดียว</p>
      <p style="margin: 0; font-size: 12px; color: #94a3b8;">หากคุณไม่ได้เป็นผู้ร้องขอ กรุณาเพิกเฉยต่ออีเมลฉบับนี้</p>
    </div>
  `;

  if (driver === "console") {
    console.info(
      `\n========================================\n` +
        `[DEV OTP EMAIL] Purpose: ${purpose}\n` +
        `To: ${to}\n` +
        `OTP Code: ${otp} (valid for 10 minutes)\n` +
        `========================================\n`
    );
    return { delivered: true, driver: "console" };
  }

  const host = process.env.SMTP_HOST?.trim();
  const port = parseInt(process.env.SMTP_PORT || "587", 10);
  const secure = process.env.SMTP_SECURE === "true";
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS;
  const from =
    process.env.SMTP_FROM?.trim() ||
    (user ? `ระบบโครงงาน แผนกเทคโนโลยีคอมพิวเตอร์ <${user}>` : undefined);

  if (!host || !user || !pass || !from) {
    console.error("SMTP configuration missing (SMTP_HOST / SMTP_USER / SMTP_PASS).");
    return {
      delivered: false,
      driver: "smtp",
      error: "ยังไม่ได้ตั้งค่าเซิร์ฟเวอร์ส่งอีเมล (SMTP) ในระบบ กรุณาติดต่อผู้ดูแลระบบ",
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port: Number.isNaN(port) ? 587 : port,
      secure,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from,
      to,
      subject,
      text: textBody,
      html: htmlBody,
    });

    return { delivered: true, driver: "smtp" };
  } catch (err) {
    console.error("SMTP sendMail error:", err);
    return {
      delivered: false,
      driver: "smtp",
      error: "ไม่สามารถส่งอีเมล OTP ได้ในขณะนี้ กรุณาลองใหม่อีกครั้งหรือติดต่อผู้ดูแลระบบ",
    };
  }
}
