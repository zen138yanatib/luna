// ข้อความของหน้า "แชทกับ AI" + ค่าคงที่ของบทสนทนา

import { withLangs } from "./i18n";

export const CHAT_STORE = "selene_chat"; // sessionStorage — ปิดแท็บแล้วบทสนทนาหาย (ตั้งใจ)
export const CHAT_MAX_CHARS = 4000; // ต้องตรงกับ backend (CHAT_MAX_CHARS ใน server.js)
export const CHAT_SEND_TURNS = 29; // ส่งย้อนหลังไม่เกินกี่ข้อความ (backend รับสูงสุด 40)

// ตัดประวัติให้สั้นพอ และให้เริ่มด้วยข้อความของผู้ใช้เสมอ (API บังคับ)
export function historyToSend(messages) {
  let h = messages.slice(-CHAT_SEND_TURNS);
  while (h.length && h[0].role !== "user") h = h.slice(1);
  return h.map((m) => ({ role: m.role, content: m.content }));
}

export const CHAT_TEXT = {
  en: {
    deckBtn: "💬 Chat with AI",
    title: "Talk with Selene",
    subtitle: "Ask about love, work, luck, dreams, or lucky numbers — Selene is listening under the moonlight.",
    header: "Selene",
    online: "Moonlit fortune-teller",
    greeting: "Hello, I'm Selene ☾ What's on your mind tonight?",
    suggestions: [
      "How's my love life looking this month?",
      "What's a lucky color for me today?",
      "I dreamt about a snake — what does it mean?",
      "Any advice for a job interview tomorrow?",
    ],
    placeholder: "Type a message…",
    send: "Send",
    clear: "New chat",
    cleared: "Started a new chat",
    thinking: "Selene is thinking",
    hint: "Enter to send · Shift+Enter for a new line",
    tooLong: (n) => `Message is too long (max ${n} characters)`,
    disclaimer: "For entertainment only — AI can make mistakes.",
  },
  th: {
    deckBtn: "💬 แชทกับ AI",
    title: "คุยกับ Selene",
    subtitle: "ถามเรื่องความรัก การงาน โชคลาภ ความฝัน หรือเลขมงคล Selene พร้อมรับฟังใต้แสงจันทร์",
    header: "Selene",
    online: "หมอดูใต้แสงจันทร์",
    greeting: "สวัสดีค่ะ Selene เองนะ ☾ คืนนี้มีเรื่องอะไรอยากเล่าให้ฟังไหมคะ",
    suggestions: [
      "เดือนนี้ดวงความรักเป็นยังไงบ้าง",
      "วันนี้ควรใส่เสื้อสีอะไรดี",
      "ฝันเห็นงู หมายความว่าอะไร",
      "พรุ่งนี้สัมภาษณ์งาน มีคำแนะนำไหม",
    ],
    placeholder: "พิมพ์ข้อความ…",
    send: "ส่ง",
    clear: "เริ่มแชทใหม่",
    cleared: "เริ่มแชทใหม่แล้ว",
    thinking: "Selene กำลังคิด",
    hint: "Enter เพื่อส่ง · Shift+Enter ขึ้นบรรทัดใหม่",
    tooLong: (n) => `ข้อความยาวเกินไป (สูงสุด ${n} ตัวอักษร)`,
    disclaimer: "เพื่อความบันเทิงเท่านั้น · AI อาจตอบผิดพลาดได้",
  },
  zh: {
    deckBtn: "💬 与 AI 聊天",
    title: "与 Selene 聊聊",
    subtitle: "问问爱情、工作、运气、梦境或幸运数字——Selene 在月光下倾听。",
    header: "Selene",
    online: "月光占卜师",
    greeting: "你好，我是 Selene ☾ 今晚有什么心事吗？",
    suggestions: [
      "这个月我的感情运势如何？",
      "今天我的幸运色是什么？",
      "我梦见了一条蛇——这代表什么？",
      "明天要面试，有什么建议吗？",
    ],
    placeholder: "输入消息…",
    send: "发送",
    clear: "新对话",
    cleared: "已开始新对话",
    thinking: "Selene 正在思考",
    hint: "Enter 发送 · Shift+Enter 换行",
    tooLong: (n) => `消息过长（最多 ${n} 个字符）`,
    disclaimer: "仅供娱乐——AI 可能会出错。",
  },
  ja: {
    deckBtn: "💬 AI とチャット",
    title: "Selene とおしゃべり",
    subtitle: "恋愛、仕事、運勢、夢、ラッキーナンバーなど、何でも聞いてください。Selene が月明かりの下で耳を傾けます。",
    header: "Selene",
    online: "月明かりの占い師",
    greeting: "こんにちは、Selene です ☾ 今夜はどんなことが気になっていますか？",
    suggestions: [
      "今月の恋愛運はどうですか？",
      "今日のラッキーカラーは何ですか？",
      "ヘビの夢を見ました。どういう意味ですか？",
      "明日の面接に向けてアドバイスはありますか？",
    ],
    placeholder: "メッセージを入力…",
    send: "送信",
    clear: "新しいチャット",
    cleared: "新しいチャットを始めました",
    thinking: "Selene が考えています",
    hint: "Enter で送信 · Shift+Enter で改行",
    tooLong: (n) => `メッセージが長すぎます（最大 ${n} 文字）`,
    disclaimer: "エンターテインメント目的です。AI は間違えることがあります。",
  },
};

// เติมภาษาจีน/ญี่ปุ่น (คีย์ที่ยังไม่แปลใช้ภาษาอังกฤษ) — ดู lib/i18n.js
withLangs(CHAT_TEXT);
