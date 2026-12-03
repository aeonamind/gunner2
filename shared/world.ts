// Lõi mô phỏng của Gunner 2. Chỉ có dữ liệu thuần và các hàm thuần:
// server gọi step() 30 lần mỗi giây, còn test gọi step() để "tua nhanh" thời gian.

import {
  BIOMES,
  biomeForWave,
  BIG_HEAD_HIT_SCALE,
  CRATES,
  ECONOMY,
  EMOTE_COOLDOWN,
  EMOTES,
  ENEMIES,
  ENEMY_BULLET,
  ENEMY_PIT_FALL_SPEED,
  FART,
  GHOST,
  KNOCKBACK_FRICTION,
  MAX_PLAYERS,
  PISTOL,
  PLAYER,
  PLAYER_COLORS,
  ROLL,
  SHOP,
  SPECIAL_WEAPONS,
  UPGRADE_EFFECT,
  WAVES,
  WEAPONS,
  CUP,
  type Biome,
  type CurseType,
  type GameMode,
  type RoundKind,
  type Skin,
  type EnemyType,
  type ShopItemId,
  type UpgradeType,
  type WeaponType,
} from "./config";
import {
  cupBulletMoved,
  cupEnemyKilled,
  cupPlayerDowned,
  cupPlayerJoined,
  cupPlayerLeft,
  isFrozen,
  onGround,
  startCup,
  updateCup,
  type CupState,
} from "./cup";
import { defaultMap, type Circle, type MapDef } from "./map";
import { Rng, clamp, dist, len, norm, segmentCircleHit, type Vec } from "./math";

export type Phase = "lobby" | "playing" | "gameover" | "victory";

export interface PlayerInput {
  /** Hướng di chuyển, mỗi trục trong [-1, 1]. */
  mx: number;
  my: number;
  /** Góc ngắm (radian). */
  aim: number;
  fire: boolean;
}

export interface Stats {
  kills: number;
  shots: number;
  friendlyHits: number; // số lần bắn trúng đồng đội
  friendlyKills: number; // đẩy đồng đội xuống hố
  deaths: number;
  selfFalls: number; // tự đi xuống hố
  ghostHits: number; // nhập hồn quái rồi cắn trúng người chơi
  chickenKills: number;
  cursesBought: number;
}

export interface Ghost {
  x: number;
  y: number;
  possessing: number | null; // id quái đang nhập
  possessTimer: number;
}

export interface Player {
  id: string;
  name: string;
  color: number;
  x: number;
  y: number;
  /** Vận tốc knockback (lực giật, bị bắn văng…). Giảm dần theo thời gian. */
  kx: number;
  ky: number;
  aim: number;
  hp: number;
  hpMax: number;
  state: "alive" | "downed";
  fireCd: number;
  invuln: number;
  /** Tiến độ hồi sinh 0..1 khi đang nằm bia mộ. */
  revive: number;
  downedTime: number;
  /** Đang đứng hồi sinh cho bạn → không bắn được. */
  reviving: boolean;
  lastPushedBy: string | null;
  lastPushedAt: number;
  input: PlayerInput;
  weapon: WeaponType;
  ammo: number;
  upgrades: Record<UpgradeType, number>;
  /** Lời nguyền đang dính → id người đã mua (bí mật tới cuối trận). */
  curses: Partial<Record<CurseType, string>>;
  ghost: Ghost | null;
  possessCd: number;
  emoteCd: number;
  ready: boolean;
  /** Báo Thủ Cup: đã bị loại, chỉ còn bay xem bằng hồn ma. */
  spectator: boolean;
  skin: Skin;
  /** Số thứ tự input mới nhất server đã nhận (client dùng để dự đoán chuyển động). */
  inputSeq: number;
  /** Lăn né: thời gian còn lại của cú lăn, và hồi chiêu. */
  rollT: number;
  rollCd: number;
}

export interface Enemy {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  kx: number;
  ky: number;
  hp: number;
  hpMax: number;
  radius: number;
  fireCd: number;
  contactCd: number;
  lastHitBy: string | null;
  stun: number;
  possessedBy: string | null;
  /** Chiêu của quái thường: ếch "windup" → "leap", ốc "shell". Rỗng = bình thường. */
  act: "" | "windup" | "leap" | "shell";
  actT: number;
  actCd: number;
  dirX: number;
  dirY: number;
  /** Chỉ dùng cho boss. */
  boss?: {
    state: "chase" | "rollWindup" | "roll" | "castWindup";
    timer: number;
    abilityCd: number;
    dirX: number;
    dirY: number;
  };
}

export type ProjectileKind = "pistol" | "enemy" | "chicken" | "slipper" | "magnet" | "swap" | "water" | "cracker";

export interface Bullet {
  id: number;
  kind: ProjectileKind;
  team: "player" | "enemy";
  owner: string | null; // id người bắn (đạn của người chơi)
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  age: number;
  /** Dép: đang bay về. */
  returning: boolean;
  /** Dép xuyên qua mục tiêu: nhớ ai đã bị đập ở lượt bay này. */
  hit: (string | number)[];
  /** Đạn quái: id con quái đã bắn (không tự trúng mình). */
  src?: number;
}

export interface Crate {
  id: number;
  x: number;
  y: number;
  weapon: WeaponType;
}

export interface SpawnWarning {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  timer: number;
}

export interface CurseRecord {
  by: string;
  target: string;
  curse: CurseType;
  wave: number;
}

export type GameEvent =
  | { type: "shot"; by: string; x: number; y: number; weapon: WeaponType; fart: boolean }
  | { type: "enemyShot"; x: number; y: number }
  | { type: "hit"; x: number; y: number }
  | { type: "friendlyHit"; by: string; target: string; x: number; y: number }
  | { type: "playerHurt"; id: string }
  | { type: "enemyDied"; enemyType: EnemyType; x: number; y: number; fell: boolean }
  | { type: "playerDowned"; id: string; cause: "enemy" | "pit"; by: string | null; x: number; y: number }
  | { type: "revived"; id: string; by: string | null }
  | { type: "wave"; wave: number; boss: boolean }
  | { type: "waveCleared"; wave: number; bonus: number }
  | { type: "bossWindup"; kind: "roll" | "cast" }
  | { type: "phase"; phase: Phase }
  | { type: "crate"; x: number; y: number }
  | { type: "pickup"; id: string; weapon: WeaponType }
  | { type: "ammoOut"; id: string }
  | { type: "explode"; x: number; y: number; r?: number; kind?: "cracker" }
  | { type: "speaker"; by: string; x: number; y: number }
  | { type: "swap"; by: string; x1: number; y1: number; x2: number; y2: number }
  | { type: "slipperCatch"; id: string; x: number; y: number }
  | { type: "possess"; id: string; enemyId: number }
  | { type: "unpossess"; id: string }
  | { type: "bought"; by: string; item: ShopItemId }
  | { type: "cursed"; target: string; curse: CurseType } // ẩn danh: không có người mua
  | { type: "emote"; id: string; emote: number }
  | { type: "roll"; id: string }
  | { type: "frogWindup"; id: number }
  | { type: "shell"; id: number }
  | { type: "split"; x: number; y: number }
  | { type: "boo"; id: string; x: number; y: number }
  // Báo Thủ Cup
  | { type: "round"; roundNo: number; kind: RoundKind }
  | { type: "roundStart"; kind: RoundKind }
  | { type: "roundEnd"; roundNo: number; ranking: string[]; eliminated: string[] }
  | { type: "out"; id: string }
  | { type: "zoneMove"; x: number; y: number }
  | { type: "finalPoint"; winner: string | null; game: number }
  | { type: "champion"; id: string };

export interface World {
  time: number;
  rng: Rng;
  map: MapDef;
  phase: Phase;
  mode: GameMode;
  /** Trạng thái Báo Thủ Cup (null khi chơi Sinh tồn). */
  cup: CupState | null;
  hostId: string | null;
  wave: number;
  waveState: "break" | "spawning";
  waveTimer: number;
  spawnQueue: EnemyType[];
  /** Quái của đợt tiếp theo, chọn sẵn từ lúc nghỉ để cửa hàng cho xem trước. */
  nextQueue: EnemyType[];
  spawnCd: number;
  players: Map<string, Player>;
  enemies: Enemy[];
  bullets: Bullet[];
  warnings: SpawnWarning[];
  crates: Crate[];
  crateTimer: number;
  money: number;
  curseLog: CurseRecord[];
  stats: Record<string, Stats>;
  events: GameEvent[];
  nextId: number;
  /** Quái mọc ra giữa tick (slime tách đôi) — thêm vào sau khi xử lý đạn để không bị chính vụ nổ đó trúng luôn. */
  spawnLater: { type: EnemyType; x: number; y: number; kx: number; ky: number }[];
}

