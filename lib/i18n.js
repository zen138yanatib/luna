/* =====================================================================
   i18n — ภาษาที่รองรับ + ตัวช่วยเลือกข้อความ
   ---------------------------------------------------------------------
   • พจนานุกรมทุกไฟล์ (UI_TEXT, AUTH_TEXT …) ห่อด้วย withLangs() —
     ภาษาจีน/ญี่ปุ่นถูกผสมทับภาษาอังกฤษแบบลึก คีย์ไหนยังไม่แปลจึงตกไปเป็นอังกฤษ
     แทนที่จะเป็น undefined แล้วหน้าพัง
   • ข้อมูลรายชิ้น (ไพ่ บทสวด สัตว์ประจำวันเกิด …) เป็นรูป { th, en, zh?, ja? }
     → อ่านผ่าน tr(item, lang)
   ===================================================================== */

export const LANGS = ["th", "en", "zh", "ja"];
export const DEFAULT_LANG = "th";

// label = ชื่อภาษาในภาษานั้นเอง (ผู้ใช้หาภาษาตัวเองเจอแม้อ่านภาษาปัจจุบันไม่ออก)
export const LANG_META = {
  th: { label: "ไทย", short: "TH", locale: "th-TH", html: "th", ai: "Thai" },
  en: { label: "English", short: "EN", locale: "en-GB", html: "en", ai: "English" },
  zh: { label: "简体中文", short: "中文", locale: "zh-CN", html: "zh-Hans", ai: "Simplified Chinese" },
  ja: { label: "日本語", short: "日本語", locale: "ja-JP", html: "ja", ai: "Japanese" },
};

export const isLang = (l) => LANGS.includes(l);
export const normLang = (l) => (isLang(l) ? l : DEFAULT_LANG);
export const localeOf = (lang) => (LANG_META[lang] || LANG_META.en).locale;
// ภาษาที่ไม่ใช่ตัวอักษรละติน — ใช้ระยะบรรทัดสูงกว่า และไม่แปลงเป็นตัวพิมพ์ใหญ่/ถ่างตัวอักษร
export const isLatin = (lang) => lang === "en";

// เดาภาษาจากเบราว์เซอร์ (ใช้ครั้งแรกที่เข้าเว็บเท่านั้น)
export function detectLang(list) {
  for (const raw of list || []) {
    const l = String(raw).toLowerCase();
    if (l.startsWith("th")) return "th";
    if (l.startsWith("zh")) return "zh";
    if (l.startsWith("ja")) return "ja";
    if (l.startsWith("en")) return "en";
  }
  return DEFAULT_LANG;
}

// เลือกภาษาจาก header Accept-Language (ฝั่ง server — หน้าสาธารณะ /shop /product)
// เช่น "ja,en-US;q=0.8,th;q=0.6" → "ja" · เรียงตามค่า q ก่อน แล้วตามลำดับที่เขียนมา · ไม่ตรงเลย = ไทย
export function langFromAcceptLanguage(header) {
  const list = String(header || "")
    .split(",")
    .slice(0, 20)
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((x) => /^\s*q=([\d.]+)/.exec(x)).find(Boolean);
      return { tag, q: q ? Number(q[1]) : 1, i };
    })
    .filter((x) => x.tag && x.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i)
    .map((x) => x.tag);
  return detectLang(list);
}

const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function merge(base, over) {
  if (over === undefined) return base;
  if (isPlain(base) && isPlain(over)) {
    const out = { ...base };
    for (const k of Object.keys(over)) out[k] = merge(base[k], over[k]);
    return out;
  }
  return over;
}

// เติม zh / ja ให้ครบทุกคีย์ (ผสมทับภาษาอังกฤษ) — คืนพจนานุกรมตัวเดิม
export function withLangs(dict) {
  for (const l of ["zh", "ja"]) dict[l] = merge(dict.en, dict[l]);
  return dict;
}

// ข้อความรายชิ้น { th, en, zh, ja } → ภาษาที่ขอ หรือภาษาอังกฤษ หรือไทย
export function tr(obj, lang) {
  if (obj == null) return "";
  if (typeof obj !== "object") return obj;
  return obj[lang] ?? obj.en ?? obj.th ?? "";
}
