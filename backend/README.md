# Selene Backend API

Backend สำหรับแอปดูดวง Selene — จัดการ **สมาชิก (JWT)**, **เรียก Claude ฝั่ง server** (ซ่อน API key), และ **เก็บสถิติรวมศูนย์**

## ติดตั้ง & รัน

```bash
cd backend
npm install
cp .env.example .env      # Windows: copy .env.example .env
#  → แก้ .env ใส่ ANTHROPIC_API_KEY และ JWT_SECRET
npm start
```

เซิร์ฟเวอร์จะรันที่ `http://localhost:8787`

## ทดสอบ

```bash
# เช็คว่ารันอยู่
curl http://localhost:8787/api/health

# สมัคร (ตอนพัฒนา: คนแรก = แอดมินอัตโนมัติ · production ไม่มีกฎนี้ — ใช้ ADMIN_EMAILS แทน)
curl -X POST http://localhost:8787/api/auth/register \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"yanatib\",\"email\":\"y@example.com\",\"password\":\"123456\"}"

# ตอบกลับจะมี token — ใช้ต่อ:
curl http://localhost:8787/api/auth/me -H "Authorization: Bearer <TOKEN>"
```

## ก่อนขึ้นระบบจริง (production) — ความปลอดภัย

ตั้ง `NODE_ENV=production` แล้วเซิร์ฟเวอร์จะตรวจค่าที่อันตรายให้เองตอนเปิด (`src/security.js`):

| ตรวจ | ถ้าไม่ผ่าน |
|---|---|
| `JWT_SECRET` ตั้งแล้ว ยาว ≥ 32 ตัว และไม่ใช่ค่าตัวอย่าง | **ไม่เปิดเซิร์ฟเวอร์** |
| `SEED_ADMIN=on` ต้องมี `SEED_ADMIN_PASSWORD` ยาว ≥ 12 และไม่ใช่รหัสตั้งต้น (production ปิด seed เป็นค่าเริ่มต้น) | **ไม่เปิดเซิร์ฟเวอร์** |
| `CORS_ORIGIN` (หรือ `FRONTEND_URL`) ระบุโดเมนหน้าเว็บ และไม่ใช่ `*` | **ไม่เปิดเซิร์ฟเวอร์** |
| `PAYMENT_PROVIDER=mock` (เติมเงินปลอมได้ฟรี) หรือ `MARKET_RATE_LIMIT=off` | **ไม่เปิดเซิร์ฟเวอร์** |
| `MFA_ENC_KEY` ตั้งแล้วแต่ไม่ใช่ 32 ไบต์ (hex 64 ตัว / base64) | **ไม่เปิดเซิร์ฟเวอร์** |
| `SMTP_URL`, `TRUST_PROXY=true`, ไม่ได้ตั้ง `MFA_ENC_KEY`, `ADMIN_REQUIRE_MFA=off` | เตือนใน log |
| (โหมดพัฒนา) `HOST` ที่ไม่ใช่ loopback โดยไม่มี `ALLOW_DEV_ON_NETWORK=on` | **ไม่เปิดเซิร์ฟเวอร์** |

สิ่งที่เปลี่ยนเองใน production:
- token ยืนยันอีเมล / รีเซ็ตรหัสผ่าน **ไม่ถูกส่งกลับใน API** อีก (ส่งทางอีเมลเท่านั้น) — กันการรีเซ็ตรหัสบัญชีคนอื่น
- คนแรกที่สมัครไม่ได้เป็นแอดมินอัตโนมัติ
- แอดมินต้องตรงกับ **อีเมลเต็ม** ใน `ADMIN_EMAILS` (ทุกโหมด — ชื่อที่แสดง/ส่วนหน้า @ ไม่นับ)
  และได้สิทธิ์ตอนล็อกอิน **หลังยืนยันอีเมลแล้วเท่านั้น** — สมัครด้วยอีเมลในรายชื่อจะได้บัญชี user ธรรมดาจนกว่าเจ้าของอีเมลตัวจริงจะกดยืนยัน
- แอดมินต้องเปิดยืนยันตัวตนสองชั้น (2FA) ก่อนใช้ API แอดมิน (`ADMIN_REQUIRE_MFA` — ดูหัวข้อ 2FA ด้านล่าง)

จำกัดจำนวนครั้งของหน้าเข้าสู่ระบบ (ทุกโหมด, ปิดได้ด้วย `MARKET_RATE_LIMIT=off` เฉพาะตอนเทสต์ — production ไม่ยอมเปิดถ้าปิดไว้):

| เส้นทาง | จำกัด |
|---|---|
| `/login` | 30 ครั้ง / 15 นาที / IP · ผิด 5 ครั้งติด → ล็อกบัญชี 1 นาที เพิ่มเท่าตัวทุกรอบ (สูงสุด 15 นาที) |
| `/register` | 10 ครั้ง / ชั่วโมง / IP |
| `/request-reset`, `/resend-verify` | 10 ครั้ง / 15 นาที / IP และ 3 ครั้ง / ชั่วโมง / อีเมล |
| `/verify`, `/reset` | 30 ครั้ง / 15 นาที / IP |
| `/refresh` | 60 ครั้ง / นาที / IP |
| `/login/mfa` | 30 ครั้ง / 15 นาที / IP · ผิด 5 ครั้งต่อ `mfaToken` ต้องเริ่มใหม่ · รหัสผิดนับเข้าการล็อกบัญชีด้านบนด้วย |
| `/mfa/*` (ตั้งค่า 2FA) | 10 ครั้ง / 15 นาที / ผู้ใช้ |

