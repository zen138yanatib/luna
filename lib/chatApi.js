// เรียก API บทสนทนา + ความจำของแชท (backend/src/routes/chat.js) — คืน { ok, status, data } แบบเดียวกับ api()
import { api } from "./api";

const enc = encodeURIComponent;

export const listConversations = () => api("/api/chat/conversations", { auth: true });
export const createConversation = (title) => api("/api/chat/conversations", { method: "POST", auth: true, body: title ? { title } : {} });
export const getConversation = (id) => api(`/api/chat/conversations/${enc(id)}`, { auth: true });
export const renameConversation = (id, title) => api(`/api/chat/conversations/${enc(id)}`, { method: "PATCH", auth: true, body: { title } });
export const deleteConversation = (id) => api(`/api/chat/conversations/${enc(id)}`, { method: "DELETE", auth: true });
export const deleteAllConversations = () => api("/api/chat/conversations", { method: "DELETE", auth: true });

export const getMemory = () => api("/api/chat/memory", { auth: true });
export const setMemoryEnabled = (enabled) => api("/api/chat/memory/settings", { method: "PUT", auth: true, body: { enabled } });
export const forgetMemoryItem = (id) => api(`/api/chat/memory/${enc(id)}`, { method: "DELETE", auth: true });
export const forgetAllMemory = () => api("/api/chat/memory", { method: "DELETE", auth: true });
