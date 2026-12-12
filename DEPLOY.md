# ✦ Selene — คู่มือขึ้นระบบจริง (production)

เช็กลิสต์ทีละขั้นสำหรับเครื่อง Linux หนึ่งเครื่อง (VPS) ด้วย Docker Compose
คำสั่งทั้งหมดรันในโฟลเดอร์โปรเจกต์บนเซิร์ฟเวอร์ (สมมติว่าเป็น `/srv/selene`)

```
Internet ──443──► caddy ──/api/*, /uploads/*──► backend:8787 ──► db (PostgreSQL 16)
                      └──── ทุกอย่างอื่น ─────► frontend:3000 (Next.js standalone)
```

| ไฟล์ | หน้าที่ |
|---|---|
| `docker-compose.yml` | stack ทั้งหมด: `db` · `backend` · `frontend` · `caddy` |
| `.env` (จาก `.env.example`) | โดเมน, อีเมล ACME, รหัสผ่านฐานข้อมูล, เวอร์ชัน |
| `deploy/backend.env` (จาก `deploy/backend.env.example`) | ค่าลับของ backend |
| `deploy/Caddyfile` | reverse proxy + HTTPS อัตโนมัติ |
| `backend/Dockerfile`, `Dockerfile` | image ของ backend / frontend |
| `backend/scripts/backup.sh`, `restore.sh` | สำรอง / กู้ข้อมูล |

> `.env` และ `deploy/*.env` อยู่ใน `.gitignore` แล้ว — **ห้าม commit** ค่าจริงขึ้น git เด็ดขาด

---

## 1. เตรียมเครื่อง

- [ ] เครื่อง Linux (แนะนำ ≥ 2 vCPU / 2 GB RAM / ดิสก์ 20 GB) ติดตั้ง Docker Engine + Compose plugin
      ```bash
      curl -fsSL https://get.docker.com | sh
      docker compose version
      ```
- [ ] DNS: ระเบียน `A` (และ `AAAA` ถ้ามี IPv6) ของโดเมนชี้มาที่ IP ของเครื่อง — ตรวจด้วย `dig +short selene.example.com`
- [ ] Firewall เปิดเฉพาะ `22`, `80`, `443` (ฐานข้อมูลและ backend ไม่เปิดพอร์ตออกนอกเครื่องอยู่แล้ว)
      ```bash
      sudo ufw allow 22,80,443/tcp && sudo ufw allow 443/udp && sudo ufw enable
      ```
- [ ] ดึงโค้ด: `git clone <repo> /srv/selene && cd /srv/selene`

## 2. ค่าของ stack (`.env`)

```bash
cp .env.example .env
openssl rand -hex 24        # → ใส่เป็น POSTGRES_PASSWORD (ใช้แค่ a-f0-9 จะได้ไม่ต้อง escape ใน URL)
openssl rand -hex 32        # → ใส่เป็น INTERNAL_API_KEY
nano .env                   # DOMAIN, ACME_EMAIL, POSTGRES_PASSWORD, INTERNAL_API_KEY, APP_VERSION
```

- `INTERNAL_API_KEY` — คีย์ระหว่าง frontend ↔ backend: หน้าร้าน/สินค้าสาธารณะ (เรนเดอร์ที่ server) ได้โควตา rate limit
  ของตัวเอง ไม่ถูกคนยิงหน้าสุ่ม ๆ ดันจนทุกคนเปิดไม่ได้ (หน้าเว็บจำกัดผู้เยี่ยมชมแต่ละ IP ไว้อีกชั้น `PUBLIC_PAGE_RATE_MAX` = 120/นาที)

- `DOMAIN` — ไม่มี `https://` และไม่มี `/` ท้าย เช่น `selene.example.com`
- `APP_VERSION` — แนะนำ `git rev-parse --short HEAD` (แสดงในรายงาน error และเป็น release ของ Sentry)

## 3. ค่าลับของ backend (`deploy/backend.env`)

```bash
cp deploy/backend.env.example deploy/backend.env
chmod 600 deploy/backend.env
```

### 3.1 คีย์ลับ

