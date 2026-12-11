// =====================================================================
// mail/alertTemplates.js — อีเมลแจ้งเตือนแอดมิน (TH / EN / 中文 / 日本語)
// ---------------------------------------------------------------------
// รูปแบบเดียวกับ templates.js: ข้อความคงที่อยู่ในตาราง A · ค่าที่มาจากระบบผ่าน esc() ก่อนใส่ HTML
// ไม่ใส่ข้อมูลส่วนตัวเต็ม ๆ ในอีเมล — อีเมลผู้ใช้ถูกปิดบังมาแล้ว (a***@x.com) แอดมินไปดูต่อในคอนโซล
// =====================================================================

import { esc, layout, site } from "./templates.js";

const L = (lang) => (["th", "en", "zh", "ja"].includes(lang) ? lang : "th");

const A = {
  th: {
    subject: (title) => `[Selene แจ้งเตือน] ${title}`,
    suppressed: (n) => `(มีแจ้งเตือนประเภทนี้อีก ${n} ครั้งที่ถูกพักไว้ตั้งแต่อีเมลฉบับก่อน)`,
    openConsole: "เปิดคอนโซลแอดมิน",
    footerNote: "อีเมลนี้ส่งอัตโนมัติถึงผู้ดูแลระบบ ประเภทเดียวกันส่งไม่เกิน 1 ฉบับต่อช่วงเวลาที่ตั้งไว้",
    kinds: {
      refresh_reuse: {
        title: "พบการใช้ token ต่ออายุซ้ำ (อาจถูกขโมย session)",
        body: (d) => `บัญชี ${d.user} ถูกใช้ refresh token ที่หมุนไปแล้วจาก IP ${d.ip} ระบบตัด session สายนั้นทิ้งแล้ว ควรตรวจประวัติเข้าสู่ระบบของบัญชีนี้`,
      },
      login_burst: {
        title: "มีการกรอกรหัสผิดจำนวนมากจาก IP เดียว",
        body: (d) => `IP ${d.ip} กรอกรหัสผ่านผิด ${d.count} ครั้งภายใน ${d.minutes} นาที อาจเป็นการเดารหัสผ่าน ดูรายละเอียดที่แท็บการเข้าสู่ระบบ`,
      },
      large_payout: {
        title: "มีคำขอถอนเงินยอดสูง",
        body: (d) => `ร้าน ${d.shop} ขอถอน ✦ ${d.amount} (เกณฑ์แจ้งเตือน ✦ ${d.threshold}) โดย ${d.user} กรุณาตรวจสอบก่อนอนุมัติ`,
      },
      mfa_reset: {
        title: "มีการล้าง 2FA ของผู้ใช้",
        body: (d) => `แอดมิน ${d.actor} ล้างการยืนยันตัวตนสองชั้นของ ${d.target} (เหตุผล: ${d.reason}) — ถ้าไม่ได้ตั้งใจ ให้ระงับบัญชีแอดมินนั้นและตรวจบันทึกการตรวจสอบทันที`,
      },
      admin_role: {
        title: "มีการเปลี่ยนสิทธิ์แอดมิน",
        body: (d) => `${d.target}: ${d.from} → ${d.to} โดย ${d.actor}${d.via ? ` (${d.via})` : ""}`,
      },
      error_spike: {
        title: "เซิร์ฟเวอร์ตอบ error (5xx) ถี่ผิดปกติ",
        body: (d) => `มี error 5xx ${d.count} ครั้งภายใน ${d.minutes} นาที ดูรายละเอียดที่คอนโซลแอดมิน → สถานะระบบ`,
      },
    },
  },
  en: {
    subject: (title) => `[Selene alert] ${title}`,
    suppressed: (n) => `(${n} more alert(s) of this kind were held back since the previous email.)`,
    openConsole: "Open admin console",
    footerNote: "Automatic email to administrators. At most one email per alert kind per throttle window.",
    kinds: {
      refresh_reuse: {
        title: "Refresh token reuse detected (possible session theft)",
        body: (d) => `An already-rotated refresh token for ${d.user} was used from IP ${d.ip}. That session family has been revoked. Review this account's sign-in history.`,
      },
      login_burst: {
        title: "Burst of failed logins from one IP",
        body: (d) => `IP ${d.ip} failed to sign in ${d.count} times within ${d.minutes} minutes. This may be password guessing. See the Sign-ins tab.`,
      },
      large_payout: {
        title: "Large payout requested",
        body: (d) => `Shop ${d.shop} requested a payout of ✦ ${d.amount} (alert threshold ✦ ${d.threshold}) by ${d.user}. Please review before approving.`,
      },
      mfa_reset: {
        title: "Two-step verification removed from an account",
        body: (d) => `Admin ${d.actor} removed two-step verification from ${d.target} (reason: ${d.reason}). If this was not expected, suspend that admin and check the audit log now.`,
      },
      admin_role: {
        title: "Admin role changed",
        body: (d) => `${d.target}: ${d.from} → ${d.to} by ${d.actor}${d.via ? ` (${d.via})` : ""}`,
      },
      error_spike: {
        title: "Spike of server errors (5xx)",
        body: (d) => `${d.count} server errors (5xx) within ${d.minutes} minutes. See Admin console → System.`,
      },
    },
  },
  zh: {
    subject: (title) => `[Selene 警报] ${title}`,
    suppressed: (n) => `（自上一封邮件以来，另有 ${n} 条同类警报被暂缓发送。）`,
    openConsole: "打开管理后台",
    footerNote: "此邮件自动发送给管理员。同类警报在限流时间内最多发送一封。",
    kinds: {
      refresh_reuse: {
        title: "检测到刷新令牌被重复使用（会话可能被盗）",
        body: (d) => `账户 ${d.user} 的一个已轮换的刷新令牌在 IP ${d.ip} 被再次使用。该会话链已被撤销。请检查此账户的登录记录。`,
      },
      login_burst: {
        title: "同一 IP 大量登录失败",
        body: (d) => `IP ${d.ip} 在 ${d.minutes} 分钟内登录失败 ${d.count} 次，可能是在猜测密码。请查看登录记录页。`,
      },
      large_payout: {
        title: "收到大额提现申请",
        body: (d) => `店铺 ${d.shop} 申请提现 ✦ ${d.amount}（警报阈值 ✦ ${d.threshold}），申请人 ${d.user}。请在批准前核查。`,
      },
      mfa_reset: {
        title: "已移除用户的两步验证",
        body: (d) => `管理员 ${d.actor} 移除了 ${d.target} 的两步验证（原因：${d.reason}）。如非预期，请立即停用该管理员并检查审计日志。`,
      },
      admin_role: {
        title: "管理员权限已变更",
        body: (d) => `${d.target}：${d.from} → ${d.to}，操作人 ${d.actor}${d.via ? `（${d.via}）` : ""}`,
      },
      error_spike: {
        title: "服务器错误（5xx）异常增多",
        body: (d) => `${d.minutes} 分钟内出现 ${d.count} 次服务器错误（5xx）。请查看管理后台 → 系统。`,
      },
    },
  },
  ja: {
    subject: (title) => `[Selene アラート] ${title}`,
    suppressed: (n) => `（前回のメール以降、同じ種類のアラートがほかに ${n} 件保留されています。）`,
    openConsole: "管理コンソールを開く",
    footerNote: "管理者向けの自動送信メールです。同じ種類のアラートは制限時間内に最大 1 通まで送信されます。",
    kinds: {
      refresh_reuse: {
        title: "リフレッシュトークンの再利用を検出（セッション盗用の可能性）",
        body: (d) => `${d.user} のローテーション済みリフレッシュトークンが IP ${d.ip} から使用されました。このセッション系列は無効化済みです。アカウントのログイン履歴を確認してください。`,
      },
      login_burst: {
        title: "同一 IP からのログイン失敗が急増",
        body: (d) => `IP ${d.ip} が ${d.minutes} 分以内に ${d.count} 回ログインに失敗しました。パスワード推測の可能性があります。ログイン履歴タブを確認してください。`,
      },
      large_payout: {
        title: "高額の出金リクエスト",
        body: (d) => `ショップ ${d.shop} が ✦ ${d.amount} の出金をリクエストしました（アラート基準 ✦ ${d.threshold}、申請者 ${d.user}）。承認前に確認してください。`,
      },
      mfa_reset: {
        title: "ユーザーの2段階認証が解除されました",
        body: (d) => `管理者 ${d.actor} が ${d.target} の2段階認証を解除しました（理由：${d.reason}）。心当たりがない場合は、その管理者を停止し、監査ログを確認してください。`,
      },
      admin_role: {
        title: "管理者権限が変更されました",
        body: (d) => `${d.target}：${d.from} → ${d.to}（操作者 ${d.actor}）${d.via ? `（${d.via}）` : ""}`,
      },
      error_spike: {
        title: "サーバーエラー（5xx）が急増",
        body: (d) => `${d.minutes} 分以内にサーバーエラー（5xx）が ${d.count} 件発生しました。管理コンソール → システムを確認してください。`,
      },
    },
  },
};

