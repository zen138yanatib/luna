# ✦ Selene ✦

แอปดูดวงใต้แสงจันทร์ — ไพ่ทาโร่ · ไพ่ป๊อก · เลขวันเดือนปีเกิด พร้อมคำทำนายจาก AI
รองรับสองภาษา (ไทย/อังกฤษ) และสองธีม (สว่าง/มืด)

**Frontend:** Next.js 14.2 (App Router) + Tailwind CSS 3.4 · JavaScript (JSX)
**Backend:** Express + JWT (โฟลเดอร์ `backend/`)

---

# วิธีรันแอป (ละเอียด)

แอปนี้มีสองส่วนที่ต้อง **เปิดพร้อมกัน**

| ส่วน | โฟลเดอร์ | พอร์ต | หน้าที่ |
|---|---|---|---|
| Frontend | ราก (`.`) | **3000** | หน้าเว็บที่ผู้ใช้เห็น |
| Backend | `backend/` | **8787** | ล็อกอิน · เก็บสถิติ · ต่อ Claude API |

> ถ้าเปิดแค่ frontend จะเห็นหน้าล็อกอิน แต่เข้าระบบไม่ได้
> (ขึ้นข้อความ *"เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ — เปิด backend อยู่หรือเปล่า?"*)

---

## 0. สิ่งที่ต้องมีก่อน

- **Node.js 18.17 ขึ้นไป** — เช็คด้วย `node -v`
  (โปรเจกต์นี้ตรึงไว้ที่ Next 14.2 + Tailwind 3.4 เพราะเครื่องที่พัฒนาใช้ Node 18.17.0
  ถ้าอัปเป็น Node 20+ แล้วอยากขยับเป็น Next 15 / Tailwind 4 ก็ทำได้ภายหลัง)
- **npm** (ติดมากับ Node อยู่แล้ว)

---

## 1. ติดตั้งครั้งแรก (ทำครั้งเดียว)

เปิด PowerShell แล้วรันทีละบล็อก

```powershell
# 1.1 ติดตั้ง dependency ของ frontend
cd "D:\Users\zen\selene"
npm install
```

```powershell
# 1.2 ติดตั้ง dependency ของ backend
cd "D:\Users\zen\selene\backend"
npm install
```

```powershell
# 1.3 สร้างไฟล์ตั้งค่าของ backend จากตัวอย่าง
cd "D:\Users\zen\selene\backend"
Copy-Item .env.example .env
```

เปิด `backend\.env` แล้วใส่ค่าอย่างน้อยสองตัวนี้

```ini
# จำเป็น — ใช้เซ็น JWT (ใส่ข้อความสุ่มยาว ๆ อะไรก็ได้)
JWT_SECRET=เปลี่ยนเป็นข้อความสุ่มยาว ๆ ของคุณเอง

# ใส่ถ้าอยากให้ปุ่ม "ให้ AI ทำนาย" ใช้งานได้ (ไม่ใส่ก็ใช้ฟีเจอร์อื่นได้ครบ)
ANTHROPIC_API_KEY=sk-ant-...
```

รายละเอียดค่าอื่น ๆ (จำกัดโควตาต่อวัน, CORS, บัญชีแอดมินเริ่มต้น) ดูใน `backend/README.md`

---

## 2. รันแอป (ทำทุกครั้ง)

ต้องเปิด **สองเทอร์มินัลแยกกัน** และ **เปิดค้างไว้ทั้งคู่**

### เทอร์มินัลที่ 1 — Backend

```powershell
cd "D:\Users\zen\selene\backend"
npm run dev
```

รอจนขึ้นข้อความนี้ แปลว่าพร้อมแล้ว

```
✦ Selene backend running on http://localhost:8787
  ✦ สร้างบัญชีแอดมินให้แล้ว → admin / admin  (⚠ เปลี่ยนก่อนใช้จริง)
```

### เทอร์มินัลที่ 2 — Frontend