การล็อกบัญชีเก็บในฐานข้อมูลเสมอ (ตาราง `login_fails`) · ตัวนับ rate limit เลือกที่เก็บได้ด้วย `RATE_LIMIT_STORE`:
`pg` (ค่าเริ่มต้น — ตาราง `rate_limits` รีสตาร์ตแล้วไม่หาย และ backend หลายเครื่องนับรวมกัน) ·
`memory` (เร็ว ไม่แตะฐานข้อมูลทุกคำขอ แต่รีสตาร์ตแล้วเริ่มนับใหม่ และแต่ละโปรเซสนับแยก — เหมาะกับเครื่องเดียว)
ถ้าวางหลัง proxy (Nginx/Cloudflare) ต้องตั้ง `TRUST_PROXY=1` ไม่งั้นทุกคนจะถูกนับเป็น IP ของ proxy เดียวกัน

### ยืนยันตัวตนสองชั้น (2FA / TOTP)

รหัส 6 หลักจากแอป authenticator (Google Authenticator, 1Password, Authy ฯลฯ) ตาม RFC 6238 — HMAC-SHA1, เปลี่ยนทุก 30 วินาที,
ยอมรับช่วงก่อน/หลัง 1 ช่วง · โค้ดที่ `src/mfa.js` (คำนวณ), `src/mfaStore.js` (ฐานข้อมูล), `src/routes/mfa.js` (ตั้งค่า) ใช้แค่ `node:crypto`

