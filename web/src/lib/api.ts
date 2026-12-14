import type { Alert, AppConfig, ChecklistItem, Hazard, Household, Location, Risk, Shelter, SosPayload, SosState } from "../types";

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method ?? "GET",
    headers: { "Content-Type": "application/json" },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(data.error || `HTTP ${res.status}`, res.status);
  }
  return res.json() as Promise<T>;
}

const flags = (h: Household) =>
  Object.entries(h)
    .filter(([, v]) => v)
    .map(([k]) => `&${k}=1`)
    .join("");

export const api = {
  config: () => request<AppConfig>("/api/config"),
  alerts: () => request<Alert[]>("/api/alerts"),
  risk: (loc: Location) => request<Risk>(`/api/risk?lat=${loc.lat}&lng=${loc.lng}`),
  checklist: (hazard: Hazard, household: Household) => request<ChecklistItem[]>(`/api/checklist?hazard=${hazard}${flags(household)}`),
  shelters: (loc: Location, wheelchair: boolean) =>
    request<Shelter[]>(`/api/shelters?lat=${loc.lat}&lng=${loc.lng}${wheelchair ? "&wheelchair=1" : ""}`),
  sendSos: (payload: SosPayload) => request<SosState>("/api/sos", { method: "POST", body: payload }),
  sosStatus: (id: string) => request<SosState>(`/api/sos/${encodeURIComponent(id)}`),
  cancelSos: (id: string, token: string) =>
    request<SosState>(`/api/sos/${encodeURIComponent(id)}/cancel`, { method: "POST", body: { token } }),
  subscribePush: (subscription: PushSubscriptionJSON, location: Location | null) =>
    request<{ ok: true }>("/api/push/subscribe", { method: "POST", body: { subscription, location } }),
};
