/// <reference lib="webworker" />
// Service worker: เปิดแอปได้แม้ออฟไลน์ + รับ Push แจ้งเตือน
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { NetworkFirst, StaleWhileRevalidate } from "workbox-strategies";

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> };

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();

// ไฟล์ของแอป (สร้างรายการให้อัตโนมัติตอน build)
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL("/index.html"), { denylist: [/^\/api\//] }));

// ข้อมูล GET: เอาของใหม่ก่อน ถ้าออฟไลน์ใช้ของล่าสุด (POST เช่น SOS/แชต ไม่ cache)
registerRoute(({ url, request }) => url.pathname.startsWith("/api/") && request.method === "GET", new NetworkFirst({ cacheName: "api", networkTimeoutSeconds: 8 }));

// ฟอนต์
registerRoute(({ url }) => url.host === "fonts.googleapis.com" || url.host === "fonts.gstatic.com", new StaleWhileRevalidate({ cacheName: "fonts" }));

interface PushData { title?: string; body?: string; level?: number; url?: string; tag?: string }

self.addEventListener("push", (event) => {
  let data: PushData = {};
  try {
    data = event.data?.json() ?? {};
  } catch {
    data = { title: "ทันภัย", body: event.data?.text() };
  }
  const urgent = (data.level ?? 0) >= 3;
  event.waitUntil(
    self.registration.showNotification(data.title || "ทันภัย", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag,
      requireInteraction: urgent,
      data: { url: data.url || "/" },
      // ตัวเลือกที่บางเบราว์เซอร์รองรับ แต่ยังไม่อยู่ใน type มาตรฐาน
      ...({ renotify: true, vibrate: urgent ? [300, 100, 300, 100, 300] : [200] } as object),
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target: string = event.notification.data?.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      const w = wins.find((c) => new URL(c.url).origin === self.location.origin);
      if (w) {
        w.navigate(target);
        return w.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