export interface WorldOptions {
  seed?: number;
  map?: MapDef;
}

// ───────────────────────────── Tạo thế giới / người chơi ─────────────────────────────

export function createWorld(opts: WorldOptions = {}): World {
  return {
    time: 0,
    rng: new Rng(opts.seed ?? Date.now()),
    map: opts.map ?? defaultMap(),
    phase: "lobby",
    mode: "survival",
    cup: null,
    hostId: null,
    wave: 0,
    waveState: "break",
    waveTimer: 0,
    spawnQueue: [],
    nextQueue: [],
    spawnCd: 0,
    players: new Map(),
    enemies: [],
    bullets: [],
    warnings: [],
    crates: [],
    crateTimer: CRATES.firstDelay,
    money: 0,
    curseLog: [],
    stats: {},
    events: [],
    nextId: 1,
    spawnLater: [],
  };
}

const emptyStats = (): Stats => ({
  kills: 0,
  shots: 0,
  friendlyHits: 0,
  friendlyKills: 0,
  deaths: 0,
  selfFalls: 0,
  ghostHits: 0,
  chickenKills: 0,
  cursesBought: 0,
});

export function addPlayer(w: World, id: string, name = "Gunner", pos?: Vec): Player {
  if (w.players.size >= MAX_PLAYERS) throw new Error("Phòng đã đầy");
  const usedColors = new Set([...w.players.values()].map((p) => p.color));
  const color = PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[0];
  const spawn = pos ?? w.map.playerSpawns[w.players.size % w.map.playerSpawns.length];
  const p: Player = {
    id,
    name: name.slice(0, 16) || "Gunner",
    color,
    x: spawn.x,
    y: spawn.y,
    kx: 0,
    ky: 0,
    aim: 0,
    hp: PLAYER.hpMax,
    hpMax: PLAYER.hpMax,
    state: "alive",
    fireCd: 0,
    invuln: 0,
    revive: 0,
    downedTime: 0,
    reviving: false,
    lastPushedBy: null,
    lastPushedAt: -Infinity,
    input: { mx: 0, my: 0, aim: 0, fire: false },
    weapon: "pistol",
    ammo: 0,
    upgrades: { hp: 0, speed: 0, fireRate: 0 },
    curses: {},
    ghost: null,
    possessCd: 0,
    emoteCd: 0,
    ready: false,
    spectator: false,
    skin: w.players.size % 2 ? "bun" : "gummy",
    inputSeq: 0,
    rollT: 0,
    rollCd: 0,
  };
  w.players.set(id, p);
  w.stats[id] ??= emptyStats();
  if (w.cup) w.cup.points[id] ??= 0;
  if (!w.hostId) w.hostId = id;
  cupPlayerJoined(w, p);
  return p;
}

export function removePlayer(w: World, id: string) {
  const p = w.players.get(id);
  if (p) endPossession(w, p, false);
  w.players.delete(id);
  if (w.hostId === id) w.hostId = w.players.keys().next().value ?? null;
  cupPlayerLeft(w, id);
  checkGameOver(w);
}

export function setInput(w: World, id: string, input: Partial<PlayerInput> & { seq?: number }) {
  const p = w.players.get(id);
  if (!p) return;
  const i = p.input;
  if (typeof input.seq === "number" && Number.isSafeInteger(input.seq) && input.seq > p.inputSeq) p.inputSeq = input.seq;
  if (typeof input.mx === "number" && Number.isFinite(input.mx)) i.mx = clamp(input.mx, -1, 1);
  if (typeof input.my === "number" && Number.isFinite(input.my)) i.my = clamp(input.my, -1, 1);
  if (typeof input.aim === "number" && Number.isFinite(input.aim)) i.aim = input.aim;
  if (typeof input.fire === "boolean") i.fire = input.fire;
}

/** Chủ phòng bấm "Bắt đầu": reset mọi thứ, vào đợt 1 (Sinh tồn) hoặc vòng 1 (Báo Thủ Cup). */
export function startGame(w: World, mode: GameMode = "survival") {
  if (w.players.size === 0) return;
  w.phase = "playing";
  w.mode = mode;
  w.cup = null;
  w.map = defaultMap();
  w.wave = 0;
  w.waveState = "break";
  w.waveTimer = WAVES.firstBreak;
  w.spawnQueue = [];
  w.nextQueue = [];
  w.enemies = [];
  w.bullets = [];
  w.warnings = [];
  w.crates = [];
  w.crateTimer = CRATES.firstDelay;
  w.money = 0;
  w.curseLog = [];
  let i = 0;
  for (const p of w.players.values()) {
    const s = w.map.playerSpawns[i++ % w.map.playerSpawns.length];
    Object.assign(p, {
      x: s.x,
      y: s.y,
      kx: 0,
      ky: 0,
      hpMax: PLAYER.hpMax,
      hp: PLAYER.hpMax,
      state: "alive",
      revive: 0,
      invuln: 1,
      lastPushedBy: null,
      lastPushedAt: -Infinity,
      weapon: "pistol",
      ammo: 0,
      upgrades: { hp: 0, speed: 0, fireRate: 0 },
      curses: {},
      ghost: null,
      possessCd: 0,
      ready: false,
      spectator: false,
    });
    w.stats[p.id] = emptyStats();
  }
  w.events.push({ type: "phase", phase: "playing" });
  if (mode === "cup") startCup(w);
}

/** Sau khi kết thúc trận, quay lại sảnh chờ. */
export function backToLobby(w: World) {
  w.phase = "lobby";
  w.cup = null;
  w.map = defaultMap();
  w.enemies = [];
  w.bullets = [];
  w.warnings = [];
  w.spawnQueue = [];
  w.nextQueue = [];
  w.crates = [];
  w.crateTimer = CRATES.firstDelay;
  w.wave = 0;
  let i = 0;
  for (const p of w.players.values()) {
    p.curses = {};
    p.weapon = "pistol";
    p.ammo = 0;
    p.spectator = false;
    reviveNow(w, p, p.hpMax, null);
    const s = w.map.playerSpawns[i++ % w.map.playerSpawns.length];
    Object.assign(p, { x: s.x, y: s.y, kx: 0, ky: 0 });
  }
  w.events.push({ type: "phase", phase: "lobby" });
}

// ───────────────────────────── Hành động khác của người chơi ─────────────────────────────

export const isShopOpen = (w: World) => w.mode === "survival" && w.phase === "playing" && w.waveState === "break";

/** Mua đồ trong cửa hàng (chỉ mở giữa các đợt). Trả về lỗi dạng chữ, hoặc null nếu mua được. */
export function buy(w: World, playerId: string, item: ShopItemId, targetId?: string): string | null {
  const p = w.players.get(playerId);
  if (!p || !Object.hasOwn(SHOP, item)) return "Món này không có";
  const def = SHOP[item];
  if (!isShopOpen(w)) return "Cửa hàng chỉ mở giữa các đợt";
  if (w.money < def.cost) return "Không đủ tiền";

  if (def.kind === "upgrade") {
    const up = item as UpgradeType;
    if (p.upgrades[up] >= (def.max ?? Infinity)) return "Đã nâng cấp tối đa";
    p.upgrades[up]++;
    if (up === "hp") {
      p.hpMax++;
      if (p.state === "alive") p.hp++;
    }
    w.events.push({ type: "bought", by: p.id, item });
  } else if (def.kind === "heal") {
    if (p.state !== "alive" || p.hp >= p.hpMax) return "Máu đang đầy";
    p.hp = p.hpMax;
    w.events.push({ type: "bought", by: p.id, item });
  } else {
    const curse = item as CurseType;
    const t = targetId ? w.players.get(targetId) : undefined;
    if (!t || t.id === p.id) return "Chọn một người bạn để nguyền";
    if (t.curses[curse]) return "Người này đã dính lời nguyền đó rồi";
    t.curses[curse] = p.id;
    w.curseLog.push({ by: p.id, target: t.id, curse, wave: w.wave + 1 });
    w.stats[p.id].cursesBought++;
    w.events.push({ type: "cursed", target: t.id, curse });
  }
  w.money -= def.cost;
  return null;
}

/** Bấm "Sẵn sàng" trong lúc nghỉ: ai cũng sẵn sàng thì vào đợt mới luôn. */
export function setReady(w: World, playerId: string, ready = true) {
  const p = w.players.get(playerId);
  if (p && isShopOpen(w)) p.ready = ready;
}

