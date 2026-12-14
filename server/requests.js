// คำขอ SOS และคำขอรถรับ-ส่ง — ใช้ร่วมกันทั้งปุ่ม SOS ในแอปและ AI ผู้ช่วย
import crypto from "node:crypto";
import { store } from "./store.js";
import { isValidLocation } from "./risk.js";

export const SOS_STATUSES = ["received", "assigned", "en_route", "arrived", "resolved", "cancelled"];

function clean(s, max = 500) {
  return typeof s === "string" ? s.slice(0, max) : "";
}

export function createSos({ location, situations = [], people = 1, notes = "", contact = "", channel = "app" }) {
  if (!isValidLocation(location)) throw new Error("ต้องมีพิกัดที่ถูกต้อง");
  const sos = {
    id: store.newId("SOS"),
    createdAt: new Date().toISOString(),
    status: "received",
    location: { lat: location.lat, lng: location.lng, accuracy: location.accuracy ?? null },
    situations: (Array.isArray(situations) ? situations : []).map((s) => clean(s, 60)).slice(0, 10),
    people: Math.min(50, Math.max(1, parseInt(people, 10) || 1)),
    notes: clean(notes),
    contact: clean(contact, 30),
    channel,
    history: [{ status: "received", at: new Date().toISOString() }],
    // รหัสลับที่ให้เฉพาะผู้ส่ง SOS ใช้ยกเลิกได้ (ห้ามส่งออกใน publicSos)
    token: crypto.randomBytes(16).toString("hex"),
  };
  store.data.sos.push(sos);
  store.save();
  return sos;
}

export function updateSosStatus(id, status, team) {
  const sos = store.data.sos.find((s) => s.id === id);
  if (!sos) return null;
  if (!SOS_STATUSES.includes(status)) throw new Error("สถานะไม่ถูกต้อง");
  sos.status = status;
  if (team) sos.team = clean(team, 80);
  sos.history.push({ status, at: new Date().toISOString() });
  store.save();
  return sos;
}

export function sosTokenMatches(sos, token) {
  if (!sos?.token || typeof token !== "string" || token.length !== sos.token.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(sos.token));
}

export function publicSos(sos) {
  // ส่งให้ผู้ขอดูเฉพาะข้อมูลที่จำเป็น
  const queue = store.data.sos.filter((s) => s.status === "received" && s.createdAt < sos.createdAt).length + 1;
  return { id: sos.id, status: sos.status, team: sos.team ?? null, history: sos.history, queuePosition: sos.status === "received" ? queue : null };
}

