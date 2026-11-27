import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineRoom, defineServer } from "colyseus";
import express from "express";
import { ROOM_NAME } from "../shared/protocol";
import { GameRoom } from "./GameRoom";

const distDir = fileURLToPath(new URL("../dist", import.meta.url));

export const app = defineServer({
  rooms: {
    [ROOM_NAME]: defineRoom(GameRoom),
  },
  greet: false,
  express: (expressApp) => {
    expressApp.get("/health", (_req, res) => {
      res.json({ ok: true });
    });
    // Bản production: `npm run build` rồi `npm start` → server phục vụ luôn trang game.
    if (existsSync(distDir)) expressApp.use(express.static(distDir));
  },
});