export function emote(w: World, playerId: string, n: number) {
  const p = w.players.get(playerId);
  if (!p || !Number.isInteger(n) || n < 0 || n >= EMOTES.length || p.emoteCd > 0) return;
  p.emoteCd = EMOTE_COOLDOWN;
  w.events.push({ type: "emote", id: p.id, emote: n });
}

/** Lăn né theo hướng đang chạy (đứng yên thì theo hướng ngắm). Lăn cũng hủy luôn cú văng đang dính. */
export function roll(w: World, playerId: string) {
  const p = w.players.get(playerId);
  if (!p || p.state !== "alive" || p.rollCd > 0 || isFrozen(w)) return;
  if (w.phase === "gameover" || w.phase === "victory") return;
  const m = moveInput(p);
  const dir = m.x === 0 && m.y === 0 ? { x: Math.cos(p.aim), y: Math.sin(p.aim) } : m;
  p.kx = dir.x * ROLL.impulse;
  p.ky = dir.y * ROLL.impulse;
  p.rollT = ROLL.time;
  p.rollCd = ROLL.cooldown;
  w.events.push({ type: "roll", id: p.id });
}

export const isRolling = (p: Player) => p.rollT > 0;

// ───────────────────────────── Vòng lặp chính ─────────────────────────────

export function step(w: World, dt: number) {
  w.time += dt;
  if (w.phase === "gameover" || w.phase === "victory") {
    // Trận đã xong: đạn bay nốt cho đẹp, không ai bị thương thêm.
    moveBullets(w, dt, false);
    return;
  }
  updatePlayers(w, dt);
  updateEnemies(w, dt);
  moveBullets(w, dt, true);
  flushSpawns(w);
  if (!isFrozen(w)) updateCrates(w, dt);
  if (w.phase === "playing") {
    if (w.mode === "cup") {
      updateCup(w, dt);
    } else {
      updateWaves(w, dt);
      checkGameOver(w);
    }
  }
}

// ───────────────────────────── Người chơi ─────────────────────────────

/** Bối cảnh hiện tại: Sinh tồn đổi theo đợt; Cup thì vòng Sân Băng là tuyết, còn lại là cỏ. */
export function currentBiome(w: World): Biome {
  if (w.mode === "cup") return w.phase === "playing" && w.cup?.kind === "ice" ? "snow" : "grass";
  if (w.phase === "lobby") return "grass";
  return biomeForWave(Math.max(1, w.wave));
}

/** Hệ số ma sát knockback (băng/tuyết trơn → nhỏ hơn 1 → văng xa hơn). */
export function frictionMul(w: World): number {
  if (w.mode === "cup" && w.phase === "playing" && w.cup?.kind === "ice") return CUP.ice.friction;
  return BIOMES[currentBiome(w)].friction;
}

export const alivePlayers = (w: World) => [...w.players.values()].filter((p) => p.state === "alive");

export const playerSpeed = (p: Player) => PLAYER.speed * (1 + UPGRADE_EFFECT.speedPerLevel * p.upgrades.speed);
/** Bán kính để tính trúng đạn (đầu to thì dễ trúng hơn). */
export const hitRadius = (p: Player) => PLAYER.radius * (p.curses.bigHead ? BIG_HEAD_HIT_SCALE : 1);

/** Input sau khi áp lời nguyền đảo phím. */
function moveInput(p: Player): Vec {
  const m = norm(p.input.mx, p.input.my);
  return p.curses.reverse ? { x: -m.x, y: -m.y } : m;
}

function updatePlayers(w: World, dt: number) {
  const decay = Math.exp(-KNOCKBACK_FRICTION * frictionMul(w) * dt);

  for (const p of w.players.values()) p.reviving = false;
  const frozen = isFrozen(w);

  for (const p of w.players.values()) {
    p.invuln = Math.max(0, p.invuln - dt);
    p.fireCd = Math.max(0, p.fireCd - dt);
    p.emoteCd = Math.max(0, p.emoteCd - dt);
    p.possessCd = Math.max(0, p.possessCd - dt);
    p.rollT = Math.max(0, p.rollT - dt);
    p.rollCd = Math.max(0, p.rollCd - dt);
    p.aim = p.input.aim;

    if (p.state === "downed") {
      p.downedTime += dt;
      updateRevive(w, p, dt);
      if (p.state === "downed") updateGhost(w, p, dt);
      continue;
    }

    // Di chuyển: input đã chuẩn hóa (đi chéo không nhanh hơn) + knockback
    const move = frozen ? { x: 0, y: 0 } : moveInput(p);
    const speed = playerSpeed(p);
    p.x += (move.x * speed + p.kx) * dt;
    p.y += (move.y * speed + p.ky) * dt;
    p.kx *= decay;
    p.ky *= decay;
    keepInArena(w, p, PLAYER.radius);
    for (const pl of w.map.pillars) pushOut(p, PLAYER.radius, pl);

    // Rơi hố, hoặc bước ra khỏi sàn (gạch đã sập, ngoài đảo)?
    const pit = w.map.pits.find((pt) => dist(p, pt) < pt.r);
    if (pit || !onGround(w, p.x, p.y)) {
      const pushed = p.lastPushedBy && w.time - p.lastPushedAt <= PLAYER.pushCreditTime ? p.lastPushedBy : null;
      downPlayer(w, p, "pit", pushed);
      if (pit && w.mode === "survival") {
        // Đặt bia mộ ở mép hố để đồng đội còn tới hồi sinh được
        const d = norm(p.x - pit.x, p.y - pit.y);
        const dir = d.x === 0 && d.y === 0 ? { x: 1, y: 0 } : d;
        p.x = pit.x + dir.x * (pit.r + PLAYER.radius + 6);
        p.y = pit.y + dir.y * (pit.r + PLAYER.radius + 6);
      }
    }
  }

  // Người chơi đẩy nhẹ nhau ra (có thân thể chứ không xuyên qua nhau)
  const alive = alivePlayers(w);
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) separate(alive[i], alive[j], PLAYER.radius, PLAYER.radius);
  }

  // Bắn (sau khi tính xem ai đang bận hồi sinh)
  for (const p of alive) {
    if (frozen || p.state !== "alive" || !p.input.fire || p.reviving || p.fireCd > 0 || isRolling(p)) continue;
    fireWeapon(w, p);
  }
}

function updateRevive(w: World, p: Player, dt: number) {
  if (w.phase === "lobby") {
    if (p.downedTime >= PLAYER.lobbyAutoRevive) reviveNow(w, p, p.hpMax, null);
    return;
  }
  if (w.mode === "cup") return; // Báo Thủ Cup: không ai hồi sinh ai (vòng chiếu tự mọc lại)
  const helpers = alivePlayers(w).filter((o) => dist(o, p) <= PLAYER.reviveRadius);
  if (helpers.length > 0) {
    for (const h of helpers) h.reviving = true;
    p.revive += dt / PLAYER.reviveTime;
    if (p.revive >= 1) reviveNow(w, p, PLAYER.reviveHp, helpers[0].id);
  } else {
    p.revive = Math.max(0, p.revive - dt / PLAYER.reviveTime);
  }
}

export function reviveNow(w: World, p: Player, hp: number, by: string | null, silent = false) {
  if (p.state === "alive") {
    p.hp = Math.max(p.hp, Math.min(hp, p.hpMax));
    return;
  }
  endPossession(w, p, false);
  p.ghost = null;
  p.state = "alive";
  p.hp = Math.min(hp, p.hpMax);
  p.revive = 0;
  p.invuln = 1.5;
  p.kx = p.ky = 0;
  if (!silent) w.events.push({ type: "revived", id: p.id, by });
}

function downPlayer(w: World, p: Player, cause: "enemy" | "pit", by: string | null) {
  if (p.state === "downed") return;
  p.state = "downed";
  p.hp = 0;
  p.revive = 0;
  p.downedTime = 0;
  p.kx = p.ky = 0;
  p.rollT = 0;
  p.input.fire = false;
  p.weapon = "pistol"; // chết là rơi mất vũ khí xịn
  p.ammo = 0;
  p.ghost = null;
  const s = w.stats[p.id];
  s.deaths++;
  if (cause === "pit") {
    if (by && by !== p.id) w.stats[by].friendlyKills++;
    else s.selfFalls++;
  }
  w.events.push({ type: "playerDowned", id: p.id, cause, by, x: p.x, y: p.y });
  if (w.mode === "cup") cupPlayerDowned(w, p);
}

