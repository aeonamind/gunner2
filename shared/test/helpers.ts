import { TICK_RATE } from "../config";
import { addPlayer, createWorld, startGame, step, type World } from "../world";

export const DT = 1 / TICK_RATE;

/** Tua nhanh `seconds` giây theo đúng nhịp tick của server. */
export function run(w: World, seconds: number) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) step(w, DT);
}

/** Chạy tới khi điều kiện đúng (tối đa maxSeconds). Trả về số giây đã chạy. */
export function runUntil(w: World, cond: () => boolean, maxSeconds = 30): number {
  let t = 0;
  while (!cond()) {
    if (t > maxSeconds) throw new Error(`Điều kiện không xảy ra sau ${maxSeconds}s`);
    step(w, DT);
    t += DT;
  }
  return t;
}

/** Thế giới đang ở trạng thái "playing" nhưng đợt quái bị hoãn để test từng cơ chế riêng. */
export function playingWorld(playerIds: string[], seed = 1): World {
  const w = createWorld({ seed });
  for (const id of playerIds) addPlayer(w, id, id);
  startGame(w);
  w.waveTimer = 9999;
  for (const p of w.players.values()) p.invuln = 0;
  w.events = [];
  return w;
}

export function place(w: World, id: string, x: number, y: number) {
  const p = w.players.get(id)!;
  p.x = x;
  p.y = y;
  p.kx = p.ky = 0;
  return p;
}
