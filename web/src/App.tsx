import { Icon } from "./components/Icon";
import { SiteHeader } from "./components/SiteHeader";
import { useHashRoute } from "./lib/device";
import { HomePage } from "./pages/HomePage";
import { SosPage } from "./pages/SosPage";
import { ApiPage } from "./pages/ApiPage";
import { useApp } from "./state/AppState";

export function App() {
  const route = useHashRoute();
  const { online } = useApp();

  return (
    <div className="app">
      {!online && <div className="offline-bar">ออฟไลน์อยู่ · แสดงข้อมูลล่าสุดที่บันทึกไว้</div>}
      <SiteHeader />
      {route === "home" && <HomePage />}
      {route === "sos" && <SosPage />}
      {route === "api" && <ApiPage />}
      <footer className="site-footer desk-only">
        <nav aria-label="เบอร์ฉุกเฉิน">
          <b>เบอร์ฉุกเฉิน</b>
          <a href="tel:1784"><b>1784</b> สายด่วนภัยพิบัติ</a>
          <a href="tel:1669"><b>1669</b> เจ็บป่วยฉุกเฉิน</a>
          <a href="tel:191"><b>191</b> แจ้งเหตุด่วน</a>
        </nav>
        <p>ปฏิบัติตามคำสั่งเจ้าหน้าที่ในพื้นที่เป็นหลัก · <a href="#api">API สำหรับนักพัฒนา</a></p>
      </footer>
      <nav className="tabbar" aria-label="เมนูหลัก">
        <a href="#home" className={route === "home" ? "active" : undefined}><Icon name="home" />หน้าหลัก</a>
        <a href="#sos" className="tab-sos" aria-label="แจ้งเหตุ SOS">SOS</a>
      </nav>
    </div>
  );
}
