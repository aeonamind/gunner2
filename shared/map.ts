import { ARENA } from "./config";
import type { Vec } from "./math";

export interface Circle {
  x: number;
  y: number;
  r: number;
}

export interface MapDef {
  width: number;
  height: number;
  /** Cột đá: chặn người, quái và đạn. */
  pillars: Circle[];
  /** Hố: ai đứng vào là rơi. Chỗ lý tưởng để "lỡ tay" đẩy bạn xuống. */
  pits: Circle[];
  playerSpawns: Vec[];
  enemySpawns: Vec[];
}

export function defaultMap(): MapDef {
  const { width: w, height: h } = ARENA;
  const enemySpawns: Vec[] = [];
  for (let i = 1; i < 8; i++) {
    enemySpawns.push({ x: (w * i) / 8, y: 50 }, { x: (w * i) / 8, y: h - 50 });
  }
  for (let i = 1; i < 5; i++) {
    enemySpawns.push({ x: 50, y: (h * i) / 5 }, { x: w - 50, y: (h * i) / 5 });
  }
  return {
    width: w,
    height: h,
    pillars: [
      { x: 400, y: 300, r: 40 },
      { x: 1200, y: 300, r: 40 },
      { x: 400, y: 700, r: 40 },
      { x: 1200, y: 700, r: 40 },
      { x: 800, y: 180, r: 30 },
      { x: 800, y: 820, r: 30 },
    ],
    pits: [
      { x: 560, y: 500, r: 70 },
      { x: 1040, y: 500, r: 70 },
    ],
    playerSpawns: [
      { x: 800, y: 440 },
      { x: 800, y: 560 },
      { x: 740, y: 500 },
      { x: 860, y: 500 },
      { x: 740, y: 420 },
      { x: 860, y: 580 },
    ],
    enemySpawns,
  };
}