```powershell
cd "D:\Users\zen\selene"
npm run dev
```

รอจนขึ้น

```
▲ Next.js 14.2.15
- Local:  http://localhost:3000
✓ Ready
```

### เปิดใช้งาน

เปิดเบราว์เซอร์ไปที่ <http://localhost:3000>
เข้าสู่ระบบด้วยบัญชีเริ่มต้น

| ช่อง | ค่า |
|---|---|
| อีเมล | `admin` |
| รหัสผ่าน | `admin` |

> ⚠️ บัญชีนี้มีไว้ทดสอบเท่านั้น เปลี่ยนได้ผ่าน `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`
> หรือปิดการสร้างอัตโนมัติด้วย `SEED_ADMIN=off` ใน `backend/.env`

### ปิดแอป

กด `Ctrl + C` ในทั้งสองเทอร์มินัล

---

## 3. สมัครบัญชีใหม่เอง (ทางเลือก)

โหมดสาธิตยัง **ไม่มีเซิร์ฟเวอร์ส่งอีเมล** ระบบจึงแสดงลิงก์ยืนยันบนหน้าจอแทน

1. กดแท็บ **ลงทะเบียน** → กรอกชื่อ · อีเมล · รหัสผ่าน
   (รหัสผ่านต้อง **8 ตัวขึ้นไป มีพิมพ์ใหญ่ พิมพ์เล็ก และตัวเลข** เช่น `Selene1234`)
2. ระบบเด้งกลับหน้าเข้าสู่ระบบ พร้อมลิงก์ **"ยืนยันอีเมล ↗"**
3. กดลิงก์นั้น → ขึ้น *"ยืนยันอีเมลแล้ว กรุณาเข้าสู่ระบบ ✦"*
4. เข้าสู่ระบบตามปกติ

ลืมรหัสผ่านก็ทำนองเดียวกัน — กด **ลืมรหัสผ่าน?** แล้วใช้ลิงก์ที่ขึ้นบนหน้าจอ

---

## 4. คำสั่งทั้งหมด

### Frontend (รากโปรเจกต์)

| คำสั่ง | ทำอะไร |
|---|---|
| `npm run dev` | รัน dev server พร้อม hot reload → <http://localhost:3000> |
| `npm run build` | build เวอร์ชัน production ลงโฟลเดอร์ `.next/` |
| `npm start` | รันเวอร์ชันที่ build แล้ว (ต้อง `npm run build` ก่อน) |
| `npm run lint` | ตรวจโค้ดด้วย ESLint |
| `node scripts/i18n-check.mjs` | ตรวจคำแปล: ทุกภาษามีคีย์ครบ ไม่มีอักษรไทยหลุดในจีน/ญี่ปุ่น |
| `node scripts/i18n-packs-verify.mjs` | ตรวจระบบแยกภาษา: bundle ที่ตัด zh/ja + แพ็กภาษา = ต้นฉบับทุกตัวอักษร |

### Backend (`backend/`)

| คำสั่ง | ทำอะไร |
|---|---|
| `npm run dev` | รันพร้อม `--watch` (แก้โค้ดแล้ว restart เอง) |
| `npm start` | รันแบบธรรมดา |
| `npm test` | เทสต์ทั้งหมดของ backend (ฐานข้อมูลในหน่วยความจำ) |

### เทสต์ E2E ด้วยเบราว์เซอร์จริง (`e2e/`)

| คำสั่ง | ทำอะไร |
|---|---|
| `npm install` | ครั้งแรกครั้งเดียว (playwright-core + axe-core — ใช้ Edge/Chrome ที่มีในเครื่อง) |
| `npm test` | build แล้วเปิด backend + หน้าเว็บให้เอง → สมัคร/ยืนยัน/ล็อกอิน/2FA, ทุกหมวดบน iPhone/iPad/คอม ทั้งสองธีม, ทุกภาษา, ตลาด, แอดมิน, accessibility (axe WCAG 2.1 AA) |
| `npm run test:nobuild` | เหมือนข้างบนแต่ใช้ build เดิม |
| `node run.mjs --only=market` | รันเฉพาะไฟล์ที่ชื่อมีคำนี้ |

