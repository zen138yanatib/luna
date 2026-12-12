/* =====================================================================
   e2e/run.mjs — เปิด backend (ฐานข้อมูลในหน่วยความจำ) + frontend (production build)
   แล้วรันเทสต์ในโฟลเดอร์ specs/ ด้วยเบราว์เซอร์จริง (Edge/Chrome ในเครื่อง)
   ---------------------------------------------------------------------
     cd e2e && npm install && npm test          # build ใหม่แล้วทดสอบ
     npm run test:nobuild                         # ใช้ .next ที่ build ไว้แล้ว
     node run.mjs --only=a11y                     # รันเฉพาะไฟล์ที่ชื่อมีคำนี้
   ตัวแปร: E2E_API_PORT (8790) · E2E_APP_PORT (3290) · E2E_BROWSER (msedge|chrome|chromium)
   เข้าสู่ระบบด้วย LINE/Google ชี้ไปผู้ให้บริการจำลองในเครื่อง (backend/test/fake-oauth.js) · Facebook ปิดไว้
   (เทสต์ว่าปุ่มของผู้ให้บริการที่ไม่ได้ตั้งค่าต้องไม่แสดง)
   ===================================================================== */

import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startFakeProvider, fakeOAuthEnv } from "../backend/test/fake-oauth.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const API_PORT = Number(process.env.E2E_API_PORT || 8790);
const APP_PORT = Number(process.env.E2E_APP_PORT || 3290);
const API = `http://127.0.0.1:${API_PORT}`;
const APP = `http://localhost:${APP_PORT}`;
const args = process.argv.slice(2);
const noBuild = args.includes("--no-build");
const only = args.find((a) => a.startsWith("--only="))?.slice(7);
const isWin = process.platform === "win32";
const npx = isWin ? "npx.cmd" : "npx";

const children = [];
function start(name, cmd, argv, opts) {
  const p = spawn(cmd, argv, { ...opts, shell: isWin, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  p.stdout.on("data", (d) => (log += d));
  p.stderr.on("data", (d) => (log += d));
  p.log = () => log;
  p.name = name;
  children.push(p);
  return p;
}
function stopAll() {
  for (const p of children) {
    if (p.exitCode !== null) continue;
    // Windows: ต้องฆ่าทั้งต้นไม้โปรเซส (cmd → npx → node) ไม่งั้นพอร์ตค้าง
    // ต้องเป็นแบบ sync — ตอน process "exit" งาน async จะไม่ได้รันเลย (เซิร์ฟเวอร์เลยค้างอยู่หลังเทสต์จบ)
    if (isWin) spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], { stdio: "ignore" });
    else p.kill("SIGTERM");
  }
}
process.on("exit", stopAll);
process.on("SIGINT", () => process.exit(130));

async function waitFor(url, ms, proc) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (proc && proc.exitCode !== null) throw new Error(`${proc.name} exited early:\n${proc.log().slice(-2000)}`);
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`timeout waiting for ${url}\n${proc?.log().slice(-2000) || ""}`);
}

// พอร์ตต้องว่าง — ถ้ามีเซิร์ฟเวอร์ค้างจากรอบก่อน เทสต์จะไปคุยกับตัวเก่า (และ build ใหม่ทับไฟล์ที่ตัวเก่าใช้อยู่)
const portFree = (port) =>
  new Promise((ok) => {
    const s = createServer().once("error", () => ok(false)).once("listening", () => s.close(() => ok(true)));
    s.listen(port);
  });
for (const port of [API_PORT, APP_PORT]) {
  if (!(await portFree(port))) {
    console.error(`พอร์ต ${port} ถูกใช้อยู่ — ปิดโปรแกรมที่ใช้พอร์ตนี้ก่อน หรือตั้ง E2E_API_PORT / E2E_APP_PORT`);
    process.exit(2);
  }
}

const frontEnv = { ...process.env, NEXT_PUBLIC_API_BASE: API, NEXT_TELEMETRY_DISABLED: "1" };

if (!noBuild) {
  console.log("▸ next build …");
  const b = start("build", npx, ["next", "build"], { cwd: ROOT, env: frontEnv });
  const code = await new Promise((r) => b.on("exit", r));
  if (code !== 0) {
    console.error(b.log().slice(-4000));
    process.exit(1);
  }
}

console.log(`▸ backend :${API_PORT} · frontend :${APP_PORT}`);
// ผู้ให้บริการ OAuth จำลอง — หน้าเว็บที่เปิดด้วย 127.0.0.1 อยู่ "เว็บเดียวกัน" กับ API (cookie SameSite=Lax ไปถึง)
const fakeOAuth = await startFakeProvider();
const APP_SAME_SITE = `http://127.0.0.1:${APP_PORT}`;
const backend = start("backend", "node", ["server.js"], {
  cwd: join(ROOT, "backend"),
  env: {
    ...process.env,
    NODE_ENV: "development",
    DATA_DIR: "memory",
    PORT: String(API_PORT),
    CORS_ORIGIN: `${APP},${APP_SAME_SITE}`,
    ...fakeOAuthEnv(fakeOAuth.base, ["google", "line"]),
    API_PUBLIC_URL: API,
    FRONTEND_URL: APP_SAME_SITE,
    SEED_ADMIN: "on",
    MARKET_RATE_LIMIT: "off",
    SMTP_URL: "",
    MAIL_TRANSPORT: "json",
    // ผู้ให้บริการจ่ายเงินจำลอง (มีปุ่ม "จำลองการจ่าย") — ใช้ใน 14-plus · ระบบคิดเงินยังปิดเป็นค่าเริ่มต้น
    PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER ?? "mock",
    JWT_SECRET: "e2e-" + "x".repeat(40),
  },
});
const front = start("frontend", npx, ["next", "start", "-p", String(APP_PORT)], { cwd: ROOT, env: frontEnv });
await waitFor(`${API}/api/health`, 60_000, backend);
await waitFor(APP, 120_000, front);

const specs = readdirSync(join(HERE, "specs"))
  .filter((f) => f.endsWith(".spec.mjs") && (!only || f.includes(only)))
  .map((f) => join("specs", f));
console.log("▸ specs:", specs.join(", "));

const t = spawn(process.execPath, ["--test", "--test-concurrency=1", "--test-reporter=spec", ...specs], {
  cwd: HERE,
  stdio: "inherit",
  env: { ...process.env, E2E_API: API, E2E_APP: APP, E2E_APP_SAME_SITE: APP_SAME_SITE, E2E_OAUTH: fakeOAuth.base },
});
const code = await new Promise((r) => t.on("exit", r));
if (code !== 0) {
  console.error("\n── backend log (ท้าย) ──\n" + backend.log().slice(-3000));
}
stopAll();
await fakeOAuth.close();
process.exit(code ?? 1);
