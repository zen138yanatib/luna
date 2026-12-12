// =====================================================================
// push/texts.js — ข้อความแจ้งเตือน (th / en / zh / ja) ตามภาษาที่ผู้ใช้เลือกไว้ตอนสมัครรับ
// ข้อความสั้น (หน้าจอล็อกตัดเหลือราว 2 บรรทัด) · ไม่ใส่ข้อมูลส่วนตัวใด ๆ ลงในข้อความ
// =====================================================================

const LANGS = ["th", "en", "zh", "ja"];
const pick = (lang) => (LANGS.includes(lang) ? lang : "th");

const HOLIDAYS = {
  makha: { th: "วันมาฆบูชา", en: "Makha Bucha Day", zh: "万佛节", ja: "マーカブーチャー" },
  visakha: { th: "วันวิสาขบูชา", en: "Visakha Bucha Day", zh: "卫塞节", ja: "ウィサーカブーチャー" },
  atthami: { th: "วันอัฏฐมีบูชา", en: "Atthami Bucha Day", zh: "佛陀荼毗纪念日", ja: "アッタミーブーチャー" },
  asalha: { th: "วันอาสาฬหบูชา", en: "Asalha Bucha Day", zh: "三宝节", ja: "アーサーンハブーチャー" },
  khaoPhansa: { th: "วันเข้าพรรษา", en: "Start of Buddhist Lent", zh: "入夏安居日", ja: "入安居（カオパンサー）" },
  okPhansa: { th: "วันออกพรรษา", en: "End of Buddhist Lent", zh: "出夏安居日", ja: "出安居（オークパンサー）" },
  loyKrathong: { th: "วันลอยกระทง", en: "Loy Krathong", zh: "水灯节", ja: "ロイクラトン" },
};

// วันจันทรคติแบบสั้น เช่น "ขึ้น 15 ค่ำ เดือน 12"
export function lunarLabel(l, lang) {
  if (!l) return "";
  const L = pick(lang);
  const n = l.month;
  if (L === "th") {
    const name = n === 1 ? "เดือนอ้าย" : n === 2 ? "เดือนยี่" : `เดือน ${n}`;
    const tail = l.second ? " หลัง" : l.firstOfDouble ? " แรก" : "";
    return `${l.waxing ? "ขึ้น" : "แรม"} ${l.day} ค่ำ ${name}${tail}`;
  }
  if (L === "en") return `${l.waxing ? "Waxing" : "Waning"} day ${l.day}, lunar month ${n}${l.second ? " (second)" : ""}`;
  if (L === "zh") return `泰历${n}月${l.second ? "（后）" : ""}${l.waxing ? "月盈" : "月亏"}第${l.day}天`;
  return `タイ太陰暦${n}月${l.second ? "（後）" : ""}・${l.waxing ? "上り" : "下り"}${l.day}日目`;
}

const T = {
  th: {
    daily: { title: "ไพ่ประจำวันของคุณรออยู่ ✦", body: "แตะเพื่อเปิดไพ่และดูพลังของวันนี้" },
    holy: { title: (h) => (h ? `วันนี้${h} · วันพระ` : "วันนี้วันพระ"), body: (lunar) => `${lunar} — ทำบุญ ใส่บาตร สวดมนต์ แล้วเปิดไพ่ประจำวันของคุณ` },
    holyEve: { title: (h) => (h ? `พรุ่งนี้${h} · วันพระ` : "พรุ่งนี้วันพระ"), body: (lunar) => `${lunar} — เตรียมของทำบุญไว้ได้เลย` },
    test: { title: "Selene ✦ การแจ้งเตือนใช้งานได้แล้ว", body: "คุณจะได้รับการแจ้งเตือนบนอุปกรณ์นี้ตามที่ตั้งไว้" },
    orderNew: { title: "มีคำสั่งซื้อใหม่", body: (o) => `คำสั่งซื้อ #${o} รอร้านของคุณยืนยัน` },
    orderShipped: { title: "สินค้าของคุณถูกจัดส่งแล้ว", body: (o) => `คำสั่งซื้อ #${o} อยู่ระหว่างการจัดส่ง` },
  },
  en: {
    daily: { title: "Your card of the day is waiting ✦", body: "Tap to turn it over and see today’s energy" },
    holy: { title: (h) => (h ? `Today is ${h} · Wan Phra` : "Today is a Buddhist holy day"), body: (lunar) => `${lunar} — a good day for merit-making, then draw your daily card` },
    holyEve: { title: (h) => (h ? `Tomorrow is ${h}` : "Tomorrow is a Buddhist holy day"), body: (lunar) => `${lunar} — prepare your offerings` },
    test: { title: "Selene ✦ Notifications are on", body: "You’ll get the reminders you chose on this device" },
    orderNew: { title: "New order", body: (o) => `Order #${o} is waiting for your shop to confirm` },
    orderShipped: { title: "Your order has shipped", body: (o) => `Order #${o} is on its way` },
  },
  zh: {
    daily: { title: "你的每日一牌在等你 ✦", body: "点按翻牌，看看今天的能量" },
    holy: { title: (h) => (h ? `今天是${h} · 佛日` : "今天是佛日"), body: (lunar) => `${lunar} — 宜行善布施，再抽一张今日之牌` },
    holyEve: { title: (h) => (h ? `明天是${h}` : "明天是佛日"), body: (lunar) => `${lunar} — 可以提前准备供品` },
    test: { title: "Selene ✦ 通知已开启", body: "你将在此设备上收到所选的提醒" },
    orderNew: { title: "新订单", body: (o) => `订单 #${o} 等待你的店铺确认` },
    orderShipped: { title: "你的订单已发货", body: (o) => `订单 #${o} 正在配送中` },
  },
  ja: {
    daily: { title: "今日のカードが待っています ✦", body: "タップしてカードをめくり、今日のエネルギーを確かめましょう" },
    holy: { title: (h) => (h ? `今日は${h}・仏日` : "今日は仏日（ワンプラ）"), body: (lunar) => `${lunar} — 功徳を積むのによい日。今日のカードも引いてみましょう` },
    holyEve: { title: (h) => (h ? `明日は${h}` : "明日は仏日（ワンプラ）"), body: (lunar) => `${lunar} — お供えの準備をしておきましょう` },
    test: { title: "Selene ✦ 通知がオンになりました", body: "このデバイスに、選んだリマインダーが届きます" },
    orderNew: { title: "新しい注文", body: (o) => `注文 #${o} がショップの確認を待っています` },
    orderShipped: { title: "ご注文の商品が発送されました", body: (o) => `注文 #${o} は配送中です` },
  },
};

const val = (v, ...a) => (typeof v === "function" ? v(...a) : v);

/* ข้อความของการแจ้งเตือน → { title, body, url, tag }
   kind: daily | holy | holyEve | test | orderNew | orderShipped
   data: { lunar, holiday, order } */
export function message(kind, lang, data = {}) {
  const L = pick(lang);
  const t = T[L][kind];
  if (!t) throw new Error(`unknown push kind ${kind}`);
  const holiday = data.holiday && HOLIDAYS[data.holiday] ? HOLIDAYS[data.holiday][L] : "";
  const lunar = lunarLabel(data.lunar, L);
  const arg = kind.startsWith("order") ? data.order || "" : lunar;
  const section = kind.startsWith("order") ? "market" : "today";
  return {
    title: val(t.title, holiday),
    body: val(t.body, arg),
    url: `/?section=${section}`,
    tag: `selene-${kind}`,
  };
}
