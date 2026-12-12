/* opsApi.js — API ฝั่งแอดมินของงานดูแลระบบ: error ล่าสุดจากหน้าเว็บ + backend 5xx */

import { api } from "./api";

export const opsApi = {
  errors: (source) => api("/api/admin/ops/errors" + (source ? `?source=${encodeURIComponent(source)}` : ""), { auth: true }),
  resolve: (fp) => api(`/api/admin/ops/errors/${encodeURIComponent(fp)}/resolve`, { method: "POST", auth: true }),
};
