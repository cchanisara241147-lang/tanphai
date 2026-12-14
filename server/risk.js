import { store } from "./store.js";

export const LEVELS = {
  1: "เฝ้าระวัง",
  2: "เตรียมพร้อม",
  3: "เตรียมอพยพ",
  4: "อพยพทันที",
};

export function distanceKm(a, b) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function isValidLocation(loc) {
  return (
    loc &&
    Number.isFinite(loc.lat) &&
    Number.isFinite(loc.lng) &&
    Math.abs(loc.lat) <= 90 &&
    Math.abs(loc.lng) <= 180
  );
}

export function activeAlerts() {
  return store.data.alerts.filter((a) => !a.expiresAt || new Date(a.expiresAt) > new Date());
}

// คืนคำเตือนที่ครอบคลุมตำแหน่งนี้ เรียงจากระดับสูงสุด
export function getRisk(loc) {
  const hits = activeAlerts()
    .map((a) => ({ alert: a, distanceKm: distanceKm(loc, a.center) }))
    .filter((x) => x.distanceKm <= x.alert.radiusKm)
    .sort((x, y) => y.alert.level - x.alert.level);

  if (hits.length === 0) {
    return { level: 0, levelName: "ไม่มีคำเตือน", alerts: [] };
  }
  const top = hits[0].alert;
  return {
    level: top.level,
    levelName: LEVELS[top.level],
    alerts: hits.map(({ alert, distanceKm }) => ({
      ...alert,
      levelName: LEVELS[alert.level],
      distanceKm: Math.round(distanceKm * 10) / 10,
      minutesUntilArrival: alert.arrivesAt
        ? Math.max(0, Math.round((new Date(alert.arrivesAt) - Date.now()) / 60000))
        : null,
    })),
  };
}

// ไกลเกิน maxKm ไม่นับว่าเป็นศูนย์ที่ "ใกล้" (ไม่ให้แนะนำศูนย์ข้ามจังหวัด)
export function findShelters(loc, { wheelchair = false, pets = false, limit = 3, maxKm = 50 } = {}) {
  return store.data.shelters
    .filter((s) => (!wheelchair || s.wheelchair) && (!pets || s.petsAllowed) && s.available > 0)
    .map((s) => ({ ...s, distanceKm: Math.round(distanceKm(loc, s) * 10) / 10 }))
    .filter((s) => s.distanceKm <= maxKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, limit);
}

// เช็กลิสต์เตรียมตัวที่ทีมตรวจทานแล้ว — AI ดึงจากตรงนี้แทนการแต่งเอง
const BASE_CHECKLIST = {
  flood: [
    { task: "เก็บเอกสารสำคัญ บัตรประชาชน ใส่ถุงกันน้ำ", when: "ทำได้เลย" },
    { task: "เตรียมกระเป๋าฉุกเฉิน: น้ำดื่ม อาหารแห้ง 3 วัน ไฟฉาย พาวเวอร์แบงก์ ยาประจำตัว", when: "ภายใน 1 ชม." },
    { task: "ชาร์จโทรศัพท์และพาวเวอร์แบงก์ให้เต็ม", when: "ทำได้เลย" },
    { task: "ย้ายรถ ของมีค่า และเครื่องใช้ไฟฟ้าขึ้นที่สูง", when: "ก่อนน้ำมา 3 ชม." },
    { task: "ปิดเบรกเกอร์ไฟฟ้าและวาล์วแก๊สก่อนออกจากบ้าน", when: "ก่อนออกจากบ้าน" },
    { task: "เดินทางไปศูนย์พักพิงหรือที่สูง อย่าเดินหรือขับรถผ่านน้ำไหลเชี่ยว", when: "ก่อนน้ำมา 1 ชม." },
  ],
  landslide: [
    { task: "สังเกตสัญญาณเตือน: น้ำในลำห้วยขุ่นข้น มีเสียงดังจากภูเขา ดินแยก", when: "ตลอดเวลา" },
    { task: "เตรียมกระเป๋าฉุกเฉินและเอกสารสำคัญ", when: "ทำได้เลย" },
    { task: "อพยพออกจากพื้นที่ลาดชันและเชิงเขาไปยังจุดปลอดภัย", when: "เมื่อได้รับคำเตือนระดับ 3 ขึ้นไป" },
  ],
  storm: [
    { task: "เก็บสิ่งของนอกบ้านที่อาจปลิว", when: "ทำได้เลย" },
    { task: "ชาร์จโทรศัพท์ เตรียมไฟฉาย น้ำดื่ม", when: "ทำได้เลย" },
    { task: "อยู่ในอาคารที่แข็งแรง ห่างจากหน้าต่าง ต้นไม้ใหญ่ และป้ายโฆษณา", when: "ขณะพายุเข้า" },
  ],
  earthquake: [
    { task: "ยึดตู้ ชั้นวาง และของหนักติดผนัง อย่าวางของหนักไว้ที่สูงเหนือเตียง", when: "ทำได้เลย" },
    { task: "เตรียมกระเป๋าฉุกเฉิน: น้ำดื่ม อาหารแห้ง 3 วัน ไฟฉาย นกหวีด ยาประจำตัว รองเท้าหุ้มส้น", when: "ทำได้เลย" },
    { task: "หมอบ ป้องกันศีรษะ และยึดเกาะใต้โต๊ะที่แข็งแรง (Drop, Cover, Hold On) อย่าวิ่งออกขณะสั่น", when: "ขณะแผ่นดินไหว" },
    { task: "ห้ามใช้ลิฟต์ ถ้าอยู่นอกอาคารให้ไปที่โล่ง ห่างอาคาร เสาไฟ และป้าย", when: "ขณะแผ่นดินไหว" },
    { task: "ปิดแก๊สและเบรกเกอร์ ตรวจรอยร้าวและกลิ่นแก๊สก่อนกลับเข้าอาคาร", when: "หลังสั่นหยุด" },
    { task: "เตรียมรับมืออาฟเตอร์ช็อก ถ้าอยู่ริมทะเลแล้วน้ำลดผิดปกติ ให้ขึ้นที่สูงทันที (สึนามิ)", when: "หลังสั่นหยุด" },
  ],
};

export function prepChecklist(hazard, household = {}) {
  const list = [...(BASE_CHECKLIST[hazard] || BASE_CHECKLIST.flood)];
  if (household.elderly || household.disabled)
    list.unshift(
      hazard === "earthquake"
        ? { task: "จัดที่นอนผู้สูงอายุให้ห่างตู้และของหนัก และวางไฟฉายกับนกหวีดไว้ข้างเตียง", when: "ทำได้เลย" }
        : { task: "ออกเดินทางเร็วกว่าปกติ และเลือกศูนย์พักพิงที่รถเข็นเข้าได้", when: "ก่อนเวลาที่แนะนำ 1 ชม." }
    );
  if (household.medical)
    list.splice(1, 0, { task: "เตรียมยาและอุปกรณ์การแพทย์อย่างน้อย 7 วัน พร้อมใบสั่งยา", when: "ทำได้เลย" });
  if (household.children)
    list.push({ task: "เตรียมนม ผ้าอ้อม ยาเด็ก และของใช้เด็ก", when: "ภายใน 1 ชม." });
  if (household.pets)
    list.push({ task: "เตรียมกรง สายจูง อาหารสัตว์ และเลือกศูนย์ที่รับสัตว์เลี้ยง", when: "ภายใน 1 ชม." });
  return list;
}
