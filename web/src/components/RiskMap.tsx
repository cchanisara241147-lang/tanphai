import { useEffect, useRef, useState, type CSSProperties } from "react";
import { LEVEL_COLORS, LEVEL_NAMES, type Alert, type Level, type Location, type Shelter } from "../types";

// วัดขนาดกล่องจริง เพื่อให้แผนที่เต็มพื้นที่โดยไม่บิดหรือถูกตัด
function useSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 640, h: 400 });
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width) || 640, h: Math.round(e.contentRect.height) || 400 }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

// ponytail: แผนภาพวาดจากพิกัดจริง (ไม่มีถนน/ภาพแผนที่) ถ้าต้องการแผนที่จริงให้เปลี่ยนเป็น Leaflet + OpenStreetMap
export function RiskMap({ location, alerts, shelters }: { location: Location | null; alerts: Alert[]; shelters: Shelter[] }) {
  return (
    <section className="card map-card" id="map" aria-labelledby="map-title">
      <div className="row-between">
        <h2 id="map-title" className="h2">แผนที่ความเสี่ยง</h2>
        <ul className="legend">
          {([4, 3, 2] as Level[]).map((l) => (
            <li key={l} style={{ "--c": LEVEL_COLORS[l] } as CSSProperties}>{LEVEL_NAMES[l]}</li>
          ))}
          <li style={{ "--c": "var(--green)" } as CSSProperties}>ศูนย์พักพิง</li>
        </ul>
      </div>
      {location ? (
        <MapSvg location={location} alerts={alerts} shelters={shelters} />
      ) : (
        <div className="map-empty muted">แชร์ตำแหน่งหรือค้นหาพื้นที่ เพื่อดูแผนที่ความเสี่ยงและศูนย์พักพิงใกล้คุณ</div>
      )}
    </section>
  );
}

function MapSvg({ location, alerts, shelters }: { location: Location; alerts: Alert[]; shelters: Shelter[] }) {
  const [box, { w: W, h: H }] = useSize();
  const nearest = shelters[0]; // API เรียงจากใกล้สุดแล้ว และส่งมาเฉพาะที่อยู่ในระยะ
  // ซูมให้เห็นศูนย์พักพิงใกล้สุดเสมอ (อย่างน้อย 4 กม. ตามด้านที่สั้นกว่า)
  const pxPerKm = Math.min(W, H) / Math.max(4, (nearest?.distanceKm ?? 0) * 2.6);
  const kmPerLng = 111.32 * Math.cos((location.lat * Math.PI) / 180);
  const P = (p: { lat: number; lng: number }) => ({
    x: W / 2 + (p.lng - location.lng) * kmPerLng * pxPerKm,
    y: H / 2 - (p.lat - location.lat) * 110.57 * pxPerKm,
  });
  const me = P(location);
  const near = nearest && P(nearest);
  const barKm = pxPerKm > 120 ? 1 : pxPerKm > 50 ? 2 : 5;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const top = alerts[0];

  return (
    <>
      <div className="map-box" ref={box}>
      <svg className="map-svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={`แผนที่รอบตำแหน่งของคุณ${top ? ` อยู่ในพื้นที่เตือนภัยระดับ ${top.level}` : ""}${nearest ? ` ศูนย์พักพิงใกล้สุด ${nearest.name} ห่าง ${nearest.distanceKm} กม.` : ""}`}>
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M40 0H0V40" fill="none" stroke="#e4dbea" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#grid)" />

        {/* พื้นที่เตือนภัย: ระดับสูงวาดทับระดับต่ำ */}
        {[...alerts].sort((a, b) => a.level - b.level).map((a) => {
          if (!a.center || !a.radiusKm) return null;
          const c = P(a.center);
          const color = LEVEL_COLORS[a.level];
          return <circle key={a.id} cx={c.x} cy={c.y} r={a.radiusKm * pxPerKm} style={{ fill: color, fillOpacity: 0.16, stroke: color, strokeWidth: 2, strokeDasharray: "8 6" }} />;
        })}

        {near && <line x1={me.x} y1={me.y} x2={near.x} y2={near.y} stroke="var(--accent)" strokeWidth="3" strokeDasharray="8 7" strokeLinecap="round" />}

        {shelters.map((s) => {
          const p = P(s);
          return <circle key={s.id} cx={p.x} cy={p.y} r={s === nearest ? 10 : 7} fill="var(--green)" stroke="#fff" strokeWidth="3" />;
        })}

        {near && (() => {
          const x = clamp(near.x + 16, 8, W - 228);
          const y = clamp(near.y - 26, 8, H - 60);
          return (
            <g>
              <rect x={x} y={y} width="220" height="52" rx="10" fill="#fff" stroke="#D3C5DC" />
              <text x={x + 12} y={y + 22} fontSize="15" fontWeight="700" fill="var(--ink)">{nearest.name}</text>
              <text x={x + 12} y={y + 41} fontSize="13" fill="var(--muted)">{nearest.distanceKm} กม. · ว่าง {nearest.available} ที่</text>
            </g>
          );
        })()}

        <circle cx={me.x} cy={me.y} r="20" fill="var(--accent)" fillOpacity="0.18" />
        <circle cx={me.x} cy={me.y} r="8" fill="var(--accent)" stroke="#fff" strokeWidth="3" />
        <rect x={me.x - 50} y={me.y + 22} width="100" height="26" rx="13" fill="var(--ink)" />
        <text x={me.x} y={me.y + 40} fontSize="13" fontWeight="600" fill="#fff" textAnchor="middle">คุณอยู่ที่นี่</text>

        <g transform={`translate(16 ${H - 20})`}>
          <line x1="0" y1="0" x2={barKm * pxPerKm} y2="0" stroke="var(--ink)" strokeWidth="3" />
          <text x="0" y="-8" fontSize="12" fill="var(--muted)">{barKm} กม.</text>
        </g>
      </svg>
      </div>
      <div className="map-foot">
        <span>
          {top ? `คุณอยู่ในพื้นที่เตือนภัยระดับ ${top.level} · ${top.levelName}` : "ไม่มีพื้นที่เตือนภัยครอบคลุมตำแหน่งนี้"}
          {nearest ? " · เส้นประคือระยะเส้นตรง" : " · ไม่พบศูนย์พักพิงในระยะ 50 กม."}
        </span>
        {nearest && (
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${nearest.lat},${nearest.lng}`} target="_blank" rel="noopener">
            นำทางไปศูนย์พักพิง →
          </a>
        )}
      </div>
    </>
  );
}
