import { useEffect, type CSSProperties } from "react";
import { api } from "../lib/api";
import { usePersistentState } from "../lib/device";
import { useApp } from "../state/AppState";
import { LEVEL_COLORS, type Alert } from "../types";

const fmtMin = (m: number) => (m < 60 ? `${m} นาที` : m < 48 * 60 ? `${Math.round(m / 60)} ชม.` : `${Math.round(m / 1440)} วัน`);
const minutesFrom = (iso: string) => Math.round((new Date(iso).getTime() - Date.now()) / 60000);

export function AlertsTable() {
  const { online } = useApp();
  const [alerts, setAlerts] = usePersistentState<Alert[]>("allAlerts", []);

  useEffect(() => {
    if (online) api.alerts().then(setAlerts).catch(() => {}); // ออฟไลน์: ใช้รายการล่าสุด
  }, [online, setAlerts]);

  const sorted = [...alerts].sort((a, b) => b.level - a.level);

  return (
    <section className="card desk-only" id="situation" aria-labelledby="sit-title">
      <div className="row-between">
        <h2 id="sit-title" className="h2">ประกาศเตือนภัยทั่วประเทศ</h2>
        {alerts.some((a) => a.demo) && <span className="muted small">มีข้อมูลตัวอย่าง</span>}
      </div>
      {sorted.length === 0 ? (
        <p className="muted">ตอนนี้ไม่มีประกาศเตือนภัย</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th scope="col">พื้นที่</th><th scope="col">ภัย</th><th scope="col">ระดับ</th><th scope="col">คาดว่าจะถึง</th><th scope="col">อัปเดต</th></tr>
            </thead>
            <tbody>
              {sorted.map((a) => {
                const arrive = a.arrivesAt ? minutesFrom(a.arrivesAt) : null;
                const ago = a.issuedAt ? -minutesFrom(a.issuedAt) : null;
                return (
                  <tr key={a.id}>
                    <td>{a.area || "-"}</td>
                    <td>{a.title}</td>
                    <td><span className="lvl" style={{ "--c": LEVEL_COLORS[a.level] } as CSSProperties}>{a.level} · {a.levelName}</span></td>
                    <td>{arrive === null ? "-" : arrive <= 0 ? "ถึงแล้ว" : `~${fmtMin(arrive)}`}</td>
                    <td className="muted">{ago === null ? "-" : ago < 1 ? "เมื่อสักครู่" : `${fmtMin(ago)}ที่แล้ว`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
