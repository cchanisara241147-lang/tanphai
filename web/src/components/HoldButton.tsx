import { useRef, useState, type CSSProperties } from "react";
import { vibrate } from "../lib/device";

// ปุ่มที่ต้องกดค้าง (เมาส์/นิ้ว หรือ Enter/Space ค้าง) เพื่อกันการกดพลาด
export function HoldButton({ holdMs = 3000, onComplete }: { holdMs?: number; onComplete: () => void }) {
  const [progress, setProgress] = useState(0);
  const start = useRef(0);
  const raf = useRef(0);

  const begin = () => {
    if (start.current) return;
    start.current = performance.now();
    vibrate(30);
    const step = (t: number) => {
      const p = Math.min(100, ((t - start.current) / holdMs) * 100);
      setProgress(p);
      if (p >= 100) {
        end();
        onComplete();
        return;
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };

  const end = () => {
    cancelAnimationFrame(raf.current);
    start.current = 0;
    setProgress(0);
  };

  const secondsLeft = Math.ceil(((100 - progress) / 100) * (holdMs / 1000));

  return (
    <div className="sos-wrap">
      <div className={`sos-ring${progress > 0 ? " holding" : ""}`} style={{ "--p": progress } as CSSProperties}>
        <button
          className="sos-btn"
          aria-describedby="sos-help"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            begin();
          }}
          onPointerUp={end}
          onPointerCancel={end}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
              e.preventDefault();
              begin();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === "Enter" || e.key === " ") end();
          }}
        >
          <span className="sos-big">SOS</span>
          <span>{progress > 0 ? `ค้างไว้อีก ${secondsLeft} วินาที` : "กดค้างไว้"}</span>
        </button>
      </div>
      <p id="sos-help" className="muted small center">
        กดค้างไว้ {holdMs / 1000} วินาที เพื่อกันการกดพลาด (ใช้แป้น Enter ค้างได้)
      </p>
    </div>
  );
}
