# ทันภัย · ระบบแจ้งเหตุฉุกเฉิน SOS ภัยพิบัติ (PWA)

เว็บแอปสำหรับประชาชน: เตือนภัยล่วงหน้าพร้อมนับถอยหลัง, ปุ่ม SOS และ API สำหรับแชตบอต (เช่น Botnoi บน LINE)
เปิดผ่านลิงก์ได้ทันที และติดตั้งลงหน้าจอโฮมเพื่อรับการแจ้งเตือนและใช้แบบออฟไลน์ได้

## เริ่มใช้งาน

หน้าเว็บเป็น **React + Vite + TypeScript** ส่วนเซิร์ฟเวอร์เป็น **Node + Express**

```bash
npm install
cp .env.example .env   # แล้วใส่ค่า ADMIN_TOKEN และ PUBLIC_API_KEY
```

**ตอนพัฒนา** (แก้โค้ดแล้วหน้าเว็บอัปเดตทันที):

```bash
node --env-file=.env node_modules/.bin/concurrently "node --watch server/index.js" "vite"
```

หรือรันแยกสองหน้าต่าง: `node --env-file=.env --watch server/index.js` และ `npx vite`
แล้วเปิด http://localhost:5173 (Vite ส่งต่อ `/api` ไปที่เซิร์ฟเวอร์พอร์ต 3000)

**ตอนใช้งานจริง:**

```bash
npm run build
node --env-file=.env server/index.js
```

เปิด http://localhost:3000 แล้วกด "ลองด้วยพื้นที่ตัวอย่าง" เพื่อดูคำเตือนตัวอย่าง

> Service worker และ Push ทำงานเฉพาะหลัง `npm run build` (ไม่เปิดในโหมดพัฒนา)

## โครงสร้าง

```
server/            Express API + Web Push + LINE
web/
  index.html
  public/icons/
  src/
    main.tsx       จุดเริ่มต้น + ลงทะเบียน service worker
    App.tsx        เมนูล่างและสลับหน้า (#home, #sos, #api)
    sw.ts          service worker: ออฟไลน์ + รับ Push
    state/         AppState: ตำแหน่ง ความเสี่ยง เช็กลิสต์ SOS (เก็บในเครื่องด้วย)
    pages/         HomePage, SosPage, ApiPage
    components/    AlertCard, RiskScale, Checklist, HoldButton, Icon
    lib/           api.ts (เรียก API), device.ts (GPS, ออนไลน์/ออฟไลน์, localStorage)
vite.config.ts     ตั้งค่า Vite + PWA manifest
```

> Service worker, GPS และ Push ทำงานบน `localhost` หรือ **HTTPS** เท่านั้น ตอนขึ้นระบบจริงต้องมี HTTPS

## สิ่งที่มี

| ส่วน | รายละเอียด |
|---|---|
| หน้าหลัก | ระดับเตือนภัย 1–4, นับถอยหลังถึงเวลาที่ภัยมาถึง, ที่มาของข้อมูล, เช็กลิสต์ตามประเภทภัยและสมาชิกในบ้าน, ศูนย์พักพิงใกล้สุด (ลิงก์นำทาง) |
| API สำหรับแชตบอต | `/api/v1/*` ตอบ { success, message, data } ภาษาไทย — ดูเอกสารและลองเรียกได้ที่หน้า #api |
| SOS | กดค้าง 3 วินาที, เลือกสถานการณ์และจำนวนคน, แนบ GPS, ติดตามสถานะ, ถ้าออฟไลน์จะเก็บไว้ส่งเมื่อกลับมาออนไลน์ และเสนอส่ง SMS |
| ออฟไลน์ | หน้าแอปและข้อมูลล่าสุด (คำเตือน, เช็กลิสต์, ศูนย์พักพิง) เปิดได้แม้ไม่มีเน็ต |
| Push | ศูนย์สั่งการประกาศคำเตือน → ส่ง Push ถึงทุกเครื่องในรัศมีทันที |

## API

สาธารณะ
- `GET /api/risk?lat=&lng=` ระดับความเสี่ยงที่ตำแหน่งนี้
- `GET /api/checklist?hazard=flood&elderly=1` เช็กลิสต์เตรียมตัว
- `GET /api/shelters?lat=&lng=&wheelchair=1` ศูนย์พักพิงใกล้สุด
- `POST /api/sos` · `GET /api/sos/:id` · `POST /api/sos/:id/cancel`
- `POST /api/push/subscribe`
- `GET /api/v1/risk|shelters|alerts`, `POST /api/v1/sos`, `POST /api/v1/sos/cancel` (ดูหน้า #api)

ศูนย์สั่งการ (ต้องส่ง `Authorization: Bearer $ADMIN_TOKEN`)
- `POST /api/admin/alerts` ประกาศคำเตือนและส่ง Push
- `GET /api/admin/sos` · `PATCH /api/admin/sos/:id` `{ status, team }`

ตัวอย่างประกาศคำเตือน:

```bash
curl -X POST http://localhost:3000/api/admin/alerts \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"title":"น้ำท่วมฉับพลัน","hazard":"flood","level":3,"area":"[อำเภอ จังหวัด]","center":{"lat":7.0086,"lng":100.4747},"radiusKm":15,"arrivesAt":"2026-12-15T18:00:00+07:00","source":"[หน่วยงาน]"}'
```

## ก่อนใช้งานจริง

- **ข้อมูลตัวอย่าง:** คำเตือน (`demo-flood-1`) และศูนย์พักพิงใน `server/store.js` เป็นข้อมูลสมมติ ต้องแทนที่ด้วยข้อมูลจากหน่วยงานจริง
- **ฐานข้อมูล:** ตอนนี้เก็บใน `data/db.json` ควรเปลี่ยนเป็น PostgreSQL + PostGIS
- **เช็กลิสต์:** อยู่ใน `server/risk.js` ควรให้ผู้เชี่ยวชาญตรวจทาน
- **SMS / LINE / Cell Broadcast:** ยังไม่ได้เชื่อม ต้องต่อกับผู้ให้บริการ
- **ความเป็นส่วนตัว:** ตำแหน่งและข้อมูลสุขภาพเป็นข้อมูลส่วนบุคคล ต้องมีหน้าขอความยินยอมตาม PDPA
- **Rate limit:** ตอนนี้เก็บในหน่วยความจำ ถ้ามีหลายเซิร์ฟเวอร์ควรใช้ Redis
