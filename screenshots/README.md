# 📸 Screenshots — Selene

แคปหน้าจอทุกหน้าอัตโนมัติ **ทั้งธีมสว่างและมืด** (ไม่ต้องเปิด backend — สคริปต์จำลอง API ให้แล้ว)

## วิธีใช้ (ใช้ Edge/Chrome ที่มีในเครื่องอยู่แล้ว — ไม่ต้องโหลดเบราว์เซอร์เพิ่ม)

ต้องเปิด dev server ของ Next.js ค้างไว้ก่อน แล้วค่อยรันสคริปต์ในอีกเทอร์มินัล

```powershell
# เทอร์มินัลที่ 1 — เปิดแอปไว้ที่ http://localhost:3000
cd "D:\Users\zen\project test 1"
npm run dev
```

```powershell
# เทอร์มินัลที่ 2 — แคปรูป
cd "D:\Users\zen\project test 1\screenshots"
npm install
node capture.mjs
```

> ℹ️ **สำคัญ:** รูปจะเกิดขึ้น **หลังรัน `node capture.mjs`** เท่านั้น — ถ้ายังไม่รัน โฟลเดอร์จะว่าง
> เครื่องต้องมี Microsoft Edge หรือ Google Chrome (Windows 11 มี Edge อยู่แล้ว)
> ถ้าแอปรันที่พอร์ตอื่น ตั้ง `SELENE_URL` ได้ เช่น `$env:SELENE_URL="http://localhost:3001"`

ระหว่างรันจะเห็น `✓ light 01-login`, `✓ dark 09-admin` ... ไล่ไปเรื่อย ๆ
เสร็จแล้วรูปอยู่ใน:
- `screenshots/light/` — ธีมสว่าง
- `screenshots/dark/`  — ธีมมืด

ถ้าบรรทัดไหนขึ้น `✗` = หน้านั้นแคปพลาด (ข้ามไป) — ลองรันใหม่ หรือเพิ่มเวลา `waitForTimeout`

## หน้าที่แคป (ต่อธีม)

| ไฟล์ | หน้าจอ |
|---|---|
| `01-login` | หน้าเข้าสู่ระบบ |
| `02-home-tarot` | หน้าแรก (ไพ่ทาโร่) |
| `03-reading` | เปิดไพ่แล้ว (ผลการดูดวง) |
| `04-ai-reading` | คำทำนายจาก AI |
| `05-playing-cards` | โหมดไพ่ป๊อก |
| `06-birthday` | โหมดวันเกิด (ฟอร์ม) |
| `07-birthday-result` | ผลดูดวงวันเกิด |
| `08-settings` | หน้าตั้งค่า |
| `09-admin` | แดชบอร์ดแอดมิน |

## ปรับแต่ง
- เปลี่ยนภาษา: แก้ `const LANG = "th"` เป็น `"en"` ใน `capture.mjs`
- ถ้าหน้าไหนแคปพลาด (timeout) สคริปต์จะข้ามและทำหน้าอื่นต่อ แล้วขึ้น `✗` — ลองเพิ่มเวลา `waitForTimeout` ในขั้นตอนนั้น
