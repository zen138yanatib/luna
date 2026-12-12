/* =====================================================================
   รูปแชร์ผลดูดวง — วาดด้วย <canvas> ในเบราว์เซอร์ (ไม่ต้องมี server)
   ---------------------------------------------------------------------
   สองขนาด: post 1080×1350 (4:5 โพสต์ IG/FB) · story 1080×1920 (9:16 สตอรี่)
   สไตล์เดียวกับไพ่ป๊อกของแอป: ฟ้ากลางคืน + ทองฟอยล์ + กรอบอาร์ตเดโค + ลายกิโยเช + ดาวโปรย
   ใช้ฟอนต์ชุดเดียวกับหน้าเว็บ (Inter Tight / Inter / Anuphan + ฟอนต์ระบบสำหรับจีน/ญี่ปุ่น)
   — โหลดฟอนต์ของตัวอักษรที่จะวาดจริงให้ครบก่อนวาด (document.fonts.load + fonts.ready)

   renderShareCard(spec, { format, art }) → Blob (PNG)
   spec (ข้อความทุกชิ้นแปลเป็นภาษาผู้ใช้มาแล้ว — ไฟล์นี้ไม่รู้จักภาษา):
     { kind: "tarot"|"poker"|"daily"|"phone"|"birthday", lang, kicker, date?, question?, footer, host,
       cards?: [{ label, name, orient?, reversed?, keywords? }], text?, quote?,   ← ไพ่ (art[i] = รูปหน้าไพ่ใบที่ i)
       phone?: { number, score, scoreLabel, grade, gradeColor, counts, colors, pairs: [{ pair, rating }], pairsLabel },
       birth?: { code, codeLabel, parts: [{ n, label }], bornLine, animal: { emoji, name, desc }, pairLabel, pair: { emoji, name }, codes } }
   ไม่มีข้อมูลส่วนตัวอื่นนอกจากที่อยู่ใน spec (ไม่มีอีเมล/ชื่อบัญชี)
   ===================================================================== */

import { localeOf } from "./i18n";

export const SHARE_FORMATS = { post: { w: 1080, h: 1350 }, story: { w: 1080, h: 1920 } };
export const CARD_ART_RATIO = { tarot: 470 / 272, poker: 314 / 226 };

const GOLD = ["#9a6a12", "#f3d27a", "#fff3c4", "#d6a63e", "#f7df96", "#a77418"];
const GOLD_STOPS = [0, 0.22, 0.4, 0.58, 0.8, 1];
const EMOJI_FONT = `"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`;