| ค่า | สร้างด้วย | หมายเหตุ |
|---|---|---|
| `JWT_SECRET` | `openssl rand -hex 48` | ≥ 32 ตัว · เป็นค่าตัวอย่าง/สั้นเกิน = **เซิร์ฟเวอร์ไม่ยอมเปิด** · เปลี่ยนแล้วทุกคนต้องล็อกอินใหม่ |
| `MFA_ENC_KEY` | `openssl rand -hex 32` | (เมื่อรวมระบบ 2FA แล้ว) 32 ไบต์ = hex 64 ตัว หรือ base64 · ไม่ตั้ง = สร้างจาก `JWT_SECRET` (เปลี่ยน `JWT_SECRET` แล้ว 2FA เดิมใช้ไม่ได้) · **ตั้งแล้วห้ามเปลี่ยน** และสำรองไว้ที่ปลอดภัย |
| `ANTHROPIC_API_KEY` | console.anthropic.com | ไม่ตั้ง = ฟีเจอร์ AI ใช้ไม่ได้ (ส่วนอื่นใช้ได้ปกติ) |

ไม่มี `openssl`? ใช้ `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

### 3.2 แอดมิน

- [ ] `ADMIN_EMAILS=you@example.com,boss@example.com` — **อีเมลเต็ม** เท่านั้น สมัครด้วยอีเมลนี้ → ยืนยันอีเมล → ล็อกอิน แล้วได้สิทธิ์แอดมินอัตโนมัติ
- [ ] `SEED_ADMIN=off` (production ไม่มีบัญชี `admin/admin` — ถ้าจำเป็นต้อง seed ต้องตั้ง `SEED_ADMIN_PASSWORD` ≥ 12 ตัว)
- จะลดสิทธิ์คนที่อยู่ใน `ADMIN_EMAILS` ต้องเอาออกจากไฟล์ก่อน (ไม่งั้นได้สิทธิ์คืนตอนล็อกอิน)
- ทุกครั้งที่มีการให้/ถอดสิทธิ์แอดมิน ระบบส่งอีเมลแจ้งเตือน (ข้อ 9)

### 3.3 อีเมล (SMTP)

```ini
SMTP_URL=smtps://USER:PASS@smtp.example.com:465
MAIL_FROM=Selene <no-reply@selene.example.com>
```

- รหัสผ่านที่มีอักขระพิเศษ (`@ : / #`) ต้อง URL-encode ก่อน: `node -e "console.log(encodeURIComponent('p@ss:word'))"`
- ตั้ง SPF / DKIM / DMARC ของโดเมนผู้ส่งตามที่ผู้ให้บริการอีเมลบอก ไม่งั้นอีเมลยืนยัน/รีเซ็ตรหัสจะตกถังขยะ
- ไม่ตั้ง `SMTP_URL` = อีเมลไม่ถูกส่ง (เขียนลงไฟล์ใน volume `backend-data` แทน) → **ผู้ใช้ยืนยันอีเมล/รีเซ็ตรหัสไม่ได้**

ทดสอบหลังเปิดระบบแล้ว (ข้อ 5):

```bash
docker compose exec backend node --input-type=module -e "const { sendMail, mailMode } = await import('./src/mail/mailer.js'); console.log(mailMode(), await sendMail({ to: 'you@example.com', subject: 'Selene SMTP test', text: 'ok', html: '<p>ok</p>' }))"
# ต้องได้: smtp true  แล้วอีเมลเข้ากล่อง (ไม่ใช่ spam)
# ได้ false → ดูสาเหตุ: docker compose logs backend | grep '\[mail\]'
```

แล้วลองของจริง: หน้าเว็บ → ลืมรหัสผ่าน → ใส่อีเมลแอดมิน → ต้องได้อีเมลภายใน 1 นาที

### 3.4 การชำระเงิน (Omise / Opn Payments)

1. เริ่มจาก **test key** ก่อนเสมอ
   ```ini
   PAYMENT_PROVIDER=omise
   OMISE_SECRET_KEY=skey_test_xxxxxxxx
   ```
   (`PAYMENT_PROVIDER=mock` ใน production = **เซิร์ฟเวอร์ไม่ยอมเปิด** เพราะใครก็เสกโทเคนได้)
2. Omise Dashboard → Webhooks → ตั้ง endpoint: `https://<DOMAIN>/api/payments/webhook/omise`
   (backend ไม่เชื่อข้อมูลใน webhook — ไปถามสถานะจริงจาก Omise เองทุกครั้ง จึงไม่ต้องตั้ง secret ของ webhook)