/** Trả về true nếu thực sự trúng đòn (không đang bất tử). */
function damagePlayer(w: World, p: Player, dmg: number, kbX: number, kbY: number): boolean {
  if (p.state !== "alive" || p.invuln > 0 || isRolling(p)) return false;
  p.kx += kbX;
  p.ky += kbY;
  if (w.phase === "lobby") return true; // sảnh chờ: chỉ văng, không mất máu
  p.hp -= dmg;
  p.invuln = PLAYER.hitInvuln;
  w.events.push({ type: "playerHurt", id: p.id });
  if (p.hp <= 0) downPlayer(w, p, "enemy", null);
  return true;
}

/** Đẩy một người chơi (không gây sát thương). Ghi công cho người đẩy để tính "Sát Thủ Đồng Đội". */
function pushPlayer(w: World, target: Player, by: string | null, kx: number, ky: number, countFriendly = true) {
  if (isRolling(target)) return; // đang lăn: không ai đẩy được
  target.kx += kx;
  target.ky += ky;
  if (by && by !== target.id) {
    target.lastPushedBy = by;
    target.lastPushedAt = w.time;
    if (countFriendly && w.stats[by]) w.stats[by].friendlyHits++;
  }
}

// ───────────────────────────── Vũ khí ─────────────────────────────

function fireDelay(p: Player): number {
  const base = p.weapon === "pistol" ? PISTOL.fireDelay : WEAPONS[p.weapon].fireDelay;
  return base * (1 - UPGRADE_EFFECT.fireRatePerLevel * p.upgrades.fireRate);
}

const RECOIL: Record<WeaponType, number> = { pistol: PISTOL.recoil, chicken: 60, slipper: 90, speaker: 0, magnet: 60, swap: 0, water: 14, cracker: 50 };

function newBullet(w: World, b: Omit<Bullet, "id" | "age" | "returning" | "hit">): Bullet {
  const bullet: Bullet = { ...b, id: w.nextId++, age: 0, returning: false, hit: [] };
  w.bullets.push(bullet);
  return bullet;
}

function fireWeapon(w: World, p: Player) {
  const dx = Math.cos(p.aim);
  const dy = Math.sin(p.aim);
  const muzzle = PLAYER.radius + 6;
  const mx = p.x + dx * muzzle;
  const my = p.y + dy * muzzle;
  const weapon = p.weapon;

  switch (weapon) {
    case "pistol":
      newBullet(w, { kind: "pistol", team: "player", owner: p.id, x: mx, y: my, vx: dx * PISTOL.bulletSpeed, vy: dy * PISTOL.bulletSpeed, life: PISTOL.bulletLife });
      break;
    case "chicken":
    case "slipper":
    case "magnet":
    case "swap": {
      const def = WEAPONS[weapon];
      newBullet(w, { kind: weapon, team: "player", owner: p.id, x: mx, y: my, vx: dx * def.speed, vy: dy * def.speed, life: def.life });
      break;
    }
    case "speaker":
      speakerBlast(w, p);
      break;
    case "water": {
      const W = WEAPONS.water;
      const a = p.aim + (w.rng.next() - 0.5) * 2 * W.spread;
      newBullet(w, { kind: "water", team: "player", owner: p.id, x: mx, y: my, vx: Math.cos(a) * W.speed, vy: Math.sin(a) * W.speed, life: W.life });
      break;
    }
    case "cracker": {
      const C = WEAPONS.cracker;
      newBullet(w, { kind: "cracker", team: "player", owner: p.id, x: mx, y: my, vx: dx * C.speed, vy: dy * C.speed, life: C.fuse });
      break;
    }
  }

  // Lực giật: đẩy người bắn lùi về phía sau
  p.kx -= dx * RECOIL[weapon];
  p.ky -= dy * RECOIL[weapon];
  p.fireCd = fireDelay(p);
  w.stats[p.id].shots++;
  const fart = !!p.curses.fart;
  w.events.push({ type: "shot", by: p.id, x: p.x, y: p.y, weapon, fart });

  // Lời nguyền xì hơi: thổi văng ai đứng gần (công đầu thuộc về… nạn nhân của lời nguyền)
  if (fart) {
    for (const o of alivePlayers(w)) {
      if (o.id === p.id || dist(o, p) > FART.radius) continue;
      const away = norm(o.x - p.x, o.y - p.y);
      pushPlayer(w, o, p.id, away.x * FART.knockback, away.y * FART.knockback, false);
    }
  }

  if (weapon !== "pistol") {
    p.ammo--;
    if (p.ammo <= 0) {
      p.weapon = "pistol";
      p.ammo = 0;
      w.events.push({ type: "ammoOut", id: p.id });
    }
  }
}

/** Loa phường: choáng + thổi bay mọi thứ quanh người dùng. */
function speakerBlast(w: World, p: Player) {
  const S = WEAPONS.speaker;
  for (const e of w.enemies) {
    const d = dist(e, p);
    if (e.hp <= 0 || d > S.radius + e.radius) continue;
    const away = d === 0 ? { x: 1, y: 0 } : norm(e.x - p.x, e.y - p.y);
    const kb = e.type === "boss" ? S.knockback * 0.3 : S.knockback;
    e.kx += away.x * kb;
    e.ky += away.y * kb;
    e.stun = Math.max(e.stun, e.type === "boss" ? S.stun / 2 : S.stun);
    e.lastHitBy = p.id;
    hurtEnemy(w, e, S.damage, p.id, false);
  }
  for (const o of alivePlayers(w)) {
    if (o.id === p.id) continue;
    const d = dist(o, p);
    if (d > S.radius) continue;
    const away = d === 0 ? { x: 1, y: 0 } : norm(o.x - p.x, o.y - p.y);
    pushPlayer(w, o, p.id, away.x * S.knockback, away.y * S.knockback);
  }
  w.events.push({ type: "speaker", by: p.id, x: p.x, y: p.y });
}

// ───────────────────────────── Hồn ma ─────────────────────────────

function updateGhost(w: World, p: Player, dt: number) {
  if (w.phase !== "playing") return;
  p.ghost ??= { x: p.x, y: p.y, possessing: null, possessTimer: 0 };
  const g = p.ghost;

  if (g.possessing !== null) {
    const e = w.enemies.find((x) => x.id === g.possessing && x.hp > 0);
    g.possessTimer -= dt;
    if (!e || g.possessTimer <= 0) {
      endPossession(w, p, true);
      return;
    }
    g.x = e.x;
    g.y = e.y;
    return;
  }

  const m = moveInput(p);
  g.x = clamp(g.x + m.x * GHOST.speed * dt, 0, w.map.width);
  g.y = clamp(g.y + m.y * GHOST.speed * dt, 0, w.map.height);

  if (p.input.fire && p.possessCd <= 0) {
    if (w.mode === "cup" && !w.enemies.some((e) => !e.possessedBy && dist(e, g) <= GHOST.possessRange + e.radius)) {
      ghostBoo(w, p, g);
      return;
    }
    let best: Enemy | null = null;
    let bestD = Infinity;
    for (const e of w.enemies) {
      if (e.hp <= 0 || e.possessedBy) continue;
      const d = dist(e, g);
      if (d <= GHOST.possessRange + e.radius && d < bestD) {
        best = e;
        bestD = d;
      }
    }
    if (best) {
      best.possessedBy = p.id;
      g.possessing = best.id;
      g.possessTimer = GHOST.possessTime;
      w.events.push({ type: "possess", id: p.id, enemyId: best.id });
    }
  }
}

/** Hồn ma "Hù!": thổi văng người đang chơi đứng gần (Báo Thủ Cup — người bị loại vẫn phá được). */
function ghostBoo(w: World, p: Player, g: Ghost) {
  if (isFrozen(w)) return;
  const B = CUP.ghostBoo;
  p.possessCd = B.cooldown;
  for (const o of alivePlayers(w)) {
    const d = dist(o, g);
    if (d > B.radius + PLAYER.radius) continue;
    const away = d === 0 ? { x: 1, y: 0 } : norm(o.x - g.x, o.y - g.y);
    pushPlayer(w, o, p.id, away.x * B.knockback, away.y * B.knockback, false);
    w.stats[p.id].ghostHits++;
  }
  w.events.push({ type: "boo", id: p.id, x: g.x, y: g.y });
}

function endPossession(w: World, p: Player, withCooldown: boolean) {
  const g = p.ghost;
  if (!g || g.possessing === null) return;
  const e = w.enemies.find((x) => x.id === g.possessing);
  if (e) e.possessedBy = null;
  g.possessing = null;
  if (withCooldown) p.possessCd = GHOST.possessCooldown;
  w.events.push({ type: "unpossess", id: p.id });
}

// ───────────────────────────── Quái ─────────────────────────────

