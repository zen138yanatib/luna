# syntax=docker/dockerfile:1
# =====================================================================
# Selene frontend (Next.js) — build แบบ output: "standalone" (ดู next.config.mjs)
#   docker build -t selene-frontend --build-arg NEXT_PUBLIC_API_BASE=https://selene.example.com .
# • NEXT_PUBLIC_* ถูกฝังลงในโค้ดตอน build (รวมถึง CSP connect-src ใน next.config.mjs)
#   → เปลี่ยนโดเมน API ต้อง build ใหม่ ตั้งตอนรันไม่มีผล
# • image สุดท้ายมีแค่ server.js + ไฟล์ที่ใช้จริง · รันด้วยผู้ใช้ nextjs (ไม่ใช่ root)
# =====================================================================

# ---------- 1) ติดตั้ง dependency ----------
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ---------- 2) build ----------
FROM node:22-alpine AS build
WORKDIR /app
ARG NEXT_PUBLIC_API_BASE
ARG NEXT_PUBLIC_APP_VERSION
ENV NEXT_PUBLIC_API_BASE=${NEXT_PUBLIC_API_BASE} \
    NEXT_PUBLIC_APP_VERSION=${NEXT_PUBLIC_APP_VERSION} \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production
RUN test -n "$NEXT_PUBLIC_API_BASE" || (echo "build arg NEXT_PUBLIC_API_BASE is required (e.g. https://selene.example.com)" >&2; exit 1)
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---------- 3) image ที่ใช้รัน ----------
FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
RUN addgroup -S -g 1001 nextjs && adduser -S -u 1001 -G nextjs nextjs
COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/" || exit 1

CMD ["node", "server.js"]
