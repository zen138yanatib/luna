// =====================================================================
// mail/memberTemplates.js — อีเมลสมาชิก Selene Plus + รางวัลชวนเพื่อน (TH / EN / 中文 / 日本語)
// ---------------------------------------------------------------------
// รูปแบบเดียวกับ templates.js: ข้อความคงที่อยู่ในตาราง M · ค่าที่มาจากระบบผ่าน esc() ก่อนใส่ HTML
// ทั้งหมดเป็น "อีเมลธุรกรรม" (เกี่ยวกับสิ่งที่ผู้ใช้ซื้อ/ได้รับ) ไม่ต้องขอความยินยอมทางการตลาด
// ส่งแบบ fire-and-forget หลัง commit เท่านั้น — อีเมลล้มไม่กระทบการเงิน
// =====================================================================

import * as db from "../pg/db.js";
import { sendMail } from "./mailer.js";
import { esc, layout, site } from "./templates.js";

const LANGS = ["th", "en", "zh", "ja"];
const L = (lang) => (LANGS.includes(lang) ? lang : "th");
const LOCALE = { th: "th-TH", en: "en-GB", zh: "zh-CN", ja: "ja-JP" };
const fmtDate = (iso, lang) => {
  try {
    return new Date(iso).toLocaleDateString(LOCALE[L(lang)], { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return String(iso).slice(0, 10);
  }
};

const M = {
  th: {
    activeSubject: "ยินดีต้อนรับสู่ Selene Plus ✦",
    activeTitle: "คุณเป็นสมาชิก Selene Plus แล้ว",
    activeBody: (n, until, tokens) => `สวัสดีคุณ${n} สมาชิกของคุณใช้ได้ถึง <b>${until}</b>${tokens ? ` และเราเติม <b>✦ ${tokens}</b> โทเคนของเดือนนี้เข้ากระเป๋าแล้ว` : ""}`,
    perks: "สิทธิพิเศษ: ส่วนลดการดูดวงและ AI · โควตา AI ต่อวันมากขึ้น · AI อ่านไพ่ประจำวันฟรีทุกวัน · โทเคนทุกเดือน",
    remindSubject: (d) => `Selene Plus จะหมดอายุใน ${d} วัน`,
    remindTitle: "ต่ออายุสมาชิกได้แล้ววันนี้",
    remindBody: (n, until) => `สวัสดีคุณ${n} สมาชิก Selene Plus ของคุณจะหมดอายุวันที่ <b>${until}</b> พร้อมเพย์ตัดเงินอัตโนมัติไม่ได้ จึงต้องต่ออายุเอง — ต่อเมื่อไหร่ก็ไม่เสียวันที่เหลือ เวลาใหม่จะต่อจากวันหมดอายุเดิม`,
    expiredSubject: "Selene Plus หมดอายุแล้ว",
    expiredTitle: "สมาชิกของคุณหมดอายุแล้ว",
    expiredBody: (n) => `สวัสดีคุณ${n} สมาชิก Selene Plus ของคุณหมดอายุแล้ว ต่ออายุได้ทุกเมื่อเพื่อรับสิทธิพิเศษกลับมา โทเคนที่เหลือในกระเป๋ายังใช้ได้ตามปกติ`,
    renewCta: "ต่ออายุสมาชิก",
    referralSubject: "คุณได้รับรางวัลชวนเพื่อน ✦",
    referralTitle: "ขอบคุณที่ชวนเพื่อนมาใช้ Selene",
    referralBodyReferrer: (n, t) => `สวัสดีคุณ${n} เพื่อนที่คุณชวนยืนยันอีเมลและซื้อครั้งแรกแล้ว เราเติม <b>✦ ${t}</b> โทเคนเข้ากระเป๋าของคุณ`,
    referralBodyReferee: (n, t) => `สวัสดีคุณ${n} ขอบคุณที่มาร่วมกับ Selene ผ่านคำชวนของเพื่อน เราเติม <b>✦ ${t}</b> โทเคนเป็นของขวัญต้อนรับ`,
    openSite: "เปิด Selene",
  },
  en: {
    activeSubject: "Welcome to Selene Plus ✦",
    activeTitle: "You're now a Selene Plus member",
    activeBody: (n, until, tokens) => `Hi ${n}, your membership is active until <b>${until}</b>${tokens ? ` and <b>✦ ${tokens}</b> tokens for this month were added to your wallet` : ""}.`,
    perks: "Your perks: discounted readings and AI · a higher daily AI limit · a free daily AI card reading · tokens every month",
    remindSubject: (d) => `Selene Plus expires in ${d} day${d === 1 ? "" : "s"}`,
    remindTitle: "Renew your membership",
    remindBody: (n, until) => `Hi ${n}, your Selene Plus membership ends on <b>${until}</b>. PromptPay can't charge automatically, so please renew yourself — you never lose remaining days; new time is added after your current end date.`,
    expiredSubject: "Your Selene Plus membership has ended",
    expiredTitle: "Your membership has ended",
    expiredBody: (n) => `Hi ${n}, your Selene Plus membership has ended. Renew any time to get your perks back. Tokens left in your wallet still work as usual.`,
    renewCta: "Renew membership",
    referralSubject: "You earned a referral reward ✦",
    referralTitle: "Thanks for sharing Selene",
    referralBodyReferrer: (n, t) => `Hi ${n}, a friend you invited verified their email and made their first purchase. We added <b>✦ ${t}</b> tokens to your wallet.`,
    referralBodyReferee: (n, t) => `Hi ${n}, thanks for joining Selene through a friend's invite. We added <b>✦ ${t}</b> tokens to your wallet as a welcome gift.`,
    openSite: "Open Selene",
  },
  zh: {
    activeSubject: "欢迎加入 Selene Plus ✦",
    activeTitle: "您已成为 Selene Plus 会员",
    activeBody: (n, until, tokens) => `${n}，您好！您的会员有效期至 <b>${until}</b>${tokens ? `，本月的 <b>✦ ${tokens}</b> 代币已存入您的钱包` : ""}。`,
    perks: "会员权益：占卜与 AI 折扣 · 更高的每日 AI 限额 · 每日卡牌 AI 解读免费 · 每月赠送代币",
    remindSubject: (d) => `Selene Plus 将在 ${d} 天后到期`,
    remindTitle: "续订您的会员",
    remindBody: (n, until) => `${n}，您好！您的 Selene Plus 会员将于 <b>${until}</b> 到期。PromptPay 无法自动扣款，请自行续订——剩余天数不会浪费，新的时长会接在当前到期日之后。`,
    expiredSubject: "您的 Selene Plus 会员已到期",
    expiredTitle: "会员已到期",
    expiredBody: (n) => `${n}，您好！您的 Selene Plus 会员已到期。随时续订即可恢复权益。钱包中剩余的代币仍可正常使用。`,
    renewCta: "续订会员",
    referralSubject: "您获得了邀请奖励 ✦",
    referralTitle: "感谢您分享 Selene",
    referralBodyReferrer: (n, t) => `${n}，您好！您邀请的好友已验证邮箱并完成首次购买，我们已向您的钱包存入 <b>✦ ${t}</b> 代币。`,
    referralBodyReferee: (n, t) => `${n}，您好！感谢您通过好友邀请加入 Selene，我们已向您的钱包存入 <b>✦ ${t}</b> 代币作为见面礼。`,
    openSite: "打开 Selene",
  },
  ja: {
    activeSubject: "Selene Plus へようこそ ✦",
    activeTitle: "Selene Plus メンバーになりました",
    activeBody: (n, until, tokens) => `${n} さん、メンバーシップは <b>${until}</b> まで有効です${tokens ? `。今月分の <b>✦ ${tokens}</b> トークンをウォレットに追加しました` : ""}。`,
    perks: "特典：占いと AI の割引 · 1 日の AI 上限アップ · 今日のカードの AI 鑑定が毎日無料 · 毎月のトークン",
    remindSubject: (d) => `Selene Plus はあと ${d} 日で期限切れになります`,
    remindTitle: "メンバーシップを更新しましょう",
    remindBody: (n, until) => `${n} さん、Selene Plus は <b>${until}</b> に終了します。PromptPay は自動で引き落としできないため、ご自身で更新してください。残りの日数は無駄にならず、新しい期間は現在の終了日の後に追加されます。`,
    expiredSubject: "Selene Plus の期間が終了しました",
    expiredTitle: "メンバーシップが終了しました",
    expiredBody: (n) => `${n} さん、Selene Plus の期間が終了しました。いつでも更新すれば特典が戻ります。ウォレットに残っているトークンはこれまでどおり使えます。`,
    renewCta: "メンバーシップを更新",
    referralSubject: "紹介特典を獲得しました ✦",
    referralTitle: "Selene を紹介していただきありがとうございます",
    referralBodyReferrer: (n, t) => `${n} さん、ご紹介したお友だちがメール認証と初回購入を完了しました。ウォレットに <b>✦ ${t}</b> トークンを追加しました。`,
    referralBodyReferee: (n, t) => `${n} さん、お友だちの紹介で Selene に参加いただきありがとうございます。ウェルカムギフトとして <b>✦ ${t}</b> トークンをウォレットに追加しました。`,
    openSite: "Selene を開く",
  },
};

const stripTags = (s) => s.replace(/<[^>]+>/g, "");
const renewHref = () => `${site()}/?wallet=plus`;

export const MEMBER_TEMPLATES = {
  memberActivated: ({ lang, name, expiresAt, tokens }) => {
    const s = M[L(lang)];
    const body = s.activeBody(esc(name), esc(fmtDate(expiresAt, lang)), tokens ? esc(tokens) : 0);
    return {
      subject: s.activeSubject,
      html: layout(lang, s.activeTitle, `<p>${body}</p><p style="font-size:13px">${esc(s.perks)}</p>`, { href: site(), label: s.openSite }),
      text: [s.activeTitle, stripTags(s.activeBody(name, fmtDate(expiresAt, lang), tokens || 0)), s.perks].join("\n"),
    };
  },
  memberReminder: ({ lang, name, expiresAt, days }) => {
    const s = M[L(lang)];
    return {
      subject: s.remindSubject(days),
      html: layout(lang, s.remindTitle, `<p>${s.remindBody(esc(name), esc(fmtDate(expiresAt, lang)))}</p>`, { href: renewHref(), label: s.renewCta }),
      text: [s.remindSubject(days), stripTags(s.remindBody(name, fmtDate(expiresAt, lang))), renewHref()].join("\n"),
    };
  },
  memberExpired: ({ lang, name }) => {
    const s = M[L(lang)];
    return {
      subject: s.expiredSubject,
      html: layout(lang, s.expiredTitle, `<p>${s.expiredBody(esc(name))}</p>`, { href: renewHref(), label: s.renewCta }),
      text: [s.expiredTitle, s.expiredBody(name), renewHref()].join("\n"),
    };
  },
  referralReward: ({ lang, name, tokens, role }) => {
    const s = M[L(lang)];
    const fn = role === "referrer" ? s.referralBodyReferrer : s.referralBodyReferee;
    return {
      subject: s.referralSubject,
      html: layout(lang, s.referralTitle, `<p>${fn(esc(name), esc(tokens))}</p>`, { href: site(), label: s.openSite }),
      text: [s.referralTitle, stripTags(fn(name, tokens))].join("\n"),
    };
  },
};

// ส่งให้ผู้ใช้ตามภาษาของเขา — บัญชีที่ลบแล้ว / ชื่อผู้ใช้ที่ไม่ใช่อีเมล → ไม่ส่ง · ไม่ throw
export async function mailMember(email, template, data = {}) {
  try {
    const u = await db.one(`select email, name, lang, deleted_at from users where email = $1`, [email]);
    if (!u || u.deleted_at || !u.email.includes("@") || /@deleted\.invalid$/.test(u.email)) return false;
    return await sendMail({ to: u.email, ...MEMBER_TEMPLATES[template]({ lang: u.lang, name: u.name, ...data }) });
  } catch (err) {
    console.error("[member mail]", template, err.message);
    return false;
  }
}
