// Định dạng tin nhắn giữa client và server. Dùng chung cho cả hai phía.

import type { Award, CurseReveal } from "./awards";
import type { CurseType, ShopItemId, UpgradeType, WeaponType } from "./config";
import type { MapDef } from "./map";
import { isShopOpen, type GameEvent, type Phase, type PlayerInput, type ProjectileKind, type World } from "./world";

export const ROOM_NAME = "game";

/** Người chơi gõ " abcd " → "ABCD". */
export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Client → Server */
export interface ClientMessages {
  input: Partial<PlayerInput>;
  start: void; // chỉ chủ phòng
  lobby: void; // chỉ chủ phòng, sau khi kết thúc trận
  buy: BuyMsg;
  ready: { ready: boolean };
  emote: { emote: number };
}

export interface BuyMsg {
  item: ShopItemId;
  target?: string;
}

/** Server → Client, gửi riêng cho người mua khi mua thất bại */
export interface BuyErrorMsg {
  error: string;
}

/** Server → Client, gửi một lần khi vừa vào phòng */
export interface WelcomeMsg {
  code: string;
  you: string;
  map: MapDef;
}

export interface PlayerSnap {
  id: string;
  name: string;
  color: number;
  x: number;
  y: number;
  aim: number;
  hp: number;
  hpMax: number;
  downed: boolean;
  revive: number;
  invuln: boolean;
  weapon: WeaponType;
  ammo: number;
  upgrades: Record<UpgradeType, number>;
  /** Danh sách lời nguyền đang dính (không lộ người mua). */
  curses: CurseType[];
  /** Hồn ma: [x, y, đang nhập quái id | 0] */
  ghost: [x: number, y: number, possessing: number] | null;
  possessReady: boolean;
  ready: boolean;
}

export interface EnemySnap {
  id: number;
  type: string;
  x: number;
  y: number;
  hp: number;
  hpMax: number;
  r: number;
  st?: string; // trạng thái boss
  stun: boolean;
  ghost?: string; // id người chơi đang nhập hồn
}

export const PROJECTILE_CODES: ProjectileKind[] = ["pistol", "enemy", "chicken", "slipper", "magnet", "swap"];

/** Server → Client, mỗi tick */
export interface Snapshot {
  t: number;
  phase: Phase;
  host: string | null;
  wave: number;
  breakLeft: number;
  shopOpen: boolean;
  money: number;
  players: PlayerSnap[];
  enemies: EnemySnap[];
  /** [id, x, y, loại (chỉ số trong PROJECTILE_CODES)] */
  bullets: [id: number, x: number, y: number, kind: number][];
  warnings: [x: number, y: number][];
  crates: [id: number, x: number, y: number][];
  events: GameEvent[];
  awards?: Award[];
  reveal?: CurseReveal[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function makeSnapshot(w: World, end?: { awards: Award[]; reveal: CurseReveal[] }): Snapshot {
  return {
    t: r3(w.time),
    phase: w.phase,
    host: w.hostId,
    wave: w.wave,
    breakLeft: w.phase === "playing" && w.waveState === "break" ? r1(Math.max(0, w.waveTimer)) : 0,
    shopOpen: isShopOpen(w),
    money: w.money,
    players: [...w.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      x: r1(p.x),
      y: r1(p.y),
      aim: r3(p.aim),
      hp: p.hp,
      hpMax: p.hpMax,
      downed: p.state === "downed",
      revive: r3(p.revive),
      invuln: p.invuln > 0,
      weapon: p.weapon,
      ammo: p.ammo,
      upgrades: p.upgrades,
      curses: Object.keys(p.curses) as CurseType[],
      ghost: p.ghost ? [r1(p.ghost.x), r1(p.ghost.y), p.ghost.possessing ?? 0] : null,
      possessReady: p.possessCd <= 0,
      ready: p.ready,
    })),
    enemies: w.enemies.map((e) => ({
      id: e.id,
      type: e.type,
      x: r1(e.x),
      y: r1(e.y),
      hp: e.hp,
      hpMax: e.hpMax,
      r: e.radius,
      st: e.boss?.state,
      stun: e.stun > 0,
      ghost: e.possessedBy ?? undefined,
    })),
    bullets: w.bullets.map((b) => [b.id, r1(b.x), r1(b.y), PROJECTILE_CODES.indexOf(b.kind)]),
    warnings: w.warnings.map((x) => [r1(x.x), r1(x.y)]),
    crates: w.crates.map((c) => [c.id, r1(c.x), r1(c.y)]),
    events: w.events,
    awards: end?.awards,
    reveal: end?.reveal,
  };
}
