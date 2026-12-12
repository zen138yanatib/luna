// โหลดคำแปลจีน/ญี่ปุ่นเมื่อจำเป็น (production เท่านั้น — ตอนพัฒนาไฟล์ข้อความมีครบทุกภาษาอยู่แล้ว)
// ------------------------------------------------------------------------------------------
// scripts/i18n-strip-loader.cjs ตัดคีย์ zh / ja ออกจากไฟล์ข้อความใน bundle แล้วเรียก __registerI18n
// ensureLang("zh") → โหลด lib/langpacks/zh/<module>.js ของทุกไฟล์ที่ลงทะเบียน แล้วเติมค่ากลับตามเส้นทาง
// ไฟล์ที่โหลดทีหลัง (เช่น คอนโซลแอดมิน) ลงทะเบียนตอนโหลด → เติมให้อัตโนมัติ แล้วแจ้งให้หน้าจอวาดใหม่

const PACK_LANGS = new Set(["zh", "ja"]);
const registry = new Map(); // module → () => ({ ชื่อตัวแปรระดับบน: ค่า })
const applied = { zh: new Set(), ja: new Set() };
const inflight = new Map(); // `${lang}/${mod}` → Promise
const listeners = new Set();
let current = null;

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

function apply(roots, entries) {
  for (const [path, value] of entries) {
    let o = roots;
    for (let i = 0; i < path.length - 1 && o != null; i++) o = o[path[i]];
    if (o == null || typeof o !== "object") continue;
    const k = path[path.length - 1];
    // พจนานุกรม { en, th, zh, ja }: เติมทับภาษาอังกฤษ (คีย์ที่ยังไม่แปลจะเป็นอังกฤษ — เหมือน withLangs)
    // ต้องสร้าง object ใหม่เสมอ ห้ามแก้ของเดิม เพราะ zh ที่ถูกตัดชี้ไปที่ object ภาษาอังกฤษตัวเดียวกัน
    o[k] = isPlain(o.en) && isPlain(value) ? merge(o.en, value) : value;
  }
}

function load(lang, mod) {
  const key = `${lang}/${mod}`;
  if (applied[lang].has(mod)) return Promise.resolve();
  if (!inflight.has(key)) {
    inflight.set(
      key,
      import(`./langpacks/${lang}/${mod}.js`)
        .then((m) => {
          apply(registry.get(mod)(), m.default);
          applied[lang].add(mod);
        })
        .catch((err) => {
          // โหลดแพ็กไม่สำเร็จ (เช่น ออฟไลน์) → ยังใช้ภาษาอังกฤษไปก่อน ลองใหม่ครั้งหน้าที่เลือกภาษา
          console.warn("[i18n] language pack failed:", key, err?.message || err);
        })
        .finally(() => inflight.delete(key)),
    );
  }
  return inflight.get(key);
}

const notify = () => listeners.forEach((fn) => fn());

// ใส่ภาษาอังกฤษแทน zh/ja ที่ถูกตัด จนกว่าแพ็กภาษาจะโหลดมาเติม (เรียกจากโค้ดที่ loader แทรกไว้)
export function __fillLangs(o) {
  for (const l of PACK_LANGS) if (o[l] === undefined) o[l] = o.en;
  return o;
}

export function __registerI18n(mod, getRoots) {
  registry.set(mod, getRoots);
  if (PACK_LANGS.has(current)) load(current, mod).then(notify);
}

// ให้คำแปลของภาษานี้พร้อมก่อนสลับภาษา (ภาษาไทย/อังกฤษคืนทันที)
export async function ensureLang(lang) {
  current = lang;
  if (!PACK_LANGS.has(lang) || !registry.size) return;
  await Promise.all([...registry.keys()].map((m) => load(lang, m)));
}

// แจ้งเมื่อมีคำแปลเติมเข้ามาทีหลัง (ไฟล์ที่โหลดช้า) → ให้ AppContext วาดหน้าใหม่
export function onLangPack(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
