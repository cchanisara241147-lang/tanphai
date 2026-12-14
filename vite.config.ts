import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  root: "web",
  build: { outDir: "../dist", emptyOutDir: true },
  server: {
    port: 5173,
    // ตอนพัฒนา: ส่งต่อ /api ไปที่เซิร์ฟเวอร์ Express
    proxy: { "/api": "http://localhost:3000" },
  },
  plugins: [
    react(),
    VitePWA({
      strategies: "injectManifest", // ใช้ service worker ของเราเอง (มีส่วนรับ Push)
      srcDir: "src",
      filename: "sw.ts",
      registerType: "autoUpdate",
      injectRegister: false,
      devOptions: { enabled: false },
      injectManifest: { globPatterns: ["**/*.{js,css,html,svg,png,webmanifest}"] },
      manifest: {
        name: "ทันภัย · ระบบแจ้งเหตุฉุกเฉิน SOS ภัยพิบัติ",
        short_name: "ทันภัย",
        description: "แจ้งเตือนภัยพิบัติล่วงหน้า เช็กพื้นที่เสี่ยง ศูนย์พักพิง และขอความช่วยเหลือ SOS",
        lang: "th",
        start_url: "/#home",
        scope: "/",
        display: "standalone",
        background_color: "#f7f4f9",
        theme_color: "#292033",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
        ],
        shortcuts: [
          { name: "SOS ขอความช่วยเหลือ", url: "/#sos" },
        ],
      },
    }),
  ],
});
