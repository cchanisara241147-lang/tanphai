import { useEffect, useState, type FormEvent } from "react";
import { AlertCard } from "../components/AlertCard";
import { AlertsTable } from "../components/AlertsTable";
import { Checklist } from "../components/Checklist";
import { Icon } from "../components/Icon";
import { MapBackdrop } from "../components/MapBackdrop";
import { RiskMap } from "../components/RiskMap";
import { RiskScale } from "../components/RiskScale";
import { api } from "../lib/api";
import { usePersistentState } from "../lib/device";
import { DEMO_LOCATION, locateMe, useApp } from "../state/AppState";
import type { Shelter } from "../types";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

export function HomePage() {
  const { location, setLocation, risk, notifyOn, enableNotifications } = useApp();
  const [locating, setLocating] = useState(false);
  const [shelters, setShelters] = usePersistentState<Shelter[] | null>("shelters", null);
  const [showShelters, setShowShelters] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  // โหลดศูนย์พักพิงทุกครั้งที่ตำแหน่งเปลี่ยน (ใช้ทั้งแผนที่และรายการ)
  useEffect(() => {
    if (!location) return;
    api.shelters(location, false).then(setShelters).catch(() => {}); // ออฟไลน์: ใช้รายการล่าสุด
  }, [location, setShelters]);

  const top = risk?.alerts[0];

  const locate = async () => {
    setLocating(true);
    try {
      await locateMe(setLocation);
    } catch {
      alert("หาตำแหน่งไม่ได้ กรุณาอนุญาตการเข้าถึงตำแหน่งในการตั้งค่าเบราว์เซอร์");
    }
    setLocating(false);
  };

  const search = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    try {
      // ponytail: ใช้ Nominatim (OpenStreetMap) ฟรี จำกัด ~1 ครั้ง/วินาที ใช้งานจริงควรมี geocoder ของตัวเอง
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=th&accept-language=th&limit=1&q=${encodeURIComponent(q)}`,
      );
      const [hit] = (await res.json()) as { lat: string; lon: string; display_name: string }[];
      if (!hit) alert("ไม่พบพื้นที่นี้ ลองพิมพ์ชื่อตำบล อำเภอ หรือจังหวัด");
      else setLocation({ lat: Number(hit.lat), lng: Number(hit.lon), label: hit.display_name.split(",").slice(0, 2).join(",") });
    } catch {
      alert("ค้นหาไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต");
    }
    setSearching(false);
  };

  const install = async () => {
    if (installEvent) {
      await installEvent.prompt();
      setInstallEvent(null);
    } else if (/iphone|ipad/i.test(navigator.userAgent)) {
      alert('บน iPhone: กดปุ่มแชร์ แล้วเลือก "เพิ่มไปยังหน้าจอโฮม" จากนั้นเปิดแอปจากหน้าจอโฮมเพื่อรับการแจ้งเตือน');
    } else {
      alert('ติดตั้งแล้ว หรือเบราว์เซอร์นี้ไม่รองรับ ลองเปิดเมนูเบราว์เซอร์แล้วเลือก "ติดตั้งแอป"');
    }
  };

  const locLabel = !location
    ? "ยังไม่ได้แชร์ตำแหน่ง"
    : location.demo
      ? "พื้นที่ตัวอย่าง"
      : location.label ?? `พิกัด ${location.lat.toFixed(3)}, ${location.lng.toFixed(3)}`;

  return (
    <main className="view home" aria-label="หน้าหลัก">
      {/* มือถือ: แถบตำแหน่ง + กระดิ่ง */}
      <header className="topbar mobile-only">
        <div>
          <span className="muted small">ตำแหน่งของคุณ</span>
          <h1 className="loc-title">
            <Icon name="pin" />
            <span>{locLabel}</span>
          </h1>
        </div>
        <button
          className={`icon-btn${notifyOn ? " on" : ""}`}
          aria-label={notifyOn ? "เปิดการแจ้งเตือนแล้ว" : "เปิดการแจ้งเตือน"}
          onClick={enableNotifications}
        >
          <Icon name="bell" />
        </button>
      </header>

      {/* คอมพิวเตอร์: แบนเนอร์แผนที่ + หัวข้อ + ค้นหาพื้นที่ */}
      <section className="map-hero desk-only">
        <MapBackdrop />
        <div className="map-hero-body">
          <span className="eyebrow">ทันภัย · แจ้งเตือนภัยพิบัติล่วงหน้า</span>
          <h1 className="hero-title">พื้นที่ของคุณเสี่ยงแค่ไหน?</h1>
          <form className="search" role="search" onSubmit={search}>
            <label htmlFor="place" className="sr-only">ค้นหาพื้นที่</label>
            <input id="place" placeholder={searching ? "กำลังค้นหา…" : "ค้นหาตำบล อำเภอ หรือจังหวัด"}
              value={query} onChange={(e) => setQuery(e.target.value)} disabled={searching} />
            <button type="button" className="btn btn-brand" onClick={locate} disabled={locating}>
              {locating ? "กำลังหา…" : "ใช้ตำแหน่งปัจจุบัน"}
            </button>
          </form>
          <p className="small">
            ตำแหน่ง: <b>{locLabel}</b>
            {!location?.demo && <> · <button type="button" className="link" onClick={() => setLocation(DEMO_LOCATION)}>ลองด้วยพื้นที่ตัวอย่าง</button></>}
          </p>
        </div>
      </section>

      <div className="home-hero">
        <div className="hero-left">
          {!location && (
            <section className="card mobile-only">
              <h2 className="h2">แชร์ตำแหน่งเพื่อดูความเสี่ยงของพื้นที่คุณ</h2>
              <p className="muted">ใช้เพื่อตรวจคำเตือนในพื้นที่และส่งพิกัดเมื่อขอความช่วยเหลือเท่านั้น</p>
              <button className="btn btn-dark" onClick={locate} disabled={locating}>
                {locating ? "กำลังหาตำแหน่ง…" : "แชร์ตำแหน่งปัจจุบัน"}
              </button>
              <button className="btn btn-ghost" onClick={() => setLocation(DEMO_LOCATION)}>ลองด้วยพื้นที่ตัวอย่าง</button>
            </section>
          )}

          {top && risk && <AlertCard alert={top} checkedAt={risk.checkedAt} />}

          {location && risk && !top && (
            <section className="card safe">
              <h2 className="h2">ไม่มีคำเตือนในพื้นที่ของคุณตอนนี้</h2>
              <p className="muted">เปิดการแจ้งเตือนไว้ เราจะเตือนทันทีเมื่อมีความเสี่ยง</p>
            </section>
          )}

          <div className="mobile-only">
            <RiskScale level={top?.level ?? 0} />
          </div>
        </div>

        <RiskMap location={location} alerts={risk?.alerts ?? []} shelters={shelters ?? []} />
      </div>

      {top && <Checklist />}

      {/* มือถือ: ปุ่มลัด */}
      <section className="grid2 mobile-only">
        <button className="tile" onClick={() => setShowShelters((v) => !v)} disabled={!location}>
          <Icon name="map" className="accent" />
          <strong>ศูนย์พักพิง</strong>
          <span className="muted small">{location ? "ใกล้คุณ" : "แชร์ตำแหน่งก่อน"}</span>
        </button>
        <button className="tile" onClick={install}>
          <Icon name="download" className="green" />
          <strong>ติดตั้งแอป</strong>
          <span className="muted small">ใช้ได้แม้ไม่มีเน็ต</span>
        </button>
      </section>

      {showShelters && (
        <section className="card mobile-only">
          <h2 className="h2">ศูนย์พักพิงใกล้คุณ</h2>
          <ul className="list">
            {!shelters?.length && <li>ไม่พบข้อมูลศูนย์พักพิง</li>}
            {shelters?.map((s) => (
              <li key={s.id}>
                <a href={`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`} target="_blank" rel="noopener">
                  {s.name}
                </a>
                <span className="muted">
                  {s.distanceKm} กม. · ว่าง {s.available}
                  {s.wheelchair && " · รถเข็นเข้าได้"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <AlertsTable />

      <section className="band desk-only" aria-labelledby="band-title">
        <div>
          <h2 id="band-title">รับคำเตือนก่อนภัยมาถึง</h2>
          <p>ไม่ต้องเปิดเว็บค้างไว้ เราจะส่งคำเตือนถึงคุณทันทีเมื่อพื้นที่ของคุณมีความเสี่ยง</p>
        </div>
        <div className="band-right">
          <div className="chips">
            <span className="tag on">✓ แจ้งเตือนบนเว็บ (Push)</span>
            <span className="tag on">✓ LINE</span>
          </div>
          <button className="btn btn-light" onClick={enableNotifications} disabled={notifyOn}>
            {notifyOn ? "✓ เปิดการแจ้งเตือนแล้ว" : "เปิดการแจ้งเตือน"}
          </button>
          <p className="small">ต้องอนุญาตการแจ้งเตือนในเบราว์เซอร์ · บน iPhone ต้องติดตั้งแอปลงหน้าจอโฮมก่อน</p>
        </div>
      </section>
    </main>
  );
}
