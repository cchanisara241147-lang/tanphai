export type Level = 1 | 2 | 3 | 4;
export type Hazard = "flood" | "landslide" | "storm" | "earthquake";

export interface Location {
  lat: number;
  lng: number;
  accuracy?: number;
  demo?: boolean;
  label?: string; // มาจากการค้นหาชื่อสถานที่ (ไม่ใช่ GPS)
}

export interface Alert {
  id: string;
  hazard: Hazard;
  title: string;
  level: Level;
  levelName: string;
  area: string;
  arrivesAt: string | null;
  accuracy: string | null;
  source: string;
  minutesUntilArrival?: number | null;
  center?: { lat: number; lng: number };
  radiusKm?: number;
  distanceKm?: number;
  issuedAt?: string;
  demo?: boolean;
}

export interface Risk {
  level: 0 | Level;
  levelName: string;
  alerts: Alert[];
  checkedAt: string;
}

export interface ChecklistItem {
  task: string;
  when: string;
}

export interface Shelter {
  id: string;
  name: string;
  lat: number;
  lng: number;
  available: number;
  wheelchair: boolean;
  petsAllowed: boolean;
  distanceKm: number;
}

export interface Household {
  elderly?: boolean;
  disabled?: boolean;
  children?: boolean;
  medical?: boolean;
  pets?: boolean;
}

export type SosStatus = "sending" | "queued" | "received" | "assigned" | "en_route" | "arrived" | "resolved" | "cancelled";

export interface SosState {
  id?: string;
  status: SosStatus;
  team?: string | null;
  queuePosition?: number | null;
  token?: string;
}

export interface SosPayload {
  location: Location;
  situations: string[];
  people: number;
}

export interface AppConfig {
  vapidPublicKey: string;
  sosSmsNumber: string;
}

export const LEVEL_NAMES: Record<Level, string> = { 1: "เฝ้าระวัง", 2: "เตรียมพร้อม", 3: "เตรียมอพยพ", 4: "อพยพทันที" };
export const LEVEL_COLORS: Record<Level, string> = { 1: "var(--lv1)", 2: "var(--lv2)", 3: "var(--lv3)", 4: "var(--lv4)" };
