import { ARENA } from "./config";
import type { Vec } from "./math";

export interface Circle {
  x: number;
  y: number;
  r: number;
}

/** Mặt sàn: ngoài sàn là vực — bước ra là rơi. */
export type Floor =
  | { kind: "full" }
  | { kind: "tiles"; x0: number; y0: number; cols: number; rows: number; size: number }
  | { kind: "island"; x: number; y: number; r: number };

export type MapId = "arena" | "tiles" | "island" | "rink";

export interface MapDef {
  id: MapId;
  width: number;
  height: number;
  floor: Floor;
  /** Cột đá: chặn người, quái và đạn. */
  pillars: Circle[];
  /** Hố: ai đứng vào là rơi. Chỗ lý tưởng để "lỡ tay" đẩy bạn xuống. */
  pits: Circle[];
  playerSpawns: Vec[];
  enemySpawns: Vec[];
}

/** Vị trí xuất phát xếp vòng tròn quanh (cx, cy). */
function ring(cx: number, cy: number, r: number, n: number, start = 0): Vec[] {
  return Array.from({ length: n }, (_, i) => {
    const a = start + (i / n) * Math.PI * 2;
    return { x: Math.round(cx + Math.cos(a) * r), y: Math.round(cy + Math.sin(a) * r) };
  });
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
    id: "arena",
    width: w,
    height: h,
    floor: { kind: "full" },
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
      { x: 680, y: 500 },
      { x: 920, y: 500 },
    ],
    enemySpawns,
  };
}

/** Sàn Gạch Bông: lưới gạch 15×10, xung quanh là vực. */
export function tilesMap(): MapDef {
  const { width: w, height: h } = ARENA;
  const size = 80;
  const cols = 15;
  const rows = 10;
  return {
    id: "tiles",
    width: w,
    height: h,
    floor: { kind: "tiles", x0: (w - cols * size) / 2, y0: (h - rows * size) / 2, cols, rows, size },
    pillars: [],
    pits: [],
    playerSpawns: ring(w / 2, h / 2, 230, 8, Math.PI / 8),
    enemySpawns: [],
  };
}

/** Đảo Cuối Cùng: đảo tròn giữa biển, co dần theo thời gian. */
export function islandMap(): MapDef {
  const { width: w, height: h } = ARENA;
  return {
    id: "island",
    width: w,
    height: h,
    floor: { kind: "island", x: w / 2, y: h / 2, r: 380 },
    pillars: [],
    pits: [],
    playerSpawns: [
      { x: w / 2 - 170, y: h / 2 },
      { x: w / 2 + 170, y: h / 2 },
      ...ring(w / 2, h / 2, 170, 6, Math.PI / 2),
    ],
    enemySpawns: [],
  };
}

/** Sân Băng: hồ băng tròn (ngoài mép là nước), 2 hố băng và 2 cột để bắn dội. */
export function rinkMap(): MapDef {
  const { width: w, height: h } = ARENA;
  return {
    id: "rink",
    width: w,
    height: h,
    floor: { kind: "island", x: w / 2, y: h / 2, r: 440 },
    pillars: [
      { x: w / 2, y: h / 2 - 250, r: 26 },
      { x: w / 2, y: h / 2 + 250, r: 26 },
    ],
    pits: [
      { x: w / 2 - 240, y: h / 2, r: 55 },
      { x: w / 2 + 240, y: h / 2, r: 55 },
    ],
    playerSpawns: ring(w / 2, h / 2, 130, 8, Math.PI / 8),
    enemySpawns: [],
  };
}

export function mapById(id: MapId): MapDef {
  return id === "tiles" ? tilesMap() : id === "island" ? islandMap() : id === "rink" ? rinkMap() : defaultMap();
}
