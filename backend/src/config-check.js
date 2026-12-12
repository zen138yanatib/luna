// ตรวจค่าตั้งค่าอันตรายก่อนโหลดโมดูลอื่น — server.js import ไฟล์นี้ต่อจาก dotenv ทันที
// (ESM ประเมินไฟล์ตามลำดับ import จึงเกิดก่อน auth.js อ่าน JWT_SECRET)
import { assertSafeConfig } from "./security.js";
import { installConsole } from "./ops/log.js";

installConsole(); // LOG_FORMAT=json (ค่าเริ่มต้นใน production) → console.* ทั้งระบบออกเป็น JSON ที่ปิดบังข้อมูลลับแล้ว
assertSafeConfig();
