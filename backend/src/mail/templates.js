// =====================================================================
// mail/templates.js — เนื้อหาอีเมล (TH / EN / 中文 / 日本語)
// ---------------------------------------------------------------------
// ข้อความที่มาจากผู้ใช้ (ชื่อ ชื่อสินค้า ชื่อร้าน) ต้องผ่าน esc() ทุกครั้งก่อนใส่ใน HTML
// ข้อความคงที่ของแต่ละภาษาอยู่ในตาราง S ด้านล่าง — ไม่มีข้อมูลผู้ใช้ปนอยู่ในตาราง
// =====================================================================

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const site = () => (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");
const HTML_LANG = { th: "th", en: "en", zh: "zh-Hans", ja: "ja" };
const L = (lang) => (HTML_LANG[lang] ? lang : "th");

// n = ชื่อผู้ใช้ที่ esc() แล้ว (ใช้ในข้อความ HTML) — ใน text ใช้ชื่อดิบ
const S = {
  th: {
    footer: "คุณได้รับอีเมลนี้เพราะมีการใช้งานบัญชี Selene ของคุณ หากไม่ใช่คุณ สามารถเพิกเฉยอีเมลนี้ได้",
    verifySubject: "ยืนยันอีเมลของคุณ — Selene",
    welcome: (n) => `ยินดีต้อนรับ คุณ${n}`,
    verifyBody: "กรุณายืนยันอีเมลเพื่อเริ่มใช้งาน Selene ลิงก์นี้ใช้ได้ภายใน 24 ชั่วโมง",
    verifyCta: "ยืนยันอีเมล",
    verifyText: "ยืนยันอีเมล (ภายใน 24 ชั่วโมง):",
    resetSubject: "ตั้งรหัสผ่านใหม่ — Selene",
    resetTitle: "ตั้งรหัสผ่านใหม่",
    resetBody: (n) => `สวัสดีคุณ${n} มีคำขอตั้งรหัสผ่านใหม่สำหรับบัญชีของคุณ ลิงก์ใช้ได้ภายใน 30 นาที หากไม่ได้ขอ ไม่ต้องทำอะไร รหัสผ่านเดิมจะไม่เปลี่ยน`,
    resetCta: "ตั้งรหัสผ่านใหม่",
    resetText: "ตั้งรหัสผ่านใหม่ (ภายใน 30 นาที):",
    resetIgnore: "หากไม่ได้ขอ ไม่ต้องทำอะไร",
    paySubject: "ได้รับชำระเงินแล้ว — Selene",
    payTitle: "ชำระเงินสำเร็จ ✦",
    payBody: (n, amount, tokens) => `สวัสดีคุณ${n} เราได้รับชำระเงิน <b>฿${amount}</b> แล้ว และเติม <b>✦ ${tokens}</b> โทเคนเข้ากระเป๋าเรียบร้อย`,
    payText: (amount, tokens) => `ชำระเงินสำเร็จ ฿${amount} ได้รับ ${tokens} โทเคน`,
    reference: "เลขอ้างอิง",
    openSite: "เปิด Selene",
    orderSubject: (o) => `มีคำสั่งซื้อใหม่ #${o}`,
    orderTitle: (shop) => `ร้าน ${shop} มีคำสั่งซื้อใหม่`,
    total: "ยอดรวม",
    acceptWithin: "กรุณากดรับภายใน 48 ชั่วโมง ไม่เช่นนั้นระบบจะยกเลิกและคืนเงินผู้ซื้ออัตโนมัติ",
    openShop: "เปิดร้านของฉัน",
    shippedSubject: (o) => `คำสั่งซื้อ #${o} จัดส่งแล้ว`,
    shippedTitle: "กำลังเดินทางไปหาคุณ ✦",
    shippedVia: (shop) => `${shop} จัดส่งคำสั่งซื้อของคุณแล้วผ่าน`,
    tracking: "เลขพัสดุ",
    viewOrder: "ดูคำสั่งซื้อ",
    returnSubject: (o) => `มีคำขอคืนสินค้า คำสั่งซื้อ #${o}`,
    returnTitle: "ผู้ซื้อขอคืนสินค้า/คืนเงิน",
    returnAmount: "ยอดที่ขอคืน",
    returnWithin: "กรุณาตอบภายใน 3 วัน ไม่เช่นนั้นระบบจะอนุมัติให้ผู้ซื้ออัตโนมัติ",
    reviewRequest: "ดูคำขอ",
    existsSubject: "มีการสมัครด้วยอีเมลของคุณ — Selene",
    existsTitle: "คุณมีบัญชี Selene อยู่แล้ว",
    existsBody: (n) => `สวัสดีคุณ${n} มีคนพยายามสมัครสมาชิกด้วยอีเมลนี้ แต่อีเมลนี้มีบัญชีอยู่แล้ว ถ้าเป็นคุณ เข้าสู่ระบบได้เลย หรือตั้งรหัสผ่านใหม่หากลืม ถ้าไม่ใช่คุณ ไม่ต้องทำอะไร บัญชีของคุณปลอดภัย`,
    signIn: "เข้าสู่ระบบ",
  },
  en: {
    footer: "You received this email because of activity on your Selene account. If this wasn't you, you can ignore it.",
    verifySubject: "Confirm your email for Selene",
    welcome: (n) => `Welcome, ${n}`,
    verifyBody: "Please confirm your email address to start using Selene. The link expires in 24 hours.",
    verifyCta: "Confirm email",
    verifyText: "Confirm your email (valid 24 hours):",
    resetSubject: "Reset your Selene password",
    resetTitle: "Reset your password",
    resetBody: (n) => `Hi ${n}, someone asked to reset your password. The link expires in 30 minutes. If it wasn't you, ignore this email — your password won't change.`,
    resetCta: "Set a new password",
    resetText: "Reset your password (valid 30 minutes):",
    resetIgnore: "If it wasn't you, ignore this email.",
    paySubject: "Payment received — Selene",
    payTitle: "Payment received ✦",
    payBody: (n, amount, tokens) => `Hi ${n}, we received your payment of <b>฿${amount}</b>. <b>✦ ${tokens}</b> tokens were added to your wallet.`,
    payText: (amount, tokens) => `Payment received: ฿${amount}, +${tokens} tokens`,
    reference: "Reference",
    openSite: "Open Selene",
    orderSubject: (o) => `New order #${o}`,
    orderTitle: (shop) => `New order for ${shop}`,
    total: "Total",
    acceptWithin: "Please accept within 48 hours or it will be cancelled automatically.",
    openShop: "Open my shop",
    shippedSubject: (o) => `Your order #${o} has shipped`,
    shippedTitle: "On its way ✦",
    shippedVia: (shop) => `${shop} shipped your order via`,
    tracking: "Tracking number",
    viewOrder: "View order",
    returnSubject: (o) => `Return request for order #${o}`,
    returnTitle: "A buyer requested a return",
    returnAmount: "Amount requested",
    returnWithin: "Please respond within 3 days, otherwise the request is approved automatically.",
    reviewRequest: "Review request",
    existsSubject: "Someone tried to sign up with your email — Selene",
    existsTitle: "You already have a Selene account",
    existsBody: (n) => `Hi ${n}, someone tried to create an account with this email, but it already has one. If that was you, just sign in, or reset your password if you forgot it. If it was not you, there is nothing to do: your account is safe.`,
    signIn: "Sign in",
  },
  zh: {
    footer: "你收到这封邮件是因为你的 Selene 账户有相关操作。如果不是你本人，请忽略此邮件。",
    verifySubject: "确认你的邮箱 — Selene",
    welcome: (n) => `欢迎，${n}`,
    verifyBody: "请确认你的邮箱地址以开始使用 Selene。链接将在 24 小时后失效。",
    verifyCta: "确认邮箱",
    verifyText: "确认邮箱（24 小时内有效）：",
    resetSubject: "重置你的 Selene 密码",
    resetTitle: "重置密码",
    resetBody: (n) => `${n}，你好！有人请求重置你的账户密码。链接将在 30 分钟后失效。如果不是你本人操作，请忽略此邮件，你的密码不会改变。`,
    resetCta: "设置新密码",
    resetText: "重置密码（30 分钟内有效）：",
    resetIgnore: "如果不是你本人操作，请忽略此邮件。",
    paySubject: "付款成功 — Selene",
    payTitle: "付款成功 ✦",
    payBody: (n, amount, tokens) => `${n}，你好！我们已收到你的付款 <b>฿${amount}</b>，<b>✦ ${tokens}</b> 代币已存入你的钱包。`,
    payText: (amount, tokens) => `付款成功：฿${amount}，获得 ${tokens} 代币`,
    reference: "参考编号",
    openSite: "打开 Selene",
    orderSubject: (o) => `新订单 #${o}`,
    orderTitle: (shop) => `${shop} 有新订单`,
    total: "合计",
    acceptWithin: "请在 48 小时内接单，否则系统将自动取消并退款给买家。",
    openShop: "打开我的店铺",
    shippedSubject: (o) => `你的订单 #${o} 已发货`,
    shippedTitle: "正在路上 ✦",
    shippedVia: (shop) => `${shop} 已通过以下快递发货：`,
    tracking: "快递单号",
    viewOrder: "查看订单",
    returnSubject: (o) => `订单 #${o} 有退货申请`,
    returnTitle: "买家申请退货/退款",
    returnAmount: "申请退款金额",
    returnWithin: "请在 3 天内回复，否则系统将自动批准买家的申请。",
    reviewRequest: "查看申请",
    existsSubject: "有人使用你的邮箱注册 — Selene",
    existsTitle: "你已经拥有 Selene 账户",
    existsBody: (n) => `${n}，你好！有人尝试使用此邮箱注册，但该邮箱已有账户。如果是你本人，请直接登录；如果忘记了密码，可以重置。如果不是你本人，无需任何操作，你的账户是安全的。`,
    signIn: "登录",
  },
  ja: {
    footer: "このメールは、お客様の Selene アカウントでの操作に基づいて送信されています。お心当たりがない場合は、このメールを無視してください。",
    verifySubject: "メールアドレスの確認 — Selene",
    welcome: (n) => `ようこそ、${n} さん`,
    verifyBody: "Selene のご利用を始めるには、メールアドレスを確認してください。リンクの有効期限は 24 時間です。",
    verifyCta: "メールアドレスを確認",
    verifyText: "メールアドレスの確認（24 時間有効）：",
    resetSubject: "Selene パスワードの再設定",
    resetTitle: "パスワードの再設定",
    resetBody: (n) => `${n} さん、アカウントのパスワード再設定がリクエストされました。リンクの有効期限は 30 分です。お心当たりがない場合はこのメールを無視してください。パスワードは変更されません。`,
    resetCta: "新しいパスワードを設定",
    resetText: "パスワードの再設定（30 分間有効）：",
    resetIgnore: "お心当たりがない場合は、このメールを無視してください。",
    paySubject: "お支払いを受け付けました — Selene",
    payTitle: "お支払い完了 ✦",
    payBody: (n, amount, tokens) => `${n} さん、<b>฿${amount}</b> のお支払いを確認しました。<b>✦ ${tokens}</b> トークンをウォレットに追加しました。`,
    payText: (amount, tokens) => `お支払い完了：฿${amount}、${tokens} トークン追加`,
    reference: "参照番号",
    openSite: "Selene を開く",
    orderSubject: (o) => `新しい注文 #${o}`,
    orderTitle: (shop) => `${shop} に新しい注文が入りました`,
    total: "合計",
    acceptWithin: "48 時間以内に受注してください。期限を過ぎると自動的にキャンセルされ、購入者に返金されます。",
    openShop: "マイショップを開く",
    shippedSubject: (o) => `ご注文 #${o} を発送しました`,
    shippedTitle: "お届け中です ✦",
    shippedVia: (shop) => `${shop} が次の配送業者で発送しました：`,
    tracking: "追跡番号",
    viewOrder: "注文を見る",
    returnSubject: (o) => `注文 #${o} の返品リクエスト`,
    returnTitle: "購入者から返品・返金のリクエストがありました",
    returnAmount: "返金リクエスト額",
    returnWithin: "3 日以内にご対応ください。期限を過ぎるとリクエストは自動的に承認されます。",
    reviewRequest: "リクエストを確認",
    existsSubject: "お客様のメールアドレスで登録が試みられました — Selene",
    existsTitle: "Selene のアカウントはすでにお持ちです",
    existsBody: (n) => `${n} さん、このメールアドレスで新規登録が試みられましたが、すでにアカウントが存在します。ご本人の場合はそのままログインしてください。パスワードをお忘れの場合は再設定できます。お心当たりがない場合は何もする必要はありません。アカウントは安全です。`,
    signIn: "ログイン",
  },
};

export function layout(lang, title, bodyHtml, cta) {
  const l = L(lang);
  return `<!doctype html><html lang="${HTML_LANG[l]}"><body style="margin:0;background:#fbf3e4;font-family:Tahoma,Arial,'PingFang SC','Hiragino Sans','Microsoft YaHei','Yu Gothic',sans-serif;color:#6b5b4d">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" style="max-width:520px;background:#fffaf0;border:1px solid #f4e7d0;border-radius:18px" cellpadding="0" cellspacing="0">
<tr><td style="padding:26px 28px 8px;text-align:center;font-size:22px;color:#d99a86">☾ Selene</td></tr>
<tr><td style="padding:4px 28px 0;font-size:18px;font-weight:bold;color:#6b5b4d">${esc(title)}</td></tr>
<tr><td style="padding:12px 28px;font-size:15px;line-height:1.7">${bodyHtml}</td></tr>
${cta ? `<tr><td style="padding:8px 28px 26px;text-align:center"><a href="${esc(cta.href)}" style="display:inline-block;background:#d99a86;color:#fff;text-decoration:none;padding:12px 26px;border-radius:999px;font-size:15px">${esc(cta.label)}</a>
<p style="font-size:12px;color:#9b8a78;word-break:break-all">${esc(cta.href)}</p></td></tr>` : ""}
<tr><td style="padding:14px 28px 22px;font-size:12px;color:#9b8a78;border-top:1px solid #f4e7d0">${esc(S[l].footer)}</td></tr></table></td></tr></table></body></html>`;
}

const text = (lines) => lines.filter(Boolean).join("\n");

export const TEMPLATES = {
  verify: ({ lang, name, token }) => {
    const s = S[L(lang)];
    const href = `${site()}/?verify=${encodeURIComponent(token)}`;
    return {
      subject: s.verifySubject,
      // layout() esc หัวเรื่องเอง จึงส่งชื่อดิบ
      html: layout(lang, s.welcome(name), `<p>${esc(s.verifyBody)}</p>`, { href, label: s.verifyCta }),
      text: text([s.welcome(name), s.verifyText, href]),
    };
  },

  reset: ({ lang, name, token }) => {
    const s = S[L(lang)];
    const href = `${site()}/?reset=${encodeURIComponent(token)}`;
    return {
      subject: s.resetSubject,
      html: layout(lang, s.resetTitle, `<p>${s.resetBody(esc(name))}</p>`, { href, label: s.resetCta }),
      text: text([s.resetText, href, s.resetIgnore]),
    };
  },

  paymentReceipt: ({ lang, name, amount, tokens, paymentId }) => {
    const s = S[L(lang)];
    const body = `<p>${s.payBody(esc(name), esc(amount), esc(tokens))}</p><p style="font-size:13px;color:#9b8a78">${esc(s.reference)}: ${esc(paymentId)}</p>`;
    return {
      subject: s.paySubject,
      html: layout(lang, s.payTitle, body, { href: site(), label: s.openSite }),
      text: text([s.payText(amount, tokens), `Ref: ${paymentId}`]),
    };
  },

  newOrderSeller: ({ lang, shopName, orderShort, total, items }) => {
    const s = S[L(lang)];
    const list = items.map((i) => `<li>${esc(i.title)}${i.variantName ? ` (${esc(i.variantName)})` : ""} × ${esc(i.qty)}</li>`).join("");
    return {
      subject: s.orderSubject(orderShort),
      html: layout(lang, s.orderTitle(shopName), `<ul>${list}</ul><p>${esc(s.total)} ✦ ${esc(total)}</p><p>${esc(s.acceptWithin)}</p>`, { href: site(), label: s.openShop }),
      text: text([s.orderSubject(orderShort), ...items.map((i) => `- ${i.title} × ${i.qty}`)]),
    };
  },

  orderShipped: ({ lang, orderShort, shopName, carrierName, trackingNo }) => {
    const s = S[L(lang)];
    return {
      subject: s.shippedSubject(orderShort),
      html: layout(lang, s.shippedTitle, `<p>${s.shippedVia(esc(shopName))} <b>${esc(carrierName || "-")}</b></p><p>${esc(s.tracking)}: <b style="font-family:monospace">${esc(trackingNo)}</b></p>`, { href: site(), label: s.viewOrder }),
      text: text([s.shippedSubject(orderShort), `${carrierName || ""} ${trackingNo}`]),
    };
  },

  returnRequested: ({ lang, orderShort, amount }) => {
    const s = S[L(lang)];
    return {
      subject: s.returnSubject(orderShort),
      html: layout(lang, s.returnTitle, `<p>${esc(s.returnAmount)}: ✦ ${esc(amount)}</p><p>${esc(s.returnWithin)}</p>`, { href: site(), label: s.reviewRequest }),
      text: text([`${s.returnSubject(orderShort)}: ${amount}`]),
    };
  },
};

TEMPLATES.accountExists = ({ lang, name }) => {
  const s = S[L(lang)];
  return {
    subject: s.existsSubject,
    html: layout(lang, s.existsTitle, `<p>${s.existsBody(esc(name))}</p>`, { href: site(), label: s.signIn }),
    text: text([s.existsTitle, s.existsBody(name), site()]),
  };
};

export function render(name, data) {
  return TEMPLATES[name](data);
}
