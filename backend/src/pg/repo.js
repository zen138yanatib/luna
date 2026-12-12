// =====================================================================
// pg/repo.js — แปลงแถวในตาราง ↔ object ที่โค้ดใช้ (Lab 11)
// ---------------------------------------------------------------------
// โค้ดส่วนอื่นใช้ object แบบ camelCase เหมือนตอนเป็น db.json (API ตอบรูปแบบเดิม)
// ไฟล์นี้รู้ว่าแต่ละฟิลด์อยู่คอลัมน์ไหน และแปลงชนิดให้:
//   timestamptz → ISO string · numeric → number · jsonb → stringify ตอนเขียน
//
// ทุกฟังก์ชันรับ c = ตัวรันคำสั่ง (โมดูล db หรือ t ภายใน tx) เป็นตัวแรก
// เพื่อให้ใช้ได้ทั้งนอกและใน transaction
// =====================================================================

const snake = (s) => s.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase());
const camel = (s) => s.replace(/_([a-z])/g, (_, ch) => ch.toUpperCase());

// ข้อมูลเฉพาะตาราง: คอลัมน์ jsonb / numeric (ที่เหลือแปลงชื่ออัตโนมัติ)
const SPEC = {
  users: { pk: "email", json: [], num: [] },
  wallets: { pk: "email", json: [], num: [] },
  shops: { pk: "id", json: ["payoutInfo"], num: ["ratingAvg"] },
  products: { pk: "id", json: ["images"], num: ["ratingAvg"] },
  order_items: { pk: "id", json: [], num: [] },
  product_variants: { pk: "id", json: [], num: [] },
  addresses: { pk: "id", json: [], num: [] },
  returns: { pk: "id", json: ["items", "history"], num: [] },
  payments: { pk: "id", json: [], num: [] },
  reviews: { pk: "id", json: ["productIds", "photos"], num: [] },
  review_reports: { pk: "id", json: [], num: [] },
  disputes: { pk: "id", json: [], num: [] },
  payouts: { pk: "id", json: ["payoutInfo"], num: [] },
  reports: { pk: "id", json: [], num: [] },
  audit: { pk: "id", json: ["detail"], num: [] },
};

export function fromRow(table, row) {
  if (!row) return null;
  const spec = SPEC[table] || { json: [], num: [] };
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    const key = camel(k);
    if (v instanceof Date) out[key] = v.toISOString();
    else if (spec.num.includes(key) && v !== null) out[key] = Number(v);
    else out[key] = v;
  }
  return out;
}

function toParams(table, obj) {
  const spec = SPEC[table] || { json: [] };
  const cols = [];
  const vals = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    cols.push(snake(k));
    vals.push(spec.json.includes(k) && v !== null ? JSON.stringify(v) : v);
  }
  return { cols, vals };
}

export async function insert(c, table, obj) {
  const { cols, vals } = toParams(table, obj);
  const ph = vals.map((_, i) => `$${i + 1}`).join(",");
  return fromRow(table, await c.one(`insert into ${table} (${cols.join(",")}) values (${ph}) returning *`, vals));
}

// แก้เฉพาะฟิลด์ที่ส่งมา — ถ้าตารางมี updated_at จะประทับเวลาให้เอง
export async function update(c, table, id, patch, { touch = true } = {}) {
  const spec = SPEC[table];
  const { cols, vals } = toParams(table, patch);
  const sets = cols.map((col, i) => `${col} = $${i + 1}`);
  if (touch && ["shops", "products", "disputes", "payouts", "reports"].includes(table)) sets.push("updated_at = now()");
  if (!sets.length) return get(c, table, id);
  vals.push(id);
  return fromRow(table, await c.one(`update ${table} set ${sets.join(",")} where ${spec.pk} = $${vals.length} returning *`, vals));
}

// lock=true → SELECT … FOR UPDATE (ใช้ใน transaction เพื่อกันคำขออื่นแก้แถวเดียวกันพร้อมกัน)
export async function get(c, table, id, { lock = false } = {}) {
  const spec = SPEC[table];
  return fromRow(table, await c.one(`select * from ${table} where ${spec.pk} = $1${lock ? " for update" : ""}`, [id]));
}

export async function all(c, table, where = "", params = [], tail = "") {
  return (await c.q(`select * from ${table} ${where ? "where " + where : ""} ${tail}`, params)).map((r) => fromRow(table, r));
}

export async function remove(c, table, id) {
  const spec = SPEC[table];
  return (await c.q(`delete from ${table} where ${spec.pk} = $1 returning ${spec.pk}`, [id])).length > 0;
}

// ---------------------------------------------------------------------
// orders: escrow เป็น object ซ้อน {status, amount} ในโค้ด แต่เป็น 2 คอลัมน์ในตาราง
// ---------------------------------------------------------------------
export function orderFromRow(r) {
  if (!r) return null;
  const o = fromRow("orders", r);
  o.commissionRate = Number(o.commissionRate);
  o.escrow = { status: o.escrowStatus, amount: o.escrowAmount };
  delete o.escrowStatus;
  delete o.escrowAmount;
  return o;
}

