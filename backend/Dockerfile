# syntax=docker/dockerfile:1
# =====================================================================
# Selene backend (Express) — image สำหรับ production
#   docker build -t selene-backend ./backend
# • Node LTS บน Alpine · ติดตั้งเฉพาะ dependency ที่ใช้รันจริง (npm ci --omit=dev)
# • รันด้วยผู้ใช้ node (ไม่ใช่ root) · โค้ดเป็นของ root (แก้ไม่ได้ขณะรัน) — เขียนได้เฉพาะ data/ และ uploads/
# • healthcheck ยิง GET /api/health (ตอบแค่ว่ายังมีชีวิต ไม่เปิดเผยข้อมูลระบบ)
# • ค่าลับทั้งหมดมาจาก environment ตอนรัน — ไม่มี .env ใน image (.dockerignore กันไว้)
# =====================================================================
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production \
    PORT=8787 \
    DATA_DIR=/app/data \
    UPLOAD_DIR=/app/uploads \
    LOG_FORMAT=json

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

COPY . .
RUN mkdir -p /app/data /app/uploads && chown -R node:node /app/data /app/uploads

USER node
EXPOSE 8787
VOLUME ["/app/uploads"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/api/health" || exit 1

CMD ["node", "server.js"]
