// Web Push: ส่งการแจ้งเตือนถึงเครื่องผู้ใช้แม้ไม่ได้เปิดเว็บอยู่
import fs from "node:fs";
import path from "node:path";
import * as webpush from "web-push";
import { store } from "./store.js";
import { distanceKm, isValidLocation, LEVELS } from "./risk.js";

function loadVapid() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  }
  // สำหรับทดลองในเครื่อง: สร้างคีย์ครั้งแรกแล้วเก็บไว้ (ใช้งานจริงให้ตั้งค่าใน env)
  const file = path.join(store.dataDir, "vapid.json");
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    const keys = webpush.generateVAPIDKeys();
    fs.mkdirSync(store.dataDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(keys));
    return keys;
  }
}

const vapid = loadVapid();
webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", vapid.publicKey, vapid.privateKey);

export const vapidPublicKey = vapid.publicKey;

export function saveSubscription(subscription, location) {
  if (!subscription?.endpoint || !subscription?.keys) throw new Error("subscription ไม่ถูกต้อง");
  const subs = store.data.pushSubscriptions;
  const existing = subs.find((s) => s.subscription.endpoint === subscription.endpoint);
  const loc = isValidLocation(location) ? { lat: location.lat, lng: location.lng } : null;
  if (existing) {
    existing.subscription = subscription;
    if (loc) existing.location = loc;
    existing.updatedAt = new Date().toISOString();
  } else {
    subs.push({ subscription, location: loc, createdAt: new Date().toISOString() });
  }
  store.save();
}

// ส่งคำเตือนไปยังทุกเครื่องที่อยู่ในรัศมี (ขยายขอบ 50% เผื่อคนกำลังเดินทาง)
export async function broadcastAlert(alert) {
  const targets = store.data.pushSubscriptions.filter(
    (s) => !s.location || distanceKm(s.location, alert.center) <= alert.radiusKm * 1.5,
  );
  const payload = JSON.stringify({
    title: `ระดับ ${alert.level} · ${LEVELS[alert.level]}: ${alert.title}`,
    body: `${alert.area} · เปิดเพื่อดูเวลาที่เหลือและสิ่งที่ต้องทำ`,
    level: alert.level,
    url: "/#home",
    tag: alert.id,
  });
  let sent = 0;
  const gone = [];
  await Promise.all(
    targets.map(async (t) => {
      try {
        await webpush.sendNotification(t.subscription, payload, { TTL: 3600, urgency: "high" });
        sent++;
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) gone.push(t.subscription.endpoint);
        else console.error("push error", err.statusCode ?? err.message);
      }
    }),
  );
  if (gone.length) {
    store.data.pushSubscriptions = store.data.pushSubscriptions.filter((s) => !gone.includes(s.subscription.endpoint));
    store.save();
  }
  const line = await sendLine(alert);
  return { targeted: targets.length, sent, line };
}

// LINE OA: broadcast ถึงทุกคนที่แอดเพื่อน
// ponytail: broadcast ไม่กรองตามพื้นที่ — ถ้าต้องส่งเฉพาะรัศมี ต้องเก็บ userId+ตำแหน่งผ่าน webhook แล้วใช้ multicast
async function sendLine(alert) {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) return "off";
  const text = `⚠️ ระดับ ${alert.level} · ${LEVELS[alert.level]}: ${alert.title}\n${alert.area}\nเปิดแอปทันภัยเพื่อดูเวลาที่เหลือและสิ่งที่ต้องทำ`;
  try {
    const res = await fetch("https://api.line.me/v2/bot/message/broadcast", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ messages: [{ type: "text", text: text.slice(0, 5000) }] }),
    });
    if (!res.ok) console.error("LINE error", res.status, await res.text());
    return res.ok ? "sent" : `error ${res.status}`;
  } catch (err) {
    console.error("LINE error", err.message);
    return "error";
  }
}