export const ALERT_KINDS = Object.keys(A.en.kinds);

// ค่าใน data มาจากระบบ (ปิดบังแล้ว) แต่ยัง esc() ทุกตัวก่อนใส่ HTML เผื่อมีอักขระพิเศษ
export function renderAlert(kind, { lang, data = {}, suppressed = 0, at = Date.now() }) {
  const l = L(lang);
  const s = A[l];
  const k = s.kinds[kind];
  if (!k) throw new Error(`unknown alert kind: ${kind}`);
  const safe = Object.fromEntries(Object.entries(data).map(([key, v]) => [key, esc(v)]));
  const when = new Date(at).toISOString().replace("T", " ").slice(0, 19) + " UTC";
  const body = `<p>${k.body(safe)}</p><p style="font-size:13px;color:#9b8a78">${esc(when)}</p>${suppressed ? `<p style="font-size:13px">${esc(s.suppressed(suppressed))}</p>` : ""}<p style="font-size:12px;color:#9b8a78">${esc(s.footerNote)}</p>`;
  return {
    subject: s.subject(k.title),
    html: layout(l, k.title, body, { href: site(), label: s.openConsole }),
    text: [k.title, k.body(data), when, suppressed ? s.suppressed(suppressed) : ""].filter(Boolean).join("\n"),
  };
}
