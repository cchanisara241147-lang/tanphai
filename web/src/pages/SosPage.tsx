import { useEffect, useState } from "react";
import { HoldButton } from "../components/HoldButton";
import { Icon } from "../components/Icon";
import { getPosition, vibrate } from "../lib/device";
import { useApp } from "../state/AppState";
import type { SosPayload } from "../types";

const SITUATIONS = ["ติดอยู่ในบ้าน", "น้ำขึ้นสูง", "มีคนบาดเจ็บ", "ผู้สูงอายุ/ผู้ป่วย", "ไฟฟ้าดับ"];
const STEPS = [
  ["received", "ส่งคำขอแล้ว"],
  ["assigned", "จัดทีมกู้ภัยแล้ว"],
  ["en_route", "ทีมกำลังเดินทาง"],
  ["arrived", "ทีมถึงจุดเกิดเหตุ"],
] as const;

function smsLink(num: string | undefined, p: SosPayload | null) {
  if (!num || !p) return null;
  const body = `SOS ${p.location.lat.toFixed(5)},${p.location.lng.toFixed(5)} คน:${p.people} ${p.situations.join(",")}`;
  return `sms:${num}?body=${encodeURIComponent(body)}`;
}

export function SosPage() {
  const { location, setLocation, sos, pendingSos, sendSos, cancelSos, config } = useApp();
  const [picked, setPicked] = useState<string[]>([]);
  const [people, setPeople] = useState(1);
  const [gps, setGps] = useState("กำลังหาพิกัด GPS…");

  useEffect(() => {
    getPosition(8000)
      .then((loc) => {
        setLocation(loc);
        setGps(`แนบพิกัด GPS อัตโนมัติ (แม่นยำ ±${loc.accuracy} ม.)`);
      })
      .catch(() => setGps(location && !location.demo && !location.label ?"ใช้พิกัดล่าสุดที่บันทึกไว้" : "ยังหาพิกัดไม่ได้ กรุณาเปิด GPS"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async () => {
    vibrate([100, 50, 100]);
    // ห้ามส่งทีมไปพิกัดตัวอย่างหรือพื้นที่ที่ค้นหา (อาจไม่ใช่ที่ที่ผู้ใช้อยู่จริง)
    let loc = location && !location.demo && !location.label ? location : null;
    try {
      loc = await getPosition(5000);
    } catch {
      /* ใช้พิกัดล่าสุด */
    }
    if (!loc) return alert("ยังไม่มีพิกัด กรุณาเปิด GPS แล้วลองอีกครั้ง หรือโทร 1784 / 1669");
    await sendSos({ location: loc, situations: picked, people });
  };

  const active = sos && !["resolved", "cancelled"].includes(sos.status);
  const stepIdx = STEPS.findIndex(([k]) => k === sos?.status);
  const sms = sos?.status === "queued" ? smsLink(config?.sosSmsNumber, pendingSos) : null;
  const sentText =
    sos?.status === "sending" ? "กำลังส่ง…"
    : sos?.status === "queued" ? "ยังส่งไม่ได้เพราะไม่มีอินเทอร์เน็ต ระบบจะส่งอัตโนมัติเมื่อกลับมาออนไลน์ ถ้าทำได้ให้ส่ง SMS หรือโทร 1784 ทันที"
    : `อยู่ในที่ปลอดภัยที่สุดที่ทำได้ เปิดเสียงโทรศัพท์ไว้${sos?.queuePosition ? ` · คิวที่ ${sos.queuePosition}` : ""}${sos?.team ? ` · ทีม: ${sos.team}` : ""}`;

  return (
    <main className="view sos" aria-labelledby="sos-title">
      <header className="chat-head">
        <a href="#home" className="icon-btn plain" aria-label="กลับหน้าหลัก"><Icon name="back" /></a>
        <h1 id="sos-title" className="h1">ขอความช่วยเหลือ</h1>
      </header>

      {!active ? (
        <div>
          <fieldset className="block">
            <legend className="h3">สถานการณ์ของคุณ (เลือกได้หลายข้อ)</legend>
            <div className="chips wrap">
              {SITUATIONS.map((s) => {
                const on = picked.includes(s);
                return (
                  <button key={s} type="button" className="chip" aria-pressed={on}
                    onClick={() => setPicked((p) => (on ? p.filter((x) => x !== s) : [...p, s]))}>
                    {s}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="stepper">
            <span className="h3">จำนวนคนที่ต้องช่วย</span>
            <div>
              <button type="button" className="round outline" aria-label="ลดจำนวน" onClick={() => setPeople((n) => Math.max(1, n - 1))}>−</button>
              <output aria-live="polite">{people}</output>
              <button type="button" className="round outline" aria-label="เพิ่มจำนวน" onClick={() => setPeople((n) => Math.min(50, n + 1))}>+</button>
            </div>
          </div>
          <HoldButton onComplete={submit} />
        </div>
      ) : (
        <div className="sos-sent">
          <div className="sent-card">
            <h2 className="h1">ส่ง SOS แล้ว</h2>
            <p>{sentText}</p>
          </div>
          <ol className="steps">
            {STEPS.map(([k, label], i) => (
              <li key={k} className={i <= stepIdx ? "done" : undefined}>{label}</li>
            ))}
          </ol>
          {sms && <a className="btn btn-ghost" href={sms}>ส่งทาง SMS แทน (ไม่มีอินเทอร์เน็ต)</a>}
          <button className="btn btn-ghost" onClick={() => confirm("ยืนยันว่าปลอดภัยแล้ว และต้องการยกเลิก SOS?") && cancelSos()}>
            ยกเลิก SOS (ปลอดภัยแล้ว)
          </button>
        </div>
      )}

      <div className="card soft small">
        <strong>{gps}</strong>
        <p className="muted">ไม่มีอินเทอร์เน็ต? ระบบจะเก็บคำขอไว้และส่งอัตโนมัติเมื่อกลับมาออนไลน์ หรือส่งทาง SMS</p>
      </div>
      <nav className="hotlines" aria-label="เบอร์ฉุกเฉิน">
        <a href="tel:1784"><b>1784</b><span>สายด่วนภัยพิบัติ</span></a>
        <a href="tel:1669"><b>1669</b><span>เจ็บป่วยฉุกเฉิน</span></a>
        <a href="tel:191"><b>191</b><span>แจ้งเหตุด่วน</span></a>
      </nav>
    </main>
  );
}
