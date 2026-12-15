import { Icon, type IconName } from "./Icon";

// แผนที่ตกแต่งพื้นหลัง (วาดเอง ไม่ใช่ข้อมูลจริง) — ถนน แม่น้ำ หมุดกะพริบ ไอคอนลอย
// ponytail: SVG + CSS ล้วน ไม่โหลด tile แผนที่ ถ้าอยากได้แผนที่จริงค่อยใช้ภาพ static map
const FLOAT: { name: IconName; x: string; y: string; d: string; c: string }[] = [
  { name: "alert", x: "9%", y: "22%", d: "0s", c: "#ff8a7a" },
  { name: "shield", x: "44%", y: "8%", d: "1.2s", c: "#EFCE3F" },
  { name: "bell", x: "88%", y: "18%", d: "2.1s", c: "#ff8a7a" },
  { name: "pin", x: "92%", y: "66%", d: "0.6s", c: "#EFCE3F" },
  { name: "alert", x: "30%", y: "78%", d: "1.7s", c: "#EFCE3F" },
];
const DOTS = [
  { x: 230, y: 140, c: "#EFCE3F", d: "0s" },
  { x: 610, y: 230, c: "#ff6b5b", d: "0.8s" },
  { x: 820, y: 110, c: "#7be3a0", d: "1.6s" },
];

export function MapBackdrop() {
  return (
    <div className="map-backdrop" aria-hidden="true">
      <svg viewBox="0 0 1000 320" preserveAspectRatio="xMidYMid slice">
        <path className="mb-land" d="M-20 60 C120 20 220 90 340 50 S560 0 700 60 S900 40 1020 80 V340 H-20Z" />
        <path className="mb-land" d="M560 200 C620 160 720 190 760 240 S700 330 600 320 S500 240 560 200Z" />
        <path className="mb-river" d="M-20 250 C120 220 200 280 330 240 S520 150 640 170 S860 250 1020 200" />
        <g className="mb-road">
          <path d="M80 -10 C110 90 90 200 140 340" />
          <path d="M-20 120 C200 140 380 90 520 120 S820 160 1020 130" />
          <path d="M420 -10 C440 80 400 180 460 340" />
          <path d="M700 -10 C680 100 760 200 720 340" />
        </g>
        <g className="mb-minor">
          <path d="M140 60 L320 200 M260 0 L240 320 M520 120 L600 320 M840 0 L880 320 M600 60 L980 260" />
        </g>
        <path className="mb-route" d="M230 140 C330 200 470 230 610 230 S760 160 820 110" />
        {DOTS.map((p) => (
          <g key={p.x} style={{ animationDelay: p.d }}>
            <circle className="mb-ring" cx={p.x} cy={p.y} r="8" fill={p.c} style={{ animationDelay: p.d }} />
            <circle cx={p.x} cy={p.y} r="6" fill={p.c} />
          </g>
        ))}
      </svg>
      {FLOAT.map((f, i) => (
        <span key={i} className="mb-float" style={{ left: f.x, top: f.y, animationDelay: f.d, color: f.c }}>
          <Icon name={f.name} />
        </span>
      ))}
    </div>
  );
}
