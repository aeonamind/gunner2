import { defineConfig } from "vite";

export default defineConfig({
  root: "client",
  server: { host: true, port: 5173 }, // host: true → bạn bè cùng mạng LAN vào được qua IP máy bạn
  build: { outDir: "../dist", emptyOutDir: true, chunkSizeWarningLimit: 2000 }, // Phaser vốn nặng ~1.5MB
});