พอร์ต 8790 / 3290 ต้องว่าง (ตั้ง `E2E_API_PORT` / `E2E_APP_PORT` ได้) · รูปตอนเทสต์อยู่ที่ `e2e/artifacts/`

### ภาษา (ไทย / English / 中文 / 日本語)

ข้อความทุกภาษาอยู่ในไฟล์ `lib/*Text.js` (และข้อมูลไพ่/บทสวดใน `lib/`) แบบ `{ en, th, zh, ja }` — แก้ที่นั่นที่เดียว
ตอน build production คำแปลจีน/ญี่ปุ่นถูกแยกออกจาก bundle หลักอัตโนมัติ (`scripts/i18n-strip-loader.cjs`)
และโหลดเฉพาะเมื่อผู้ใช้เลือกภาษานั้น (`lib/langpacks/` สร้างใหม่ทุกครั้งที่ build — ไม่ต้อง commit)
ข้อจำกัดเดียว: ฟังก์ชันในคำแปล (เช่น `count: (n) => ...`) ต้องไม่อ้างตัวแปรอื่นในไฟล์ — ถ้าอ้าง build จะแจ้งตำแหน่งให้แก้

---

## 5. ชี้ frontend ไป backend ตัวอื่น

ค่าเริ่มต้นคือ `http://localhost:8787` ถ้าจะเปลี่ยน ให้สร้างไฟล์ `.env.local` ที่ราก

```ini
NEXT_PUBLIC_API_BASE=https://api.example.com
```

แล้ว **restart** `npm run dev` (ตัวแปร `NEXT_PUBLIC_*` ถูกฝังตอน build)

อย่าลืมตั้ง `CORS_ORIGIN` ใน `backend/.env` ให้ตรงกับโดเมนของ frontend ด้วย

> ขึ้นระบบจริง (Docker + PostgreSQL + Caddy/HTTPS, สำรองข้อมูล, log, แจ้งเตือน) ดู **[DEPLOY.md](DEPLOY.md)**

ตัวแปรอื่นของ frontend (ดูตัวอย่างใน `.env.example` ที่ราก)

| ตัวแปร | ใช้ทำอะไร |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | โดเมนจริงของหน้าเว็บ เช่น `https://selene.example.com` — ใช้ทำ canonical, OpenGraph, `robots.txt`, `sitemap.xml` (ไม่ตั้ง = `http://localhost:3000`) |
| `API_INTERNAL_BASE` | (ไม่บังคับ) ที่อยู่ backend ที่ **server ของ Next** เรียกตอนเรนเดอร์หน้าร้าน/สินค้าสาธารณะ เช่น `http://backend:8787` ในเครือข่ายภายใน — ไม่ตั้ง = ใช้ `NEXT_PUBLIC_API_BASE` |

### หน้าสาธารณะ + แอปที่ติดตั้งได้ (PWA)

- `/shop/<slug>` และ `/product/<id>` — หน้าร้าน/สินค้าที่แชร์ลิงก์ได้ ไม่ต้องล็อกอิน (เรนเดอร์ฝั่ง server, มีรูปพรีวิว OpenGraph)
  ภาษาเลือกจาก `?lang=th|en|zh|ja` หรือ `Accept-Language` · ปุ่ม "เปิดใน Selene" พาเข้าแอป (ล็อกอินก่อน แล้วเปิดสินค้านั้น)
  ข้อมูลมาจาก `GET /api/market/public/*` — เฉพาะร้านที่อนุมัติ + สินค้าที่เปิดขาย, จำกัดความถี่ต่อ IP (`MARKET_PUBLIC_RATE_MAX` ใน `backend/.env`, ค่าเริ่มต้น 300/นาที)
