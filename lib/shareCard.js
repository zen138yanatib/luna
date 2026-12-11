/* =====================================================================
   การ์ดผลวันเกิดสำหรับแชร์ลงโซเชียล — วาดด้วย <canvas> ในเบราว์เซอร์ (ไม่ต้องมี server)
   ขนาด 1080×1350 (สัดส่วน 4:5 แบบโพสต์ Instagram/Facebook)
   ใช้ฟอนต์ชุดเดียวกับหน้าเว็บ (Inter Tight / Inter / Anuphan) และโทนม่วง-ชมพูของแอป
   ===================================================================== */

import { litPath, moonPhase } from "./moon";
import { localeOf } from "./i18n";

const W = 1080;
const H = 1350;

// ตัวสุ่มที่ได้ผลเดิมทุกครั้งจาก seed เดียวกัน → การ์ดของคนเดิมหน้าตาเหมือนเดิม
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// อ่านชื่อฟอนต์จริงที่ next/font สร้างไว้ (ชื่อถูกแปลงเป็นแบบสุ่ม เช่น __Inter_Tight_abc123)
function familyOf(className) {
  const el = document.createElement("span");
  el.className = className;
  el.style.cssText = "position:absolute;visibility:hidden;pointer-events:none";
  el.textContent = "x";
  document.body.appendChild(el);
  const f = getComputedStyle(el).fontFamily;
  el.remove();
  return f;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// กล่องกระจก: พื้นโปร่งแสง + ขอบสว่างบาง ๆ + ไฮไลต์ด้านบน
function glass(ctx, x, y, w, h, r, alpha = 0.1) {
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, `rgba(255,255,255,${alpha + 0.06})`);
  g.addColorStop(1, `rgba(255,255,255,${alpha * 0.4})`);
  ctx.fillStyle = g;
  ctx.shadowColor = "rgba(10,0,30,.45)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255,255,255,.22)";
  ctx.stroke();
  ctx.restore();
}

// ตัดบรรทัดตามคำ (Intl.Segmenter ตัดคำไทยได้) ไม่ให้กว้างเกิน maxW
function wrap(ctx, text, maxW, lang, maxLines = 3) {
  const seg =
    typeof Intl !== "undefined" && Intl.Segmenter
      ? Array.from(new Intl.Segmenter(localeOf(lang), { granularity: "word" }).segment(text), (s) => s.segment)
      : text.split(/(\s+)/);
  const lines = [];
  let line = "";
  for (const w of seg) {
    const test = line + w;
    if (ctx.measureText(test).width > maxW && line.trim()) {
      lines.push(line.trim());
      line = w.trimStart();
      if (lines.length === maxLines) break;
    } else line = test;
  }
  if (lines.length < maxLines && line.trim()) lines.push(line.trim());
  if (lines.length === maxLines && seg.join("").length > lines.join("").length + 2) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(last + "…").width > maxW && last.length) last = last.slice(0, -1);
    lines[maxLines - 1] = last + "…";
  }
  return lines;
}