function nearestAlive(w: World, from: Vec): Player | null {
  let best: Player | null = null;
  let bestD = Infinity;
  for (const p of w.players.values()) {
    if (p.state !== "alive") continue;
    const d = dist(p, from);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function spawnEnemy(w: World, type: EnemyType, x: number, y: number): Enemy {
  const def = ENEMIES[type];
  const e: Enemy = {
    id: w.nextId++,
    type,
    x,
    y,
    kx: 0,
    ky: 0,
    hp: def.hp,
    hpMax: def.hp,
    radius: def.radius,
    fireCd: type === "shooter" ? ENEMIES.shooter.fireDelay * 0.5 : 0,
    contactCd: 0,
    lastHitBy: null,
    stun: 0,
    possessedBy: null,
    act: "",
    actT: 0,
    actCd: type === "frog" ? ENEMIES.frog.leapCooldown * 0.5 : 0,
    dirX: 0,
    dirY: 0,
  };
  if (type === "boss") {
    e.boss = { state: "chase", timer: 0, abilityCd: ENEMIES.boss.abilityCooldown, dirX: 0, dirY: 0 };
  }
  w.enemies.push(e);
  return e;
}

/** Quái đang bị hồn ma điều khiển: đi theo phím của hồn ma, bấm chuột để dùng chiêu. */
function possessedVelocity(w: World, e: Enemy, ghostOwner: Player): Vec {
  const m = moveInput(ghostOwner);
  const speed = ENEMIES[e.type].speed * (e.type === "boss" ? 1.8 : 1.3);
  if (ghostOwner.input.fire) {
    const dx = Math.cos(ghostOwner.input.aim);
    const dy = Math.sin(ghostOwner.input.aim);
    if (e.type === "shooter" && e.fireCd <= 0) {
      e.fireCd = ENEMIES.shooter.fireDelay / 2;
      enemyBullet(w, e, dx, dy, ENEMIES.shooter.bulletSpeed);
      w.events.push({ type: "enemyShot", x: e.x, y: e.y });
    } else if (e.type === "frog" && e.act === "" && e.actCd <= 0) {
      startFrogWindup(w, e, dx, dy);
    } else if (e.type === "boss" && e.boss && e.boss.abilityCd <= 0) {
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8;
        enemyBullet(w, e, Math.cos(a), Math.sin(a), ENEMIES.boss.bulletSpeed);
      }
      e.boss.abilityCd = ENEMIES.boss.abilityCooldown;
      w.events.push({ type: "enemyShot", x: e.x, y: e.y });
    }
  }
  if (e.act !== "") return { x: 0, y: 0 };
  return { x: m.x * speed, y: m.y * speed };
}

function updateEnemies(w: World, dt: number) {
  const decay = Math.exp(-KNOCKBACK_FRICTION * frictionMul(w) * dt);

  for (const e of w.enemies) {
    e.contactCd = Math.max(0, e.contactCd - dt);
    e.stun = Math.max(0, e.stun - dt);
    let vx = 0;
    let vy = 0;

    const ghostOwner = e.possessedBy ? w.players.get(e.possessedBy) : undefined;
    if (e.possessedBy && (!ghostOwner || ghostOwner.state !== "downed")) e.possessedBy = null;

    if (e.stun > 0) {
      // Choáng: đứng yên, boss cũng ngừng ra chiêu
    } else if (ghostOwner && e.possessedBy) {
      e.fireCd -= dt;
      if (e.boss) e.boss.abilityCd -= dt;
      tickAct(w, e, dt);
      const v = possessedVelocity(w, e, ghostOwner);
      vx = v.x;
      vy = v.y;
    } else {
      const target = nearestAlive(w, e);
      if (target) {
        const toT = norm(target.x - e.x, target.y - e.y);
        const d = dist(target, e);
        if (e.type === "grunt" || e.type === "slime" || e.type === "slimelet") {
          const sp = ENEMIES[e.type].speed;
          vx = toT.x * sp;
          vy = toT.y * sp;
        } else if (e.type === "frog" || e.type === "snail") {
          tickAct(w, e, dt);
          if (e.type === "frog" && e.act === "" && e.actCd <= 0 && d <= ENEMIES.frog.leapRange) startFrogWindup(w, e, toT.x, toT.y);
          if (e.act === "") {
            vx = toT.x * ENEMIES[e.type].speed;
            vy = toT.y * ENEMIES[e.type].speed;
          }
        } else if (e.type === "shooter") {
          const S = ENEMIES.shooter;
          if (d > S.keepDistance + 40) {
            vx = toT.x * S.speed;
            vy = toT.y * S.speed;
          } else if (d < S.keepDistance - 40) {
            vx = -toT.x * S.speed;
            vy = -toT.y * S.speed;
          } else {
            // Đi vòng quanh mục tiêu
            vx = -toT.y * S.speed * 0.6;
            vy = toT.x * S.speed * 0.6;
          }
          e.fireCd -= dt;
          if (e.fireCd <= 0 && d <= S.fireRange) {
            e.fireCd = S.fireDelay;
            enemyBullet(w, e, toT.x, toT.y, S.bulletSpeed);
            w.events.push({ type: "enemyShot", x: e.x, y: e.y });
          }
        } else {
          const v = updateBoss(w, e, toT, d, dt);
          vx = v.x;
          vy = v.y;
        }
      }
    }

    e.x += (vx + e.kx) * dt;
    e.y += (vy + e.ky) * dt;
    const kbSpeed = len(e.kx, e.ky);
    const d2 = e.act === "shell" ? Math.exp(-KNOCKBACK_FRICTION * ENEMIES.snail.shellFriction * dt) : decay;
    e.kx *= d2;
    e.ky *= d2;
    if (e.act === "shell" && kbSpeed > ENEMIES.snail.bowlSpeed) bowl(w, e);
    keepInArena(w, e, e.radius);
    for (const pl of w.map.pillars) pushOut(e, e.radius, pl);

    // Hố: quái tự đi thì né, bị bắn văng mạnh thì rơi (boss quá to, không rơi)
    for (const pit of w.map.pits) {
      if (e.hp <= 0) break;
      if (dist(e, pit) >= pit.r + e.radius * 0.5) continue;
      if (e.type !== "boss" && kbSpeed > ENEMY_PIT_FALL_SPEED) {
        killEnemy(w, e, e.lastHitBy, true, false);
      } else {
        pushOut(e, e.radius * 0.5, pit);
      }
    }
  }

  w.enemies = w.enemies.filter((e) => e.hp > 0);

  // Quái tách nhau ra cho khỏi dồn cục
  for (let i = 0; i < w.enemies.length; i++) {
    for (let j = i + 1; j < w.enemies.length; j++) {
      const a = w.enemies[i];
      const b = w.enemies[j];
      separate(a, b, a.radius, b.radius);
    }
  }

  // Sát thương khi chạm — có cooldown nên đứng dính vào quái sẽ bị trừ máu liên tục
  for (const e of w.enemies) {
    if (e.contactCd > 0 || e.stun > 0) continue;
    const def = ENEMIES[e.type];
    const kb = e.act === "leap" ? ENEMIES.frog.leapKnockback : def.contactKnockback;
    for (const p of w.players.values()) {
      if (p.state !== "alive" || p.invuln > 0 || isRolling(p)) continue;
      if (dist(p, e) > PLAYER.radius + e.radius) continue;
      const away = norm(p.x - e.x, p.y - e.y);
      if (damagePlayer(w, p, def.contactDamage, away.x * kb, away.y * kb)) {
        if (e.possessedBy && w.stats[e.possessedBy]) w.stats[e.possessedBy].ghostHits++;
      }
      e.contactCd = def.contactCooldown;
      break;
    }
  }
}

/** Đếm giờ chiêu của ếch/ốc (đứng yên khi bị choáng nên chỉ gọi lúc không choáng). */
function tickAct(w: World, e: Enemy, dt: number) {
  e.actCd = Math.max(0, e.actCd - dt);
  if (e.act === "") return;
  e.actT -= dt;
  if (e.actT > 0) return;
  if (e.act === "windup") {
    // Phóng = xung lực như bị bắn văng → bay qua hố là rơi
    const F = ENEMIES.frog;
    e.act = "leap";
    e.actT = F.leapTime;
    e.kx = e.dirX * F.leapImpulse;
    e.ky = e.dirY * F.leapImpulse;
  } else {
    if (e.act === "leap") e.actCd = ENEMIES.frog.leapCooldown;
    e.act = "";
  }
}

function startFrogWindup(w: World, e: Enemy, dx: number, dy: number) {
  e.act = "windup";
  e.actT = ENEMIES.frog.windup;
  e.dirX = dx;
  e.dirY = dy;
  w.events.push({ type: "frogWindup", id: e.id });
}

/** Vỏ ốc trượt nhanh: húc văng quái và người trên đường (như bowling). */
function bowl(w: World, shell: Enemy) {
  const S = ENEMIES.snail;
  if (shell.contactCd > 0) return;
  const dir = norm(shell.kx, shell.ky);
  for (const e of w.enemies) {
    if (e === shell || e.hp <= 0 || dist(e, shell) > e.radius + shell.radius) continue;
    e.kx += dir.x * S.bowlKnockback;
    e.ky += dir.y * S.bowlKnockback;
    if (shell.lastHitBy) e.lastHitBy = shell.lastHitBy;
    hurtEnemy(w, e, 1, shell.lastHitBy, false);
    shell.contactCd = 0.25;
    w.events.push({ type: "hit", x: e.x, y: e.y });
  }
  for (const p of alivePlayers(w)) {
    if (dist(p, shell) > PLAYER.radius + shell.radius) continue;
    pushPlayer(w, p, shell.lastHitBy, dir.x * S.bowlKnockback, dir.y * S.bowlKnockback, false);
    shell.contactCd = 0.25;
  }
}

function flushSpawns(w: World) {
  for (const s of w.spawnLater) {
    const e = spawnEnemy(w, s.type, s.x, s.y);
    e.kx = s.kx;
    e.ky = s.ky;
  }
  w.spawnLater = [];
}

function updateBoss(w: World, e: Enemy, toT: Vec, d: number, dt: number): Vec {
  const B = ENEMIES.boss;
  const s = e.boss!;
  s.timer -= dt;
  switch (s.state) {
    case "chase":
      s.abilityCd -= dt;
      if (s.abilityCd <= 0) {
        if (d <= B.rollRange) {
          s.state = "rollWindup";
          s.timer = B.rollWindup;
          w.events.push({ type: "bossWindup", kind: "roll" });
        } else {
          s.state = "castWindup";
          s.timer = B.castWindup;
          w.events.push({ type: "bossWindup", kind: "cast" });
        }
        return { x: 0, y: 0 };
      }
      return { x: toT.x * B.speed, y: toT.y * B.speed };
    case "rollWindup":
      if (s.timer <= 0) {
        s.state = "roll";
        s.timer = B.rollDuration;
        s.dirX = toT.x;
        s.dirY = toT.y;
      }
      return { x: 0, y: 0 };
    case "roll":
      if (s.timer <= 0) {
        s.state = "chase";
        s.abilityCd = B.abilityCooldown;
      }
      return { x: s.dirX * B.rollSpeed, y: s.dirY * B.rollSpeed };
    case "castWindup":
      if (s.timer <= 0) {
        // 8 hướng; từ nửa máu trở xuống bắn 16 hướng
        const n = e.hp <= e.hpMax / 2 ? 16 : 8;
        for (let i = 0; i < n; i++) {
          const a = (Math.PI * 2 * i) / n;
          enemyBullet(w, e, Math.cos(a), Math.sin(a), B.bulletSpeed);
        }
        w.events.push({ type: "enemyShot", x: e.x, y: e.y });
        s.state = "chase";
        s.abilityCd = B.abilityCooldown;
      }
      return { x: 0, y: 0 };
  }
}

function enemyBullet(w: World, e: Enemy, dx: number, dy: number, speed: number) {
  newBullet(w, {
    kind: "enemy",
    team: "enemy",
    owner: null,
    x: e.x + dx * (e.radius + 4),
    y: e.y + dy * (e.radius + 4),
    vx: dx * speed,
    vy: dy * speed,
    life: ENEMY_BULLET.life,
    src: e.id,
  });
}

/** Trừ máu quái; chết thì tính công. */
function hurtEnemy(w: World, e: Enemy, dmg: number, by: string | null, byChicken: boolean) {
  if (e.hp <= 0) return;
  if (by) e.lastHitBy = by;
  if (e.type === "snail") {
    if (e.act === "shell") return; // trong vỏ: miễn sát thương (nhưng vẫn bị đẩy)
    e.act = "shell";
    e.actT = ENEMIES.snail.shellTime;
    w.events.push({ type: "shell", id: e.id });
  }
  e.hp -= dmg;
  if (e.hp <= 0) killEnemy(w, e, by, false, byChicken);
}

/** Gọi đúng một lần cho mỗi con quái. */
function killEnemy(w: World, e: Enemy, by: string | null, fell: boolean, byChicken: boolean) {
  e.hp = 0;
  if (e.possessedBy) {
    const owner = w.players.get(e.possessedBy);
    if (owner) endPossession(w, owner, true);
  }
  if (by && w.stats[by]) {
    w.stats[by].kills++;
    if (byChicken) w.stats[by].chickenKills++;
  }
  if (w.phase === "playing" && w.mode === "survival") w.money += ECONOMY.killReward[e.type];
  if (w.mode === "cup") cupEnemyKilled(w, by);
  w.events.push({ type: "enemyDied", enemyType: e.type, x: e.x, y: e.y, fell });
  if (e.type === "slime" && !fell) {
    const S = ENEMIES.slime;
    for (let i = 0; i < S.splitInto; i++) {
      const a = w.rng.next() * Math.PI * 2;
      w.spawnLater.push({ type: "slimelet", x: e.x + Math.cos(a) * 8, y: e.y + Math.sin(a) * 8, kx: Math.cos(a) * S.splitImpulse, ky: Math.sin(a) * S.splitImpulse });
    }
    w.events.push({ type: "split", x: e.x, y: e.y });
  }
}

// ───────────────────────────── Đạn & các loại "đạn" kỳ quặc ─────────────────────────────

type Hit =
  | { t: number; kind: "pillar" }
  | { t: number; kind: "enemy"; e: Enemy }
  | { t: number; kind: "player"; p: Player };

function moveBullets(w: World, dt: number, collide: boolean) {
  const survivors: Bullet[] = [];
  for (const b of w.bullets) {
    b.life -= dt;
    b.age += dt;
    let alive: boolean;
    if (!collide) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      alive = b.life > 0;
    } else if (b.kind === "chicken") {
      alive = updateChicken(w, b, dt);
    } else if (b.kind === "slipper") {
      alive = updateSlipper(w, b, dt);
    } else if (b.kind === "cracker") {
      alive = updateCracker(w, b, dt);
    } else {
      alive = updateStraightBullet(w, b, dt);
    }
    if (alive && collide) cupBulletMoved(w, b);
    const out = b.x < -50 || b.y < -50 || b.x > w.map.width + 50 || b.y > w.map.height + 50;
    if (alive && !out) survivors.push(b);
  }
  w.bullets = survivors;
  w.enemies = w.enemies.filter((e) => e.hp > 0);
}

