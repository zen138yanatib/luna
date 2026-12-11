// =====================================================================
// mail/mailer.js — ส่งอีเมล (Lab 13)
// ---------------------------------------------------------------------
// โหมด (เลือกอัตโนมัติจาก .env):
//   smtp    ตั้ง SMTP_URL (เช่น smtps://user:pass@smtp.example.com:465) → ส่งอีเมลจริง
//           และ "ไม่" ส่ง token ยืนยัน/รีเซ็ตกลับไปในคำตอบ API (ต้องเปิดจากอีเมลเท่านั้น)
//   outbox  ไม่ตั้ง SMTP_URL (ตอนพัฒนา) → เขียนอีเมลเป็นไฟล์ .html ใน data/outbox
//           และยังคืน token ให้หน้าเว็บแสดงลิงก์เหมือนเดิม (โหมดสาธิต)
//   json    MAIL_TRANSPORT=json (ใช้ในเทสต์) → เก็บไว้ในหน่วยความจำ sentMail[]
// =====================================================================

import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createTransport } from "nodemailer";
import { isProd } from "../security.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const sentMail = []; // โหมด json เท่านั้น

export function mailMode() {
  if ((process.env.MAIL_TRANSPORT || "").toLowerCase() === "json") return "json";
  if (process.env.SMTP_URL) return "smtp";
  return "outbox";
}

// โหมดสาธิต = ยังไม่มีอีเมลจริง → ให้หน้าเว็บแสดงลิงก์ยืนยัน/รีเซ็ตเอง
// โหมดสาธิต: คืน token ยืนยัน/รีเซ็ตใน API ให้หน้าเว็บแสดงลิงก์เอง (ใช้ทดสอบตอนยังไม่มี SMTP)
// production: ปิดเสมอ — ไม่งั้นแค่รู้อีเมลของใครก็ขอ token รีเซ็ตรหัสผ่าน แล้วยึดบัญชีนั้นได้ทันที
export const demoLinks = () => !isProd() && mailMode() !== "smtp";

let transport = null;
let transportMode = null;
function getTransport() {
  const mode = mailMode();
  if (transport && transportMode === mode) return transport;
  transportMode = mode;
  transport = mode === "smtp" ? createTransport(process.env.SMTP_URL) : mode === "json" ? createTransport({ jsonTransport: true }) : null;
  return transport;
}

const outboxDir = () => {
  const dataDir = process.env.DATA_DIR && process.env.DATA_DIR !== "memory" ? process.env.DATA_DIR : join(__dirname, "..", "..", "data");
  return join(dataDir, "outbox");
};

// ส่งอีเมล — ไม่ throw (อีเมลล้มต้องไม่ทำให้ธุรกรรมหลักพัง) คืน true/false
export async function sendMail({ to, subject, text, html }) {
  const from = process.env.MAIL_FROM || "Selene <no-reply@selene.local>";
  const mode = mailMode();
  try {
    if (mode === "outbox") {
      if (process.env.DATA_DIR === "memory") return true;
      const dir = outboxDir();
      mkdirSync(dir, { recursive: true });
      const safe = String(to).replace(/[^\w.@-]/g, "_");
      writeFileSync(join(dir, `${Date.now()}-${safe}.html`), `<!-- to: ${to} | subject: ${subject} -->\n${html}`);
      return true;
    }
    const info = await getTransport().sendMail({ from, to, subject, text, html });
    if (mode === "json") sentMail.push({ to, subject, text, html, raw: info });
    return true;
  } catch (err) {
    // ไม่เขียนอีเมลเต็มลง log (ข้อมูลส่วนบุคคล) — ปิดบังส่วนหน้า @
    const masked = String(to).replace(/^(.)[^@]*(@.*)$/, "$1***$2");
    console.error("[mail] ส่งไม่สำเร็จ", masked, subject, err.message);
    return false;
  }
}