function star4(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.3;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

/* data = {
     lang, code: "515", parts: [{n, label}×3], bornLine, codeLabel,
     animal: {emoji, name, desc}, pairLabel, pair: {emoji, name}, codes: ["363","474","515"],
     kicker, footer
   } */
export async function renderBirthdayCard(data) {
  const display = familyOf("font-display");
  const body = familyOf("font-body");
  const sample = "Seleneกขคงเลขประจำวันเกิด0123456789";
  await Promise.all([
    document.fonts.load(`600 64px ${display}`, sample),
    document.fonts.load(`400 34px ${body}`, sample),
    document.fonts.load(`700 120px ${display}`, "0123456789"),
  ]).catch(() => {});
  await document.fonts.ready;

  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  const rand = rng(Number(data.code) * 7919 + data.animal.name.length);

  // ---------- พื้นหลัง: ไล่สีม่วงเข้ม + ก้อนแสงออโรรา ----------
  const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, "#1a0b3d");
  bg.addColorStop(0.55, "#2a0f55");
  bg.addColorStop(1, "#12072b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const blobs = [
    [180, 180, 520, "rgba(236,72,153,.55)"],
    [900, 320, 560, "rgba(139,92,246,.55)"],
    [260, 1150, 600, "rgba(168,85,247,.45)"],
    [950, 1250, 480, "rgba(255,140,200,.4)"],
    [560, 700, 420, "rgba(99,102,241,.25)"],
  ];
  for (const [x, y, r, c] of blobs) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // ดาวจุด + ดาวประกาย 4 แฉก
  for (let i = 0; i < 130; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = rand() * 1.8 + 0.4;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + rand() * 0.6})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const sparkleColors = ["#ffe28a", "#ff8cc8", "#c084fc", "#ffffff"];
  // ประกายวางเฉพาะขอบซ้าย-ขวา ไม่ให้ทับตัวหนังสือ
  for (let i = 0; i < 10; i++) {
    const x = i % 2 === 0 ? 26 + rand() * 46 : W - 72 + rand() * 46;
    const y = 200 + rand() * (H - 300);
    ctx.fillStyle = sparkleColors[i % sparkleColors.length];
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 18;
    star4(ctx, x, y, 8 + rand() * 12);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // ดาวตกพาดมุมบนขวา
  ctx.save();
  ctx.translate(1010, 185);
  ctx.rotate((154 * Math.PI) / 180);
  const tail = ctx.createLinearGradient(0, 0, 250, 0);
  tail.addColorStop(0, "rgba(255,255,255,.95)");
  tail.addColorStop(0.2, "rgba(255,170,220,.7)");
  tail.addColorStop(1, "rgba(192,132,252,0)");
  ctx.strokeStyle = tail;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(250, 0);
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.shadowColor = "rgba(255,190,240,1)";
  ctx.shadowBlur = 22;
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.textBaseline = "alphabetic";

  // ---------- หัวการ์ด: ดวงจันทร์วันนี้ + ชื่อแอป ----------
  const mp = moonPhase();
  const mx = 118;
  const my = 118;
  const mr = 40;
  ctx.save();
  const halo = ctx.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 2);
  halo.addColorStop(0, "rgba(255,190,235,.45)");
  halo.addColorStop(1, "rgba(192,132,252,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(mx, my, mr * 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2b1a5c";
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fill();
  const litG = ctx.createRadialGradient(mx - 12, my - 14, 4, mx, my, mr);
  litG.addColorStop(0, "#fffaf0");
  litG.addColorStop(0.6, "#fde7f3");
  litG.addColorStop(1, "#e9d5ff");
  ctx.fillStyle = litG;
  ctx.fill(new Path2D(litPath(mp.phase, mx, my, mr)));
  ctx.restore();

  ctx.fillStyle = "#ffffff";
  ctx.font = `600 50px ${display}`;
  ctx.textAlign = "left";
  ctx.fillText("Selene", 186, 136);

  // ป้ายมุมขวาบน
  ctx.font = `500 26px ${body}`;
  const kw = ctx.measureText(data.kicker).width + 56;
  glass(ctx, W - 80 - kw, 92, kw, 54, 27, 0.12);
  ctx.fillStyle = "#ff8cc8";
  ctx.beginPath();
  ctx.arc(W - 80 - kw + 26, 119, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.9)";
  ctx.fillText(data.kicker, W - 80 - kw + 42, 128);

  // ---------- เลข 3 หลัก ----------
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(235,225,255,.75)";
  ctx.font = `400 32px ${body}`;
  ctx.fillText(data.codeLabel, W / 2, 262);

  const boxW = 190;
  const boxH = 220;
  const gap = 28;
  const startX = W / 2 - (boxW * 3 + gap * 2) / 2;
  const digitGrad = ctx.createLinearGradient(0, 300, 0, 300 + boxH);
  digitGrad.addColorStop(0, "#ffffff");
  digitGrad.addColorStop(0.55, "#ffc4e6");
  digitGrad.addColorStop(1, "#c4a8ff");
  data.code.split("").forEach((d, i) => {
    const x = startX + i * (boxW + gap);
    glass(ctx, x, 296, boxW, boxH, 34, 0.12);
    ctx.font = `700 150px ${display}`;
    ctx.fillStyle = digitGrad;
    ctx.shadowColor = "rgba(255,140,200,.55)";
    ctx.shadowBlur = 30;
    ctx.fillText(d, x + boxW / 2, 296 + boxH / 2 + 54);
    ctx.shadowBlur = 0;
  });

  // ความหมายของแต่ละหลัก
  ctx.font = `400 28px ${body}`;
  const partText = data.parts.map((p) => `${p.n} ${p.label}`).join("   ·   ");
  ctx.fillStyle = "rgba(235,225,255,.8)";
  ctx.fillText(partText, W / 2, 576);

  ctx.font = `500 34px ${body}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(data.bornLine, W / 2, 636);

  // ---------- การ์ดสัตว์ประจำวันเกิด ----------
  const cx = 80;
  const cy = 690;
  const cw = W - 160;
  const ch = 380;
  glass(ctx, cx, cy, cw, ch, 44, 0.1);
  // แถบไล่สีด้านบนการ์ด
  const line = ctx.createLinearGradient(cx + 40, 0, cx + cw - 40, 0);
  line.addColorStop(0, "rgba(255,122,89,0)");
  line.addColorStop(0.2, "#ff7a59");
  line.addColorStop(0.5, "#ec4f80");
  line.addColorStop(0.8, "#8b5cf6");
  line.addColorStop(1, "rgba(56,189,248,0)");
  ctx.fillStyle = line;
  ctx.fillRect(cx + 40, cy, cw - 80, 4);

  // วงแสงหลังอีโมจิ
  const ex = cx + 150;
  const ey = cy + ch / 2 - 10;
  const eg = ctx.createRadialGradient(ex, ey, 10, ex, ey, 130);
  eg.addColorStop(0, "rgba(255,190,235,.45)");
  eg.addColorStop(1, "rgba(192,132,252,0)");
  ctx.fillStyle = eg;
  ctx.beginPath();
  ctx.arc(ex, ey, 130, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `150px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(data.animal.emoji, ex, ey + 52);

  const tx = cx + 290;
  const tw = cw - 290 - 50;
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 64px ${display}`;
  ctx.fillText(data.animal.name, tx, cy + 112);

  ctx.font = `400 32px ${body}`;
  ctx.fillStyle = "rgba(245,240,255,.9)";
  wrap(ctx, data.animal.desc, tw, data.lang, 3).forEach((l, i) => ctx.fillText(l, tx, cy + 170 + i * 46));

  // ป้ายสัตว์คู่
  ctx.font = `500 28px ${body}`;
  const pairText = `${data.pairLabel}  ${data.pair.emoji} ${data.pair.name}`;
  const pw = ctx.measureText(pairText).width + 48;
  const py = cy + ch - 86;
  ctx.save();
  roundRect(ctx, tx, py, pw, 52, 26);
  const pg = ctx.createLinearGradient(tx, 0, tx + pw, 0);
  pg.addColorStop(0, "rgba(236,79,128,.55)");
  pg.addColorStop(1, "rgba(139,92,246,.55)");
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.3)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(pairText, tx + 24, py + 36);

  // ---------- เลข 3 ชุดหลังบวกสัตว์คู่ ----------
  ctx.textAlign = "center";
  ctx.font = `600 52px ${display}`;
  const pills = data.codes;
  const arrow = "  →  ";
  ctx.font = `600 52px ${display}`;
  const pillWs = pills.map((c) => ctx.measureText(c).width + 56);
  ctx.font = `400 34px ${body}`;
  const arrowW = ctx.measureText(arrow).width;
  const total = pillWs.reduce((a, b) => a + b, 0) + arrowW * (pills.length - 1);
  let px = W / 2 - total / 2;
  const rowY = 1130;
  pills.forEach((c, i) => {
    glass(ctx, px, rowY, pillWs[i], 84, 24, 0.12);
    ctx.font = `600 52px ${display}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(c, px + pillWs[i] / 2, rowY + 60);
    px += pillWs[i];
    if (i < pills.length - 1) {
      ctx.font = `400 34px ${body}`;
      ctx.fillStyle = "rgba(235,225,255,.7)";
      ctx.fillText(arrow, px + arrowW / 2, rowY + 54);
      px += arrowW;
    }
  });

  // ---------- ท้ายการ์ด ----------
  ctx.font = `500 28px ${body}`;
  ctx.fillStyle = "rgba(235,225,255,.75)";
  ctx.fillText(data.footer, W / 2, 1285);
  const fl = ctx.createLinearGradient(W / 2 - 160, 0, W / 2 + 160, 0);
  fl.addColorStop(0, "rgba(255,122,89,0)");
  fl.addColorStop(0.5, "rgba(236,79,128,.9)");
  fl.addColorStop(1, "rgba(139,92,246,0)");
  ctx.fillStyle = fl;
  ctx.fillRect(W / 2 - 160, 1240, 320, 2);

  return new Promise((resolve, reject) =>
    cv.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png")
  );
}