3. เปิดระบบเงิน: คอนโซลแอดมิน → ตั้งค่าระบบ → เปิดระบบคิดเงิน (หรือ `BILLING_ENABLED=on` เป็นค่าเริ่มต้น)
4. ทดสอบ: ล็อกอิน → เติมโทเคน
   - พร้อมเพย์: ใน test mode สแกนจ่ายจริงไม่ได้ — เปลี่ยนสถานะรายการทดสอบจาก Omise Dashboard (หัวข้อ Charges ของ test mode; ดูวิธีในคู่มือ testing ของ Omise)
   - บัตร: ใช้บัตรทดสอบของ Omise (เช่น `4242 4242 4242 4242`, วันหมดอายุในอนาคต, CVV อะไรก็ได้)
   - ตรวจ: คอนโซลแอดมิน → การชำระเงิน → สถานะเป็น "สำเร็จ" และโทเคนเข้ากระเป๋า · รายการค้าง กด "ถามสถานะอีกครั้ง" ได้
   - ตรวจว่า webhook ถูกเรียก: `docker compose logs backend | grep webhook`
5. ผ่านแล้วค่อยเปลี่ยนเป็น live key (`skey_...`) แล้ว `docker compose up -d backend` · ตั้ง webhook ของ live mode ด้วย (แยกจาก test)

### 3.5 CORS / ที่อยู่ API

stack นี้ให้หน้าเว็บและ API อยู่**โดเมนเดียวกัน** (Caddy แยกตาม path) — `docker-compose.yml` ตั้งให้แล้ว:

| ค่า | ค่าที่ใช้ | ตั้งที่ |
|---|---|---|
| `NEXT_PUBLIC_API_BASE` | `https://<DOMAIN>` | build arg ของ frontend (ฝังตอน build — เปลี่ยนแล้วต้อง `docker compose build frontend`) |
| `CORS_ORIGIN`, `FRONTEND_URL` | `https://<DOMAIN>` | environment ของ backend |
| `TRUST_PROXY` | `1` | มี Caddy คั่น 1 ชั้น → rate limit เห็น IP จริงของผู้ใช้ |

ถ้าแยก API ไปอีกโดเมนย่อย (เช่น `api.example.com`): ตั้ง `NEXT_PUBLIC_API_BASE=https://api.example.com`, `CORS_ORIGIN=https://example.com`
(โดเมนหลักเดียวกัน cookie แบบ `COOKIE_SAMESITE=lax` ใช้ได้ · คนละโดเมนจริง ๆ ต้อง `none` ซึ่ง Safari อาจบล็อก — ไม่แนะนำ)

### 3.6 เข้าสู่ระบบด้วย LINE / Google / Facebook (ไม่บังคับ)

ตั้งค่าเจ้าไหน ปุ่มของเจ้านั้นจึงแสดงบนหน้าล็อกอิน (ไม่ตั้ง = ซ่อน) · ใส่ค่าใน `deploy/backend.env` แล้ว `docker compose up -d backend`
`API_PUBLIC_URL` ตั้งใน `docker-compose.yml` ให้แล้ว (`https://<DOMAIN>` — ต้องเป็น origin เดียวกับ `NEXT_PUBLIC_API_BASE`)
**Callback URL** (ลงทะเบียนกับผู้ให้บริการ — ต้องตรงทุกตัวอักษร, https, ไม่มี `/` ท้าย):

| ผู้ให้บริการ | Callback URL | ค่าใน `deploy/backend.env` |
|---|---|---|
| LINE | `https://<DOMAIN>/api/auth/oauth/line/callback` | `LINE_CHANNEL_ID`, `LINE_CHANNEL_SECRET` |
| Google | `https://<DOMAIN>/api/auth/oauth/google/callback` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Facebook | `https://<DOMAIN>/api/auth/oauth/facebook/callback` | `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET` |

