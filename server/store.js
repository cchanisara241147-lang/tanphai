// ที่เก็บข้อมูลแบบง่าย: เก็บในหน่วยความจำและเขียนลงไฟล์ JSON
// ใช้งานจริงควรเปลี่ยนเป็นฐานข้อมูล (เช่น PostgreSQL + PostGIS สำหรับค้นหาตามพื้นที่)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(here, "..", "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

// ข้อมูลตัวอย่างสำหรับทดลอง (พิกัดสมมติ) — แทนที่ด้วยข้อมูลจากหน่วยงานจริง
function seed() {
  const now = Date.now();
  return {
    alerts: [
      {
        id: "demo-flood-1",
        hazard: "flood",
        title: "น้ำท่วมฉับพลัน",
        level: 3,
        area: "พื้นที่ตัวอย่าง",
        center: { lat: 7.0086, lng: 100.4747 },
        radiusKm: 15,
        arrivesAt: new Date(now + (5 * 60 + 20) * 60 * 1000).toISOString(),
        accuracy: "±1 ชม.",
        source: "[หน่วยงานพยากรณ์/เตือนภัย]",
        issuedAt: new Date(now - 2 * 60 * 1000).toISOString(),
        demo: true,
      },
    ],
    shelters: [
      { id: "s1", name: "[ศูนย์พักพิง 1]", lat: 7.0189, lng: 100.4801, capacity: 300, available: 140, wheelchair: true, petsAllowed: false },
      { id: "s2", name: "[ศูนย์พักพิง 2]", lat: 6.9921, lng: 100.4632, capacity: 150, available: 60, wheelchair: false, petsAllowed: true },
      { id: "s3", name: "[ศูนย์พักพิง 3]", lat: 7.0302, lng: 100.4951, capacity: 500, available: 410, wheelchair: true, petsAllowed: true },
    ],
    sos: [],
    pickups: [],
    pushSubscriptions: [],
  };
}

let db;
function load() {
  if (db) return db;
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  } catch {
    db = seed();
    save();
  }
  return db;
}

let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  }, 50);
}

export const store = {
  get data() {
    return load();
  },
  save,
  newId(prefix) {
    return `${prefix}-${crypto.randomBytes(4).toString("hex")}`;
  },
  dataDir: DATA_DIR,
};