function orderToRow(o) {
  const { escrow, ...rest } = o;
  const row = { ...rest };
  if (escrow) {
    row.escrowStatus = escrow.status;
    row.escrowAmount = escrow.amount;
  }
  return row;
}

const ORDER_JSON = ["shipping", "history"];
function orderParams(o) {
  const row = orderToRow(o);
  const cols = [];
  const vals = [];
  for (const [k, v] of Object.entries(row)) {
    if (v === undefined) continue;
    cols.push(snake(k));
    vals.push(ORDER_JSON.includes(k) && v !== null ? JSON.stringify(v) : v);
  }
  return { cols, vals };
}

export async function insertOrder(c, o) {
  const { cols, vals } = orderParams(o);
  return orderFromRow(await c.one(`insert into orders (${cols.join(",")}) values (${vals.map((_, i) => `$${i + 1}`).join(",")}) returning *`, vals));
}

export async function updateOrder(c, id, patch) {
  const { cols, vals } = orderParams(patch);
  const sets = cols.map((col, i) => `${col} = $${i + 1}`);
  sets.push("updated_at = now()");
  vals.push(id);
  return orderFromRow(await c.one(`update orders set ${sets.join(",")} where id = $${vals.length} returning *`, vals));
}

export async function getOrder(c, id, { lock = false } = {}) {
  return orderFromRow(await c.one(`select * from orders where id = $1${lock ? " for update" : ""}`, [id]));
}

export async function ordersWhere(c, where = "", params = [], tail = "order by created_at desc") {
  return (await c.q(`select * from orders ${where ? "where " + where : ""} ${tail}`, params)).map(orderFromRow);
}

// ---------------------------------------------------------------------
// ledger: ฟิลด์หลักเป็นคอลัมน์ ฟิลด์ที่เหลือ (action, amount, by, note …) อยู่ใน data
// ---------------------------------------------------------------------
const LEDGER_COLS = ["id", "ts", "type", "status", "email", "shopId", "account", "tokens", "orderId", "payoutId"];

export async function addLedger(c, entry) {
  const data = {};
  const row = {};
  for (const [k, v] of Object.entries(entry)) {
    if (v === undefined) continue;
    if (LEDGER_COLS.includes(k)) row[k] = v;
    else data[k] = v;
  }
  const cols = Object.keys(row).map(snake);
  const vals = Object.values(row);
  cols.push("data");
  vals.push(JSON.stringify(data));
  await c.q(`insert into ledger (${cols.join(",")}) values (${vals.map((_, i) => `$${i + 1}`).join(",")})`, vals);
  return entry;
}

export function ledgerFromRow(r) {
  const { data, shop_id, order_id, payout_id, ...rest } = r;
  const out = { ...rest, ...(data || {}) };
  if (shop_id !== null) out.shopId = shop_id;
  if (order_id !== null) out.orderId = order_id;
  if (payout_id !== null) out.payoutId = payout_id;
  for (const k of ["email", "account"]) if (out[k] === null) delete out[k];
  return out;
}

export async function ledgerWhere(c, where = "", params = [], tail = "order by ts asc, id asc") {
  return (await c.q(`select * from ledger ${where ? "where " + where : ""} ${tail}`, params)).map(ledgerFromRow);
}

export async function setLedgerStatus(c, where, params, status) {
  await c.q(`update ledger set status = $${params.length + 1} where ${where}`, [...params, status]);
}

// ---------------------------------------------------------------------
// กระเป๋า: เปลี่ยนยอดแบบ atomic ในคำสั่งเดียว (CHECK กันติดลบ)
// ---------------------------------------------------------------------
export async function ensureWallet(c, email) {
  await c.q(`insert into wallets (email) values ($1) on conflict (email) do nothing`, [email]);
  return fromRow("wallets", await c.one(`select * from wallets where email = $1`, [email]));
}

export async function lockWallet(c, email) {
  await ensureWallet(c, email);
  return fromRow("wallets", await c.one(`select * from wallets where email = $1 for update`, [email]));
}

export async function addToWallet(c, email, delta) {
  await ensureWallet(c, email);
  return fromRow("wallets", await c.one(`update wallets set balance = balance + $2, updated_at = now() where email = $1 returning *`, [email, delta]));
}

export async function addToShop(c, shopId, delta) {
  return fromRow("shops", await c.one(`update shops set balance = balance + $2, updated_at = now() where id = $1 returning *`, [shopId, delta]));
}

export async function audit(c, actor, action, target, detail = {}, id) {
  await c.q(`insert into audit (id, actor, action, target, detail) values ($1,$2,$3,$4,$5)`, [id, actor, action, target, JSON.stringify(detail)]);
}
