// Định dạng tin nhắn giữa client và server. Dùng chung cho cả hai phía.

import type { Award, CurseReveal } from "./awards";
import { CUP } from "./config";
import type { Biome, CurseType, EnemyType, GameMode, RoundKind, ShopItemId, Skin, UpgradeType, WeaponType } from "./config";
import type { RoundResult } from "./cup";
import type { MapDef, MapId } from "./map";
import { currentBiome, frictionMul, isShopOpen, type GameEvent, type Phase, type PlayerInput, type ProjectileKind, type World } from "./world";

export const ROOM_NAME = "game";

/** Người chơi gõ " abcd " → "ABCD". */
export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Client → Server */
export interface ClientMessages {
  input: Partial<PlayerInput> & { seq?: number };
  skin: { skin: Skin };
  start: { mode?: GameMode }; // chỉ chủ phòng
  lobby: void; // chỉ chủ phòng, sau khi kết thúc trận
  buy: BuyMsg;
  ready: { ready: boolean };
  emote: { emote: number };
  roll: void;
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
  /** Báo Thủ Cup: đã bị loại, chỉ còn là hồn ma. */
  spectator: boolean;
  skin: Skin;
  /** Knockback hiện tại [kx, ky] và input cuối server đã xử lý — để client dự đoán chuyển động của chính mình. */
  k: [kx: number, ky: number];
  ack: number;
  /** Đang lăn né / lăn được chưa (hết hồi chiêu). */
  roll: boolean;
  rollReady: boolean;
}

export interface CupSnap {
  round: number;
  total: number;
  kind: RoundKind;
  stage: "intro" | "play" | "results";
  timer: number;
  keep: number;
  participants: string[];
  points: Record<string, number>;
  score: Record<string, number>;
  /** Chiếu: [x, y, bán kính] */
  zone: [x: number, y: number, r: number] | null;
  /** Mỗi viên gạch 1 ký tự: 0 = đã rơi, 1 = đang sập, 2..4 = còn (4 = nguyên vẹn). */
  tiles: string | null;
  islandR: number;
  wins: Record<string, number>;
  game: number;
  champion: string | null;
  last: RoundResult | null;
}

export interface EnemySnap {
  id: number;
  type: string;
  x: number;
  y: number;
  hp: number;
  hpMax: number;
  r: number;
  st?: string; // trạng thái boss, hoặc chiêu của ếch/ốc ("windup" | "leap" | "shell")
  stun: boolean;
  ghost?: string; // id người chơi đang nhập hồn
}

export const PROJECTILE_CODES: ProjectileKind[] = ["pistol", "enemy", "chicken", "slipper", "magnet", "swap", "water", "cracker"];

/** Server → Client, mỗi tick */
export interface Snapshot {
  t: number;
  phase: Phase;
  mode: GameMode;
  map: MapId;
  host: string | null;
  wave: number;
  breakLeft: number;
  shopOpen: boolean;
  money: number;
  biome: Biome;
  /** Hệ số ma sát knockback hiện tại (băng/tuyết < 1) — client dùng để dự đoán chuyển động. */
  friction: number;
  /** Lúc nghỉ giữa đợt: đợt sau có quái gì, bao nhiêu con. */
  next: [type: EnemyType, count: number][] | null;
  players: PlayerSnap[];
  enemies: EnemySnap[];
  /** [id, x, y, loại (chỉ số trong PROJECTILE_CODES)] */
  bullets: [id: number, x: number, y: number, kind: number][];
  warnings: [x: number, y: number][];
  crates: [id: number, x: number, y: number][];
  events: GameEvent[];
  cup: CupSnap | null;
  awards?: Award[];
  reveal?: CurseReveal[];
}

function tileChar(hp: number, fall: number, max: number): string {
  if (fall === 0) return "0";
  if (fall > 0 || hp <= 0) return "1";
  return String(Math.min(4, 2 + Math.floor((hp / max) * 2.999)));
}

function cupSnap(w: World): CupSnap | null {
  const c = w.cup;
  if (!c) return null;
  const tiles = c.tiles;
  return {
    round: c.roundNo,
    total: c.totalRounds,
    kind: c.kind,
    stage: c.stage,
    timer: r1(c.timer),
    keep: c.keep,
    participants: c.participants,
    points: c.points,
    score: Object.fromEntries(Object.entries(c.score).map(([k, v]) => [k, r1(v)])),
    zone: c.zone ? [c.zone.x, c.zone.y, c.zone.r] : null,
    tiles: tiles ? tiles.hp.map((hp, i) => tileChar(hp, tiles.fall[i], CUP.tiles.hp)).join("") : null,
    islandR: r1(c.islandR),
    wins: c.wins,
    game: c.game,
    champion: c.champion,
    last: c.history.at(-1) ?? null,
  };
}

function countTypes(list: EnemyType[]): [EnemyType, number][] {
  const m = new Map<EnemyType, number>();
  for (const t of list) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m];
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function makeSnapshot(w: World, end?: { awards: Award[]; reveal: CurseReveal[] }): Snapshot {
  return {
    t: r3(w.time),
    phase: w.phase,
    mode: w.mode,
    map: w.map.id,
    host: w.hostId,
    wave: w.wave,
    breakLeft: w.phase === "playing" && w.waveState === "break" ? r1(Math.max(0, w.waveTimer)) : 0,
    shopOpen: isShopOpen(w),
    money: w.money,
    biome: currentBiome(w),
    friction: frictionMul(w),
    next: isShopOpen(w) && w.nextQueue.length ? countTypes(w.nextQueue) : null,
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
      spectator: p.spectator,
      skin: p.skin,
      k: [r1(p.kx), r1(p.ky)],
      ack: p.inputSeq,
      roll: p.rollT > 0,
      rollReady: p.rollCd <= 0,
    })),
    enemies: w.enemies.map((e) => ({
      id: e.id,
      type: e.type,
      x: r1(e.x),
      y: r1(e.y),
      hp: e.hp,
      hpMax: e.hpMax,
      r: e.radius,
      st: e.boss?.state ?? (e.act || undefined),
      stun: e.stun > 0,
      ghost: e.possessedBy ?? undefined,
    })),
    bullets: w.bullets.map((b) => [b.id, r1(b.x), r1(b.y), PROJECTILE_CODES.indexOf(b.kind)]),
    warnings: w.warnings.map((x) => [r1(x.x), r1(x.y)]),
    crates: w.crates.map((c) => [c.id, r1(c.x), r1(c.y)]),
    events: w.events,
    cup: cupSnap(w),
    awards: end?.awards,
    reveal: end?.reveal,
  };
}
