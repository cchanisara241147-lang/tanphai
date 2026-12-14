import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import { getPosition, urlBase64ToUint8Array, useOnline, usePersistentState } from "../lib/device";
import type { AppConfig, ChecklistItem, Location, Risk, SosPayload, SosState } from "../types";

export const DEMO_LOCATION: Location = { lat: 7.0086, lng: 100.4747, accuracy: 50, demo: true };
const FINISHED = ["resolved", "cancelled"];

interface AppState {
  online: boolean;
  config: AppConfig | null;
  location: Location | null;
  setLocation: (loc: Location) => void;
  risk: Risk | null;
  refreshRisk: () => Promise<void>;
  checklist: ChecklistItem[];
  done: Record<string, boolean>;
  toggleDone: (task: string) => void;
  sos: SosState | null;
  pendingSos: SosPayload | null;
  sendSos: (payload: SosPayload) => Promise<void>;
  cancelSos: () => Promise<void>;
  notifyOn: boolean;
  enableNotifications: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const online = useOnline();
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [location, setLocation] = usePersistentState<Location | null>("location", null);
  const [risk, setRisk] = usePersistentState<Risk | null>("risk", null);
  const [checklist, setChecklist] = usePersistentState<ChecklistItem[]>("checklist", []);
  const [done, setDone] = usePersistentState<Record<string, boolean>>("checklistDone", {});
  const [sos, setSos] = usePersistentState<SosState | null>("activeSos", null);
  const [pendingSos, setPendingSos] = usePersistentState<SosPayload | null>("pendingSos", null);
  const [notifyOn, setNotifyOn] = usePersistentState("notify", false);

  // สมัครรับ Push (ใช้ทั้งปุ่มกระดิ่ง ปุ่มบนหัวเว็บ และแถบรับคำเตือน)
  const enableNotifications = useCallback(async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      alert("เบราว์เซอร์นี้ยังรับการแจ้งเตือนไม่ได้ บน iPhone ต้องติดตั้งแอปลงหน้าจอโฮมก่อน (iOS 16.4 ขึ้นไป)");
      return;
    }
    try {
      if ((await Notification.requestPermission()) !== "granted") return alert("ยังไม่ได้อนุญาตการแจ้งเตือน");
      const reg = await navigator.serviceWorker.ready;
      const key = (config ?? (await api.config())).vapidPublicKey;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) }));
      await api.subscribePush(sub.toJSON(), location);
      setNotifyOn(true);
    } catch (e) {
      alert(`เปิดการแจ้งเตือนไม่สำเร็จ: ${(e as Error).message}`);
    }
  }, [config, location, setNotifyOn]);

  useEffect(() => {
    api.config().then(setConfig).catch(() => {});
  }, []);

  const refreshRisk = useCallback(async () => {
    if (!location) return;
    try {
      const r = await api.risk(location);
      setRisk(r);
      const top = r.alerts[0];
      if (top) setChecklist(await api.checklist(top.hazard, {}));
    } catch {
      // ออฟไลน์: ใช้ข้อมูลล่าสุดที่เก็บไว้
    }
  }, [location, setRisk, setChecklist]);

  // โหลดความเสี่ยงเมื่อตำแหน่ง/ข้อมูลบ้านเปลี่ยน หรือกลับมาออนไลน์ และทุก 5 นาที
  useEffect(() => {
    if (!online) return;
    refreshRisk();
    const t = setInterval(refreshRisk, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [online, refreshRisk]);

  const toggleDone = useCallback((task: string) => setDone((d) => ({ ...d, [task]: !d[task] })), [setDone]);

  // ---------- SOS ----------

  const sendSos = useCallback(
    async (payload: SosPayload) => {
      setSos({ status: "sending" });
      try {
        setSos(await api.sendSos(payload));
        setPendingSos(null);
      } catch {
        // ไม่มีเน็ตหรือเซิร์ฟเวอร์ล่ม: เก็บไว้ส่งใหม่อัตโนมัติ
        setPendingSos(payload);
        setSos({ status: "queued" });
      }
    },
    [setSos, setPendingSos],
  );

  const cancelSos = useCallback(async () => {
    if (sos?.id && sos.token) await api.cancelSos(sos.id, sos.token).catch(() => {});
    setSos(null);
    setPendingSos(null);
  }, [sos, setSos, setPendingSos]);

  // กลับมาออนไลน์: ส่ง SOS ที่ค้างอยู่
  useEffect(() => {
    if (online && pendingSos) sendSos(pendingSos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  // ติดตามสถานะ SOS ทุก 15 วินาที
  useEffect(() => {
    if (!sos?.id || FINISHED.includes(sos.status)) return;
    const id = sos.id;
    const t = setInterval(() => {
      // รวมกับของเดิม เพื่อไม่ให้ token หายไป (GET ไม่ส่ง token กลับมา)
      api.sosStatus(id).then((s) => setSos((prev) => ({ ...prev, ...s }))).catch(() => {});
    }, 15000);
    return () => clearInterval(t);
  }, [sos?.id, sos?.status, setSos]);

  const value = useMemo<AppState>(
    () => ({
      online, config, location, setLocation, risk, refreshRisk,
      checklist, done, toggleDone, sos, pendingSos, sendSos, cancelSos, notifyOn, enableNotifications,
    }),
    [online, config, location, setLocation, risk, refreshRisk, checklist, done, toggleDone, sos, pendingSos, sendSos, cancelSos, notifyOn, enableNotifications],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp must be used inside AppStateProvider");
  return v;
}

export async function locateMe(setLocation: (l: Location) => void, timeout?: number) {
  const loc = await getPosition(timeout);
  setLocation(loc);
  return loc;
}