**LINE** (ผู้ใช้ไทยใช้มากที่สุด)
1. [LINE Developers Console](https://developers.line.biz/console/) → สร้าง Provider (ชื่อบริษัท/แบรนด์) → **Create a new channel → LINE Login**
2. App types: เลือก **Web app** · กรอกชื่อ/ไอคอน/อีเมล · ยอมรับข้อตกลง
3. แท็บ **LINE Login** → Callback URL: ใส่ `https://<DOMAIN>/api/auth/oauth/line/callback`
4. แท็บ **Basic settings** → คัดลอก **Channel ID** → `LINE_CHANNEL_ID` และ **Channel secret** → `LINE_CHANNEL_SECRET`
5. (แนะนำ) ขอสิทธิ์อีเมล: Basic settings → **OpenID Connect → Email address permission → Apply** (แนบภาพหน้านโยบายความเป็นส่วนตัวที่บอกว่าเก็บอีเมล)
   — ไม่ได้สิทธิ์นี้ก็ใช้ได้ แต่บัญชีจะไม่มีอีเมลจริง (ระบบใช้อีเมลแทน `…@users.oauth.invalid`) และผูกกับบัญชีเดิมอัตโนมัติไม่ได้
6. สถานะ channel ต้องเป็น **Published** (ตอน Developing ล็อกอินได้เฉพาะ admin/tester ของ channel)

**Google**
1. [Google Cloud Console](https://console.cloud.google.com/) → เลือก/สร้างโปรเจกต์
2. **APIs & Services → OAuth consent screen**: User type = External · ชื่อแอป, อีเมลติดต่อ, โลโก้, ลิงก์นโยบายความเป็นส่วนตัว/ข้อกำหนด · Scopes: `openid`, `email`, `profile` (ไม่ต้องผ่าน verification เพราะเป็น scope พื้นฐาน)
   แล้วกด **Publish app** (ตอน Testing ล็อกอินได้เฉพาะ test users)
3. **Credentials → Create credentials → OAuth client ID** → Application type = **Web application**
   - Authorized redirect URIs: `https://<DOMAIN>/api/auth/oauth/google/callback`
   - (Authorized JavaScript origins ไม่ต้องใส่ — ระบบแลก code ฝั่ง server)
4. คัดลอก **Client ID** → `GOOGLE_CLIENT_ID` · **Client secret** → `GOOGLE_CLIENT_SECRET`

**Facebook**
1. [Meta for Developers](https://developers.facebook.com/apps/) → **Create app** → Use case **Authenticate and request data from users with Facebook Login**
2. **Use cases → Facebook Login → Customize**: เพิ่มสิทธิ์ `email` (มี `public_profile` อยู่แล้ว)
3. **Facebook Login → Settings**: Valid OAuth Redirect URIs = `https://<DOMAIN>/api/auth/oauth/facebook/callback` · เปิด *Client OAuth login*, *Web OAuth login*, *Enforce HTTPS*, *Use Strict Mode for redirect URIs*
4. **App settings → Basic**: ใส่ Privacy Policy URL, Terms URL, User data deletion (ลิงก์หน้าวิธีลบบัญชี), หมวดหมู่, ไอคอน · คัดลอก **App ID** → `FACEBOOK_APP_ID` และ **App secret** → `FACEBOOK_APP_SECRET`
5. เปลี่ยนแอปเป็น **Live** (ตอน Development ล็อกอินได้เฉพาะคนที่มีบทบาทในแอป)

**ตรวจหลังตั้งค่า**
- `curl -s https://<DOMAIN>/api/config | grep oauthProviders` → ต้องเห็นชื่อเจ้าที่ตั้งไว้
- หน้าเว็บ → ปุ่ม "เข้าสู่ระบบด้วย LINE/Google/Facebook" → ล็อกอิน → บัญชีใหม่ต้องเจอขั้น "ยอมรับข้อกำหนด" ก่อนเข้าแอป
- ตั้งค่า → ความปลอดภัย → **ช่องทางเข้าสู่ระบบ**: เชื่อม/ยกเลิกการเชื่อม และ "ตั้งรหัสผ่าน" สำหรับบัญชีที่สมัครผ่านผู้ให้บริการ
- error `redirect_uri_mismatch` / `Invalid redirect_uri` = Callback URL ที่ลงทะเบียนไม่ตรงกับ `API_PUBLIC_URL` + path ด้านบน
- เซิร์ฟเวอร์ไม่ยอมเปิดเพราะ `API_PUBLIC_URL` = ตั้งผู้ให้บริการแล้วแต่ไม่ได้ตั้ง/ไม่ใช่ https · ตั้ง id แต่ลืม secret (หรือกลับกัน) = ขึ้นคำเตือนและปุ่มไม่แสดง
- เก็บ secret เฉพาะใน `deploy/backend.env` (อย่า commit) · เปลี่ยน secret ที่หน้าคอนโซลแล้วต้องอัปเดตค่าและรีสตาร์ต backend

ความปลอดภัย (สรุป): authorization code + PKCE + state ผูกเบราว์เซอร์ + nonce · ตรวจลายเซ็น ID token กับ JWKS ของผู้ให้บริการ ·
บัญชีแอดมินไม่ถูกผูกอัตโนมัติ และการเข้าสู่ระบบผ่านผู้ให้บริการไม่ให้สิทธิ์แอดมิน · บัญชีที่เปิด 2FA ยังต้องกรอกรหัส 2FA · รายละเอียด: `backend/README.md`

### 3.7 แจ้งเตือน Web Push (ไม่บังคับ)

ไพ่ประจำวัน / วันพระ / คืนก่อนวันพระ / ออเดอร์ในตลาด — ส่งจาก backend ตามเวลาท้องถิ่นของผู้ใช้

```bash
cd backend && npx web-push generate-vapid-keys
```

ใส่ผลใน `deploy/backend.env`: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:ops@โดเมนของคุณ` (หรือ `https://…`)
แล้ว `docker compose up -d backend` · log ตอนเปิดต้องขึ้น `แจ้งเตือน Web Push: เปิด`

- ไม่ตั้งครบ = ปิดฟีเจอร์ (หน้าเว็บซ่อนการตั้งค่าแจ้งเตือนเอง) · **ตั้งแล้วอย่าเปลี่ยนคีย์** — ทุกเครื่องที่สมัครไว้จะใช้ไม่ได้ ต้องเปิดใหม่
- private key เป็นความลับระดับเดียวกับ `JWT_SECRET` · public key หน้าเว็บอ่านจาก `/api/config` (ไม่ต้อง build ใหม่)
- ต้องเปิดผ่าน HTTPS และ service worker ทำงานเฉพาะ production build · iPhone/iPad รับได้เฉพาะเมื่อเพิ่มลงหน้าจอโฮม (iOS 16.4+)
- รันหลายเครื่องได้ — ทุกการส่งถูก "จอง" ในตาราง `push_sent` ก่อน จึงไม่ส่งซ้ำ · บริการ push ตอบ 404/410 = ลบการสมัครทิ้งเอง

## 4. HTTPS

- Caddy ขอใบรับรอง Let's Encrypt ให้เองตอนเริ่ม และต่ออายุเอง — ต้องมี DNS ชี้ถูก + พอร์ต 80/443 เปิดก่อน
- ใบรับรองเก็บใน volume `caddy_data` — **อย่าลบ** (ขอใหม่ถี่ ๆ จะติด rate limit ของ Let's Encrypt)
- ทดสอบครั้งแรกโดยไม่เสี่ยงติด limit: เพิ่ม `acme_ca https://acme-staging-v02.api.letsencrypt.org/directory` ในบล็อก `{ }` บนสุดของ `deploy/Caddyfile` ใช้งานได้แล้วค่อยเอาออก
- HSTS + CSP + security headers ส่งจาก Next.js (`next.config.mjs`) อยู่แล้ว
- ใช้ `www.` ด้วย → เปิดบล็อก `www.{$DOMAIN}` ใน `deploy/Caddyfile` (หลังตั้ง DNS ของ www แล้ว)

## 5. เปิดระบบ

```bash
docker compose up -d --build
docker compose ps                         # ทุกตัวต้อง running / healthy
curl -fsS https://<DOMAIN>/api/health     # {"ok":true,...}
docker compose logs -f backend            # ต้องไม่มี "Refusing to start" และดูคำเตือน ⚠
```

- [ ] สมัครด้วยอีเมลใน `ADMIN_EMAILS` → ยืนยันอีเมล → ล็อกอิน → เปิดคอนโซลแอดมิน
- [ ] คอนโซลแอดมิน → **สถานะระบบ**: environment = production, ฐานข้อมูล = postgres, migration ครบ, อีเมล = SMTP, การชำระเงินถูกต้อง, "ตรวจค่าตั้งค่า" ไม่มีคำเตือน
- [ ] ทดสอบ SMTP (ข้อ 3.3) และการชำระเงิน (ข้อ 3.4)
- [ ] ตั้งสำรองข้อมูลอัตโนมัติ + ซ้อมกู้ 1 ครั้ง (ข้อ 6)
- [ ] ตั้ง uptime monitor ภายนอก (ข้อ 8)

## 6. สำรองข้อมูล + ซ้อมกู้

### 6.1 สำรองอัตโนมัติ

```bash
./backend/scripts/backup.sh               # ทดลองรันมือครั้งแรก → ได้ไฟล์ใน ./backups/
ls -lh backups/
```

ได้ 2 ไฟล์ต่อรอบ (+ `.sha256`): `selene-db-<เวลา>.dump` (pg_dump custom format, บีบอัดในตัว) และ `selene-uploads-<เวลา>.tar.gz` (รูปสินค้า)
สคริปต์ตรวจว่าไฟล์อ่านกลับได้จริง (`pg_restore --list`, `gzip -t`) และลบไฟล์เก่ากว่า `KEEP_DAYS` (14) วันเอง

ตั้ง cron (`crontab -e`):

```cron
15 3 * * * cd /srv/selene && KEEP_DAYS=14 ./backend/scripts/backup.sh >> /var/log/selene-backup.log 2>&1
```

**ต้องส่งสำเนาออกนอกเครื่อง** (ดิสก์/เครื่องพัง = สำรองในเครื่องหายด้วย): ตั้ง `BACKUP_HOOK=/srv/selene-upload.sh` (ได้อาร์กิวเมนต์เป็นชื่อไฟล์ db และ uploads)
หรือเปิดบรรทัดตัวอย่าง `rclone` / `aws s3 cp` ท้าย `backup.sh` · ไฟล์สำรองมีข้อมูลผู้ใช้ทั้งหมด → เก็บแบบเข้ารหัส/จำกัดสิทธิ์

ฐานข้อมูลแบบ managed (ไม่ได้ใช้ container `db`): `BACKUP_MODE=url DATABASE_URL=postgres://... UPLOAD_DIR=/path/uploads ./backend/scripts/backup.sh`

### 6.2 ซ้อมกู้ (ทำทุกเดือน และหลังเปลี่ยนโครงสร้างใหญ่)

ซ้อมโดย**ไม่แตะข้อมูลจริง** — กู้ลงฐานข้อมูลแยกชื่อ `selene_restore_test`:

```bash
./backend/scripts/restore.sh --drill backups/selene-db-<เวลา>.dump backups/selene-uploads-<เวลา>.tar.gz
```

1. สคริปต์ตรวจ checksum → สร้าง `selene_restore_test` → `pg_restore` → พิมพ์จำนวนแถว (users, wallets, ledger, orders, payments, uploads) และ migration ล่าสุด
2. เทียบตัวเลขกับคอนโซลแอดมิน → สถานะระบบ (ต่างได้เท่าที่เกิดขึ้นหลังเวลาสำรอง)
3. ตรวจว่าไฟล์รูปใน archive มีจำนวนใกล้เคียงกับ "รูปที่อัปโหลด" ในสถานะระบบ
4. จดผล (วันที่, ไฟล์, เวลาที่ใช้กู้) ไว้ในบันทึกการดูแลระบบ แล้วลบฐานทดสอบ:
   `docker compose exec -T db psql -U selene -d postgres -c 'drop database "selene_restore_test"'`

### 6.3 กู้ของจริง (เมื่อเกิดเหตุ)

```bash
./backend/scripts/backup.sh               # สำรองสถานะปัจจุบันไว้ก่อน เผื่อต้องย้อน
./backend/scripts/restore.sh --yes backups/selene-db-<เวลา>.dump backups/selene-uploads-<เวลา>.tar.gz
```

สคริปต์หยุด backend → ลบแล้วสร้างฐานข้อมูลใหม่ → กู้ → แทนที่รูปทั้งหมด → เปิด backend กลับ
ข้อมูลหลังเวลาสำรองจะหาย — ตรวจการชำระเงินช่วงนั้นกับ Omise Dashboard แล้วกด "ถามสถานะอีกครั้ง"/เติมให้ผู้ใช้ด้วยมือ

## 7. อัปเกรด / migration

```bash
./backend/scripts/backup.sh                       # 1) สำรองก่อนทุกครั้ง
git pull                                          # 2) โค้ดใหม่
export APP_VERSION=$(git rev-parse --short HEAD)  #    (หรือแก้ APP_VERSION ใน .env)
docker compose build                              # 3) build image ใหม่ (ระบบเดิมยังรันอยู่)
docker compose up -d                              # 4) สลับ — backend รัน migration ที่ยังไม่ได้รันเองตอนเริ่ม
docker compose logs backend | grep migration      #    "migration 0xx_... applied"
```

- migration อยู่ที่ `backend/src/pg/migrations.js` — **เดินหน้าอย่างเดียว** แต่ละตัวรันใน transaction (พัง = rollback ทั้งตัว และ backend ไม่เปิด)
- ย้อนเวอร์ชัน: ถ้าเวอร์ชันใหม่มี migration แล้ว ต้องกู้จากไฟล์สำรองข้อ 1 (`restore.sh --yes`) แล้ว checkout โค้ดเก่า — โค้ดเก่าไม่รู้จักตารางใหม่
- ตรวจหลังอัปเกรด: `/api/health`, คอนโซลแอดมิน → สถานะระบบ (migration ครบ, ไม่มี error ใหม่ใน "ข้อผิดพลาดล่าสุด")
- อัปเดต image ฐาน: `docker compose pull db caddy && docker compose up -d` (PostgreSQL ขึ้นเวอร์ชันหลัก เช่น 16→17 ต้อง dump/restore — ห้ามแค่เปลี่ยน tag)
- Dependabot เปิด PR อัปเดต dependency ทุกวันจันทร์ — CI ต้องผ่านก่อน merge

## 8. log และสิ่งที่ต้องเฝ้าดู

### 8.1 ดู log

```bash
docker compose logs -f backend                   # log ของ API (JSON 1 บรรทัด/เหตุการณ์)
docker compose logs --since 1h backend | jq -c 'select(.level=="error")'
docker compose logs backend | grep '<request-id>' # ผู้ใช้แจ้ง request id (จาก error 500 / header X-Request-Id)
docker compose logs -f caddy                     # log ของ proxy (สถานะ/เวลาตอบของทุกคำขอ)
```

- รูปแบบ: `{"ts","level","msg","rid","method","path","status","ms","ip","user"}` — `LOG_FORMAT=pretty` ถ้าอยากอ่านด้วยตา
- log **ไม่มี** รหัสผ่าน / token / cookie / API key (แทนด้วย `[redacted]`) และอีเมลถูกปิดบังเป็น `a***@example.com` · id ใน path แทนด้วย `:id`
- Docker หมุนไฟล์ log ให้เอง (10 MB × 5 ไฟล์ต่อ service — ตั้งใน `docker-compose.yml`)

### 8.2 error จากหน้าเว็บ / backend

คอนโซลแอดมิน → สถานะระบบ → **ข้อผิดพลาดล่าสุด**
- **หน้าเว็บ**: หน้าพังในเบราว์เซอร์ของผู้ใช้ (error boundary ส่งรายงานสั้น ๆ: ข้อความ, stack, path, ภาษา, เวอร์ชัน — ไม่มีข้อมูลผู้ใช้)
- **เซิร์ฟเวอร์**: ทุก 5xx พร้อม request id (เอาไปค้นใน log ได้)
- error เดียวกันรวมเป็นแถวเดียว + จำนวนครั้ง · แก้แล้วกด "แก้แล้ว" (ถ้ายังเกิดอีกจะกลับมาเอง) · เก็บ 30 วัน / 1000 แบบล่าสุด

### 8.3 Sentry (ไม่บังคับ)

สร้างโปรเจกต์ใน Sentry → Settings → Client Keys (DSN) → ใส่ใน `deploy/backend.env`:

```ini
SENTRY_DSN=https://<public_key>@o123456.ingest.sentry.io/<project_id>
SENTRY_ENVIRONMENT=production
```

backend ส่งต่อทั้ง error หน้าเว็บและ 5xx ด้วย HTTP POST ธรรมดา (envelope API — ไม่ต้องลง SDK, หน้าเว็บไม่ต้องรู้ DSN)
error เดิมส่งซ้ำไม่เกิน 1 ครั้ง/10 นาที (กันโควตาหมด) · ข้อความถูกปิดบังข้อมูลก่อนส่งแล้ว · สถานะดูได้ที่บรรทัดล่างของ "ข้อผิดพลาดล่าสุด"

### 8.4 อีเมลแจ้งเตือนแอดมิน

| เหตุการณ์ | ปรับเกณฑ์ |
|---|---|
| refresh token ถูกใช้ซ้ำ (session อาจถูกขโมย) | — |
| IP เดียวกรอกรหัสผิดถี่ | `ALERT_LOGIN_FAILS=20` (ครั้ง / 10 นาที) |
| ขอถอนเงินยอดสูง | `ALERT_PAYOUT_MIN=20000` (โทเคน · 0 = ปิด) |
| ให้/ถอดสิทธิ์แอดมิน | — |
| error 5xx ถี่ | `ALERT_5XX_THRESHOLD=20` (ครั้ง / 5 นาที · 0 = ปิด) |

- ผู้รับ: `ALERT_EMAILS=ops@example.com,sec@example.com` · ไม่ตั้ง = แอดมินทุกคน · `off` = ปิด
- แต่ละประเภทส่งไม่เกิน 1 ฉบับต่อ `ALERT_THROTTLE_MIN` (15) นาที — ที่ถูกพักไว้นับรวมแล้วบอกในฉบับถัดไป
- ภาษา: ใช้ภาษาของบัญชีผู้รับ (ไม่มีบัญชี → `ALERT_LANG`, ค่าเริ่มต้นไทย)
- ทดสอบ: ล็อกอินผิดซ้ำจาก IP เดียวเกินเกณฑ์ (ตั้ง `ALERT_LOGIN_FAILS=3` ชั่วคราว) → ต้องได้อีเมล

### 8.5 สิ่งที่ต้องเฝ้าดู

| ดูอะไร | ที่ไหน | ผิดปกติเมื่อ |
|---|---|---|
| เว็บยังตอบ | uptime monitor ภายนอก (UptimeRobot / Better Stack) ยิง `https://<DOMAIN>/api/health` ทุก 1–5 นาที | ไม่ตอบ 200 |
| container | `docker compose ps` | ไม่ใช่ `healthy` / restart วน |
| error | สถานะระบบ → ข้อผิดพลาดล่าสุด · อีเมล `error_spike` | มีแบบใหม่หลัง deploy |
| ฐานข้อมูล | สถานะระบบ → latency, migration | latency > 200 ms ต่อเนื่อง / migration ค้าง |
| งานตามเวลา | สถานะระบบ → งานเบื้องหลัง | ✕ ต่อเนื่อง |
| ยอดเงิน | คอนโซลแอดมิน → ตรวจยอดเงิน | มีบัญชีไม่ตรงกับ ledger |
| การชำระเงินค้าง | คอนโซลแอดมิน → การชำระเงิน | pending นานผิดปกติ (webhook ไม่มา) |
| ความปลอดภัย | แท็บการเข้าสู่ระบบ (IP ที่ผิดบ่อย) · บันทึกการตรวจสอบ · อีเมลแจ้งเตือน | refresh reuse / login burst |
| ดิสก์ | `df -h` · `docker system df` | ใช้ > 80% (log, backups, รูป) |
| สำรองข้อมูล | `tail /var/log/selene-backup.log` · `ls -lt backups/ \| head` | ไม่มีไฟล์ใหม่ใน 24 ชม. |
| ใบรับรอง HTTPS | Caddy ต่ออายุเอง · `docker compose logs caddy \| grep -i error` | error ACME |

## 9. รันหลายเครื่อง (เมื่อโตขึ้น)

- ตัวนับ rate limit อยู่ในตาราง `rate_limits` เป็นค่าเริ่มต้น (`RATE_LIMIT_STORE=pg`) ทุกเครื่องจึงนับรวมกันอยู่แล้ว — อย่าตั้งเป็น `memory` เมื่อรันหลายเครื่อง
- การล็อกบัญชีเมื่อกรอกรหัสผิด, ตัวพักอีเมลแจ้งเตือน, error ที่เก็บไว้ อยู่ในฐานข้อมูลอยู่แล้ว
- รูปที่อัปโหลดอยู่บนดิสก์ (`/app/uploads`) → ทุกเครื่องต้องเห็นโฟลเดอร์เดียวกัน (NFS/volume ร่วม) หรือย้ายไป object storage
- `error_spike` นับต่อโปรเซส (เกณฑ์เป็นของแต่ละเครื่อง)

## 10. ตัวแปรใหม่ของงานดูแลระบบ (สรุป)

| ตัวแปร | ค่าเริ่มต้น | ใช้ทำอะไร |
|---|---|---|
| `LOG_FORMAT` | `json` (production) / `pretty` | รูปแบบ log |
| `RATE_LIMIT_STORE` | `pg` | `memory` = นับแยกต่อโปรเซส (เครื่องเดียวเท่านั้น) |
| `SENTRY_DSN`, `SENTRY_ENVIRONMENT` | — | ส่ง error ต่อไป Sentry |
| `APP_VERSION` | — | เวอร์ชันของ backend (release ใน Sentry) |
| `ALERT_EMAILS` | แอดมินทุกคน | ผู้รับอีเมลแจ้งเตือน (`off` = ปิด) |
| `ALERT_THROTTLE_MIN` | `15` | ระยะพักต่อประเภท |
| `ALERT_LOGIN_FAILS` | `20` | เกณฑ์กรอกรหัสผิด / IP / 10 นาที |
| `ALERT_PAYOUT_MIN` | `20000` | เกณฑ์ถอนเงิน (โทเคน) |
| `ALERT_5XX_THRESHOLD` | `20` | เกณฑ์ 5xx / 5 นาที |
| `ALERT_LANG` | `th` | ภาษาอีเมลของผู้รับที่ไม่มีบัญชี |
| `NEXT_PUBLIC_APP_VERSION` (frontend, build) | เวอร์ชันใน `package.json` | เวอร์ชันในรายงาน error ของหน้าเว็บ |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | — | แจ้งเตือน Web Push (ข้อ 3.7) · `npx web-push generate-vapid-keys` |
| `PUSH_ENDPOINT_HOSTS` | FCM / Mozilla / Windows / Apple | บริการ push ที่ยอมส่งไป (กัน SSRF) |
| `PUSH_TICK_MS` | `60000` | รอบของตัวตั้งเวลาแจ้งเตือน |