| Endpoint (`/api/auth`) | หน้าที่ |
|---|---|
| `GET /mfa` | สถานะ `{ enabled, pending, enabledAt, recoveryRemaining, adminRequired }` |
| `POST /mfa/setup {password}` | เริ่มตั้งค่า → `{ secret, otpauthUri }` (secret base32 ให้พิมพ์เอง หรือเปิดลิงก์ otpauth:// ในแอป) |
| `POST /mfa/enable {code}` | ยืนยันด้วยรหัสจากแอป → เปิดใช้ + **รหัสกู้คืน 10 ชุด (แสดงครั้งเดียว)** + เครื่องอื่นออกจากระบบ (เครื่องนี้ได้ token ใหม่) |
| `POST /mfa/recovery-codes {password, code}` | สร้างรหัสกู้คืนชุดใหม่ (ชุดเดิมใช้ไม่ได้) — ต้องใช้รหัสจากแอป |
| `POST /mfa/disable {password, code}` | ปิด 2FA (code = รหัสจากแอป หรือรหัสกู้คืน) |
| `POST /login` | เปิด 2FA อยู่ → **ไม่ออก token** ตอบ `{ mfaRequired: true, mfaToken, expiresIn: 300 }` |
| `POST /login/mfa {mfaToken, code \| recoveryCode}` | ขั้นที่สอง → ออก token เหมือนล็อกอินปกติ (ตาม "จดจำฉันไว้" ของขั้นแรก) |

- รหัสผ่านผิด = `401 invalid_credentials` · รหัส 2FA ผิด = `400 invalid_code` · `mfaToken` หมดอายุ/ใช้แล้ว = `400 mfa_expired`
- `mfaToken` อายุ 5 นาที ผูกกับผู้ใช้ ใช้ได้ครั้งเดียว (กรอกผิดได้ 5 ครั้ง) · รหัสผิดนับเข้าตัวล็อกบัญชีเดิม (อีเมล+IP) และตัวนับรวมทุก IP ของบัญชี
- **กันใช้รหัสซ้ำ:** จำช่วงเวลา (time-step) ล่าสุดที่ใช้ต่อผู้ใช้ รหัสต้องมาจากช่วงที่ใหม่กว่าเท่านั้น (อัปเดตแบบมีเงื่อนไขคำสั่งเดียว — ยิงพร้อมกันผ่านได้คำขอเดียว)
- **secret เก็บแบบเข้ารหัส** AES-256-GCM (ผูกกับอีเมลเป็น AAD) ด้วยคีย์ `MFA_ENC_KEY` (32 ไบต์: hex 64 ตัว หรือ base64)
  ไม่ตั้ง = สร้างคีย์จาก `JWT_SECRET` ด้วย HKDF-SHA256 — **ถ้าใช้แบบนี้แล้วเปลี่ยน `JWT_SECRET` ภายหลัง secret เดิมจะถอดไม่ได้** (ผู้ใช้ต้องล็อกอินด้วยรหัสกู้คืน
  หรือให้แอดมินล้าง 2FA) จึงแนะนำให้ตั้ง `MFA_ENC_KEY` แยกใน production: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- รหัสกู้คืนเก็บแค่ hash (SHA-256) ใช้ได้ชุดละครั้ง
- **แอดมินต้องใช้ 2FA:** `ADMIN_REQUIRE_MFA=on|off` (ไม่ตั้ง = เปิดใน production, ปิดตอนพัฒนา) — แอดมินที่ยังไม่เปิด 2FA เรียก API แอดมิน
  (`/api/admin/*`, `/api/admin/wallet/*`, `/api/market/admin/*`) ได้ `403 { error: "mfa_setup_required" }` คอนโซลแอดมินจะพาไปหน้าตั้งค่า 2FA
- ผู้ใช้ทำอุปกรณ์หาย + ไม่มีรหัสกู้คืน → แอดมินกด "ล้าง 2FA" ในหน้ารายละเอียดผู้ใช้ (ต้องมีเหตุผล, บันทึก audit, ผู้ใช้ถูกออกจากระบบทุกเครื่อง)

### session (เข้าสู่ระบบค้างไว้)

- **access token** (JWT อายุ 15 นาที) — ส่งใน body ตอนล็อกอิน หน้าเว็บถือไว้ใน *หน่วยความจำ* เท่านั้น
- **refresh token** — อยู่ใน cookie `selene_rt` แบบ `HttpOnly; SameSite=Lax; Path=/api/auth` (+ `Secure` ใน production) JavaScript อ่านไม่ได้
  - ฐานข้อมูลเก็บแค่ค่า hash (SHA-256)
  - `/refresh` ออก token ใหม่ทุกครั้ง (rotation) ตัวเก่าใช้ได้อีก 30 วินาทีเผื่อเปิดหลายแท็บ
  - "จดจำฉันไว้" = cookie อยู่ 30 วัน · ไม่ติ๊ก = cookie หายเมื่อปิดเบราว์เซอร์ (ฝั่ง server หมดอายุใน 1 วัน)
- `/refresh` และ `/logout` ต้องส่ง header `X-Selene-Auth: 1` (กัน CSRF — บังคับให้เบราว์เซอร์ถาม CORS ก่อน)
- หน้าเว็บกับ API ควรอยู่ **โดเมนหลักเดียวกัน** (เช่น `selene.com` + `api.selene.com`) ถ้าคนละโดเมนต้องตั้ง `COOKIE_SAMESITE=none`

### เข้าสู่ระบบด้วย Google / Facebook / LINE

ตั้ง `GOOGLE_CLIENT_ID/SECRET`, `FACEBOOK_APP_ID/SECRET`, `LINE_CHANNEL_ID/SECRET` (ครบคู่ = เปิดใช้) + `API_PUBLIC_URL`
→ `GET /api/config` บอกหน้าเว็บใน `oauthProviders` ว่าเปิดเจ้าไหน (ปุ่มที่ไม่ได้ตั้งค่าจะไม่แสดง) · วิธีขอค่า: `DEPLOY.md` หัวข้อ 3.6

- **flow**: authorization code + **PKCE (S256)** + `state` (สุ่ม เก็บแบบ hash ใช้ครั้งเดียว อายุ 10 นาที ผูกกับเบราว์เซอร์ด้วย cookie `selene_oauth`) + `nonce`
  แลก code ฝั่ง server ด้วย client secret · Google/LINE ตรวจ **ID token** เอง (`node:crypto` + JWKS · LINE เว็บล็อกอินเป็น HS256 ด้วย channel secret)
  ครบ: อัลกอริทึม, ลายเซ็น, `iss`, `aud`, `exp`, `nonce` · Facebook ดึง `/me?fields=id,name,email` พร้อม `appsecret_proof`
- **ผลลัพธ์** กลับหน้าเว็บทาง fragment `#oauth=…` (ไม่ถูกส่งไปเซิร์ฟเวอร์/ไม่ติด Referer) — ไม่มี token อายุยาวใน URL:
  ล็อกอินสำเร็จ = callback ตั้ง refresh cookie แล้วหน้าเว็บเรียก `/api/auth/refresh` เอง ·
  เปิด 2FA = `mfaToken` (5 นาที) แล้วใช้ `/api/auth/login/mfa` ตามปกติ · บัญชีใหม่ = ตั๋วสมัคร (15 นาที) รอยอมรับข้อกำหนด
- **ผูกบัญชี**: ตัวตนเคยผูกแล้ว → เข้าบัญชีนั้น · อีเมลที่ผู้ให้บริการ*ยืนยันแล้ว* (Google `email_verified`, Facebook/LINE ที่ส่งอีเมลมา) ตรงกับบัญชีเดิม → ผูกให้
  (ยกเว้นบัญชีแอดมิน/`ADMIN_EMAILS` — ต้องล็อกอินด้วยรหัสผ่านแล้วผูกจากหน้าตั้งค่า · บัญชีเดิมที่ยังไม่ยืนยันอีเมลถูกล้างรหัสผ่านก่อนผูก กันการสมัครดัก)
  · อีเมลยังไม่ยืนยันแต่มีบัญชีอยู่ → ไม่ผูก · ไม่ตรงใคร → สมัครใหม่ (ยอมรับข้อกำหนดก่อน, role `user` เสมอ, อีเมลใน `ADMIN_EMAILS` สมัครทางนี้ไม่ได้,
  ไม่มีอีเมล/อีเมลไม่ยืนยัน → ใช้อีเมลแทน `…@users.oauth.invalid`)
- การล็อกอินทางนี้**ไม่ยกสิทธิ์แอดมิน**ตาม `ADMIN_EMAILS` · บันทึกใน `login_history` (`oauth_<provider>`) · ผูก/ยกเลิก/สมัคร/ตั้งรหัสผ่าน บันทึกใน audit
- บัญชีที่ไม่มีรหัสผ่าน: ยืนยันตัวตนซ้ำกับผู้ให้บริการ (`max_age=0` / `auth_type=reauthenticate`) แล้วตั้งรหัสผ่านได้
  — หลังจากนั้นเปลี่ยนรหัส / ลบบัญชี / เปิด 2FA / เปลี่ยนบัญชีรับเงินร้าน ทำได้ตามปกติ · ยกเลิกการผูกช่องทางสุดท้ายไม่ได้

| Method | Path | ต้อง token | หน้าที่ |
|---|---|---|---|
| GET  | `/api/auth/oauth/:provider/start` | – | เริ่มล็อกอิน (`?remember=1&lang=th`) หรือผูก/ยืนยันซ้ำ (`?ticket=`) → 302 ไปหน้าผู้ให้บริการ |
| GET  | `/api/auth/oauth/:provider/callback` | – | ผู้ให้บริการส่งกลับ → 302 ไป `FRONTEND_URL/#oauth=ok\|mfa\|consent\|linked\|reauth\|error` |
| POST | `/api/auth/oauth/complete` | – | `{ ticket, acceptTerms, marketingOptIn, lang }` สร้างบัญชีใหม่ → `{ accessToken, user }` |
| POST | `/api/auth/oauth/:provider/intent` | ✅ + `X-Selene-Auth` | `{ intent: "link", password }` หรือ `{ intent: "reauth" }` → `{ path }` |
| GET  | `/api/auth/oauth/identities` | ✅ | `{ identities, hasPassword, providers }` |
| DELETE | `/api/auth/oauth/identities/:provider` | ✅ + `X-Selene-Auth` | ยกเลิกการผูก (409 `last_sign_in_method` ถ้าเป็นช่องทางสุดท้าย) |
| POST | `/api/auth/oauth/set-password` | ✅ + `X-Selene-Auth` | `{ ticket, newPassword }` (ticket จาก `#oauth=reauth`) |

เทสต์: `test/oauth.test.js` ใช้ผู้ให้บริการจำลองในเครื่อง (`test/fake-oauth.js` — ออก ID token เซ็นด้วย RSA ที่สร้างตอนรัน + JWKS)

## Endpoints

| Method | Path | ต้อง token | หน้าที่ |
|---|---|---|---|
| GET  | `/api/health` | – | เช็คสถานะ + มี API key ไหม |
| POST | `/api/auth/register` | – | สมัคร → `{ token, user }` |
| POST | `/api/auth/login` | – | เข้าสู่ระบบ → `{ token, user }` |
| GET  | `/api/auth/me` | ✅ | ข้อมูลตัวเอง |
| POST | `/api/events` | ✅ | บันทึกการดูดวง `{ type: tarot\|poker\|birthday }` |
| POST | `/api/ai/interpret` | ✅ | ให้ AI ทำนาย (สตรีมข้อความ) `{ prompt, model }` |
| GET  | `/api/admin/stats` | ✅ แอดมิน | `{ users, events }` |
| GET  | `/api/wallet` | ✅ | ยอดโทเคน + แพ็กเกจ + ราคาต่อครั้ง + ประวัติ |
| POST | `/api/wallet/topup` | ✅ | สั่งเติมเงิน `{ packageId }` → order สถานะ `pending` |
| POST | `/api/wallet/spend` | ✅ | หักโทเคน `{ action }` (คีย์ตาม `COSTS`) |
| POST | `/api/admin/wallet/grant` | ✅ แอดมิน | เติมโทเคนให้ผู้ใช้ `{ email, tokens, note }` |
| POST | `/api/admin/wallet/settle` | ✅ แอดมิน | ยืนยันว่าจ่ายเงินแล้ว `{ orderId }` → เครดิตเข้ากระเป๋า |

## ระบบคิดเงิน (กระเป๋าโทเคน)

- `BILLING_ENABLED=off` (ค่าเริ่มต้น) = การดูดวงไม่หักโทเคน — แต่โทเคนยังใช้ซื้อของในตลาดได้
- ราคาและแพ็กเกจทั้งหมดอยู่ที่ `src/billing.js` ไฟล์เดียว (frontend ดึงไปแสดง)

### เติมโทเคน (Lab 12)

| ค่า `PAYMENT_PROVIDER` | ผล |
|---|---|
| ไม่ตั้ง | ปิดรับเติมเงิน (แอดมินเติมให้ได้ด้วย `/api/admin/wallet/grant`) |
| `mock` | จำลอง — พร้อมเพย์ QR ปลอม + บัตรทดสอบ มีปุ่ม "จำลองการจ่าย" ไม่มีเงินจริง |
| `omise` | Omise จริง — ใส่ `OMISE_SECRET_KEY` · ตอนนี้เปิดเฉพาะ **พร้อมเพย์** |

ลำดับ: `POST /api/payments` → ได้ QR → หน้าเว็บเช็คสถานะทุก 3 วิ (`GET /api/payments/:id` ถามสถานะจาก gateway ด้วย)
→ gateway ยิง `POST /api/payments/webhook/omise` → backend ดึง charge จาก Omise ซ้ำเอง (ไม่เชื่อ body) → เติมโทเคนครั้งเดียวต่อรายการ (ล็อกแถว)
QR ที่ค้างจะถูกเช็ค/หมดอายุอัตโนมัติทุก 1 นาที

ยืนยันพร้อมกันหลายทาง (webhook / หน้าเว็บถามซ้ำ / แอดมินกด "เช็คกับ gateway" / งานตามเวลา) ปลอดภัย:
ทุกทางผ่าน `applyCharge()` ที่เดียว — lock แถว + `update payments set status='paid' where id=$1 and status='pending' returning …`
ใน transaction เดียวกับการเพิ่มยอดและแถว ledger → เครดิตได้ครั้งเดียวต่อรายการเสมอ
รอจ่ายค้างได้ไม่เกิน 3 รายการต่อคน — นับและจองแถวใน tx เดียวกัน (lock แถวกระเป๋าของผู้ใช้) ก่อนเรียก gateway จึงกดพร้อมกันหลายแท็บก็ไม่หลุดเพดาน
(ดูเทสต์ `test/payments-race.test.js`)

> บัตรเครดิตในโหมด omise ยังไม่ได้ต่อ — ต้องใช้ Omise.js สร้าง token ฝั่งหน้าเว็บ (ห้ามส่งเลขบัตรผ่าน backend เรา)

## Marketplace (Lab 1–10)

หน้าเว็บ: แท็บ **🛍 ตลาด** · โค้ด backend อยู่ที่ `src/market/`

| ไฟล์ | หน้าที่ |
|---|---|
| `models.js` | โครงข้อมูล, enum สถานะ, state machine ออเดอร์, ตัวตรวจ input — ไม่แตะ DB |
| `service.js` | กฎทางธุรกิจทั้งหมด (ร้าน, สินค้า, ตะกร้า, checkout, escrow, ถอนเงิน, รีวิว, ข้อพิพาท, สถิติ) |
| `routes.js` | HTTP → service (mount ที่ `/api/market`) — รายการ endpoint อยู่หัวไฟล์ |
| `middleware.js` | `requireSeller` / `requireShopOwner` / `requireOwnProduct` (กัน IDOR) |
| `uploads.js` | อัปโหลดรูป: ตรวจ magic bytes, ตั้งชื่อสุ่ม, เสิร์ฟพร้อม nosniff + CSP |
| `ratelimit.js` | จำกัดคำขอ (ปิดได้ด้วย `MARKET_RATE_LIMIT=off`) |

**ผู้ขาย** = ผู้ใช้ที่มีร้านสถานะ `approved` (ไม่ได้เพิ่ม role ใหม่)

### เงินไหลยังไง
```
ผู้ซื้อจ่าย ──► escrow ของออเดอร์ ──(ผู้ซื้อยืนยัน / 7 วันเงียบ / แอดมินตัดสินให้ร้าน)──► ยอดร้าน (หักค่าคอม) ──► คำขอถอน ──► แอดมินโอน
                     └──(ยกเลิก / ร้านไม่รับใน 48 ชม. / แอดมินตัดสินให้ผู้ซื้อ)──► คืนกระเป๋าผู้ซื้อ + คืนสต็อก
```
- ทุกยอดเป็นโทเคนจำนวนเต็ม · ราคาคิดฝั่งเซิร์ฟเวอร์ · `orderItems` เก็บราคา ณ ตอนซื้อ
- ทุกการเคลื่อนไหวของเงินอยู่ใน `transaction()` (สำเร็จทั้งหมดหรือ rollback ทั้งหมด) และมีแถวใน ledger
- checkout ต้องส่ง `Idempotency-Key` — ยิงซ้ำด้วย key เดิมได้ออเดอร์เดิม ไม่ตัดเงินซ้ำ
- แอดมินดู "ยอดเงินสมดุล" ได้ที่ `GET /api/market/admin/stats` → `money.balanced`

### ค่าใน .env
| ตัวแปร | ค่าเริ่มต้น | |
|---|---|---|
| `MARKET_COMMISSION_RATE` | `0.10` | ค่าคอม 0–0.5 (ปัดเศษลงให้ผู้ขาย) |
| `MARKET_RATE_LIMIT` | `on` | `off` = ปิดการจำกัดคำขอ |
| `UPLOAD_DIR` | `backend/uploads` | ที่เก็บรูปสินค้า |

### ข้อจำกัดที่รู้อยู่
- rate limit เก็บในหน่วยความจำ (รีสตาร์ทแล้วรีเซ็ต)

### ทดสอบ

```bash
npm test     # 111 เทสต์ — ใช้ฐานข้อมูลในหน่วยความจำ ไม่แตะข้อมูลจริง
```

## AI (Claude)

ทุกการเรียก Claude อยู่ที่ `src/ai.js` (ใช้ `@anthropic-ai/sdk`) — ใส่ `ANTHROPIC_API_KEY` ใน `.env` แล้วรีสตาร์ท

| ฟีเจอร์ | Endpoint | ใครใช้ได้ |
|---|---|---|
| ทำนายจากไพ่ (สตรีมข้อความ) | `POST /api/ai/interpret` | ผู้ใช้ที่ล็อกอิน |
| ผู้ช่วยเลือกของมงคล — เลือกสินค้าที่ขายอยู่จริงพร้อมเหตุผล | `POST /api/market/ai/recommend` | ผู้ใช้ที่ล็อกอิน |
| เขียนคำอธิบายสินค้า | `POST /api/market/ai/describe` | ผู้ขาย |

- รุ่น: `claude-opus-5-5` (ค่าเริ่มต้น) · `claude-sonnet-5-5` · `claude-haiku-5-5` — ผู้ใช้เลือกในหน้าตั้งค่า
- เปิด refusal fallback ไว้ (`fallbacks: "default"`) ยกเว้น Haiku
- ข้อความของผู้ขายถูกส่งให้ AI เป็น "ข้อมูล" ในแท็ก `<catalog>` และผลลัพธ์ถูกตรวจซ้ำว่าเป็นสินค้าที่มีจริง
- นับทุกการเรียกในโควตา `DAILY_LIMIT` · จำกัด 8 ครั้ง/นาที/คน
- เทสต์ใช้ Claude จำลอง (`test/fake-claude.js`) ไม่เสียเงิน ไม่ต้องต่อเน็ต

## คอนโซลแอดมิน

เปิดจากปุ่ม 🛡️ แอดมิน บนหน้าเว็บ — ทุก endpoint อยู่ใต้ `/api/admin` (ต้องเป็นแอดมิน) โค้ดที่ `src/routes/admin.js`, `src/adminTx.js`
การกระทำที่เปลี่ยนข้อมูล **ต้องมีเหตุผล และถูกบันทึกใน audit log ทุกครั้ง** · จำกัด 60 ครั้ง/นาที/แอดมิน · ส่งออก CSV 10 ครั้ง/นาที

| Endpoint | หน้าที่ |
|---|---|
| `GET /overview` | ตัวเลขสำคัญ, งานค้าง (ร้านรออนุมัติ ถอนเงิน ข้อพิพาท รายงาน คืนสินค้า ชำระเงิน), กราฟ 14 วัน, สวิตช์ระบบ |
| `GET /users?q&role&status&verified&seller&sort&page&limit` | ค้นหาผู้ใช้แบบแบ่งหน้า (`status=deleted` ดูบัญชีที่ลบแล้ว) |
| `GET /users/:email` | รายละเอียด: กระเป๋า ธุรกรรม ออเดอร์ ร้าน เซสชัน ประวัติล็อกอิน ความยินยอม การชำระเงิน การใช้ AI audit |
| `POST /users/:email/suspend {reason}` · `/unsuspend` | ระงับบัญชี — ออกจากระบบทุกเครื่องทันที (token เดิมใช้ไม่ได้) |
| `POST /users/:email/role {role, reason}` | เปลี่ยนสิทธิ์ (ลดแอดมินคนสุดท้าย / ทำกับตัวเอง / แอดมินจาก `ADMIN_EMAILS` ไม่ได้) |
| `POST /users/:email/revoke-sessions` · `/verify` · `/send-verify` · `/send-reset` · `/unlock` | ออกทุกเครื่อง · ยืนยันอีเมลให้ · ส่งอีเมล · ปลดล็อกการล็อกอิน |
| `POST /users/:email/mfa-reset {reason}` | ล้าง 2FA ของผู้ใช้ (อุปกรณ์หาย) — ออกจากระบบทุกเครื่อง · ทำกับตัวเองไม่ได้ |
| `POST /wallet/grant {email, tokens, note}` | ปรับยอด (ต้องมีเหตุผล ≥3 ตัว · ไม่เกิน ±1,000,000 · ปรับของตัวเองไม่ได้ถ้ามีแอดมินคนอื่น) |
| `GET /transactions` · `/transactions.csv` | ธุรกรรมทุกชนิด + ส่งออก CSV (BOM, กัน formula injection) |
| `GET /payments` · `POST /payments/:id/recheck` | การชำระเงินผ่านเกตเวย์ + ถามสถานะซ้ำ |
| `GET /wallet-check` | เทียบยอดทุกกระเป๋า/ร้านกับ ledger |
| `GET /ai-usage?days` | การใช้ AI รายวัน แยกรุ่น/ฟีเจอร์ ผู้ใช้หนักสุด |
| `GET /logins?email&ok&ip` | ประวัติเข้าสู่ระบบ + IP ที่กรอกผิดบ่อย (สัญญาณเดารหัส) |
| `GET /audit` · `/audit.csv` | บันทึกการตรวจสอบ (กรอง ผู้ทำ/การกระทำ/เป้าหมาย/ช่วงวัน) |
| `GET /settings` · `PUT /settings {settings}` | ค่าตั้งระบบขณะรัน (ดูด้านล่าง) |
| `GET /system` | สถานะเซิร์ฟเวอร์ ฐานข้อมูล migration อีเมล เกตเวย์ งานเบื้องหลัง คำเตือนการตั้งค่า |

**ค่าตั้งระบบขณะรัน** (ตาราง `settings`, มีผลภายใน ~10 วินาที ไม่ต้องรีสตาร์ต; ค่าเริ่มต้นมาจาก `.env`):
`maintenance` (สมาชิกได้ 503 — แอดมินใช้ได้ปกติ) · `signupsOpen` · `marketEnabled` · `aiEnabled` · `aiDailyLimit` · `aiModels` · `billingEnabled` · `announcement {active, tone, th, en}`
หน้าเว็บอ่านค่าสาธารณะจาก `GET /api/config`

**แบ่งแยกหน้าที่:** เมื่อมีแอดมินมากกว่า 1 คน แอดมินจะอนุมัติร้าน/ถอนเงิน/ตัดสินข้อพิพาท/รายงาน ที่ตัวเองเกี่ยวข้องไม่ได้ (`conflict_of_interest`)

ledger ไม่ลบแถวเก่าแล้ว (เป็นหลักฐานทางการเงินและใช้ตรวจยอด)

## ระยะ 1: พร้อมเปิดจริง (Lab 11–16)

| Lab | อะไร | ไฟล์หลัก |
|---|---|---|
| 11 | PostgreSQL + transaction จริง (`SELECT … FOR UPDATE`), CHECK กันยอดติดลบ, migration อัตโนมัติ, ย้าย `db.json` เก่า | `src/pg/*`, `npm run import:json` |
| 12 | เติมโทเคนผ่านพร้อมเพย์/บัตร + webhook | `src/payments/*`, `src/routes/payments.js` |
| 13 | อีเมลจริง (ยืนยันอีเมล รีเซ็ตรหัส ใบเสร็จ แจ้งออเดอร์) + PDPA (ยินยอม ดาวน์โหลดข้อมูล ลบบัญชี) | `src/mail/*`, `src/routes/privacy.js` |
| 14 | ตัวเลือกสินค้า แต่ละแบบมีราคา/สต็อก/น้ำหนักของตัวเอง | `src/market/service.js` |
| 15 | สมุดที่อยู่ ค่าส่งตามน้ำหนัก (ธรรมดา/ด่วน) เลขพัสดุ + ลิงก์ติดตาม | `src/market/shipping.js` |
| 16 | ขอคืนสินค้า/คืนเงินบางส่วน แยกจากข้อพิพาท | `src/market/returns.js` |

ค่าส่งผู้ซื้อจ่ายและเข้าร้าน 100% (ไม่หักคอม) · คืนเงินเต็มจำนวนคืนค่าส่งด้วย · คืนบางส่วนคิดคอมใหม่จากของที่เก็บไว้

## เก็บข้อมูลแบบไหน

- ไม่ตั้ง `DATABASE_URL` → **PGlite** (PostgreSQL ในตัว) เก็บที่ `data/pg` ไม่ต้องติดตั้งอะไร
- ใช้งานจริง → ตั้ง `DATABASE_URL=postgres://…` ตารางสร้างเองตอนเริ่ม (ดู `src/pg/migrations.js` — ห้ามแก้ migration ที่ปล่อยไปแล้ว ให้เพิ่มอันใหม่)
- มี `data/db.json` แบบเก่า → ย้ายเข้าอัตโนมัติครั้งแรก แล้วเปลี่ยนชื่อไฟล์เดิมเป็น `db.json.imported-<เวลา>` เก็บไว้เป็นสำรอง

## ดูแลระบบ: log · error · แจ้งเตือน

- **Request ID** — ทุกคำตอบมี header `X-Request-Id` (รับจาก proxy ได้ถ้ารูปแบบปลอดภัย) · error 500 ตอบ `{ error, requestId }` ให้ผู้ใช้แจ้งมา
- **Log** — `LOG_FORMAT=json` (ค่าเริ่มต้นใน production) = 1 บรรทัด 1 JSON: `{ts, level, msg, rid, method, path, status, ms, ip, user}`
  `pretty` (ค่าเริ่มต้นตอนพัฒนา) = ข้อความอ่านง่าย · รหัสผ่าน/token/cookie/key → `[redacted]` · อีเมล → `a***@x.com` · id ใน path → `:id` (`src/ops/log.js`)
- **error จากหน้าเว็บ** — error boundary ส่ง `POST /api/client-errors` (ข้อความ, stack ตัดสั้น, path, ภาษา, เวอร์ชัน — ไม่มีข้อมูลผู้ใช้)
  body ≤ 8 KB · 10 ครั้ง/นาที/IP · เก็บในตาราง `ops_errors` รวมแถวด้วย fingerprint + นับครั้ง · backend 5xx ก็เก็บที่เดียวกันพร้อม request id
  แอดมินดูที่ คอนโซลแอดมิน → สถานะระบบ → ข้อผิดพลาดล่าสุด (`GET /api/admin/ops/errors`)
- **Sentry (ไม่บังคับ)** — ตั้ง `SENTRY_DSN` → ส่งต่อด้วย HTTP POST (envelope API, ไม่ใช้ SDK) error เดิมส่งซ้ำไม่เกิน 1 ครั้ง/10 นาที
- **อีเมลแจ้งเตือนแอดมิน** (`src/ops/alerts.js`, ข้อความ 4 ภาษาใน `src/mail/alertTemplates.js`) — แต่ละประเภทไม่เกิน 1 ฉบับ / `ALERT_THROTTLE_MIN` นาที (15):

| ประเภท | เมื่อไร | ปรับเกณฑ์ |
|---|---|---|
| `refresh_reuse` | refresh token ที่หมุนแล้วถูกใช้ซ้ำ (session อาจถูกขโมย) | — |
| `login_burst` | IP เดียวกรอกรหัสผิดถี่ | `ALERT_LOGIN_FAILS` (20 ครั้ง / 10 นาที) |
| `large_payout` | ร้านขอถอนเงินยอดสูง | `ALERT_PAYOUT_MIN` (20000 โทเคน · 0 = ปิด) |
| `admin_role` | ให้/ถอดสิทธิ์แอดมิน (รวมที่ได้จาก `ADMIN_EMAILS`) | — |
| `error_spike` | 5xx ถี่ผิดปกติ (นับต่อโปรเซส) | `ALERT_5XX_THRESHOLD` (20 ครั้ง / 5 นาที · 0 = ปิด) |

ผู้รับ: `ALERT_EMAILS` · ไม่ตั้ง = แอดมินทุกคนที่มีอีเมลจริง · `off` = ปิด — ขั้นตอนขึ้นระบบจริง/สำรองข้อมูลดู `../DEPLOY.md`

## แจ้งเตือน Web Push (`src/push/`)

มาตรฐาน Web Push (VAPID + aes128gcm ผ่านไลบรารี `web-push`) — ไม่ตั้งคีย์ = ปิดฟีเจอร์ (route ตอบ `503 push_disabled`, `/api/config` → `push: null`, หน้าเว็บซ่อนเมนู)

```bash
npx web-push generate-vapid-keys      # ใส่ผลใน .env: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY + VAPID_SUBJECT=mailto:you@example.com
```

| Method | Path | หน้าที่ |
|---|---|---|
| POST | `/api/push/subscribe` | `{ subscription: { endpoint, keys: { p256dh, auth } }, lang, tz, prefs? }` สมัคร/อัปเดตอุปกรณ์นี้ |
| POST | `/api/push/status` | `{ endpoint }` → `{ subscribed, prefs }` (เฉพาะของตัวเอง) |
| PUT  | `/api/push/prefs` | `{ endpoint, prefs: { daily, dailyTime "HH:MM", holy, holyEve, orders }, lang?, tz? }` |
| POST | `/api/push/unsubscribe` | `{ endpoint }` |
| POST | `/api/push/test` | `{ endpoint }` ส่งแจ้งเตือนทดสอบ (5 ครั้ง / 10 นาที) |

- ทุก route ต้องล็อกอิน + rate limit (30 ครั้ง/นาที/คน) · endpoint ต้องเป็น `https://` ของบริการ push ที่รู้จัก (`PUSH_ENDPOINT_HOSTS`) ยาวไม่เกิน 1500 ตัว · คีย์ต้องเป็น base64url ขนาดถูกต้อง · เก็บแค่ endpoint + คีย์ + เจ้าของ + ภาษา/เขตเวลา/ค่าที่เลือก (migration `014_push`) · บัญชีละไม่เกิน 10 อุปกรณ์ · ลบบัญชี = ลบการสมัครด้วย (FK cascade)
- ตัวตั้งเวลาในโปรเซส backend (ทุก `PUSH_TICK_MS`, 60 วิ): ไพ่ประจำวันตามเวลาที่ผู้ใช้ตั้งในเขตเวลาของเขา · วันพระ (ส่งแทนข้อความไพ่ในเช้าวันพระ) · คืนก่อนวันพระ 19:00 — ส่งภายใน 3 ชม. หลังเวลาที่ตั้งเท่านั้น
- กันส่งซ้ำ: ก่อนส่ง insert `(การสมัคร, ชนิด, วันท้องถิ่น)` ลง `push_sent` (primary key) — รีสตาร์ต/หลายเครื่องก็ส่งครั้งเดียว · บริการ push ล้มชั่วคราว (5xx/429/เน็ต) = ปลดการจองแล้วลองใหม่รอบหน้า · ตอบ 404/410 = ลบการสมัคร · ล้มติดกัน 10 ครั้ง = ลบ
- ออเดอร์: ผู้ขายได้แจ้งเตือนเมื่อมีออเดอร์ใหม่ · ผู้ซื้อได้เมื่อจัดส่งแล้ว (ถ้าเปิดหมวด "ออเดอร์")
- ข้อความ th/en/zh/ja ตามภาษาที่ผู้ใช้ใช้อยู่ (`src/push/texts.js`) · วันพระคำนวณจาก `src/push/thaiCalendar.js` (สำเนาของ `lib/thaiCalendar.js` — เทสต์ตรวจว่าเหมือนกัน)

## อีเมล

ไม่ตั้ง `SMTP_URL` = เขียนอีเมลเป็นไฟล์ที่ `data/outbox/` (และ API คืนลิงก์ยืนยันมาให้ทดสอบ) · ตั้งแล้ว = ส่งจริง และไม่คืน token ใน API