/** Đạn bay thẳng (súng lục, nam châm, hoán đổi, đạn quái). Va chạm theo đoạn thẳng nên không xuyên. */
function updateStraightBullet(w: World, b: Bullet, dt: number): boolean {
  const a = { x: b.x, y: b.y };
  const to = { x: b.x + b.vx * dt, y: b.y + b.vy * dt };

  let hit: Hit | null = null;
  const consider = (h: Hit) => {
    if (!hit || h.t < hit.t) hit = h;
  };
  for (const pl of w.map.pillars) {
    const t = segmentCircleHit(a, to, pl, pl.r);
    if (t !== null) consider({ t, kind: "pillar" });
  }
  {
    // Đạn quái cũng trúng quái khác (trừ con đã bắn) — luật văng áp dụng cho tất cả
    for (const e of w.enemies) {
      if (e.hp <= 0 || e.id === b.src) continue;
      const t = segmentCircleHit(a, to, e, e.radius + 3);
      if (t !== null) consider({ t, kind: "enemy", e });
    }
  }
  for (const p of w.players.values()) {
    if (p.state !== "alive" || p.id === b.owner || isRolling(p)) continue; // đang lăn: đạn bay xuyên qua
    const t = segmentCircleHit(a, to, p, hitRadius(p) + 2);
    if (t !== null) consider({ t, kind: "player", p });
  }

  const h = hit as Hit | null;
  if (!h) {
    b.x = to.x;
    b.y = to.y;
    return b.life > 0;
  }

  const hx = a.x + (to.x - a.x) * h.t;
  const hy = a.y + (to.y - a.y) * h.t;
  const dir = norm(b.vx, b.vy);
  const shooter = b.owner ? w.players.get(b.owner) : undefined;

  if (b.kind === "water") {
    // Nước: không sát thương, không hiệu ứng nổ — chỉ đẩy (đủ lâu thì quái cũng trượt xuống hố)
    const W = WEAPONS.water;
    if (h.kind === "enemy") {
      const kb = h.e.type === "boss" ? W.push * 0.3 : W.push;
      h.e.kx += dir.x * kb;
      h.e.ky += dir.y * kb;
      if (b.owner) h.e.lastHitBy = b.owner;
    } else if (h.kind === "player") {
      pushPlayer(w, h.p, b.owner, dir.x * W.push, dir.y * W.push, false);
    }
    return false;
  }

  if (h.kind === "enemy") {
    if (b.team === "enemy") {
      h.e.kx += dir.x * ENEMY_BULLET.enemyKnockback;
      h.e.ky += dir.y * ENEMY_BULLET.enemyKnockback;
      hurtEnemy(w, h.e, ENEMY_BULLET.damage, null, false);
    } else if (b.kind === "swap" && shooter?.state === "alive") {
      swapPositions(w, shooter, h.e);
    } else if (b.kind === "magnet" && shooter) {
      const toShooter = norm(shooter.x - h.e.x, shooter.y - h.e.y);
      h.e.kx += toShooter.x * WEAPONS.magnet.pull;
      h.e.ky += toShooter.y * WEAPONS.magnet.pull;
      hurtEnemy(w, h.e, WEAPONS.magnet.damage, b.owner, false);
    } else {
      h.e.kx += dir.x * PISTOL.enemyKnockback;
      h.e.ky += dir.y * PISTOL.enemyKnockback;
      hurtEnemy(w, h.e, PISTOL.damage, b.owner, false);
    }
  } else if (h.kind === "player") {
    if (b.team === "enemy") {
      damagePlayer(w, h.p, ENEMY_BULLET.damage, dir.x * ENEMY_BULLET.knockback, dir.y * ENEMY_BULLET.knockback);
    } else if (b.kind === "swap" && shooter?.state === "alive") {
      swapPositions(w, shooter, h.p);
      if (b.owner) {
        h.p.lastPushedBy = b.owner;
        h.p.lastPushedAt = w.time;
        w.stats[b.owner].friendlyHits++;
      }
    } else if (b.kind === "magnet" && shooter) {
      const toShooter = norm(shooter.x - h.p.x, shooter.y - h.p.y);
      pushPlayer(w, h.p, b.owner, toShooter.x * WEAPONS.magnet.pull, toShooter.y * WEAPONS.magnet.pull);
      w.events.push({ type: "friendlyHit", by: b.owner ?? "", target: h.p.id, x: hx, y: hy });
    } else {
      // Bắn trúng đồng đội: không mất máu, chỉ văng xa
      pushPlayer(w, h.p, b.owner, dir.x * PISTOL.friendlyKnockback, dir.y * PISTOL.friendlyKnockback);
      w.events.push({ type: "friendlyHit", by: b.owner ?? "", target: h.p.id, x: hx, y: hy });
    }
  }
  w.events.push({ type: "hit", x: hx, y: hy });
  return false; // đạn biến mất
}