- ลิงก์ตรงเข้าส่วนต่าง ๆ ของแอป: `/?section=chat|poker|birthday|phone|prayer|market`, `/?product=<id>`, `/?shop=<slug>`
- service worker (`public/sw.js`) ลงทะเบียนเฉพาะ `npm run build && npm start` (ไม่ทำงานตอน `npm run dev`) —
  ไม่แคช `/api/*` หรือคำขอที่มี Authorization เด็ดขาด · ไอคอนแอปอยู่ที่ `public/icons/` (สร้างจาก `app/icon.svg`)

---

## 6. แก้ปัญหาที่เจอบ่อย

| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| ขึ้น *"เชื่อมต่อเซิร์ฟเวอร์ไม่ได้"* ตอนล็อกอิน | ยังไม่ได้เปิด backend — กลับไปทำขั้นตอน **เทอร์มินัลที่ 1** |
| `Error: listen EADDRINUSE :::3000` | พอร์ตถูกใช้อยู่ ปิดโปรเซสเดิม หรือรัน `npm run dev -- -p 3001` |
| `EADDRINUSE :::8787` | มี backend ค้างอยู่ — `Get-Process node \| Stop-Process -Force` แล้วเปิดใหม่ |
| `EPERM: operation not permitted, open '.next\trace'` ตอน build | dev server ยังรันอยู่ ปิดก่อนแล้วค่อย `npm run build` |
| ปุ่ม **ให้ AI ทำนาย** ขึ้น error | ยังไม่ได้ใส่ `ANTHROPIC_API_KEY` ใน `backend/.env` |
| ล็อกอินผิดหลายครั้งแล้วโดนบล็อก | ระบบล็อกบัญชี ~10 วินาที รอแล้วลองใหม่ |
| อยากล้างข้อมูลผู้ใช้ทั้งหมด | ลบไฟล์ `backend/data/db.json` แล้ว restart backend |
| แก้โค้ดแล้วหน้าเว็บไม่เปลี่ยน | ลบโฟลเดอร์ `.next` แล้วรัน `npm run dev` ใหม่ |

---

## 7. แคปหน้าจออัตโนมัติ

```powershell
cd "D:\Users\zen\selene\screenshots"
npm run shots
```

ได้รูปทุกหน้า ทั้งธีมสว่างและมืด ใน `screenshots/light/` และ `screenshots/dark/`
สคริปต์เปิด backend + หน้าเว็บจริงและใส่ข้อมูลตัวอย่างให้เอง (ไม่ต้องเปิดอะไรไว้ก่อน) — รายละเอียดใน `screenshots/README.md`

---

# โครงสร้างโปรเจกต์

