// ตัวช่วยเทสต์: เปิด PostgreSQL ในหน่วยความจำ (PGlite) + สร้างผู้ใช้/เติมเงินแบบเดียวกับระบบจริง
import { randomBytes } from "node:crypto";

export async function memoryDb() {
  process.env.DATA_DIR = "memory";
  delete process.env.DATABASE_URL;
  const db = await import("../src/pg/db.js");
  await db.initDb();
  return db;
}

export async function makeUser(db, email, role = "user") {
  const R = await import("../src/pg/repo.js");
  return R.insert(db, "users", { email, name: email.split("@")[0], role, verified: true, provider: "email" });
}

// เติมโทเคนแบบเดียวกับ /api/admin/wallet/grant (ยอด + แถว ledger ใน tx เดียว)
export async function grant(db, email, n) {
  const R = await import("../src/pg/repo.js");
  await db.tx(async (t) => {
    const w = await R.lockWallet(t, email);
    const delta = Math.max(-w.balance, n);
    await R.addToWallet(t, email, delta);
    await R.addLedger(t, { id: "grn_" + randomBytes(6).toString("hex"), email, type: "grant", status: "done", tokens: delta, requested: n, by: "test", ts: Date.now() });
  });
}

export async function balance(db, email) {
  return (await db.one(`select balance from wallets where email = $1`, [email]))?.balance ?? 0;
}

// รอ promise แล้วคืนรหัส error (หรือ "no_error")
export async function code(fn) {
  try {
    await fn();
  } catch (e) {
    return e.code || e.message;
  }
  return "no_error";
}
