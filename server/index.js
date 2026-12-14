import express from "express";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { store } from "./store.js";
import { getRisk, findShelters, activeAlerts, isValidLocation, prepChecklist, LEVELS } from "./risk.js";
import { createSos, updateSosStatus, publicSos, sosTokenMatches } from "./requests.js";
import { vapidPublicKey, saveSubscription, broadcastAlert } from "./push.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: "64kb" }));

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";

// ---------- helpers ----------
function parseLoc(src) {
  const loc = { lat: Number(src?.lat), lng: Number(src?.lng) };
  if (src?.accuracy != null) loc.accuracy = Number(src.accuracy);
  return isValidLocation(loc) ? loc : null;
}

// จำกัดจำนวนครั้งต่อ IP แบบง่าย (ใช้งานจริงควรใช้ Redis หรือ gateway)
function rateLimit({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip;
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) return res.status(429).json({ success: false, message: "ส่งคำขอถี่เกินไป กรุณารอสักครู่", error: "ส่งคำขอถี่เกินไป กรุณารอสักครู่" });
    arr.push(now);
    hits.set(key, arr);
    next();
  };
}

function requireAdmin(req, res, next) {
  const token = (req.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const ok =
    ADMIN_TOKEN &&
    token.length === ADMIN_TOKEN.length &&
    crypto.timingSafeEqual(Buffer.from(token), Buffer.from(ADMIN_TOKEN));
  if (!ok) return res.status(401).json({ error: "unauthorized" });
  next();
}

// ---------- public API ----------
app.get("/api/config", (req, res) => {
  res.json({ vapidPublicKey, sosSmsNumber: process.env.SOS_SMS_NUMBER || "", levels: LEVELS });
});

app.get("/api/risk", (req, res) => {
  const loc = parseLoc(req.query);
  if (!loc) return res.status(400).json({ error: "ต้องระบุ lat และ lng" });
  res.json({ ...getRisk(loc), checkedAt: new Date().toISOString() });
});

app.get("/api/alerts", (req, res) => {
  res.json(activeAlerts().map((a) => ({ ...a, levelName: LEVELS[a.level] })));
});

app.get("/api/checklist", (req, res) => {
  const household = Object.fromEntries(
    ["elderly", "disabled", "children", "medical", "pets"].map((k) => [k, req.query[k] === "1"]),
  );
  res.json(prepChecklist(String(req.query.hazard || "flood"), household));
});

app.get("/api/shelters", (req, res) => {
  const loc = parseLoc(req.query);
  if (!loc) return res.status(400).json({ error: "ต้องระบุ lat และ lng" });
  res.json(findShelters(loc, { wheelchair: req.query.wheelchair === "1", pets: req.query.pets === "1", limit: 5 }));
});

app.post("/api/sos", rateLimit({ windowMs: 60_000, max: 5 }), (req, res) => {
  const loc = parseLoc(req.body?.location);
  if (!loc) return res.status(400).json({ error: "ต้องมีพิกัด" });
  const sos = createSos({ ...req.body, location: loc, channel: "app" });
  res.status(201).json({ ...publicSos(sos), token: sos.token });
});

app.get("/api/sos/:id", (req, res) => {
  const sos = store.data.sos.find((s) => s.id === req.params.id);
  if (!sos) return res.status(404).json({ error: "ไม่พบคำขอ" });
  res.json(publicSos(sos));
});

app.post("/api/sos/:id/cancel", rateLimit({ windowMs: 60_000, max: 10 }), (req, res) => {
  const sos = store.data.sos.find((s) => s.id === req.params.id);
  // ตอบ 404 เหมือนกันทั้งกรณีไม่พบและ token ผิด เพื่อไม่ให้เดารหัสได้
  if (!sos || !sosTokenMatches(sos, req.body?.token)) return res.status(404).json({ error: "ไม่พบคำขอ" });
  res.json(publicSos(updateSosStatus(sos.id, "cancelled")));
});

app.post("/api/push/subscribe", rateLimit({ windowMs: 60_000, max: 10 }), (req, res) => {
  try {
    saveSubscription(req.body?.subscription, parseLoc(req.body?.location));
    res.status(201).json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// ---------- API สำหรับระบบอื่น (เช่น Botnoi / LINE bot) ----------
// ทุกคำตอบเป็น { success, message, data } — message เป็นภาษาไทยพร้อมตอบผู้ใช้ได้ทันที
const PUBLIC_API_KEY = process.env.PUBLIC_API_KEY || "";
const STATUS_TH = {
  received: "รับเรื่องแล้ว รอจัดทีม",
  assigned: "จัดทีมช่วยเหลือแล้ว",
  en_route: "ทีมกำลังเดินทางไป",
  arrived: "ทีมถึงที่เกิดเหตุแล้ว",
  resolved: "ช่วยเหลือเสร็จแล้ว",
  cancelled: "ยกเลิกแล้ว",
};
const reply = (res, status, message, data = null) => res.status(status).json({ success: status < 400, message, data });

function requireApiKey(req, res, next) {
  const key = req.get("x-api-key") || "";
  const ok = PUBLIC_API_KEY && key.length === PUBLIC_API_KEY.length && crypto.timingSafeEqual(Buffer.from(key), Buffer.from(PUBLIC_API_KEY));
  if (!ok) return reply(res, 401, "ไม่มีสิทธิ์ใช้งาน API");
  next();
}

// ponytail: cache ใน memory ไม่มีวันหมดอายุ — Nominatim จำกัด 1 req/วินาที ถ้าคนใช้เยอะให้ย้ายไป geocoder แบบเสียเงิน
const geoCache = new Map();
async function geocode(place) {
  if (geoCache.has(place)) return geoCache.get(place);
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=th&accept-language=th&q=${encodeURIComponent(place)}`;
  const r = await fetch(url, { headers: { "User-Agent": "tanphai-disaster-alert/1.0" } });
  const [hit] = r.ok ? await r.json() : [];
  const loc = hit ? { lat: Number(hit.lat), lng: Number(hit.lon), label: hit.display_name } : null;
  geoCache.set(place, loc);
  return loc;
}

// รับได้ทั้ง lat,lng หรือ place (ชื่อตำบล/อำเภอ/จังหวัด) — คืน null ถ้าตอบ error ไปแล้ว
async function resolveLoc(req, res) {
  const src = { ...req.query, ...req.body };
  const loc = parseLoc(src);
  if (loc) return loc;
  const place = String(src.place || "").trim().slice(0, 100);
  if (!place) return reply(res, 400, "ต้องระบุ lat และ lng หรือ place"), null;
  const found = await geocode(place).catch(() => null);
  if (!found) return reply(res, 404, `ไม่พบสถานที่ "${place}"`), null;
  return found;
}

const publicApi = express.Router();
publicApi.use(rateLimit({ windowMs: 60_000, max: 60 }));

publicApi.get("/risk", async (req, res) => {
  const loc = await resolveLoc(req, res);
  if (!loc) return;
  const risk = getRisk(loc);
  const top = risk.alerts[0];
  const eta = top?.minutesUntilArrival != null ? ` คาดว่าถึงในอีก ${Math.floor(top.minutesUntilArrival / 60)} ชม. ${top.minutesUntilArrival % 60} นาที` : "";
  const message = top ? `ระดับ ${top.level} · ${top.levelName}: ${top.title} (${top.area})${eta}` : "ไม่มีคำเตือนภัยในพื้นที่นี้";
  reply(res, 200, message, { location: loc, ...risk });
});

publicApi.get("/shelters", async (req, res) => {
  const loc = await resolveLoc(req, res);
  if (!loc) return;
  const list = findShelters(loc, { wheelchair: req.query.wheelchair === "1", pets: req.query.pets === "1", limit: 5 });
  if (!list.length) return reply(res, 404, "ไม่พบศูนย์พักพิงในระยะ 50 กม.", []);
  const s = list[0];
  reply(res, 200, `ศูนย์พักพิงใกล้สุด: ${s.name} ห่าง ${s.distanceKm} กม. ว่าง ${s.available} ที่`, list);
});

publicApi.get("/alerts", (req, res) => {
  const list = activeAlerts().map((a) => ({ ...a, levelName: LEVELS[a.level] }));
  reply(res, 200, list.length ? `มีคำเตือน ${list.length} รายการ` : "ตอนนี้ไม่มีคำเตือนภัย", list);
});

publicApi.post("/sos", requireApiKey, async (req, res) => {
  const loc = await resolveLoc(req, res);
  if (!loc) return;
  const sos = createSos({ ...req.body, location: loc, channel: "api" });
  const p = publicSos(sos);
  reply(res, 201, `ส่ง SOS สำเร็จ รหัส ${sos.id} · คิวที่ ${p.queuePosition}`, { ...p, token: sos.token });
});

publicApi.get("/sos/:id", (req, res) => {
  const sos = store.data.sos.find((s) => s.id === req.params.id);
  if (!sos) return reply(res, 404, "ไม่พบคำขอ");
  reply(res, 200, `${sos.id}: ${STATUS_TH[sos.status]}`, publicSos(sos));
});

publicApi.post("/sos/cancel", requireApiKey, (req, res) => {
  const sos = store.data.sos.find((s) => s.id === req.body?.id);
  if (!sos || !sosTokenMatches(sos, req.body?.token)) return reply(res, 404, "ไม่พบคำขอ");
  if (sos.status === "cancelled") return reply(res, 409, "คำขอนี้ถูกยกเลิกไปแล้ว", publicSos(sos));
  reply(res, 200, "ยกเลิก SOS แล้ว", publicSos(updateSosStatus(sos.id, "cancelled")));
});

app.use("/api/v1", publicApi);

// ---------- admin API (ศูนย์สั่งการ) ----------
app.get("/api/admin/sos", requireAdmin, (req, res) => {
  const order = { received: 0, assigned: 1, en_route: 2, arrived: 3, resolved: 4, cancelled: 5 };
  res.json([...store.data.sos].sort((a, b) => order[a.status] - order[b.status] || a.createdAt.localeCompare(b.createdAt)));
});

app.patch("/api/admin/sos/:id", requireAdmin, (req, res) => {
  try {
    const sos = updateSosStatus(req.params.id, req.body?.status, req.body?.team);
    if (!sos) return res.status(404).json({ error: "ไม่พบคำขอ" });
    res.json(sos);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// ประกาศคำเตือนใหม่ แล้วส่ง Push ถึงคนในพื้นที่ทันที
app.post("/api/admin/alerts", requireAdmin, async (req, res) => {
  const b = req.body || {};
  const center = parseLoc(b.center);
  const level = parseInt(b.level, 10);
  if (!center || !(level >= 1 && level <= 4) || !b.title || !(Number(b.radiusKm) > 0)) {
    return res.status(400).json({ error: "ต้องมี title, level (1-4), center {lat,lng}, radiusKm" });
  }
  const alert = {
    id: store.newId("ALERT"),
    hazard: ["flood", "landslide", "storm", "earthquake"].includes(b.hazard) ? b.hazard : "flood",
    title: String(b.title).slice(0, 80),
    level,
    area: String(b.area || "").slice(0, 120),
    center,
    radiusKm: Number(b.radiusKm),
    arrivesAt: b.arrivesAt ? new Date(b.arrivesAt).toISOString() : null,
    expiresAt: b.expiresAt ? new Date(b.expiresAt).toISOString() : null,
    accuracy: b.accuracy ? String(b.accuracy).slice(0, 40) : null,
    source: String(b.source || "").slice(0, 120),
    issuedAt: new Date().toISOString(),
  };
  store.data.alerts.push(alert);
  store.save();
  const push = await broadcastAlert(alert);
  res.status(201).json({ alert, push });
});

// ---------- static PWA (ไฟล์ที่ build จาก Vite: npm run build) ----------
const pub = path.resolve(here, "..", "dist");
app.use(
  express.static(pub, {
    setHeaders(res, file) {
      // service worker ต้องไม่ถูก cache ไม่งั้นอัปเดตแอปไม่ได้
      if (file.endsWith("sw.js")) res.setHeader("Cache-Control", "no-cache");
      if (file.endsWith(".webmanifest")) res.setHeader("Content-Type", "application/manifest+json");
    },
  }),
);
app.use("/api", (req, res) => res.status(404).json({ error: "not found" }));
// JSON เสีย/ใหญ่เกิน: ตอบเป็น JSON แทนหน้า HTML ที่มี stack trace
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  const message = err.type === "entity.parse.failed" ? "รูปแบบ JSON ไม่ถูกต้อง" : status >= 500 ? "เกิดข้อผิดพลาดในระบบ" : "คำขอไม่ถูกต้อง";
  res.status(status).json({ success: false, message, data: null, error: message });
});

app.listen(PORT, () => {
  console.log(`พร้อมใช้งานที่ http://localhost:${PORT}`);
  if (!ADMIN_TOKEN) console.log("หมายเหตุ: ยังไม่ได้ตั้ง ADMIN_TOKEN — API ฝั่งศูนย์สั่งการจะปิดไว้");
});