```
app/
  layout.jsx        โครงหน้า + ฟอนต์ (next/font) + สคริปต์ตั้งธีมก่อนวาดหน้าจอ
  page.jsx          ห่อด้วย AppProvider / AuthProvider
  globals.css       โทเคนสีของธีม (CSS variables) + ส่วนที่ Tailwind ทำไม่ได้
  icon.svg          favicon
components/
  Selene.jsx        ประกอบทุกอย่างเข้าด้วยกัน
  AuthGate.jsx      ม่านล็อกอิน / ลงทะเบียน / ลืมรหัส / ตั้งรหัสใหม่
  AuthAura.jsx      ออร่าเบื้องหลังการ์ดล็อกอิน (ดวงเรืองแสง · ดาว · พระจันทร์)
  Background.jsx    จุดดาวพื้นหลัง + ดาวระยิบ/ประกาย/ดาวตก ขอบซ้าย-ขวา
  TopControls.jsx   user chip · ปุ่มแอดมิน · ตั้งค่า · สลับภาษา
  DeckBar.jsx       เลือกสำรับ: ทาโร่ / ไพ่ป๊อก / วันเกิด
  Hero.jsx          หัวเรื่องที่เปลี่ยนตามสำรับ
  ReadingSection.jsx  คุมรอบดูดวง: สับ → กางพัด → เลือก → พลิก
  FanPicker.jsx     อนิเมชันสับไพ่ + กองไพ่รูปพัด (คำนวณตำแหน่งตามความกว้างจอ)
  ReadingCard.jsx   การ์ดพลิก 3 มิติ (หน้า/หลัง)
  AiSection.jsx     สตรีมคำทำนายจาก Claude
  BirthdaySection.jsx / BirthCalendar.jsx   ดูดวงวันเกิด + ปฏิทิน
  SettingsModal.jsx / AdminModal.jsx        ตั้งค่า · แดชบอร์ดแอดมิน
context/
  AppContext.jsx    ภาษา · ธีม · สำรับที่เลือก · โมเดล AI (จำใน localStorage)
  AuthContext.jsx   ผู้ใช้ · session · ลิงก์ยืนยัน/รีเซ็ตจาก URL
lib/
  tarotDeck.js      ไพ่ทาโร่ 22 ใบ + ป้ายตำแหน่ง
  pokerDeck.js      ไพ่ป๊อก 34 ใบ (A, 7–K ทุกดอก + โจ๊กเกอร์ 2)
  birthday.js       สูตรเลข 3 หลัก + ตาราง 8 สัตว์
  uiText.js / authText.js / adminText.js    ข้อความสองภาษา
  api.js            เรียก backend + ต่ออายุ token อัตโนมัติ
  config.js         ที่อยู่ API + คีย์ localStorage
public/assets/      รูปไพ่ทาโร่ (Rider–Waite) และไพ่ป๊อก
backend/            Express API — auth, สถิติ, proxy ไป Claude
screenshots/        สคริปต์แคปหน้าจออัตโนมัติ
```

---

# บันทึกการแปลงจาก vanilla JS → Next.js + Tailwind

เดิมโปรเจกต์นี้เป็น HTML/CSS/JS ล้วน เปิดผ่าน Live Server
แปลงเป็น Next.js App Router + Tailwind CSS โดย **ฟีเจอร์และหน้าตาเหมือนเดิมทุกอย่าง**

## ไฟล์ไหนกลายเป็นอะไร

| เดิม | ใหม่ |
|---|---|
| `index.html` | `app/layout.jsx` + `app/page.jsx` |
| `style.css` (3027 บรรทัด) | คลาส Tailwind + `app/globals.css` (~180 บรรทัด) |
| `script.js` / `auth.js` / `admin.js` / `birthday.js` | 14 ไฟล์ใน `components/` + 2 context |
| `cards.js` / `poker.js` | `lib/tarotDeck.js` / `lib/pokerDeck.js` |
| `assets/` | `public/assets/` |
| `backend/` | **ไม่แตะเลย** |

## แนวทางสไตล์

Tailwind รับหมดทั้ง layout · สี · ตัวอักษร · hover/active · responsive
เหลือไว้ใน `app/globals.css` แค่ 4 อย่างที่ Tailwind เขียนแล้วอ่านยากกว่า

1. **โทเคนสีของธีม** — เป็น CSS variable ที่ `:root` และ `html.dark`
   แล้ว `tailwind.config.js` อ้างถึง จึงเปลี่ยนธีมทั้งแอปได้โดยไม่ต้องเขียน `dark:` ทุกจุด
2. **`transform-style: preserve-3d` / `backface-visibility`** ของการ์ดที่พลิกได้
3. **สูตร `transform` ของไพ่ในกองรูปพัด** ที่รับค่า `--x` / `--y` / `--rot` รายใบ
4. **คีย์เฟรม `riffle`** ของอนิเมชันสับไพ่ (ต้องใช้ `--x` / `--r` ต่างกันรายใบ)

คีย์เฟรมอื่น ๆ (ดาวระยิบ · ดาวตก · แจกไพ่ · ออร่าหน้าล็อกอิน ฯลฯ) อยู่ใน
`tailwind.config.js` เรียกใช้ผ่านคลาส `animate-*` ได้เลย

