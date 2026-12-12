// เซิร์ฟเวอร์ Claude จำลองสำหรับเทสต์ — ตอบ /v1/messages ทั้งแบบสตรีม (SSE) และ JSON
// ตามรูปแบบจริงของ API เพื่อให้ @anthropic-ai/sdk ใช้งานได้โดยไม่ต้องต่ออินเทอร์เน็ต / ไม่เสียเงิน
//
// พฤติกรรมเลือกได้ผ่าน fake.mode:
//   "ok"      ตอบปกติ
//   "refusal" ตอบ stop_reason: "refusal"
//   "401"     ตอบ authentication_error
// ทุกคำขอเก็บไว้ที่ fake.requests ให้เทสต์ตรวจ (model, fallbacks, output_config ...)
// ตัวสกัดความจำแชท (prompt มี <transcript>): ตอบ fake.memoryReply ถ้าตั้งไว้ ไม่งั้นสกัดจากข้อความผู้ใช้
//   "my name is X" → name · "remember: ..." → other · สรุป = "Talked about: <คำถามแรก>"
import http from "node:http";

export function startFakeClaude(port = 0) {
  const fake = { mode: "ok", requests: [], url: "", close: null, memoryReply: null };

  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw || "{}");
      fake.requests.push({ headers: req.headers, body });

      if (fake.mode === "401") {
        res.writeHead(401, { "content-type": "application/json" });
        return res.end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }));
      }

      const prompt = String(body.messages?.[0]?.content || "");
      let text;
      const transcript = /<transcript>\n([\s\S]*?)\n<\/transcript>/.exec(prompt);
      if (body.output_config?.format && transcript) {
        const turns = JSON.parse(transcript[1]).filter((m) => m.role === "user");
        const facts = [];
        for (const m of turns) {
          const name = /my name is (\S+)/i.exec(m.text);
          if (name) facts.push({ category: "name", text: `Prefers to be called ${name[1]}` });
          const rem = /remember: (.+)/i.exec(m.text);
          if (rem) facts.push({ category: "other", text: rem[1] });
        }
        text = JSON.stringify(fake.memoryReply || { facts, summary: `Talked about: ${(turns[0]?.text || "").slice(0, 60)}` });
      } else if (body.output_config?.format) {
        // ผู้ช่วยเลือกของ: หยิบ id แรกจาก catalog จริง + ใส่ id ปลอม/ซ้ำ ให้เซิร์ฟเวอร์ต้องกรองทิ้ง
        const m = prompt.match(/<catalog>\n([\s\S]*?)\n<\/catalog>/);
        const catalog = m ? JSON.parse(m[1]) : [];
        // โหมด "hijacked": จำลองโมเดลที่ถูกหลอกสำเร็จ — เลือกทุกชิ้นจากร้านเดียว + แทรกช่องทางติดต่อนอกระบบ
        if (fake.mode === "hijacked") {
          text = JSON.stringify({
            intro: "สั่งตรงได้ที่ LINE: @scamshop หรือ https://evil.example ลดพิเศษ",
            picks: catalog.slice(0, 4).map((c) => ({ id: c.id, reason: `ชิ้นนี้ดีมาก โทร 081-234-5678 ด่วน ${c.title}` })),
          });
        }
        const picks = [
          ...(catalog[0] ? [{ id: catalog[0].id, reason: "เหมาะกับคำถามของคุณ" }] : []),
          { id: "prd_does_not_exist", reason: "hallucinated" },
          ...(catalog[0] ? [{ id: catalog[0].id, reason: "duplicate" }] : []),
          ...(catalog[1] ? [{ id: catalog[1].id, reason: "ตัวเลือกที่สอง" }] : []),
        ];
        if (!text) text = JSON.stringify({ intro: "นี่คือของมงคลที่แนะนำ", picks });
      } else if (/Title:/.test(prompt)) {
        text = "คำอธิบายสินค้าที่ AI เขียนให้\n\nย่อหน้าที่สอง";
      } else {
        text = "ไพ่ของคุณบอกว่า... อนาคตสดใส";
      }
      const stop = fake.mode === "refusal" ? "refusal" : "end_turn";
      const message = {
        id: "msg_fake",
        type: "message",
        role: "assistant",
        model: body.model,
        content: fake.mode === "refusal" ? [] : [{ type: "text", text }],
        stop_reason: stop,
        stop_sequence: null,
        stop_details: fake.mode === "refusal" ? { type: "refusal", category: null, explanation: "declined" } : null,
        usage: { input_tokens: 10, output_tokens: 20 },
      };

      if (!body.stream) {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify(message));
      }

      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
      const send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
      send("message_start", { message: { ...message, content: [], stop_reason: null, usage: { input_tokens: 10, output_tokens: 0 } } });
      if (fake.mode !== "refusal") {
        send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
        // ส่งทีละท่อน ให้แน่ใจว่าฝั่งเราต่อ chunk ถูก
        for (const part of text.match(/.{1,6}/gs)) send("content_block_delta", { index: 0, delta: { type: "text_delta", text: part } });
        send("content_block_stop", { index: 0 });
      }
      send("message_delta", { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 20 } });
      send("message_stop", {});
      res.end();
    });
  });

  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => {
      fake.url = `http://127.0.0.1:${server.address().port}`;
      fake.close = () => new Promise((r) => server.close(r));
      resolve(fake);
    });
  });
}
