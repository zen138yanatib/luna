/* =====================================================================
   capture.mjs — แคปหน้าจอ Selene ทั้งธีมสว่าง/มืด จาก "ระบบจริง"
   ---------------------------------------------------------------------
   เปิด backend (ฐานข้อมูลในหน่วยความจำ) + frontend (production build) ให้เอง
   ใส่ข้อมูลตัวอย่าง (ผู้ใช้ ร้าน สินค้า แอดมิน) แล้วแคปทุกหน้า — ผ่านชุดเทสต์ E2E (e2e/)

     cd screenshots
     npm run shots                 # ภาษาไทย
     $env:SHOTS_LANG="en"; npm run shots

   ผลลัพธ์: screenshots/light/*.png และ screenshots/dark/*.png
   ===================================================================== */

import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const e2e = join(dirname(fileURLToPath(import.meta.url)), "..", "e2e");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const install = spawnSync(npm, ["install", "--no-audit", "--no-fund"], { cwd: e2e, stdio: "inherit", shell: process.platform === "win32" });
if (install.status !== 0) process.exit(install.status ?? 1);
const r = spawnSync(process.execPath, ["run.mjs", "--only=90-screenshots", ...process.argv.slice(2)], {
  cwd: e2e,
  stdio: "inherit",
  env: { ...process.env, E2E_SCREENSHOTS: "1" },
});
process.exit(r.status ?? 1);
