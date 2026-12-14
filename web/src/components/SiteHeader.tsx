import type { CSSProperties } from "react";
import { useApp } from "../state/AppState";
import { LEVEL_COLORS, type Alert } from "../types";
import { hms, useSecondsLeft } from "./AlertCard";
import { Icon } from "./Icon";

// ponytail: hash ใช้เป็น route อยู่แล้ว ลิงก์ไปส่วนต่าง ๆ ของหน้าหลักจึงใช้ scrollIntoView หลังเปลี่ยนหน้า
const goTo = (id: string) => () =>
  setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);

// หัวเว็บสำหรับจอคอมพิวเตอร์ (มือถือใช้เมนูล่าง)
export function SiteHeader() {
  const { risk, notifyOn, enableNotifications } = useApp();
  const top = risk?.alerts[0];

  return (
    <div className="site-head desk-only">
      {top && <AlertStrip alert={top} />}
      <header className="site-header">
        <a href="#home" className="brand" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
          <Icon name="shield" className="accent" />
          <span>ทันภัย<small>ระบบแจ้งเหตุฉุกเฉิน SOS ภัยพิบัติ</small></span>
        </a>
        <nav className="site-nav" aria-label="เมนูหลัก">
          <a href="#home" onClick={goTo("situation")}>สถานการณ์</a>
          <a href="#home" onClick={goTo("map")}>แผนที่ความเสี่ยง</a>
          <a href="#home" onClick={goTo("prep")}>เตรียมตัว</a>
          <a href="#api">API</a>
        </nav>
        <div className="head-actions">
          <button className="btn btn-outline sm" onClick={enableNotifications} disabled={notifyOn}>
            {notifyOn ? "✓ รับการแจ้งเตือนแล้ว" : "รับการแจ้งเตือน"}
          </button>
          <a href="#sos" className="btn btn-sos sm">SOS ขอความช่วยเหลือ</a>
        </div>
      </header>
    </div>
  );
}

function AlertStrip({ alert }: { alert: Alert }) {
  const left = useSecondsLeft(alert.arrivesAt);
  return (
    <div className="alert-strip" role="status" style={{ "--level": LEVEL_COLORS[alert.level] } as CSSProperties}>
      <Icon name="alert" />
      <b>ระดับ {alert.level} · {alert.levelName}</b>
      <span>
        {alert.title}{alert.area && ` ${alert.area}`}
        {left !== null && (left > 0 ? <> · คาดว่าถึงในอีก <b className="tnum">{hms(left)}</b></> : " · ภัยอาจถึงพื้นที่แล้ว")}
      </span>
      <a href="#home" className="strip-link" onClick={goTo("prep")}>ดูวิธีเตรียมตัว</a>
    </div>
  );
}