function swapPositions(w: World, shooter: Player, target: { x: number; y: number; kx: number; ky: number }) {
  const x1 = shooter.x;
  const y1 = shooter.y;
  shooter.x = target.x;
  shooter.y = target.y;
  target.x = x1;
  target.y = y1;
  shooter.kx = shooter.ky = target.kx = target.ky = 0;
  w.events.push({ type: "swap", by: shooter.id, x1, y1, x2: shooter.x, y2: shooter.y });
}

/** Gà: chạy lung tung (hơi nghiêng về phía quái gần nhất), chạm quái hoặc hết giờ thì nổ. */
function updateChicken(w: World, b: Bullet, dt: number): boolean {
  const C = WEAPONS.chicken;
  let angle = Math.atan2(b.vy, b.vx) + (w.rng.next() - 0.5) * C.wander * dt * 6;
  const target = w.enemies.reduce<Enemy | null>((best, e) => (!best || dist(e, b) < dist(best, b) ? e : best), null);
  if (target) {
    const want = Math.atan2(target.y - b.y, target.x - b.x);
    let diff = want - angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    angle += diff * Math.min(1, 1.5 * dt);
  }
  b.vx = Math.cos(angle) * C.speed;
  b.vy = Math.sin(angle) * C.speed;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  // Gà đụng tường/cột thì quay đầu
  if (b.x < 10 || b.x > w.map.width - 10) b.vx = -b.vx;
  if (b.y < 10 || b.y > w.map.height - 10) b.vy = -b.vy;
  b.x = clamp(b.x, 10, w.map.width - 10);
  b.y = clamp(b.y, 10, w.map.height - 10);
  for (const pl of w.map.pillars) pushOut(b, 8, pl);
  // Gà rơi hố thì… mất gà
  if (w.map.pits.some((pt) => dist(b, pt) < pt.r) || !onGround(w, b.x, b.y)) return false;

  const touching = w.enemies.some((e) => e.hp > 0 && dist(e, b) < e.radius + 10);
  if (touching || b.life <= 0) {
    explodeChicken(w, b);
    return false;
  }
  return true;
}

function explodeChicken(w: World, b: Bullet) {
  const C = WEAPONS.chicken;
  blast(w, b, C.explodeRadius, C.damage, C.knockback, b.owner, true);
  w.events.push({ type: "explode", x: b.x, y: b.y });
}

/** Vụ nổ: sát thương + hất văng quái, hất văng người chơi (kể cả người ném). */
function blast(w: World, at: Vec, radius: number, damage: number, knockback: number, owner: string | null, byChicken: boolean) {
  for (const e of w.enemies) {
    const d = dist(e, at);
    if (e.hp <= 0 || d > radius + e.radius) continue;
    const away = d === 0 ? { x: 1, y: 0 } : norm(e.x - at.x, e.y - at.y);
    const kb = e.type === "boss" ? knockback * 0.3 : knockback;
    e.kx += away.x * kb;
    e.ky += away.y * kb;
    hurtEnemy(w, e, damage, owner, byChicken);
  }
  for (const p of alivePlayers(w)) {
    const d = dist(p, at);
    if (d > radius) continue;
    const away = d === 0 ? { x: 1, y: 0 } : norm(p.x - at.x, p.y - at.y);
    pushPlayer(w, p, owner, away.x * knockback, away.y * knockback);
  }
}

/** Pháo Tết: lăn chậm dần, chạm quái hoặc hết ngòi thì nổ ĐÙNG + mấy tiếng TẠCH xung quanh. */
function updateCracker(w: World, b: Bullet, dt: number): boolean {
  const C = WEAPONS.cracker;
  const drag = Math.exp(-C.drag * dt);
  b.vx *= drag;
  b.vy *= drag;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (b.x < 10 || b.x > w.map.width - 10) b.vx = -b.vx;
  if (b.y < 10 || b.y > w.map.height - 10) b.vy = -b.vy;
  b.x = clamp(b.x, 10, w.map.width - 10);
  b.y = clamp(b.y, 10, w.map.height - 10);
  for (const pl of w.map.pillars) pushOut(b, 8, pl);
  // Rơi hố / xuống nước: xịt
  if (w.map.pits.some((pt) => dist(b, pt) < pt.r) || !onGround(w, b.x, b.y)) return false;
  if (b.life <= 0 || w.enemies.some((e) => e.hp > 0 && dist(e, b) < e.radius + 10)) {
    blast(w, b, C.radius, C.damage, C.knockback, b.owner, false);
    w.events.push({ type: "explode", x: b.x, y: b.y, r: C.radius, kind: "cracker" });
    const start = w.rng.next() * Math.PI * 2;
    for (let i = 0; i < C.pops; i++) {
      const a = start + (i / C.pops) * Math.PI * 2;
      const pop = { x: b.x + Math.cos(a) * C.popDistance, y: b.y + Math.sin(a) * C.popDistance };
      blast(w, pop, C.popRadius, C.popDamage, C.popKnockback, b.owner, false);
      w.events.push({ type: "explode", x: pop.x, y: pop.y, r: C.popRadius, kind: "cracker" });
    }
    return false;
  }
  return true;
}