// ตัวสุ่มที่ได้ผลเดิมทุกครั้งจาก seed เดียวกัน → ผลเดิมได้รูปหน้าตาเดิม
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function hashStr(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// อ่านชื่อฟอนต์จริงที่ next/font สร้างไว้ (เช่น __Inter_Tight_abc123, __Anuphan_…, ฟอนต์ CJK ของระบบ)
function familyOf(className) {
  const el = document.createElement("span");
  el.className = className;
  el.style.cssText = "position:absolute;visibility:hidden;pointer-events:none";
  el.textContent = "x";
  document.body.appendChild(el);
  const f = getComputedStyle(el).fontFamily;
  el.remove();
  return f || "system-ui, sans-serif";
}

// โหลดฟอนต์ให้ครบทุกตัวอักษรที่จะวาด (ฟอนต์ไทยแบ่งเป็นช่วง unicode — ต้องบอกข้อความจริง)
export async function prepareFonts(texts) {
  const display = familyOf("font-display");
  const body = familyOf("font-body");
  const sample = Array.from(new Set(Array.from(texts.filter(Boolean).join(" ") + "Selene0123456789"))).join("").slice(0, 4000);
  if (document.fonts?.load) {
    await Promise.all(
      [`600 64px ${display}`, `700 64px ${display}`, `400 32px ${body}`, `500 32px ${body}`, `600 32px ${body}`].map((f) => document.fonts.load(f, sample))
    ).catch(() => {});
    await document.fonts.ready;
  }
  return { display, body };
}

// ---------- รูปทรงพื้นฐาน ----------
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function gold(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  GOLD.forEach((c, i) => g.addColorStop(GOLD_STOPS[i], c));
  return g;
}
function star4(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.28;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}
function diamond(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
}

// ข้อความสีทอง (ไล่สีตามความกว้างของข้อความ)
function goldText(ctx, text, x, y, size, align = "center") {
  const w = ctx.measureText(text).width;
  const x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  ctx.textAlign = align;
  ctx.fillStyle = gold(ctx, x0, y - size, x0 + w, y);
  ctx.fillText(text, x, y);
}

// ข้อความตัวห่าง (หัว/ลายน้ำ — ละตินสั้น ๆ) วาดทีละตัว ใช้ได้ทุกเบราว์เซอร์
function spaced(ctx, text, x, y, spacing, fill) {
  const chars = Array.from(text);
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  let cx = x - total / 2;
  ctx.textAlign = "left";
  ctx.fillStyle = fill === "gold" ? gold(ctx, cx, y - 40, cx + total, y) : fill;
  chars.forEach((c, i) => {
    ctx.fillText(c, cx, y);
    cx += widths[i] + spacing;
  });
  return total;
}

// ตัดบรรทัดตามคำ (Intl.Segmenter ตัดคำไทย/จีน/ญี่ปุ่นได้) ไม่ให้กว้างเกิน maxW · เกินจำนวนบรรทัด = ใส่ …
export function wrapLines(ctx, text, maxW, lang, maxLines = 3) {
  if (!text || maxLines < 1) return [];
  const seg =
    typeof Intl !== "undefined" && Intl.Segmenter
      ? Array.from(new Intl.Segmenter(localeOf(lang), { granularity: "word" }).segment(text), (s) => s.segment)
      : text.split(/(\s+)/);
  const lines = [];
  let line = "";
  let used = 0;
  for (let i = 0; i < seg.length; i++) {
    const w = seg[i];
    if (w === "\n") {
      lines.push(line.trim());
      line = "";
      used = i + 1;
      if (lines.length === maxLines) break;
      continue;
    }
    const test = line + w;
    if (ctx.measureText(test).width > maxW && line.trim()) {
      lines.push(line.trim());
      line = w.trimStart();
      used = i;
      if (lines.length === maxLines) break;
    } else line = test;
    // คำเดียวยาวกว่าบรรทัด (เช่น ข้อความไม่มีช่องว่าง) → ตัดเป็นตัวอักษร
    while (ctx.measureText(line).width > maxW && line.length > 1 && lines.length < maxLines) {
      let cut = line.length - 1;
      while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxW) cut--;
      lines.push(line.slice(0, cut));
      line = line.slice(cut);
    }
  }
  const truncated = lines.length >= maxLines && (used < seg.length || line.trim());
  if (lines.length < maxLines && line.trim()) lines.push(line.trim());
  if (truncated) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (ctx.measureText(last + "…").width > maxW && last.length) last = last.slice(0, -1);
    lines[maxLines - 1] = last.replace(/[\s,.;:—-]+$/, "") + "…";
  }
  return lines.filter((l, i) => l || i < lines.length - 1);
}

