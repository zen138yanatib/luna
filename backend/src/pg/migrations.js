// =====================================================================
// pg/migrations.js — โครงตาราง PostgreSQL (รันอัตโนมัติตอนเริ่มเซิร์ฟเวอร์ ตามลำดับ)
// ---------------------------------------------------------------------
// กฎ: migration ที่ปล่อยไปแล้ว "ห้ามแก้" — อยากเปลี่ยนให้เพิ่มอันใหม่ต่อท้าย
// คำสั่งแต่ละคำสั่งคั่นด้วย ;<ขึ้นบรรทัดใหม่>
//
// หลักเรื่องเงินที่ฐานข้อมูลบังคับเอง (ไม่พึ่งโค้ดอย่างเดียว):
//   • ยอดกระเป๋า / ยอดร้าน / สต็อก ติดลบไม่ได้ (CHECK)
//   • ราคา / ยอดถอน ต้องเป็นบวก
//   • 1 ผู้ซื้อ + 1 idempotency key = ออเดอร์เดียว (UNIQUE)
//   • 1 รายการในออเดอร์มีรีวิวได้ 1 อัน (018_reviews) / 1 ออเดอร์มีข้อพิพาท 1 อัน (UNIQUE)
// =====================================================================

export const MIGRATIONS = [
  {
    id: "001_core", // Lab 11 — ย้ายจาก db.json
    sql: `
create table users (
  email text primary key,
  name text not null,
  pass_hash text,
  provider text not null default 'email',
  role text not null default 'user' check (role in ('user','admin')),
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create table refresh_tokens (
  token text primary key,
  email text not null references users(email) on delete cascade,
  expires bigint not null
);
create table auth_tokens (
  token text primary key,
  kind text not null check (kind in ('verify','reset')),
  email text not null references users(email) on delete cascade,
  expires bigint not null
);
create table events (
  id bigserial primary key,
  email text,
  name text,
  type text not null,
  model text,
  feature text,
  ts bigint not null
);
create index events_email_ts on events (email, ts);
create table wallets (
  email text primary key references users(email) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);
create table ledger (
  id text primary key,
  ts bigint not null,
  type text not null,
  status text not null default 'done',
  email text,
  shop_id text,
  account text,
  tokens integer not null default 0,
  order_id text,
  payout_id text,
  data jsonb not null default '{}'
);
create index ledger_email on ledger (email);
create index ledger_shop on ledger (shop_id);
create index ledger_order on ledger (order_id);
create index ledger_ts on ledger (ts);
create table shops (
  id text primary key,
  owner_email text not null unique references users(email),
  name text not null,
  slug text not null unique,
  description text not null default '',
  category text not null,
  status text not null check (status in ('pending','approved','rejected','suspended')),
  status_reason text not null default '',
  balance integer not null default 0 check (balance >= 0),
  payout_info jsonb,
  rating_avg numeric(4,2) not null default 0,
  rating_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz
);
create unique index shops_name_ci on shops (lower(name));
create table products (
  id text primary key,
  shop_id text not null references shops(id),
  type text not null check (type in ('product','service')),
  title text not null,
  description text not null default '',
  category text not null,
  price integer not null check (price > 0),
  stock integer check (stock is null or stock >= 0),
  images jsonb not null default '[]',
  status text not null check (status in ('draft','active','hidden','removed')),
  sold_count integer not null default 0,
  rating_avg numeric(4,2) not null default 0,
  rating_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_shop on products (shop_id);
create index products_status on products (status);
create table cart_items (
  email text not null references users(email) on delete cascade,
  product_id text not null references products(id) on delete cascade,
  qty integer not null check (qty between 1 and 99),
  added_at timestamptz not null default now(),
  primary key (email, product_id)
);
create table orders (
  id text primary key,
  buyer_email text not null references users(email),
  shop_id text not null references shops(id),
  status text not null,
  subtotal integer not null check (subtotal >= 0),
  commission_rate numeric(6,4) not null,
  fee integer not null check (fee >= 0),
  seller_net integer not null,
  escrow_status text not null check (escrow_status in ('held','frozen','released','refunded')),
  escrow_amount integer not null check (escrow_amount >= 0),
  needs_shipping boolean not null,
  shipping jsonb,
  tracking_no text,
  note text not null default '',
  idempotency_key text,
  history jsonb not null default '[]',
  auto_cancel_at timestamptz,
  auto_complete_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (buyer_email, idempotency_key)
);
create index orders_buyer on orders (buyer_email);
create index orders_shop on orders (shop_id);
create index orders_status on orders (status);
create table order_items (
  id text primary key,
  order_id text not null references orders(id) on delete cascade,
  product_id text not null,
  type text not null,
  title text not null,
  unit_price integer not null,
  qty integer not null check (qty > 0),
  line_total integer not null
);
create index order_items_order on order_items (order_id);
create index order_items_product on order_items (product_id);
create table reviews (
  id text primary key,
  order_id text not null unique references orders(id),
  shop_id text not null,
  buyer_email text not null,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '',
  product_ids jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index reviews_shop on reviews (shop_id);
create table disputes (
  id text primary key,
  order_id text not null unique references orders(id),
  shop_id text not null,
  opened_by text not null,
  reason text not null,
  detail text not null,
  status text not null,
  resolution text not null default '',
  resolved_by text,
  seller_response text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
create table payouts (
  id text primary key,
  shop_id text not null references shops(id),
  amount integer not null check (amount > 0),
  status text not null,
  requested_by text not null,
  payout_info jsonb,
  note text not null default '',
  processed_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  processed_at timestamptz
);
create index payouts_shop on payouts (shop_id);
create table reports (
  id text primary key,
  product_id text not null,
  shop_id text not null,
  reporter_email text not null,
  reason text not null,
  detail text not null default '',
  status text not null,
  resolved_by text,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reports_product on reports (product_id);
create table audit (
  id text primary key,
  actor text not null,
  action text not null,
  target text,
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);
create index audit_at on audit (at)`,
  },
  {
    id: "002_variants", // Lab 14 — ตัวเลือกสินค้า แต่ละแบบมีราคา/สต็อกของตัวเอง
    sql: `
create table product_variants (
  id text primary key,
  product_id text not null references products(id) on delete cascade,
  name text not null,
  price integer not null check (price > 0),
  stock integer check (stock is null or stock >= 0),
  sort integer not null default 0,
  status text not null default 'active' check (status in ('active','hidden')),
  created_at timestamptz not null default now()
);
create unique index product_variants_name on product_variants (product_id, lower(name));
create index product_variants_product on product_variants (product_id);
alter table products add column has_variants boolean not null default false;
alter table cart_items drop constraint cart_items_pkey;
alter table cart_items add column variant_id text references product_variants(id) on delete cascade;
alter table cart_items add column line_key text generated always as (product_id || ':' || coalesce(variant_id, '')) stored;
alter table cart_items add primary key (email, line_key);
alter table order_items add column variant_id text;
alter table order_items add column variant_name text`,
  },
  {
    id: "003_shipping", // Lab 15 — สมุดที่อยู่ / น้ำหนักสินค้า / ค่าส่ง / ขนส่ง
    sql: `
create table addresses (
  id text primary key,
  email text not null references users(email) on delete cascade,
  label text not null default '',
  name text not null,
  phone text not null,
  address text not null,
  province text not null default '',
  postcode text not null default '',
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index addresses_email on addresses (email);
create unique index addresses_one_default on addresses (email) where is_default;
alter table products add column weight_g integer check (weight_g is null or weight_g between 1 and 50000);
alter table product_variants add column weight_g integer check (weight_g is null or weight_g between 1 and 50000);
alter table order_items add column weight_g integer;
alter table orders add column shipping_method text;
alter table orders add column shipping_fee integer not null default 0 check (shipping_fee >= 0);
alter table orders add column carrier text`,
  },
  {
    id: "004_returns", // Lab 16 — ขอคืนสินค้า/คืนเงินบางส่วน (แยกจากข้อพิพาท)
    sql: `
create table returns (
  id text primary key,
  order_id text not null references orders(id),
  buyer_email text not null,
  shop_id text not null,
  type text not null check (type in ('refund_only','return_refund')),
  status text not null check (status in ('requested','approved','rejected','shipped_back','refunded','cancelled')),
  reason text not null,
  detail text not null default '',
  items jsonb not null,
  amount integer not null check (amount > 0),
  shipping_refund integer not null default 0 check (shipping_refund >= 0),
  seller_note text not null default '',
  return_carrier text,
  return_tracking_no text,
  history jsonb not null default '[]',
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index returns_order on returns (order_id);
create index returns_shop on returns (shop_id);
create unique index returns_one_active on returns (order_id) where status in ('requested','approved','shipped_back');
alter table orders add column refunded_amount integer not null default 0 check (refunded_amount >= 0)`,
  },
  {
    id: "005_payments", // Lab 12 — เติมเงินผ่าน payment gateway (พร้อมเพย์ / บัตร)
    sql: `
create table payments (
  id text primary key,
  email text not null references users(email),
  provider text not null check (provider in ('mock','omise')),
  method text not null check (method in ('promptpay','card')),
  package_id text not null,
  amount_satang integer not null check (amount_satang > 0),
  tokens integer not null check (tokens > 0),
  status text not null check (status in ('pending','paid','failed','expired')),
  provider_ref text unique,
  qr_url text,
  authorize_uri text,
  failure text,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz
);
create index payments_email on payments (email, created_at);
create index payments_pending on payments (status) where status = 'pending'`,
  },
  {
    id: "006_email_pdpa", // Lab 13 — ภาษาอีเมล / ความยินยอม (PDPA) / ลบบัญชี
    sql: `
alter table users add column lang text not null default 'th' check (lang in ('th','en'));
alter table users add column marketing_opt_in boolean not null default false;
alter table users add column deleted_at timestamptz;
create table consents (
  id bigserial primary key,
  email text not null,
  kind text not null check (kind in ('terms','privacy','marketing')),
  version text not null,
  granted boolean not null,
  ip text,
  at timestamptz not null default now()
);
create index consents_email on consents (email, at)`,
  },
  {
    id: "007_auth_hardening", // ความปลอดภัย: refresh token ใน cookie (เก็บแบบ hash) + ตัวนับ rate limit/ล็อกบัญชีในฐานข้อมูล
    sql: `
delete from refresh_tokens;
alter table refresh_tokens add column persistent boolean not null default true;
create table rate_limits (
  key text primary key,
  count integer not null,
  reset_at bigint not null
);
create index rate_limits_reset on rate_limits (reset_at);
create table login_fails (
  email text primary key,
  count integer not null default 0,
  locks integer not null default 0,
  lock_until bigint not null default 0,
  last_at bigint not null default 0
)`,
  },
  {
    id: "008_admin_controls", // ระบบแอดมิน: ระงับบัญชี / เพิกถอน session ทันที / ประวัติเข้าสู่ระบบ / ค่าตั้งระบบที่แก้ได้ขณะรัน
    sql: `
alter table users add column status text not null default 'active' check (status in ('active','suspended'));
alter table users add column status_reason text not null default '';
alter table users add column session_epoch integer not null default 0;
alter table users add column last_login_at timestamptz;
alter table users add column last_login_ip text;
alter table users add column last_seen_at timestamptz;
create index users_created on users (created_at);
create index users_status on users (status) where status <> 'active';
create table settings (
  key text primary key,
  value jsonb not null,
  updated_by text,
  updated_at timestamptz not null default now()
);
create table login_history (
  id bigserial primary key,
  email text not null,
  ok boolean not null,
  reason text,
  ip text,
  ua text,
  at timestamptz not null default now()
);
create index login_history_email on login_history (email, at);
create index login_history_at on login_history (at);
create index audit_actor on audit (actor, at);
create index audit_target on audit (target, at);
create index audit_action on audit (action, at);
create index events_ts on events (ts);
alter table refresh_tokens add column family text;
alter table refresh_tokens add column rotated_at bigint;
alter table refresh_tokens add column created_at bigint;
alter table refresh_tokens add column ip text;
alter table refresh_tokens add column ua text;
update refresh_tokens set family = token, created_at = 0 where family is null;
create index refresh_tokens_email on refresh_tokens (email);
create index refresh_tokens_family on refresh_tokens (family);
delete from auth_tokens;
create index auth_tokens_email on auth_tokens (email, kind);
create table uploads (
  name text primary key,
  shop_id text not null,
  bytes integer not null default 0,
  created_at timestamptz not null default now()
);
create index uploads_shop on uploads (shop_id, created_at)`,
  },
  {
    id: "009_i18n", // รองรับภาษาจีน (zh) / ญี่ปุ่น (ja) — ภาษาอีเมลของผู้ใช้
    sql: `
alter table users drop constraint if exists users_lang_check;
alter table users add constraint users_lang_check check (lang in ('th','en','zh','ja'))`,
  },
  {
    id: "010_mfa", // ยืนยันตัวตนสองชั้น (TOTP) — secret เข้ารหัส / กันใช้รหัสซ้ำ / รหัสกู้คืน / ขั้นที่สองของการล็อกอิน
    sql: `
create table user_mfa (
  email text primary key references users(email) on delete cascade,
  secret_enc text not null,
  enabled boolean not null default false,
  last_step bigint not null default 0,
  created_at timestamptz not null default now(),
  enabled_at timestamptz
);
create table mfa_recovery_codes (
  id bigserial primary key,
  email text not null references users(email) on delete cascade,
  code_hash text not null,
  used_at timestamptz
);
create index mfa_recovery_email on mfa_recovery_codes (email);
create table mfa_challenges (
  token text primary key,
  email text not null references users(email) on delete cascade,
  persistent boolean not null default true,
  attempts integer not null default 0,
  expires bigint not null,
  created_at bigint not null
);
create index mfa_challenges_email on mfa_challenges (email)`,
  },
  {
    id: "011_analytics", // สถิติการใช้งานแบบรวมยอดรายวันเท่านั้น — ไม่มีอีเมล / IP / ลายนิ้วมือเครื่อง (ดู src/analytics.js)
    sql: `
create table analytics_daily (
  day text not null check (day ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  event text not null,
  lang text not null,
  device text not null check (device in ('phone','tablet','desktop','other')),
  count integer not null default 0 check (count >= 0),
  primary key (day, event, lang, device)
);
create index analytics_daily_event on analytics_daily (event, day)`,
  },
  {
    id: "012_ops", // งานดูแลระบบ: error จากหน้าเว็บ + backend 5xx (รวมแถวด้วย fingerprint) · ตัวจับเวลากันอีเมลแจ้งเตือนท่วม
    sql: `
create table ops_errors (
  fingerprint text primary key,
  source text not null check (source in ('client','server')),
  message text not null,
  stack text,
  route text,
  lang text,
  version text,
  kind text,
  status integer,
  request_id text,
  count integer not null default 1,
  first_at bigint not null,
  last_at bigint not null
);
create index ops_errors_last on ops_errors (last_at);
create table ops_alerts (
  kind text primary key,
  last_sent bigint not null,
  suppressed integer not null default 0
)`,
  },
  {
    id: "013_oauth", // เข้าสู่ระบบด้วย Google / Facebook / LINE (ดู src/routes/oauth.js)
    sql: `
create table oauth_identities (
  provider text not null check (provider in ('google','facebook','line')),
  provider_user_id text not null,
  email text not null references users(email) on delete cascade,
  provider_email text,
  display_name text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  primary key (provider, provider_user_id),
  unique (email, provider)
);
create index oauth_identities_email on oauth_identities (email);
create table oauth_flows (
  state_hash text primary key,
  provider text not null,
  intent text not null check (intent in ('login','link','reauth')),
  code_verifier text not null,
  nonce text not null,
  binding_hash text not null,
  email text references users(email) on delete cascade,
  remember boolean not null default true,
  lang text,
  expires bigint not null,
  created_at bigint not null
);
create index oauth_flows_expires on oauth_flows (expires);
create table oauth_tickets (
  token_hash text primary key,
  kind text not null check (kind in ('start','signup','reauth')),
  email text references users(email) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  expires bigint not null
);
create index oauth_tickets_expires on oauth_tickets (expires)`,
  },
  {
    id: "014_push", // Web Push: การสมัครรับแจ้งเตือนต่ออุปกรณ์ + ค่าที่เลือก · บันทึกที่ส่งแล้ว (กันส่งซ้ำข้ามรีสตาร์ต/หลายเครื่อง) — src/push/
    sql: `
create table push_subscriptions (
  id bigserial primary key,
  endpoint text not null unique check (endpoint like 'https://%' and length(endpoint) <= 1500),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  email text not null references users(email) on delete cascade,
  lang text not null default 'th' check (lang in ('th','en','zh','ja')),
  tz text not null default 'Asia/Bangkok' check (length(tz) <= 64),
  daily boolean not null default true,
  daily_time text not null default '08:00' check (daily_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  holy boolean not null default true,
  holy_eve boolean not null default false,
  orders boolean not null default true,
  failures integer not null default 0,
  created_at bigint not null,
  last_success_at bigint
);
create index push_subscriptions_email on push_subscriptions (email);
create table push_sent (
  sub_id bigint not null references push_subscriptions(id) on delete cascade,
  kind text not null,
  day text not null,
  sent_at bigint not null,
  primary key (sub_id, kind, day)
);
create index push_sent_at on push_sent (sent_at)`,
  },
  {
    id: "015_history", // ประวัติการดูดวง + บันทึกส่วนตัว (src/history.js) — เก็บแค่ข้อมูลสั้น ๆ (รหัสไพ่ / วันเกิด / เบอร์) ไม่เก็บคำทำนายที่คำนวณใหม่ได้
    sql: `
create table reading_history (
  id text primary key,
  email text not null references users(email) on delete cascade,
  type text not null check (type in ('tarot','poker','birthday','phone','daily')),
  data jsonb not null default '{}',
  ai_text text check (ai_text is null or char_length(ai_text) <= 8000),
  note text not null default '' check (char_length(note) <= 2000),
  starred boolean not null default false,
  lang text not null default 'th' check (lang in ('th','en','zh','ja')),
  dedupe_key text,
  created_at bigint not null,
  updated_at bigint not null
);
create index reading_history_email_ts on reading_history (email, created_at desc, id desc);
create index reading_history_email_type on reading_history (email, type, created_at desc);
create unique index reading_history_dedupe on reading_history (email, dedupe_key) where dedupe_key is not null`,
  },
  {
    id: "016_membership", // สมาชิกรายเดือน Selene Plus — ซื้อผ่าน payments (kind) · ต่อเวลาแบบสะสม · โทเคนรายเดือน · อีเมลเตือนหมดอายุ
    sql: `
alter table payments add column kind text not null default 'topup' check (kind in ('topup','membership'));
create table memberships (
  email text primary key references users(email) on delete cascade,
  plan_id text not null,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  grants_left integer not null default 0 check (grants_left >= 0),
  next_grant_at timestamptz,
  reminder_stage integer not null default 0,
  perk_day text,
  updated_at timestamptz not null default now()
);
create index memberships_expires on memberships (expires_at);
create index memberships_grant on memberships (next_grant_at) where grants_left > 0;
create table membership_events (
  id text primary key,
  email text not null,
  kind text not null check (kind in ('purchase','admin_grant','admin_revoke','grant_tokens','reminder','expired')),
  plan_id text,
  payment_id text unique,
  days integer,
  tokens integer,
  amount_satang integer,
  actor text,
  reason text,
  expires_before timestamptz,
  expires_after timestamptz,
  at timestamptz not null default now()
);
create index membership_events_email on membership_events (email, at);
create index membership_events_kind on membership_events (kind, at)`,
  },
  {
    id: "017_referral", // ชวนเพื่อน — รหัสต่อผู้ใช้ · เพื่อน 1 คนผูกได้ครั้งเดียว (unique) · เก็บแค่ค่า hash ของเครือข่าย ไม่เก็บ IP ดิบเพิ่ม
    sql: `
create table referral_codes (
  email text primary key references users(email) on delete cascade,
  code text not null unique,
  created_at timestamptz not null default now()
);
create table referrals (
  id text primary key,
  referrer_email text not null references users(email) on delete cascade,
  referee_email text not null unique references users(email) on delete cascade,
  code text not null,
  status text not null check (status in ('pending','rewarded','blocked','revoked')),
  reason text,
  signup_net text,
  referrer_tokens integer not null default 0 check (referrer_tokens >= 0),
  referee_tokens integer not null default 0 check (referee_tokens >= 0),
  created_at timestamptz not null default now(),
  rewarded_at timestamptz,
  revoked_at timestamptz,
  revoked_by text
);
create index referrals_referrer on referrals (referrer_email, created_at);
create index referrals_status on referrals (status, created_at)`,
  },
  {
    // รีวิวสินค้าจากผู้ซื้อจริง: 1 รายการในออเดอร์ (order item) = รีวิวได้ 1 อัน (เดิม 1 ออเดอร์ = 1 รีวิว)
    // รูปประกอบ · แก้ไข · ผู้ขายตอบกลับ · รายงาน → แอดมินซ่อน/คืน · คะแนนเฉลี่ยนับเฉพาะรีวิวที่แสดงอยู่ (ดู market/reviews.js)
    id: "018_reviews",
    sql: `
alter table reviews drop constraint if exists reviews_order_id_key;
alter table reviews add column order_item_id text;
alter table reviews add column product_id text;
alter table reviews add column photos jsonb not null default '[]';
alter table reviews add column status text not null default 'visible';
alter table reviews add constraint reviews_status_check check (status in ('visible','hidden','deleted'));
alter table reviews add column hidden_reason text not null default '';
alter table reviews add column hidden_by text;
alter table reviews add column hidden_at timestamptz;
alter table reviews add column updated_at timestamptz not null default now();
alter table reviews add column edited_at timestamptz;
alter table reviews add column seller_reply text;
alter table reviews add column seller_reply_at timestamptz;
alter table reviews add column report_count integer not null default 0 check (report_count >= 0);
update reviews r set order_item_id = x.id, product_id = x.product_id
  from (select distinct on (order_id) order_id, id, product_id from order_items order by order_id, id) x
 where x.order_id = r.order_id and r.order_item_id is null;
insert into reviews (id, order_id, shop_id, buyer_email, rating, comment, product_ids, created_at, updated_at, order_item_id, product_id)
  select r.id || '_' || oi.id, r.order_id, r.shop_id, r.buyer_email, r.rating, r.comment, jsonb_build_array(oi.product_id), r.created_at, r.created_at, oi.id, oi.product_id
    from reviews r join order_items oi on oi.order_id = r.order_id
   where r.order_item_id is not null and oi.id <> r.order_item_id;
create unique index reviews_order_item on reviews (order_item_id);
create index reviews_order on reviews (order_id);
create index reviews_product_visible on reviews (product_id, created_at desc) where status = 'visible';
create index reviews_shop_visible on reviews (shop_id, created_at desc) where status = 'visible';
create index reviews_buyer on reviews (buyer_email, created_at desc);
create table review_reports (
  id text primary key,
  review_id text not null references reviews(id) on delete cascade,
  reporter_email text not null,
  reason text not null,
  detail text not null default '',
  status text not null default 'open' check (status in ('open','dismissed','actioned')),
  resolved_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (review_id, reporter_email)
);
create index review_reports_open on review_reports (review_id) where status = 'open';
create table review_uploads (
  name text primary key,
  email text not null,
  bytes integer not null default 0,
  created_at timestamptz not null default now()
);
create index review_uploads_email on review_uploads (email, created_at);
update products p set
  rating_avg = coalesce((select round(avg(r.rating)::numeric, 2) from reviews r where r.product_id = p.id and r.status = 'visible'), 0),
  rating_count = (select count(*) from reviews r where r.product_id = p.id and r.status = 'visible');
update shops s set
  rating_avg = coalesce((select round(avg(r.rating)::numeric, 2) from reviews r where r.shop_id = s.id and r.status = 'visible'), 0),
  rating_count = (select count(*) from reviews r where r.shop_id = s.id and r.status = 'visible')`,
  },
  {
    id: "020_chat_memory", // แชทกับ AI ที่จำข้ามวัน: บทสนทนา/ข้อความ (เข้ารหัส) · ความจำระยะยาว · ค่าตั้งเปิด/ปิดความจำ — ดู src/chatMemory.js
    sql: `
create table chat_conversations (
  id text primary key,
  email text not null references users(email) on delete cascade,
  title_enc text not null,
  summary_enc text,
  message_count integer not null default 0 check (message_count >= 0),
  extracted_count integer not null default 0 check (extracted_count >= 0),
  created_at bigint not null,
  updated_at bigint not null
);
create index chat_conversations_email on chat_conversations (email, updated_at);
create table chat_messages (
  id bigserial primary key,
  conversation_id text not null references chat_conversations(id) on delete cascade,
  email text not null references users(email) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content_enc text not null,
  ts bigint not null
);
create index chat_messages_conversation on chat_messages (conversation_id, id);
create index chat_messages_email on chat_messages (email);
create table chat_memory (
  id text primary key,
  email text not null references users(email) on delete cascade,
  category text not null,
  text_enc text not null,
  source_conversation text,
  created_at bigint not null,
  updated_at bigint not null
);
create index chat_memory_email on chat_memory (email, updated_at);
create table chat_settings (
  email text primary key references users(email) on delete cascade,
  memory_enabled boolean not null default true,
  updated_at bigint not null
)`,
  },
];