/** Dép tổ ong: bay ra, quay về người ném, xuyên qua mọi thứ trên đường. */
function updateSlipper(w: World, b: Bullet, dt: number): boolean {
  const S = WEAPONS.slipper;
  const owner = b.owner ? w.players.get(b.owner) : undefined;
  if (!b.returning && b.age >= S.outTime) {
    b.returning = true;
    b.hit = []; // lượt về được đập lại
  }
  if (b.returning) {
    if (!owner || owner.state !== "alive") return false;
    const to = norm(owner.x - b.x, owner.y - b.y);
    b.vx = to.x * S.speed;
    b.vy = to.y * S.speed;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const dir = norm(b.vx, b.vy);

  for (const e of w.enemies) {
    if (e.hp <= 0 || b.hit.includes(e.id) || dist(e, b) > e.radius + 12) continue;
    b.hit.push(e.id);
    e.kx += dir.x * S.knockback;
    e.ky += dir.y * S.knockback;
    hurtEnemy(w, e, S.damage, b.owner, false);
    w.events.push({ type: "hit", x: b.x, y: b.y });
  }
  for (const p of alivePlayers(w)) {
    if (p.id === b.owner || isRolling(p) || b.hit.includes(p.id) || dist(p, b) > hitRadius(p) + 12) continue;
    b.hit.push(p.id);
    pushPlayer(w, p, b.owner, dir.x * S.knockback, dir.y * S.knockback);
    w.events.push({ type: "friendlyHit", by: b.owner ?? "", target: p.id, x: b.x, y: b.y });
  }
  // Bắt dép: "bốp" vào mặt người ném
  if (b.returning && owner && dist(owner, b) <= S.catchRadius) {
    owner.kx += dir.x * S.knockback * 0.5;
    owner.ky += dir.y * S.knockback * 0.5;
    w.events.push({ type: "slipperCatch", id: owner.id, x: b.x, y: b.y });
    return false;
  }
  return b.life > 0;
}

// ───────────────────────────── Hộp vũ khí ─────────────────────────────

function updateCrates(w: World, dt: number) {
  w.crateTimer -= dt;
  if (w.crateTimer <= 0) {
    w.crateTimer = w.phase === "lobby" ? CRATES.lobbyInterval : CRATES.interval;
    if (w.crates.length < CRATES.max) {
      const pos = pickCrateSpot(w);
      if (pos) {
        w.crates.push({ id: w.nextId++, x: pos.x, y: pos.y, weapon: w.rng.pick(SPECIAL_WEAPONS) });
        w.events.push({ type: "crate", x: pos.x, y: pos.y });
      }
    }
  }
  for (const c of w.crates) {
    const p = alivePlayers(w).find((pl) => dist(pl, c) <= CRATES.pickupRadius + PLAYER.radius);
    if (!p) continue;
    p.weapon = c.weapon;
    p.ammo = WEAPONS[c.weapon as Exclude<WeaponType, "pistol">].ammo;
    p.fireCd = 0;
    c.id = -1; // đánh dấu đã nhặt
    w.events.push({ type: "pickup", id: p.id, weapon: c.weapon });
  }
  w.crates = w.crates.filter((c) => c.id !== -1);
}

export function pickCrateSpot(w: World): Vec | null {
  const alive = alivePlayers(w);
  for (let i = 0; i < 40; i++) {
    const pos = { x: w.rng.range(80, w.map.width - 80), y: w.rng.range(80, w.map.height - 80) };
    if (w.map.pits.some((pt) => dist(pos, pt) < pt.r + 50)) continue;
    if (!onGround(w, pos.x, pos.y) || !onGround(w, pos.x + 40, pos.y) || !onGround(w, pos.x - 40, pos.y)) continue;
    if (w.map.pillars.some((pl) => dist(pos, pl) < pl.r + 40)) continue;
    if (alive.some((p) => dist(pos, p) < 120)) continue;
    if (w.crates.some((c) => dist(pos, c) < 150)) continue;
    return pos;
  }
  return null;
}

// ───────────────────────────── Đợt quái ─────────────────────────────

export function composeWave(w: World, wave: number, playerCount: number): EnemyType[] {
  const list: EnemyType[] = [];
  const boss = WAVES.bossWaves.includes(wave);
  if (boss) list.push("boss");
  const count = (boss ? 2 : 4) + wave * 2 + Math.max(0, playerCount - 1) * 2;
  for (let i = 0; i < count; i++) list.push(pickWaveEnemy(w, wave));
  return list;
}

/** Quái mới xuất hiện dần: bắn (đợt 2+), slime (3+), ếch (4+), ốc (6+). */
export function pickWaveEnemy(w: World, wave: number): EnemyType {
  const weights: [EnemyType, number][] = [
    ["grunt", 10],
    ["shooter", wave < 2 ? 0 : Math.min(5, 1.5 + wave * 0.4)],
    ["slime", wave < 3 ? 0 : 2.5],
    ["frog", wave < 4 ? 0 : 2.5],
    ["snail", wave < 6 ? 0 : 1.5],
  ];
  const total = weights.reduce((s, [, n]) => s + n, 0);
  let r = w.rng.next() * total;
  for (const [type, n] of weights) {
    r -= n;
    if (r < 0) return type;
  }
  return "grunt";
}

function updateWaves(w: World, dt: number) {
  if (w.waveState === "break") {
    // Ai cũng bấm Sẵn sàng → vào luôn (còn 1s cho kịp thở)
    const alive = alivePlayers(w);
    if (alive.length > 0 && alive.every((p) => p.ready)) w.waveTimer = Math.min(w.waveTimer, 1);
    // Chọn sẵn quái đợt sau để cửa hàng cho xem trước
    if (w.nextQueue.length === 0) w.nextQueue = composeWave(w, w.wave + 1, w.players.size);
    w.waveTimer -= dt;
    if (w.waveTimer > 0) return;
    w.wave++;
    w.spawnQueue = w.nextQueue;
    w.nextQueue = [];
    w.waveState = "spawning";
    w.spawnCd = 0;
    for (const p of w.players.values()) p.ready = false;
    w.events.push({ type: "wave", wave: w.wave, boss: w.spawnQueue.includes("boss") });
    return;
  }

  // Dấu X đếm ngược → mọc quái
  for (const warn of w.warnings) {
    warn.timer -= dt;
    if (warn.timer <= 0) spawnEnemy(w, warn.type, warn.x, warn.y);
  }
  w.warnings = w.warnings.filter((x) => x.timer > 0);

  w.spawnCd -= dt;
  const maxAlive = WAVES.maxAliveBase + WAVES.maxAlivePerPlayer * w.players.size;
  if (w.spawnQueue.length > 0 && w.spawnCd <= 0 && w.enemies.length + w.warnings.length < maxAlive) {
    const type = w.spawnQueue.shift()!;
    const pos = pickSpawnPoint(w);
    w.warnings.push({ id: w.nextId++, type, x: pos.x, y: pos.y, timer: WAVES.spawnWarning });
    w.spawnCd = WAVES.spawnInterval;
  }

  // Hết quái → qua đợt. Ai đang nằm bia mộ được hồi sinh miễn phí, lời nguyền hết hiệu lực.
  if (w.spawnQueue.length === 0 && w.warnings.length === 0 && w.enemies.length === 0) {
    for (const p of w.players.values()) {
      reviveNow(w, p, PLAYER.reviveHp, null);
      p.curses = {};
    }
    if (w.wave >= WAVES.total) {
      w.phase = "victory";
      w.events.push({ type: "phase", phase: "victory" });
    } else {
      const bonus = ECONOMY.waveBonusPerPlayer * w.players.size;
      w.money += bonus;
      w.waveState = "break";
      w.waveTimer = WAVES.breakTime;
      w.events.push({ type: "waveCleared", wave: w.wave, bonus });
    }
  }
}

export function pickSpawnPoint(w: World): Vec {
  const alive = alivePlayers(w);
  const ok = w.map.enemySpawns.filter((s) => alive.every((p) => dist(p, s) >= WAVES.minSpawnDistance));
  return w.rng.pick(ok.length > 0 ? ok : w.map.enemySpawns);
}

function checkGameOver(w: World) {
  if (w.phase !== "playing" || w.mode !== "survival" || w.players.size === 0) return;
  if (alivePlayers(w).length === 0) {
    w.phase = "gameover";
    w.events.push({ type: "phase", phase: "gameover" });
  }
}

// ───────────────────────────── Va chạm đơn giản ─────────────────────────────

export function keepInArena(w: World, o: Vec, r: number) {
  o.x = clamp(o.x, r, w.map.width - r);
  o.y = clamp(o.y, r, w.map.height - r);
}

export function pushOut(o: Vec, r: number, c: Circle) {
  const d = dist(o, c);
  const min = r + c.r;
  if (d >= min) return;
  const n = d === 0 ? { x: 1, y: 0 } : { x: (o.x - c.x) / d, y: (o.y - c.y) / d };
  o.x = c.x + n.x * min;
  o.y = c.y + n.y * min;
}

function separate(a: Vec, b: Vec, ra: number, rb: number) {
  const d = dist(a, b);
  const min = ra + rb;
  if (d >= min) return;
  const n = d === 0 ? { x: 1, y: 0 } : { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
  const push = (min - d) / 2;
  a.x -= n.x * push;
  a.y -= n.y * push;
  b.x += n.x * push;
  b.y += n.y * push;
}