// ---------- ฉากหลัง: ฟ้ากลางคืน + แสงทอง + ดาว + กิโยเช + กรอบอาร์ตเดโค ----------
function drawSky(ctx, W, H, rand) {
  const bg = ctx.createLinearGradient(0, 0, W * 0.3, H);
  bg.addColorStop(0, "#0a0822");
  bg.addColorStop(0.45, "#160f3d");
  bg.addColorStop(1, "#1f0c3a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glows = [
    [W / 2, H * 0.36, W * 0.62, "rgba(255,211,107,.16)"],
    [W * 0.1, H * 0.12, W * 0.5, "rgba(139,92,246,.30)"],
    [W * 0.95, H * 0.7, W * 0.55, "rgba(214,58,108,.22)"],
    [W * 0.2, H * 0.98, W * 0.6, "rgba(99,102,241,.22)"],
  ];
  for (const [x, y, r, c] of glows) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // ลายกุหลาบกิโยเชจาง ๆ กลางรูป
  ctx.save();
  ctx.globalAlpha = 0.09;
  ctx.strokeStyle = gold(ctx, 0, H * 0.2, W, H * 0.6);
  ctx.lineWidth = 1.4;
  const cy = H * 0.42;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.ellipse(W / 2, cy, W * 0.42, W * 0.16, (Math.PI / 18) * i, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // ดาวจุด + ดาวประกายสีทอง
  const n = Math.round((W * H) / 6000);
  for (let i = 0; i < n; i++) {
    const x = rand() * W;
    const y = rand() * H;
    ctx.fillStyle = `rgba(255,${235 + Math.round(rand() * 20)},${200 + Math.round(rand() * 55)},${0.18 + rand() * 0.55})`;
    ctx.beginPath();
    ctx.arc(x, y, rand() * 1.7 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 14; i++) {
    const x = i % 2 === 0 ? 74 + rand() * 30 : W - 104 + rand() * 30; // ชิดขอบ ไม่ทับตัวหนังสือ
    const y = 220 + rand() * (H - 440);
    ctx.save();
    ctx.fillStyle = i % 3 === 0 ? "#fff3c4" : "#f3d27a";
    ctx.shadowColor = "rgba(255,211,107,.9)";
    ctx.shadowBlur = 16;
    star4(ctx, x, y, 5 + rand() * 8);
    ctx.fill();
    ctx.restore();
  }
}

// กรอบทอง 3 ชั้น + พัดอาร์ตเดโคที่มุม
function drawFrame(ctx, W, H) {
  const g = gold(ctx, 0, 0, W, H);
  ctx.save();
  ctx.strokeStyle = g;
  ctx.lineWidth = 4;
  roundRect(ctx, 34, 34, W - 68, H - 68, 26);
  ctx.stroke();
  ctx.lineWidth = 1.4;
  roundRect(ctx, 48, 48, W - 96, H - 96, 18);
  ctx.stroke();
  ctx.setLineDash([0, 9]);
  ctx.lineCap = "round";
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.75;
  roundRect(ctx, 60, 60, W - 120, H - 120, 12);
  ctx.stroke();
  ctx.restore();

  // พัดซันเบิร์สต์ที่มุม (หมุนตามมุม)
  const corners = [
    [60, 60, 0],
    [W - 60, 60, Math.PI / 2],
    [W - 60, H - 60, Math.PI],
    [60, H - 60, -Math.PI / 2],
  ];
  for (const [x, y, rot] of corners) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = g;
    ctx.fillStyle = g;
    ctx.lineWidth = 1.6;
    for (const r of [30, 48, 66]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0.06, Math.PI / 2 - 0.06);
      ctx.stroke();
    }
    ctx.lineWidth = 1.1;
    for (let i = 1; i < 6; i++) {
      const a = (i / 6) * (Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 30, Math.sin(a) * 30);
      ctx.lineTo(Math.cos(a) * 66, Math.sin(a) * 66);
      ctx.stroke();
    }
    diamond(ctx, 14, 14, 7);
    ctx.fill();
    ctx.restore();
  }
}

// จันทร์เสี้ยวทอง (รูปทรงเดียวกับหลังไพ่ของแอป)
const CRESCENT = "M58 30a21 21 0 1 0 0 40 17 17 0 1 1 0-40z";
function drawCrescent(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 100, size / 100);
  ctx.translate(0, 0);
  ctx.shadowColor = "rgba(255,211,107,.8)";
  ctx.shadowBlur = 24;
  ctx.fillStyle = gold(ctx, 30, 30, 70, 70);
  ctx.fill(new Path2D(CRESCENT));
  ctx.restore();
}

