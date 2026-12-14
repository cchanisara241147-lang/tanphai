import { useEffect, useState, type CSSProperties } from "react";
import type { Alert } from "../types";
import { LEVEL_COLORS } from "../types";

const pad = (x: number) => String(x).padStart(2, "0");
export const hms = (s: number) => `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;

export function useSecondsLeft(arrivesAt: string | null) {
  const calc = () => (arrivesAt ? Math.max(0, Math.floor((new Date(arrivesAt).getTime() - Date.now()) / 1000)) : null);
  const [left, setLeft] = useState(calc);
  useEffect(() => {
    setLeft(calc());
    const t = setInterval(() => setLeft(calc()), 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrivesAt]);
  return left;
}

export function AlertCard({ alert, checkedAt }: { alert: Alert; checkedAt: string }) {
  const left = useSecondsLeft(alert.arrivesAt);
  const sub =
    left === null ? "ติดตามประกาศอย่างใกล้ชิด" : left === 0 ? "ภัยอาจถึงพื้นที่ของคุณแล้ว ให้อยู่ในที่ปลอดภัย" : "คาดว่าภัยจะถึงพื้นที่ของคุณในอีก";
  const updated = new Date(checkedAt).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });

  return (
    <section className="alert-card" style={{ "--level": LEVEL_COLORS[alert.level] } as CSSProperties} aria-live="polite">
      <div className="row-between">
        <span className="badge">ระดับ {alert.level} · {alert.levelName}</span>
        <span className="small">อัปเดต {updated}</span>
      </div>
      <div>
        <h2 className="alert-title">{alert.title}{alert.area && ` · ${alert.area}`}</h2>
        <p className="alert-sub">{sub}</p>
      </div>
      {left !== null && (
        <div className="countdown" role="timer" aria-label="เวลาที่เหลือก่อนภัยมาถึง">
          <div><span>{pad(Math.floor(left / 3600))}</span><small>ชั่วโมง</small></div>
          <div><span>{pad(Math.floor((left % 3600) / 60))}</span><small>นาที</small></div>
          <div><span>{pad(left % 60)}</span><small>วินาที</small></div>
        </div>
      )}
      <p className="small">
        ที่มา: {alert.source || "-"}
        {alert.accuracy && ` · ความแม่นยำโดยประมาณ ${alert.accuracy}`}
        {alert.demo && " · ข้อมูลตัวอย่าง"}
      </p>
      <a href="#prep" className="btn btn-light" onClick={(e) => { e.preventDefault(); document.getElementById("prep")?.scrollIntoView({ behavior: "smooth" }); }}>ดูวิธีเตรียมตัว</a>
    </section>
  );
}