### สองอย่างที่ยุบ CSS เดิมหายไปเยอะ

- **ดาว / ประกาย / ดาวตก** — เดิมเป็นกฎ `:nth-child` ยาวราว 400 บรรทัด
  ตอนนี้เป็น array ข้อมูลใน `Background.jsx` และ `AuthAura.jsx` แล้วส่งเข้า inline style
- **ฟอนต์ไทย** — เดิมมีกฎ `body.th .xxx { font-family }` ราว 40 selector
  ตอนนี้กอง font stack เป็น `Playfair Display → Trirong` และ `EB Garamond → Noto Serif Thai`
  เบราว์เซอร์จะตกไปใช้ฟอนต์ไทยเองทีละอักขระ (ฟอนต์ละตินไม่มีอักขระไทย)

## จุดที่ต่างจากเดิม (ตั้งใจ)

1. **ภาษาเริ่มต้น** — เดิมหน้าหลักเปิดมาเป็นอังกฤษเสมอ ส่วนการ์ดล็อกอินจำภาษาไว้
   (ทำให้สองส่วนไม่ตรงกัน) ตอนนี้ทั้งคู่อ่าน `tarot_lang` ตัวเดียวกัน
2. **ช่องกรอก Claude API key ในหน้าตั้งค่า** — เดิมมีอยู่ใน DOM แต่ `script.js` ซ่อนไว้
   เพราะ key ย้ายไปอยู่ฝั่ง server แล้ว ตอนนี้ตัดออกเลย (ผลลัพธ์ที่เห็นเหมือนเดิม)
3. **ของที่เพิ่มเข้ามา** — สคริปต์ตั้งธีมก่อนหน้าจอวาด (ไม่เห็นธีมสว่างวาบตอนโหลดในโหมดมืด),
   favicon, `README.md` ที่ราก, ESLint

## ตรวจแล้วว่าใช้งานได้จริง

รันคู่กับ backend จริง (บัญชี `admin` / `admin`) ผ่านทุกข้อ

- ล็อกอินผิด → ขึ้น error · รหัสอ่อน → ขึ้นนโยบายรหัสผ่าน · ลืมรหัสผ่าน → ได้ลิงก์รีเซ็ต
- ล็อกอินสำเร็จ → ม่านปิด · มี user chip · ปุ่ม Admin โผล่ · เก็บ token
- รีโหลดแล้ว session ยังอยู่ · ออกจากระบบล้าง token และยังจำอีเมลไว้
- ไพ่ 1 ใบ / 3 ใบ (อดีต · ปัจจุบัน · อนาคต) · ไพ่กลับหัวหมุน 180°
  · hover ยกไพ่ในกองขึ้น (z-index 999) แล้วคลิกได้
- ไพ่ป๊อก · วันเกิด (ปฏิทิน → เลข 3 หลัก → ตาราง 8 สัตว์) · AI streaming
  · หน้าตั้งค่า · แดชบอร์ดแอดมินกับข้อมูลจริง
- สลับภาษา / ธีม จำได้หลังรีโหลด · ไม่มี console error
- `npm run build` และ `npm run lint` ผ่านสะอาด

## หมายเหตุ

- Commit ก่อนแปลง (`6e58d24`) เก็บโค้ดเดิมไว้ครบ รวมของที่ยังไม่ได้ commit
  (`style.css` +1846 บรรทัด, `birthday.js` +730 บรรทัด) — ย้อนกลับได้
- `screenshots/capture.mjs` อัปเดตให้ยิงไปที่ dev server แล้ว (ต้องเปิด `npm run dev` ค้างไว้ก่อน)
- ช็อต `03-reading` / `04-ai-reading` ในสคริปต์แคปเคยพลาดเพราะไพ่ในพัดบังกัน
  (ของเดิมก็พลาด — ดูได้จากรูปที่หายไปใน `screenshots/light`)
  แก้แล้วโดยคลิกใบท้ายสุดที่อยู่บนสุดของกอง
