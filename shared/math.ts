// Tiện ích vector + RNG có seed. Không phụ thuộc Phaser hay Colyseus.

export interface Vec {
  x: number;
  y: number;
}

export const len = (x: number, y: number) => Math.hypot(x, y);

export function norm(x: number, y: number): Vec {
  const l = Math.hypot(x, y);
  return l === 0 ? { x: 0, y: 0 } : { x: x / l, y: y / l };
}

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * Tham số t ∈ [0,1] của điểm đầu tiên mà đoạn thẳng (a → b) chạm vào hình tròn (c, r).
 * Trả về null nếu không chạm. Dùng cho đạn bay nhanh để không "xuyên" qua mục tiêu.
 */
export function segmentCircleHit(a: Vec, b: Vec, c: Vec, r: number): number | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const fx = a.x - c.x;
  const fy = a.y - c.y;
  const A = dx * dx + dy * dy;
  const C = fx * fx + fy * fy - r * r;
  if (C <= 0) return 0; // điểm đầu đã nằm trong hình tròn
  if (A === 0) return null;
  const B = 2 * (fx * dx + fy * dy);
  const disc = B * B - 4 * A * C;
  if (disc < 0) return null;
  const t = (-B - Math.sqrt(disc)) / (2 * A);
  return t >= 0 && t <= 1 ? t : null;
}

/** Mulberry32: RNG nhỏ gọn, cùng seed → cùng chuỗi số. Giúp test lặp lại được. */
export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0;
  }
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }
  int(maxExclusive: number): number {
    return Math.floor(this.next() * maxExclusive);
  }
  pick<T>(arr: readonly T[]): T {
    return arr[this.int(arr.length)];
  }
}
