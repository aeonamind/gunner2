// Dự đoán chuyển động của CHÍNH MÌNH phía client (client-side prediction).
// Dùng đúng công thức di chuyển của server (world.ts → updatePlayers) để khi server trả lời,
// vị trí dự đoán gần như trùng khớp → bấm phím là nhân vật chạy ngay, không phải đợi mạng.

import { KNOCKBACK_FRICTION, PLAYER } from "./config";
import type { MapDef } from "./map";
import { clamp, norm } from "./math";
import { pushOut } from "./world";

export interface PredState {
  x: number;
  y: number;
  kx: number;
  ky: number;
}

export interface PredInput {
  seq: number;
  mx: number;
  my: number;
}

export function predictStep(map: MapDef, s: PredState, input: { mx: number; my: number }, speed: number, reverse: boolean, dt: number, friction = 1) {
  const m = norm(input.mx, input.my);
  const dir = reverse ? { x: -m.x, y: -m.y } : m;
  s.x += (dir.x * speed + s.kx) * dt;
  s.y += (dir.y * speed + s.ky) * dt;
  const decay = Math.exp(-KNOCKBACK_FRICTION * friction * dt);
  s.kx *= decay;
  s.ky *= decay;
  s.x = clamp(s.x, PLAYER.radius, map.width - PLAYER.radius);
  s.y = clamp(s.y, PLAYER.radius, map.height - PLAYER.radius);
  for (const pl of map.pillars) pushOut(s, PLAYER.radius, pl);
}

/**
 * Có snapshot mới: lấy vị trí server (đã xử lý tới input `ack`) làm gốc,
 * rồi chạy lại các input server chưa nhận → vị trí dự đoán hiện tại.
 */
export function reconcile(map: MapDef, server: PredState, ack: number, pending: PredInput[], speed: number, reverse: boolean, dt: number, friction = 1) {
  const rest = pending.filter((i) => i.seq > ack);
  const s = { ...server };
  for (const i of rest) predictStep(map, s, i, speed, reverse, dt, friction);
  return { state: s, pending: rest };
}