function drawHeader(ctx, W, fonts, spec, top) {
  // SELENE ตัวห่าง + จันทร์เสี้ยว
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 50px ${fonts.display}`;
  const y = top + 66;
  const total = (() => {
    const chars = Array.from("SELENE");
    return chars.reduce((a, c) => a + ctx.measureText(c).width, 0) + 16 * (chars.length - 1);
  })();
  drawCrescent(ctx, W / 2 - total / 2 - 46, y - 18, 64);
  spaced(ctx, "SELENE", W / 2 + 10, y, 16, "gold");

  // kicker ระหว่างเส้นทอง ◆
  ctx.font = `500 30px ${fonts.body}`;
  const k = spec.kicker || "";
  const kw = ctx.measureText(k).width;
  const ky = y + 62;
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,243,214,.9)";
  ctx.fillText(k, W / 2, ky);
  const lineW = Math.min(170, (W - 220 - kw) / 2 - 30);
  const lg = gold(ctx, 0, 0, W, 0);
  ctx.fillStyle = lg;
  if (lineW > 20) {
    ctx.fillRect(W / 2 - kw / 2 - 28 - lineW, ky - 10, lineW, 2);
    ctx.fillRect(W / 2 + kw / 2 + 28, ky - 10, lineW, 2);
    diamond(ctx, W / 2 - kw / 2 - 20, ky - 9, 5);
    ctx.fill();
    diamond(ctx, W / 2 + kw / 2 + 20, ky - 9, 5);
    ctx.fill();
  }
  let bottom = ky + 14;
  if (spec.date) {
    ctx.font = `400 26px ${fonts.body}`;
    ctx.fillStyle = "rgba(226,219,255,.72)";
    ctx.fillText(spec.date, W / 2, bottom + 34);
    bottom += 44;
  }
  return bottom;
}

function drawFooter(ctx, W, H, fonts, spec) {
  const y = H - 172;
  const g = gold(ctx, W / 2 - 220, 0, W / 2 + 220, 0);
  ctx.fillStyle = g;
  ctx.fillRect(W / 2 - 220, y, 180, 2);
  ctx.fillRect(W / 2 + 40, y, 180, 2);
  diamond(ctx, W / 2, y + 1, 9);
  ctx.fill();
  ctx.fillStyle = "#0a0822";
  diamond(ctx, W / 2, y + 1, 4);
  ctx.fill();

  ctx.font = `600 30px ${fonts.display}`;
  spaced(ctx, (spec.host || "selene").toUpperCase(), W / 2, y + 50, 6, "gold");
  ctx.font = `400 25px ${fonts.body}`;
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(226,219,255,.7)";
  ctx.fillText(`✦ ${spec.footer || ""} ✦`, W / 2, y + 86);
}

// ---------- ไพ่ ----------
// รูปหน้าไพ่ (ตัดมุมโค้ง) + เงาเรืองทอง + กรอบทอง · reversed = หมุน 180°
function drawCardArt(ctx, img, x, y, w, h, { reversed = false, rot = 0 } = {}) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(rot);
  const r = Math.max(12, w * 0.06);
  // เงา + แสงเรือง
  ctx.save();
  ctx.shadowColor = "rgba(255,200,90,.45)";
  ctx.shadowBlur = 60;
  ctx.fillStyle = "#120c30";
  roundRect(ctx, -w / 2, -h / 2, w, h, r);
  ctx.fill();
  ctx.shadowColor = "rgba(0,0,0,.55)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 24;
  ctx.fill();
  ctx.restore();
  // รูป
  ctx.save();
  roundRect(ctx, -w / 2, -h / 2, w, h, r);
  ctx.clip();
  if (img) {
    if (reversed) ctx.rotate(Math.PI);
    // cover: ครอบเต็มช่องโดยคงสัดส่วน
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const s = Math.max(w / iw, h / ih);
    ctx.drawImage(img, -(iw * s) / 2, -(ih * s) / 2, iw * s, ih * s);
  } else {
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, "#2d1b69");
    g.addColorStop(1, "#0e1638");
    ctx.fillStyle = g;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    drawCrescent(ctx, 0, 0, w * 0.4);
  }
  ctx.restore();
  // กรอบทอง
  ctx.strokeStyle = gold(ctx, -w / 2, -h / 2, w / 2, h / 2);
  ctx.lineWidth = Math.max(3, w * 0.012);
  roundRect(ctx, -w / 2, -h / 2, w, h, r);
  ctx.stroke();
  ctx.restore();
}

function pill(ctx, text, cx, y, fonts, { size = 26, fill = "rgba(255,211,107,.14)", stroke = "rgba(243,210,122,.6)", color = "#fff3c4", dot } = {}) {
  ctx.font = `600 ${size}px ${fonts.body}`;
  const tw = ctx.measureText(text).width;
  const padX = size * 0.9;
  const h = size * 1.9;
  const dotW = dot ? size * 0.9 : 0;
  const w = tw + padX * 2 + dotW;
  const x = cx - w / 2;
  ctx.save();
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  if (dot) {
    ctx.fillStyle = dot;
    ctx.beginPath();
    ctx.arc(x + padX + size * 0.25, y + h / 2, size * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.fillText(text, x + padX + dotW, y + h / 2 + size * 0.36);
  ctx.restore();
  return h;
}

function drawLines(ctx, lines, x, y, lh, color, align = "center") {
  ctx.textAlign = align;
  ctx.fillStyle = color;
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return lines.length * lh;
}

// ไพ่ใบเดียว (ทาโรต์ / ไพ่ป๊อก / ไพ่ประจำวัน): ไพ่ใหญ่ + ชื่อทอง + ตั้ง/กลับหัว + คำสำคัญ + ความหมาย/คำทำนาย AI
function layoutSingle(ctx, W, H, fonts, spec, art, top, story) {
  const c = spec.cards[0];
  const ratio = spec.kind === "poker" ? CARD_ART_RATIO.poker : CARD_ART_RATIO.tarot;
  const bottom = H - 190;
  const reserve = story ? 560 : 360;
  const ch = Math.min(bottom - top - reserve, 900);
  const cw = Math.min(ch / ratio, story ? 560 : 420);
  const cardH = cw * ratio;
  const cy = top + (story ? 40 : 22);
  drawCardArt(ctx, art[0], W / 2 - cw / 2, cy, cw, cardH, { reversed: c.reversed });

  let y = cy + cardH + (story ? 84 : 66);
  if (c.label) {
    ctx.font = `500 ${story ? 28 : 25}px ${fonts.body}`;
    ctx.fillStyle = "rgba(226,219,255,.75)";
    ctx.textAlign = "center";
    ctx.fillText(c.label, W / 2, y);
    y += story ? 70 : 60;
  }
  ctx.font = `700 ${story ? 74 : 62}px ${fonts.display}`;
  const nameLines = wrapLines(ctx, c.name, W - 240, spec.lang, 2);
  nameLines.forEach((l, i) => goldText(ctx, l, W / 2, y + i * (story ? 82 : 68), story ? 74 : 62));
  y += (nameLines.length - 1) * (story ? 82 : 68) + (story ? 26 : 20);
  if (c.orient) {
    y += pill(ctx, c.orient, W / 2, y, fonts, { size: story ? 28 : 24, dot: c.reversed ? "#ff7a9a" : "#5ee0a8" }) + (story ? 30 : 22);
  } else y += 14;
  if (c.keywords) {
    ctx.font = `500 ${story ? 30 : 27}px ${fonts.body}`;
    y += story ? 14 : 10;
    const kl = wrapLines(ctx, c.keywords, W - 260, spec.lang, 1);
    y += drawLines(ctx, kl, W / 2, y, 40, "rgba(243,210,122,.95)") + (story ? 22 : 12);
  }
  drawBodyText(ctx, W, fonts, spec, y, bottom, story);
}

// คำทำนาย/ความหมาย (ยาว) ในพื้นที่ที่เหลือ — คำทำนาย AI มีเครื่องหมายคำพูด
function drawBodyText(ctx, W, fonts, spec, y, bottom, story) {
  const text = spec.quote || spec.text;
  if (!text) return;
  const size = story ? 33 : 29;
  const lh = Math.round(size * 1.5);
  ctx.font = `400 ${size}px ${fonts.body}`;
  const maxLines = Math.max(0, Math.floor((bottom - y - 10) / lh));
  if (!maxLines) return;
  const lines = wrapLines(ctx, spec.quote ? `“${text}”` : text, W - 290, spec.lang, maxLines);
  drawLines(ctx, lines, W / 2, y + size, lh, "rgba(245,240,255,.92)");
}

// สามใบ: ไพ่เรียงแบบพัด (ใบกลางอยู่บน) + ป้ายตำแหน่ง/ชื่อใต้แต่ละใบ + คำทำนาย
function layoutTriple(ctx, W, H, fonts, spec, art, top, story) {
  const ratio = spec.kind === "poker" ? CARD_ART_RATIO.poker : CARD_ART_RATIO.tarot;
  const cw = story ? 300 : spec.kind === "poker" ? 290 : 262;
  const ch = cw * ratio;
  const dx = story ? 320 : 300;
  const cy = top + (story ? 60 : 30);
  const order = [0, 2, 1]; // วาดใบกลางทีหลังสุด (อยู่บน)
  for (const i of order) {
    const off = (i - 1) * dx;
    const rot = ((i - 1) * 6 * Math.PI) / 180;
    drawCardArt(ctx, art[i], W / 2 + off - cw / 2, cy + (i === 1 ? 0 : 18), cw, ch, { reversed: spec.cards[i].reversed, rot });
  }
  let y = cy + ch + (story ? 90 : 72);
  const colW = dx - 24;
  let maxH = 0;
  spec.cards.forEach((c, i) => {
    const x = W / 2 + (i - 1) * dx;
    let yy = y;
    ctx.font = `500 ${story ? 26 : 23}px ${fonts.body}`;
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(226,219,255,.75)";
    ctx.fillText(c.label || "", x, yy);
    yy += story ? 50 : 44;
    ctx.font = `700 ${story ? 38 : 34}px ${fonts.display}`;
    const nl = wrapLines(ctx, c.name, colW, spec.lang, 2);
    nl.forEach((l, j) => goldText(ctx, l, x, yy + j * (story ? 44 : 40), story ? 38 : 34));
    yy += (nl.length - 1) * (story ? 44 : 40);
    if (c.orient) {
      ctx.font = `500 ${story ? 24 : 22}px ${fonts.body}`;
      ctx.fillStyle = c.reversed ? "#ffb3c8" : "#a7f3d0";
      ctx.fillText(c.orient, x, yy + (story ? 40 : 36));
      yy += story ? 40 : 36;
    }
    maxH = Math.max(maxH, yy - y);
  });
  y += maxH + (story ? 50 : 30);
  // ไม่มีคำทำนาย AI → คำสำคัญของแต่ละใบ บรรทัดละใบ
  if (!spec.quote && !spec.text) {
    const size = story ? 30 : 27;
    ctx.font = `400 ${size}px ${fonts.body}`;
    spec.cards.forEach((c) => {
      if (!c.keywords || y + size > H - 200) return;
      const l = wrapLines(ctx, `${c.label} · ${c.keywords}`, W - 250, spec.lang, 1);
      y += drawLines(ctx, l, W / 2, y + size, size * 1.55, "rgba(243,210,122,.92)");
    });
    return;
  }
  drawBodyText(ctx, W, fonts, spec, y, H - 190, story);
}

// เบอร์โทร: วงแหวนคะแนนทอง + ระดับ + แถบสัดส่วน + คู่เลข
function layoutPhone(ctx, W, H, fonts, spec, top, story) {
  const p = spec.phone;
  let y = top + (story ? 90 : 50);
  ctx.font = `600 ${story ? 64 : 56}px ${fonts.display}`;
  goldText(ctx, p.number, W / 2, y + 20, story ? 64 : 56);
  y += story ? 90 : 66;

  const R = story ? 250 : 190;
  const cx = W / 2;
  const cy = y + R + 20;
  const start = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = story ? 30 : 24;
  ctx.strokeStyle = "rgba(255,255,255,.1)";
  ctx.beginPath();
  ctx.arc(cx, cy, R, start, start + sweep);
  ctx.stroke();
  ctx.strokeStyle = gold(ctx, cx - R, cy - R, cx + R, cy + R);
  ctx.shadowColor = "rgba(255,200,90,.6)";
  ctx.shadowBlur = 30;
  ctx.beginPath();
  ctx.arc(cx, cy, R, start, start + (sweep * Math.max(0, Math.min(100, p.score))) / 100);
  ctx.stroke();
  ctx.restore();
  // ขีดทองเล็ก ๆ รอบวง
  ctx.save();
  ctx.strokeStyle = "rgba(243,210,122,.45)";
  ctx.lineWidth = 2;
  for (let i = 0; i <= 20; i++) {
    const a = start + (sweep * i) / 20;
    const r1 = R + (story ? 30 : 24);
    const r2 = r1 + (i % 5 === 0 ? 16 : 8);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.font = `700 ${story ? 190 : 150}px ${fonts.display}`;
  goldText(ctx, String(p.score), cx, cy + (story ? 60 : 48), story ? 190 : 150);
  ctx.font = `500 ${story ? 32 : 28}px ${fonts.body}`;
  ctx.fillStyle = "rgba(226,219,255,.75)";
  ctx.textAlign = "center";
  ctx.fillText(`/ 100 · ${p.scoreLabel}`, cx, cy + (story ? 130 : 104));

  y = cy + R * 0.72 + (story ? 90 : 60);
  y += pill(ctx, p.grade, W / 2, y, fonts, { size: story ? 34 : 30, dot: p.gradeColor, fill: "rgba(255,211,107,.12)" }) + (story ? 60 : 40);

  // แถบสัดส่วนคู่เลข
  const total = Object.values(p.counts).reduce((a, b) => a + b, 0) || 1;
  const bw = W - 300;
  let bx = 150;
  ctx.save();
  roundRect(ctx, 150, y, bw, 16, 8);
  ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,.1)";
  ctx.fillRect(150, y, bw, 16);
  for (const k of ["good", "fair", "neutral", "bad"]) {
    const w = (bw * (p.counts[k] || 0)) / total;
    ctx.fillStyle = p.colors[k];
    ctx.fillRect(bx, y, w, 16);
    bx += w;
  }
  ctx.restore();
  y += story ? 70 : 52;

  // คู่เลข (4 คอลัมน์)
  ctx.font = `500 ${story ? 27 : 24}px ${fonts.body}`;
  ctx.fillStyle = "rgba(226,219,255,.75)";
  ctx.textAlign = "center";
  ctx.fillText(p.pairsLabel, W / 2, y);
  y += story ? 30 : 24;
  const cols = 4;
  const gw = story ? 170 : 150;
  const gh = story ? 100 : 82;
  const gap = story ? 24 : 18;
  const rowsFit = Math.max(1, Math.floor((H - 200 - y) / (gh + gap)));
  const list = p.pairs.slice(0, cols * rowsFit);
  const gx0 = W / 2 - (cols * gw + (cols - 1) * gap) / 2;
  list.forEach((pr, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, list.length - row * cols);
    const rowX0 = W / 2 - (inRow * gw + (inRow - 1) * gap) / 2;
    const x = (inRow < cols ? rowX0 : gx0) + (i % cols) * (gw + gap);
    const yy = y + row * (gh + gap);
    ctx.save();
    roundRect(ctx, x, yy, gw, gh, 18);
    ctx.fillStyle = "rgba(255,255,255,.06)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(243,210,122,.35)";
    ctx.stroke();
    ctx.fillStyle = p.colors[pr.rating];
    ctx.fillRect(x + 24, yy + 3, gw - 48, 4);
    ctx.restore();
    ctx.font = `700 ${story ? 50 : 42}px ${fonts.display}`;
    goldText(ctx, pr.pair, x + gw / 2, yy + gh / 2 + (story ? 18 : 15), story ? 50 : 42);
  });
}

// วันเกิด: เลข 3 หลักในกรอบทอง + ที่มา + สัตว์ประจำตัว + สัตว์คู่ + เลข 3 ชุด
function layoutBirthday(ctx, W, H, fonts, spec, top, story) {
  const b = spec.birth;
  let y = top + (story ? 80 : 40);
  ctx.font = `500 ${story ? 30 : 27}px ${fonts.body}`;
  ctx.fillStyle = "rgba(226,219,255,.78)";
  ctx.textAlign = "center";
  ctx.fillText(b.codeLabel, W / 2, y);
  y += story ? 30 : 24;

  const boxW = story ? 210 : 180;
  const boxH = story ? 250 : 206;
  const gap = 30;
  const x0 = W / 2 - (boxW * 3 + gap * 2) / 2;
  b.code.split("").forEach((d, i) => {
    const x = x0 + i * (boxW + gap);
    ctx.save();
    roundRect(ctx, x, y, boxW, boxH, 28);
    const fill = ctx.createLinearGradient(0, y, 0, y + boxH);
    fill.addColorStop(0, "rgba(255,255,255,.10)");
    fill.addColorStop(1, "rgba(255,255,255,.03)");
    ctx.fillStyle = fill;
    ctx.shadowColor = "rgba(0,0,0,.4)";
    ctx.shadowBlur = 30;
    ctx.shadowOffsetY = 14;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = gold(ctx, x, y, x + boxW, y + boxH);
    ctx.lineWidth = 3;
    roundRect(ctx, x, y, boxW, boxH, 28);
    ctx.stroke();
    ctx.font = `700 ${story ? 168 : 140}px ${fonts.display}`;
    goldText(ctx, d, x + boxW / 2, y + boxH / 2 + (story ? 58 : 50), story ? 168 : 140);
    ctx.font = `400 ${story ? 23 : 21}px ${fonts.body}`;
    ctx.fillStyle = "rgba(226,219,255,.75)";
    ctx.textAlign = "center";
    const lab = wrapLines(ctx, b.parts[i]?.label || "", boxW + gap - 6, spec.lang, 1)[0] || "";
    ctx.fillText(lab, x + boxW / 2, y + boxH + (story ? 44 : 38));
  });
  y += boxH + (story ? 108 : 86);
  ctx.font = `500 ${story ? 32 : 29}px ${fonts.body}`;
  ctx.fillStyle = "#fff3d6";
  ctx.fillText(b.bornLine, W / 2, y);
  y += story ? 60 : 40;

  // สัตว์ประจำตัว
  const cardX = 110;
  const cardW = W - 220;
  const cardH = story ? 420 : 330;
  ctx.save();
  roundRect(ctx, cardX, y, cardW, cardH, 36);
  ctx.fillStyle = "rgba(255,255,255,.06)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = gold(ctx, cardX, y, cardX + cardW, y + cardH);
  ctx.stroke();
  ctx.restore();
  const mx = cardX + (story ? 150 : 130);
  const my = y + cardH / 2;
  const mr = story ? 104 : 88;
  const halo = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 1.5);
  halo.addColorStop(0, "rgba(255,211,107,.35)");
  halo.addColorStop(1, "rgba(255,211,107,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(mx, my, mr * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = gold(ctx, mx - mr, my - mr, mx + mr, my + mr);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = `${story ? 120 : 100}px ${EMOJI_FONT}`;
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff";
  ctx.fillText(b.animal.emoji, mx, my + (story ? 42 : 35));

  const tx = mx + mr + 48;
  const tw = cardX + cardW - tx - 40;
  ctx.font = `700 ${story ? 60 : 52}px ${fonts.display}`;
  const ny = y + (story ? 104 : 86);
  goldText(ctx, b.animal.name, tx, ny, story ? 60 : 52, "left");
  ctx.font = `400 ${story ? 29 : 26}px ${fonts.body}`;
  const dl = wrapLines(ctx, b.animal.desc, tw, spec.lang, story ? 4 : 3);
  drawLines(ctx, dl, tx, ny + (story ? 56 : 48), story ? 44 : 38, "rgba(245,240,255,.9)", "left");
  ctx.font = `500 ${story ? 26 : 23}px ${fonts.body}`;
  const pt = `${b.pairLabel}  ${b.pair.emoji} ${b.pair.name}`;
  const pw = ctx.measureText(pt).width + 44;
  const py = y + cardH - (story ? 82 : 68);
  ctx.save();
  roundRect(ctx, tx, py, Math.min(pw, tw), story ? 52 : 46, 23);
  ctx.fillStyle = "rgba(255,211,107,.14)";
  ctx.fill();
  ctx.strokeStyle = "rgba(243,210,122,.6)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#fff3c4";
  ctx.textAlign = "left";
  ctx.fillText(pt, tx + 22, py + (story ? 35 : 31));
  y += cardH + (story ? 80 : 50);

  // เลข 3 ชุดหลังบวกสัตว์คู่
  const codes = b.codes || [];
  ctx.font = `700 ${story ? 50 : 44}px ${fonts.display}`;
  const cwid = codes.map((c) => ctx.measureText(c).width + 56);
  const arrowW = 54;
  const tot = cwid.reduce((a, c) => a + c, 0) + arrowW * Math.max(0, codes.length - 1);
  let x = W / 2 - tot / 2;
  const h = story ? 84 : 74;
  if (y + h > H - 190) return;
  codes.forEach((c, i) => {
    ctx.save();
    roundRect(ctx, x, y, cwid[i], h, 22);
    ctx.fillStyle = "rgba(255,255,255,.06)";
    ctx.fill();
    ctx.strokeStyle = "rgba(243,210,122,.55)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
    ctx.font = `700 ${story ? 50 : 44}px ${fonts.display}`;
    goldText(ctx, c, x + cwid[i] / 2, y + h / 2 + (story ? 18 : 16), story ? 50 : 44);
    x += cwid[i];
    if (i < codes.length - 1) {
      ctx.fillStyle = gold(ctx, x, 0, x + arrowW, 0);
      diamond(ctx, x + arrowW / 2, y + h / 2, 7);
      ctx.fill();
      x += arrowW;
    }
  });
}

// ข้อความทุกชิ้นใน spec (ใช้โหลดฟอนต์ให้ครบก่อนวาด)
export function specTexts(spec) {
  const out = [spec.kicker, spec.date, spec.question, spec.footer, spec.host, spec.text, spec.quote];
  for (const c of spec.cards || []) out.push(c.label, c.name, c.orient, c.keywords);
  if (spec.phone) out.push(spec.phone.number, spec.phone.grade, spec.phone.scoreLabel, spec.phone.pairsLabel);
  if (spec.birth) {
    const b = spec.birth;
    out.push(b.codeLabel, b.bornLine, b.animal?.name, b.animal?.desc, b.pairLabel, b.pair?.name, ...(b.parts || []).map((p) => p.label));
  }
  return out.filter(Boolean);
}

/* วาดรูปแชร์ → Blob PNG (ขนาดตาม format) · art = รูปหน้าไพ่ (HTMLImageElement) ตามลำดับ spec.cards */
export async function renderShareCard(spec, { format = "post", art = [] } = {}) {
  const { w: W, h: H } = SHARE_FORMATS[format] || SHARE_FORMATS.post;
  const story = format === "story";
  const fonts = await prepareFonts(specTexts(spec));

  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  const rand = rng(hashStr(spec.kind + "|" + specTexts(spec).join("|")));

  drawSky(ctx, W, H, rand);
  drawFrame(ctx, W, H);
  let top = drawHeader(ctx, W, fonts, spec, story ? 130 : 78);
  if (spec.question) {
    ctx.font = `400 ${story ? 29 : 26}px ${fonts.body}`;
    const ql = wrapLines(ctx, `“${spec.question}”`, W - 280, spec.lang, 2);
    top += 18 + drawLines(ctx, ql, W / 2, top + 40, 38, "rgba(255,243,214,.85)");
  }
  top += story ? 50 : 24;

  if (spec.kind === "phone") layoutPhone(ctx, W, H, fonts, spec, top, story);
  else if (spec.kind === "birthday") layoutBirthday(ctx, W, H, fonts, spec, top, story);
  else if ((spec.cards || []).length >= 3) layoutTriple(ctx, W, H, fonts, spec, art, top, story);
  else layoutSingle(ctx, W, H, fonts, spec, art, top, story);

  drawFooter(ctx, W, H, fonts, spec);

  return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), "image/png"));
}
