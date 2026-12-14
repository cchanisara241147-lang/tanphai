import { useState } from "react";
import { Icon } from "../components/Icon";
import { useApp } from "../state/AppState";

// ลิงก์ที่โชว์ในเอกสาร/ตัวอย่าง (ปุ่มทดลองยังเรียกเซิร์ฟเวอร์ที่เปิดอยู่จริงด้วย path สัมพัทธ์)
// ponytail: ค่าตายตัว — ถ้าเปลี่ยนโดเมน (เช่น tanphai.app) แก้บรรทัดนี้กับ servers ใน openapi.json
const ORIGIN = "https://tanphai.onrender.com";

const ENDPOINTS = [
  {
    method: "GET", path: "/api/v1/risk",
    params: "lat, lng หรือ place (ชื่อตำบล/อำเภอ/จังหวัด) ใน query",
    desc: "ระดับความเสี่ยงของพื้นที่ และคำเตือนที่ครอบคลุมจุดนั้น message พร้อมตอบผู้ใช้ได้ทันที",
    curl: `curl "${ORIGIN}/api/v1/risk?place=หาดใหญ่"`,
  },
  {
    method: "GET", path: "/api/v1/shelters",
    params: "lat, lng หรือ place · wheelchair=1, pets=1 (ไม่บังคับ)",
    desc: "ศูนย์พักพิงที่ยังว่าง เรียงจากใกล้สุด ไม่เกิน 50 กม. สูงสุด 5 แห่ง",
    curl: `curl "${ORIGIN}/api/v1/shelters?lat=7.0086&lng=100.4747&wheelchair=1"`,
  },
  {
    method: "GET", path: "/api/v1/alerts",
    params: "ไม่มี",
    desc: "คำเตือนภัยที่ยังมีผลอยู่ทั้งหมด",
    curl: `curl "${ORIGIN}/api/v1/alerts"`,
  },
  {
    method: "POST", path: "/api/v1/sos",
    params: "lat, lng หรือ place · people, situations[], notes, contact (JSON) + หัวข้อ x-api-key",
    desc: "ส่งคำขอความช่วยเหลือเข้าศูนย์สั่งการ ได้ id และ token กลับมา เก็บ token ไว้ใช้ยกเลิก",
    curl: `curl -X POST "${ORIGIN}/api/v1/sos" \\\n  -H "x-api-key: <รหัส API>" -H "content-type: application/json" \\\n  -d '{"lat":7.0086,"lng":100.4747,"people":3,"situations":["น้ำท่วมถึงบ้าน"],"contact":"0812345678"}'`,
  },
  {
    method: "GET", path: "/api/v1/sos/:id",
    params: "id ใน path",
    desc: "สถานะคำขอ SOS และลำดับคิว",
    curl: `curl "${ORIGIN}/api/v1/sos/SOS-xxxxxxxx"`,
  },
  {
    method: "POST", path: "/api/v1/sos/cancel",
    params: "id, token (JSON) + หัวข้อ x-api-key",
    desc: "ยกเลิก SOS ได้เฉพาะผู้ที่ถือ token ของคำขอนั้น",
    curl: `curl -X POST "${ORIGIN}/api/v1/sos/cancel" \\\n  -H "x-api-key: <รหัส API>" -H "content-type: application/json" \\\n  -d '{"id":"SOS-xxxxxxxx","token":"<token>"}'`,
  },
];

const RESPONSES: [string, number, string][] = [
  ["ระดับ 3 · เตรียมอพยพ: …", 200, "พื้นที่อยู่ในเขตคำเตือน (ข้อความต่างไปตามคำเตือน)"],
  ["ไม่มีคำเตือนภัยในพื้นที่นี้", 200, "พื้นที่ปลอดภัย ณ ตอนนี้"],
  ["ศูนย์พักพิงใกล้สุด: …", 200, "พบศูนย์พักพิง (data เรียงจากใกล้สุด)"],
  ["ส่ง SOS สำเร็จ รหัส … · คิวที่ …", 201, "สร้างคำขอแล้ว ศูนย์สั่งการเห็นทันที"],
  ["ยกเลิก SOS แล้ว", 200, "เปลี่ยนสถานะเป็นยกเลิก"],
  ["ต้องระบุ lat และ lng หรือ place", 400, "ไม่ได้ส่งตำแหน่ง หรือพิกัดไม่ถูกต้อง"],
  ["ไม่มีสิทธิ์ใช้งาน API", 401, "ขาดหรือผิด x-api-key"],
  ["ไม่พบสถานที่ \"…\"", 404, "ค้นชื่อสถานที่ไม่เจอ ลองใส่ชื่ออำเภอหรือจังหวัด"],
  ["ไม่พบศูนย์พักพิงในระยะ 50 กม.", 404, "ไม่มีศูนย์ที่ว่างอยู่ใกล้พอ"],
  ["ไม่พบคำขอ", 404, "รหัส SOS ไม่มี หรือ token ไม่ตรง"],
  ["คำขอนี้ถูกยกเลิกไปแล้ว", 409, "ยกเลิกซ้ำ"],
  ["ส่งคำขอถี่เกินไป กรุณารอสักครู่", 429, "เกิน 60 ครั้งต่อนาทีต่อ IP"],
];

const LINE_BOT = `// LINE bot (Node 18+) — ตั้ง Webhook URL ใน LINE Developers เป็น https://<บอทของคุณ>/webhook
import express from "express";
const TANPHAI = "${ORIGIN}";
const LINE_TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN;
const app = express();
app.use(express.json());

app.post("/webhook", async (req, res) => {
  res.sendStatus(200); // ตอบ LINE ทันที แล้วค่อยทำงาน
  for (const ev of req.body.events ?? []) {
    if (ev.type !== "message") continue;
    const m = ev.message;
    // ผู้ใช้แชร์ตำแหน่ง → ใช้ lat,lng · พิมพ์ข้อความ → ใช้เป็นชื่อสถานที่
    const q = m.type === "location" ? \`lat=\${m.latitude}&lng=\${m.longitude}\`
            : m.type === "text" ? \`place=\${encodeURIComponent(m.text)}\` : null;
    if (!q) continue;
    const [risk, shelters] = await Promise.all([
      fetch(\`\${TANPHAI}/api/v1/risk?\${q}\`).then((r) => r.json()),
      fetch(\`\${TANPHAI}/api/v1/shelters?\${q}\`).then((r) => r.json()),
    ]);
    await fetch("https://api.line.me/v2/bot/message/reply", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: \`Bearer \${LINE_TOKEN}\` },
      body: JSON.stringify({ replyToken: ev.replyToken, messages: [{ type: "text", text: \`\${risk.message}\\n\${shelters.message}\` }] }),
    });
  }
});
app.listen(8080);`;

export function ApiPage() {
  const [place, setPlace] = useState("หาดใหญ่");
  const [key, setKey] = useState("");
  const [last, setLast] = useState<{ id: string; token: string } | null>(null);
  const [out, setOut] = useState("");
  const [busy, setBusy] = useState(false);
  const { location, refreshRisk } = useApp();
  const [admin, setAdmin] = useState("");
  const [level, setLevel] = useState(2);

  async function call(method: "GET" | "POST", path: string, body?: object, auth?: Record<string, string>) {
    setBusy(true);
    try {
      const r = await fetch(path, {
        method,
        headers: body ? { "content-type": "application/json", ...(auth ?? { "x-api-key": key }) } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await r.json();
      setOut(`HTTP ${r.status}\n${JSON.stringify(json, null, 2)}`);
      if (path.endsWith("/sos") && json.success) setLast({ id: json.data.id, token: json.data.token });
      if (path.endsWith("/cancel") && json.success) setLast(null);
      if (path.includes("/admin/alerts") && r.ok) refreshRisk(); // ให้แถบคำเตือนบนหน้าเว็บอัปเดตทันที
    } catch (e) {
      setOut(`เรียกไม่สำเร็จ: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }
  const q = `place=${encodeURIComponent(place)}`;

  return (
    <main className="view api" aria-labelledby="api-title">
      <header className="chat-head">
        <a href="#home" className="icon-btn plain" aria-label="กลับหน้าหลัก"><Icon name="back" /></a>
        <div>
          <h1 id="api-title" className="h1">API Documentation</h1>
          <p className="muted">ใช้ API เหล่านี้เพื่อเชื่อมต่อกับระบบภายนอก เช่น LINE Bot, Botnoi, Mobile App หรือระบบอื่น ๆ</p>
        </div>
      </header>

      <div className="base-url">
        <b>Base URL:</b> <code>{ORIGIN}/api/v1</code>
        <button className="btn btn-ghost" onClick={() => navigator.clipboard?.writeText(`${ORIGIN}/api/v1`)}>คัดลอก</button>
      </div>
      <p className="muted small">ทุกคำตอบเป็น JSON มี success, message (ภาษาไทย พร้อมตอบผู้ใช้) และ data · ใช้ข้อมูลชุดเดียวกับหน้าเว็บ</p>

      <section className="card" aria-labelledby="doc-title">
        <h2 id="doc-title" className="h2">เอกสาร API (OpenAPI 3)</h2>
        <p>ไฟล์มาตรฐานที่อธิบายทุก endpoint, พารามิเตอร์, รูปแบบข้อมูล และตัวอย่างคำตอบ นำเข้าเครื่องมือหรือระบบอื่นได้ทันที</p>
        <ul className="api-list">
          <li><b>Postman / Insomnia:</b> Import → Link → วาง <code>{ORIGIN}/openapi.json</code></li>
          <li><b>Swagger Editor:</b> File → Import URL (หรือเปิด editor.swagger.io แล้ววางเนื้อไฟล์)</li>
          <li><b>Botnoi / ระบบอื่น:</b> ใช้ endpoint ด้านล่าง ตอบกลับผู้ใช้ด้วยค่า <code>message</code> ได้เลย</li>
        </ul>
        <div className="api-btns">
          <a className="btn btn-dark" href="/openapi.json" target="_blank" rel="noreferrer">เปิด openapi.json</a>
          <a className="btn btn-ghost" href="/openapi.json" download="tanphai-openapi.json">ดาวน์โหลด</a>
        </div>
      </section>

      {ENDPOINTS.map((e) => (
        <section key={e.method + e.path} className="card api-ep">
          <h2 className="h2"><span className={`verb ${e.method.toLowerCase()}`}>{e.method}</span> <code>{e.path}</code></h2>
          <p className="muted small">พารามิเตอร์: {e.params}</p>
          <p>{e.desc}</p>
          <pre className="code">{e.curl}</pre>
        </section>
      ))}

      <section className="card" aria-labelledby="line-title">
        <h2 id="line-title" className="h2">ตัวอย่าง: เชื่อมกับ LINE bot</h2>
        <p>ผู้ใช้แชร์ตำแหน่งหรือพิมพ์ชื่ออำเภอใน LINE → บอทเรียก API ทันภัย → ตอบระดับความเสี่ยงและศูนย์พักพิงใกล้สุด</p>
        <pre className="code">{LINE_BOT}</pre>
        <p className="muted small">ถ้าใช้ Botnoi: ไม่ต้องเขียนโค้ดนี้ ให้ตั้ง API call ใน Botnoi ไปที่ endpoint เดียวกัน แล้วแสดงค่า message</p>
      </section>

      <section className="card" aria-labelledby="try-title">
        <h2 id="try-title" className="h2">ลองสั่งงานจากหน้านี้</h2>
        <p className="muted small">ดูความเสี่ยง/ศูนย์พักพิง/คำเตือน เปิดให้ใช้ทั่วไป ส่วน "ส่ง SOS" และ "ยกเลิก" ต้องมีรหัส API (PUBLIC_API_KEY ในไฟล์ .env)</p>
        <div className="api-form">
          <label>สถานที่ (place)<input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="เช่น หาดใหญ่" /></label>
          <label>รหัส API (x-api-key)<input value={key} onChange={(e) => setKey(e.target.value)} type="password" autoComplete="off" /></label>
        </div>
        <div className="api-btns">
          <button className="btn btn-ghost" disabled={busy || !place} onClick={() => call("GET", `/api/v1/risk?${q}`)}>ดูความเสี่ยง</button>
          <button className="btn btn-ghost" disabled={busy || !place} onClick={() => call("GET", `/api/v1/shelters?${q}`)}>ศูนย์พักพิง</button>
          <button className="btn btn-ghost" disabled={busy} onClick={() => call("GET", "/api/v1/alerts")}>คำเตือนทั้งหมด</button>
          <button className="btn btn-dark" disabled={busy || !key || !place} onClick={() => call("POST", "/api/v1/sos", { place, people: 1, notes: "ทดสอบจากหน้า API" })}>ส่ง SOS ทดสอบ</button>
          <button className="btn btn-ghost" disabled={busy || !key || !last} onClick={() => last && call("POST", "/api/v1/sos/cancel", last)}>
            ยกเลิก SOS{last ? ` ${last.id}` : ""}
          </button>
        </div>
        {out && <pre className="code" aria-live="polite">{out}</pre>}
      </section>

      <section className="card" aria-labelledby="admin-title">
        <h2 id="admin-title" className="h2"><span className="verb post">POST</span> <code>/api/admin/alerts</code> · ทดสอบประกาศคำเตือน</h2>
        <p className="muted small">
          สำหรับศูนย์สั่งการ ใช้ ADMIN_TOKEN ในไฟล์ .env (หัวข้อ Authorization: Bearer) · ประกาศแล้วระบบส่ง Push ถึงเครื่องที่กด "รับการแจ้งเตือน" ในรัศมี
          และส่ง LINE ถ้าตั้งค่าไว้ · คำเตือนทดสอบตั้งที่ตำแหน่ง{location ? "ปัจจุบันของคุณ" : "ตัวอย่าง (หาดใหญ่)"} รัศมี 5 กม. หมดอายุใน 30 นาที
        </p>
        <div className="api-form">
          <label>ระดับ
            <select value={level} onChange={(e) => setLevel(Number(e.target.value))}>
              <option value={1}>1 · เฝ้าระวัง</option><option value={2}>2 · เตรียมพร้อม</option>
              <option value={3}>3 · เตรียมอพยพ</option><option value={4}>4 · อพยพทันที</option>
            </select>
          </label>
          <label>ADMIN_TOKEN<input value={admin} onChange={(e) => setAdmin(e.target.value)} type="password" autoComplete="off" /></label>
        </div>
        <div className="api-btns">
          <button className="btn btn-dark" disabled={busy || !admin} onClick={() => call("POST", "/api/admin/alerts", {
            title: "ทดสอบระบบแจ้งเตือน", level, hazard: "storm", area: "พื้นที่ทดสอบ (ไม่ใช่เหตุจริง)",
            center: location ? { lat: location.lat, lng: location.lng } : { lat: 7.0086, lng: 100.4747 }, radiusKm: 5,
            arrivesAt: new Date(Date.now() + 60 * 60_000).toISOString(), expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(), source: "ทดสอบระบบ",
          }, { authorization: `Bearer ${admin}` })}>ยิงคำเตือนทดสอบ</button>
        </div>
        <p className="muted small">ผลลัพธ์แสดงในกล่องคำตอบด้านบน · push.sent = จำนวนเครื่องที่ส่งถึง, push.line = สถานะ LINE</p>
      </section>

      <section aria-labelledby="resp-title" className="stack">
        <h2 id="resp-title" className="h2">คำตอบที่จะได้รับ</h2>
        <div className="card table-wrap" style={{ padding: 0 }}>
          <table className="table">
            <thead><tr><th scope="col">message</th><th scope="col">status</th><th scope="col">ความหมาย</th></tr></thead>
            <tbody>
              {RESPONSES.map(([m, s, d]) => <tr key={m}><td>{m}</td><td className="tnum">{s}</td><td className="muted">{d}</td></tr>)}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
