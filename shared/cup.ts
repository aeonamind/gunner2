// Báo Thủ Cup: nhiều vòng chơi, mỗi vòng loại ~1/3 số người, cuối cùng chung kết 1v1.
// Toàn bộ là hàm thuần trên World — server chạy, test tua nhanh như phần còn lại của game.

import { CUP, ELIMINATION_ROUNDS, WAVES, cupNextCount, cupTotalRounds, type RoundKind } from "./config";
import { mapById, type Floor, type MapId } from "./map";
import { dist } from "./math";
import { pickSpawnPoint, pickWaveEnemy, reviveNow, spawnEnemy, type Bullet, type Player, type World } from "./world";

export interface RoundResult {
  roundNo: number;
  kind: RoundKind;
  /** Thứ hạng vòng này, giỏi nhất trước. */
  ranking: string[];
  eliminated: string[];
}

export interface CupState {
  /** Những người còn trong cup (chưa bị loại). */
  participants: string[];
  roundNo: number;
  totalRounds: number;
  kind: RoundKind;
  stage: "intro" | "play" | "results";
  /** Số giây còn lại của giai đoạn hiện tại. */
  timer: number;
  /** Số giây đã chơi trong giai đoạn "play". */
  elapsed: number;
  /** Số người được đi tiếp sau vòng này. */
  keep: number;
  /** Người bị hạ/rơi trong vòng này, theo thứ tự (ra trước = hạng thấp hơn). */
  outOrder: string[];
  /** Điểm trong vòng: thời gian đứng chiếu, số quái hạ, số gạch phá… */
  score: Record<string, number>;
  /** Điểm tích lũy cả cup. */
  points: Record<string, number>;
  history: RoundResult[];
  /** Các vòng loại chưa chơi (xáo ngẫu nhiên, hết thì xáo lại). */
  upcoming: RoundKind[];
  zone: { x: number; y: number; r: number; moveTimer: number } | null;
  tiles: { hp: number[]; fall: number[] } | null;
  islandR: number;
  /** Chung kết: số ván thắng mỗi người, và đang ván thứ mấy. */
  wins: Record<string, number>;
  game: number;
  respawn: Record<string, number>;
  spawnCd: number;
  champion: string | null;
}

/** Bản đồ của từng kiểu vòng. */
export const ROUND_MAP: Record<RoundKind, MapId> = { zone: "arena", fort: "arena", tiles: "tiles", ice: "rink", island: "island" };

/** Các vị trí "chiếu" có thể dời tới (né cột, sát hố cho vui). */
export const ZONE_SPOTS = [
  { x: 800, y: 500 },
  { x: 400, y: 500 },
  { x: 1200, y: 500 },
  { x: 800, y: 320 },
  { x: 800, y: 680 },
  { x: 600, y: 250 },
  { x: 1000, y: 750 },
  { x: 1000, y: 250 },
  { x: 600, y: 750 },
];

// ───────────────────────────── Bắt đầu cup / vòng ─────────────────────────────

export function startCup(w: World) {
  const ids = [...w.players.keys()];
  w.cup = {
    participants: ids,
    roundNo: 0,
    totalRounds: cupTotalRounds(ids.length),
    kind: "zone",
    stage: "intro",
    timer: 0,
    elapsed: 0,
    keep: 0,
    outOrder: [],
    score: {},
    points: Object.fromEntries(ids.map((id) => [id, 0])),
    history: [],
    upcoming: [],
    zone: null,
    tiles: null,
    islandR: 0,
    wins: {},
    game: 0,
    respawn: {},
    spawnCd: 0,
    champion: null,
  };
  beginRound(w);
}

function nextKind(w: World, cup: CupState): RoundKind {
  if (cup.participants.length === 2) return "island";
  if (cup.upcoming.length === 0) cup.upcoming = shuffle(w, [...ELIMINATION_ROUNDS]);
  return cup.upcoming.shift()!;
}

function shuffle<T>(w: World, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = w.rng.int(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function beginRound(w: World) {
  const cup = w.cup!;
  cup.roundNo++;
  cup.kind = nextKind(w, cup);
  const n = cup.participants.length;
  cup.keep = cup.kind === "island" ? 1 : n > 2 ? cupNextCount(n) : n;
  cup.score = Object.fromEntries(cup.participants.map((id) => [id, 0]));
  cup.wins = Object.fromEntries(cup.participants.map((id) => [id, 0]));
  cup.game = 1;
  w.map = mapById(ROUND_MAP[cup.kind]);
  setupGame(w, CUP.introTime);
  w.events.push({ type: "round", roundNo: cup.roundNo, kind: cup.kind });
}

/** Đặt lại sân và người chơi cho một vòng (hoặc một ván chung kết). */
function setupGame(w: World, introTime: number) {
  const cup = w.cup!;
  cup.stage = "intro";
  cup.timer = introTime;
  cup.elapsed = 0;
  cup.outOrder = [];
  cup.respawn = {};
  cup.spawnCd = 1;
  w.enemies = [];
  w.bullets = [];
  w.warnings = [];
  w.crates = [];
  w.crateTimer = 3;

  const f = w.map.floor;
  cup.zone = cup.kind === "zone" ? { ...ZONE_SPOTS[0], r: CUP.zone.radius, moveTimer: CUP.zone.moveEvery } : null;
  cup.tiles = f.kind === "tiles" ? { hp: Array(f.cols * f.rows).fill(CUP.tiles.hp), fall: Array(f.cols * f.rows).fill(-1) } : null;
  cup.islandR = f.kind === "island" ? f.r : 0;

  const center = { x: w.map.width / 2, y: w.map.height / 2 };
  let i = 0;
  for (const p of w.players.values()) {
    if (cup.participants.includes(p.id)) {
      const s = w.map.playerSpawns[i++ % w.map.playerSpawns.length];
      reviveNow(w, p, p.hpMax, null, true);
      Object.assign(p, { x: s.x, y: s.y, kx: 0, ky: 0, hp: p.hpMax, invuln: 0, weapon: "pistol", ammo: 0, curses: {}, spectator: false });
      p.aim = Math.atan2(center.y - s.y, center.x - s.x);
    } else {
      makeSpectator(p, center);
    }
  }
}

/** Người đã bị loại khỏi cup: chỉ còn là hồn ma bay xem (và phá). */
export function makeSpectator(p: Player, at: { x: number; y: number }) {
  p.spectator = true;
  p.state = "downed";
  p.hp = 0;
  p.revive = 0;
  p.kx = p.ky = 0;
  p.weapon = "pistol";
  p.ammo = 0;
  p.x = at.x;
  p.y = at.y;
  p.ghost = { x: at.x, y: at.y, possessing: null, possessTimer: 0 };
}

// ───────────────────────────── Vòng lặp ─────────────────────────────

/** Giới thiệu luật / xem kết quả: người chơi đứng yên, không bắn. */
export const isFrozen = (w: World) => w.mode === "cup" && w.phase === "playing" && w.cup !== null && w.cup.stage !== "play";

const aliveParticipants = (w: World) =>
  w.cup!.participants.map((id) => w.players.get(id)).filter((p): p is Player => !!p && p.state === "alive");

export function updateCup(w: World, dt: number) {
  const cup = w.cup;
  if (!cup || w.phase !== "playing") return;

  if (cup.stage === "intro") {
    cup.timer -= dt;
    if (cup.timer <= 0) {
      cup.stage = "play";
      cup.timer = roundDuration(cup.kind);
      w.events.push({ type: "roundStart", kind: cup.kind });
    }
    return;
  }

  if (cup.stage === "results") {
    cup.timer -= dt;
    if (cup.timer > 0) return;
    if (cup.champion || cup.participants.length === 0) {
      w.phase = "victory";
      w.events.push({ type: "phase", phase: "victory" });
    } else {
      beginRound(w);
    }
    return;
  }

  cup.elapsed += dt;
  cup.timer = Math.max(0, roundDuration(cup.kind) - cup.elapsed);
  switch (cup.kind) {
    case "zone":
      return updateZone(w, cup, dt);
    case "fort":
      return updateFort(w, cup, dt);
    case "tiles":
      return updateTiles(w, cup, dt);
    case "ice":
      return updateIce(w, cup);
    case "island":
      return updateIsland(w, cup);
  }
}

function roundDuration(kind: RoundKind): number {
  return CUP[kind].duration;
}

/** Xếp hạng chung: người còn đứng (điểm vòng cao trước) rồi tới người ra sau cùng. */
function standardRanking(w: World, cup: CupState): string[] {
  const alive = aliveParticipants(w)
    .map((p) => p.id)
    .sort((a, b) => (cup.score[b] ?? 0) - (cup.score[a] ?? 0));
  const out = [...cup.outOrder].reverse().filter((id) => !alive.includes(id));
  const rest = cup.participants.filter((id) => !alive.includes(id) && !out.includes(id));
  return [...alive, ...out, ...rest];
}

// 👑 Chiếm Cái Chiếu
function updateZone(w: World, cup: CupState, dt: number) {
  const z = cup.zone!;
  z.moveTimer -= dt;
  if (z.moveTimer <= 0) {
    const options = ZONE_SPOTS.filter((s) => s.x !== z.x || s.y !== z.y);
    const next = w.rng.pick(options);
    z.x = next.x;
    z.y = next.y;
    z.moveTimer = CUP.zone.moveEvery;
    w.events.push({ type: "zoneMove", x: z.x, y: z.y });
  }
  // Ai đứng trên chiếu thì ghi điểm; đông người thì chia nhau
  const inside = aliveParticipants(w).filter((p) => dist(p, z) <= z.r);
  for (const p of inside) cup.score[p.id] = (cup.score[p.id] ?? 0) + dt / inside.length;

  // Rơi hố thì 2 giây sau mọc lại (vòng này không loại vì rơi, chỉ mất thời gian)
  for (const [id, t] of Object.entries(cup.respawn)) {
    const left = t - dt;
    cup.respawn[id] = left;
    const p = w.players.get(id);
    if (left > 0 || !p) continue;
    delete cup.respawn[id];
    const s = w.rng.pick(w.map.playerSpawns);
    reviveNow(w, p, p.hpMax, null);
    Object.assign(p, { x: s.x, y: s.y, kx: 0, ky: 0, invuln: 1 });
  }

  if (cup.elapsed >= CUP.zone.duration) {
    const ranking = [...cup.participants].sort((a, b) => (cup.score[b] ?? 0) - (cup.score[a] ?? 0));
    finishRound(w, ranking);
  }
}

// 🧟 Thủ Thành
function updateFort(w: World, cup: CupState, dt: number) {
  const F = CUP.fort;
  for (const warn of w.warnings) {
    warn.timer -= dt;
    if (warn.timer <= 0) spawnEnemy(w, warn.type, warn.x, warn.y);
  }
  w.warnings = w.warnings.filter((x) => x.timer > 0);

  cup.spawnCd -= dt;
  if (cup.spawnCd <= 0 && w.enemies.length + w.warnings.length < F.maxAlive) {
    const t = Math.min(1, cup.elapsed / F.duration);
    cup.spawnCd = F.spawnEvery + (F.spawnEveryEnd - F.spawnEvery) * t;
    const pos = pickSpawnPoint(w);
    // Nửa sau vòng: trộn thêm ếch (phóng hất người) và slime như đợt 4+ của Sinh tồn
    const type = t > 0.5 && w.rng.next() < 0.35 ? pickWaveEnemy(w, 5) : w.rng.next() < F.shooterChance * t + 0.05 ? "shooter" : "grunt";
    w.warnings.push({ id: w.nextId++, type, x: pos.x, y: pos.y, timer: WAVES.spawnWarning });
  }

  if (cup.elapsed >= F.duration || aliveParticipants(w).length <= cup.keep) finishRound(w, standardRanking(w, cup));
}

// 🧱 Sàn Gạch Bông
function updateTiles(w: World, cup: CupState, dt: number) {
  const T = CUP.tiles;
  const f = w.map.floor as Extract<Floor, { kind: "tiles" }>;
  const tiles = cup.tiles!;
  for (const p of aliveParticipants(w)) {
    const i = tileIndex(f, p.x, p.y);
    if (i >= 0 && tiles.hp[i] > 0) tiles.hp[i] -= T.standDamage * dt;
  }
  const decay = cup.elapsed > T.decayAfter ? T.decayRate * dt * (1 + (cup.elapsed - T.decayAfter) / 15) : 0;
  for (let i = 0; i < tiles.hp.length; i++) {
    if (decay > 0 && tiles.hp[i] > 0) tiles.hp[i] -= decay * (0.5 + ((i * 7919) % 10) / 10);
    if (tiles.hp[i] <= 0 && tiles.fall[i] < 0) tiles.fall[i] = T.crumbleTime;
    else if (tiles.fall[i] > 0) tiles.fall[i] = Math.max(0, tiles.fall[i] - dt);
  }
  if (cup.elapsed >= T.duration || aliveParticipants(w).length <= cup.keep) finishRound(w, standardRanking(w, cup));
}

/** Đạn của người chơi bay qua gạch → gạch nứt. Người bắn được tính điểm "phá gạch". */
export function cupBulletMoved(w: World, b: Bullet) {
  const cup = w.cup;
  if (!cup || cup.stage !== "play" || !cup.tiles || b.team !== "player" || b.age < CUP.tiles.bulletArmTime) return;
  const f = w.map.floor;
  if (f.kind !== "tiles") return;
  const i = tileIndex(f, b.x, b.y);
  const key = `t${i}`;
  if (i < 0 || cup.tiles.hp[i] <= 0 || b.hit.includes(key)) return;
  b.hit.push(key);
  cup.tiles.hp[i] -= CUP.tiles.bulletDamage;
  if (b.owner) cup.score[b.owner] = (cup.score[b.owner] ?? 0) + 1;
}

export function tileIndex(f: Extract<Floor, { kind: "tiles" }>, x: number, y: number): number {
  const c = Math.floor((x - f.x0) / f.size);
  const r = Math.floor((y - f.y0) / f.size);
  if (c < 0 || r < 0 || c >= f.cols || r >= f.rows) return -1;
  return r * f.cols + c;
}

// 🧊 Sân Băng: trơn trượt (xem frictionMul trong world.ts), rơi là bị loại
function updateIce(w: World, cup: CupState) {
  if (cup.elapsed >= CUP.ice.duration || aliveParticipants(w).length <= cup.keep) finishRound(w, standardRanking(w, cup));
}

// 🥊 Đảo Cuối Cùng (best of 3)
function updateIsland(w: World, cup: CupState) {
  const I = CUP.island;
  const f = w.map.floor as Extract<Floor, { kind: "island" }>;
  const shrink = Math.min(1, cup.elapsed / I.shrinkTime);
  cup.islandR = f.r * (1 - (1 - I.minRadiusRatio) * shrink);

  const alive = aliveParticipants(w);
  const timeout = cup.elapsed >= I.duration;
  if (alive.length > 1 && !timeout) return;

  // Một người rơi → người kia thắng ván. Cùng rơi hoặc hết giờ → hòa, đá lại.
  const winner = alive.length === 1 && !timeout ? alive[0].id : null;
  if (winner) cup.wins[winner] = (cup.wins[winner] ?? 0) + 1;
  w.events.push({ type: "finalPoint", winner, game: cup.game });

  if (winner && cup.wins[winner] >= I.winsNeeded) {
    finishRound(w, [winner, ...cup.participants.filter((id) => id !== winner)]);
  } else {
    cup.game++;
    setupGame(w, 2.5);
  }
}

// ───────────────────────────── Kết thúc vòng ─────────────────────────────

function finishRound(w: World, ranking: string[]) {
  const cup = w.cup!;
  ranking = ranking.filter((id) => w.players.has(id));
  const n = ranking.length;
  ranking.forEach((id, i) => (cup.points[id] = (cup.points[id] ?? 0) + (n - i)));
  const keep = Math.min(cup.keep, n);
  const eliminated = ranking.slice(keep);
  cup.participants = ranking.slice(0, keep);
  cup.history.push({ roundNo: cup.roundNo, kind: cup.kind, ranking, eliminated });

  if (cup.participants.length <= 1) {
    cup.champion = cup.participants[0] ?? null;
    if (cup.champion) cup.points[cup.champion] += CUP.championBonus;
  }
  cup.stage = "results";
  cup.timer = CUP.resultsTime;
  w.enemies = [];
  w.warnings = [];
  w.bullets = [];
  w.crates = [];
  w.events.push({ type: "roundEnd", roundNo: cup.roundNo, ranking, eliminated });
  if (cup.champion) w.events.push({ type: "champion", id: cup.champion });
}

// ───────────────────────────── Móc từ world.ts ─────────────────────────────

/** Có còn đất dưới chân không (ngoài sàn, gạch đã rơi, ngoài đảo = vực). */
export function onGround(w: World, x: number, y: number): boolean {
  const f = w.map.floor;
  if (f.kind === "full") return true;
  if (f.kind === "island") return Math.hypot(x - f.x, y - f.y) <= (w.cup?.islandR || f.r);
  const i = tileIndex(f, x, y);
  if (i < 0) return false;
  return !w.cup?.tiles || w.cup.tiles.fall[i] !== 0;
}

/** Một người chơi vừa bị hạ / rơi trong lúc đang chơi vòng. */
export function cupPlayerDowned(w: World, p: Player) {
  const cup = w.cup;
  if (!cup || cup.stage !== "play" || !cup.participants.includes(p.id)) return;
  if (cup.kind === "zone") {
    cup.respawn[p.id] = CUP.zone.respawn;
    return;
  }
  if (!cup.outOrder.includes(p.id)) {
    cup.outOrder.push(p.id);
    w.events.push({ type: "out", id: p.id });
  }
}

export function cupEnemyKilled(w: World, by: string | null) {
  const cup = w.cup;
  if (cup && cup.stage === "play" && by && cup.participants.includes(by)) cup.score[by] = (cup.score[by] ?? 0) + 1;
}

/** Người chơi thoát giữa chừng. */
export function cupPlayerLeft(w: World, id: string) {
  const cup = w.cup;
  if (!cup) return;
  cup.participants = cup.participants.filter((x) => x !== id);
  cup.outOrder = cup.outOrder.filter((x) => x !== id);
  if (w.phase !== "playing" || cup.stage === "results") return;
  if (cup.participants.length <= 1) finishRound(w, [...cup.participants]);
  else if (cup.kind === "island" && cup.participants.length < 2) finishRound(w, [...cup.participants]);
}

/** Người vào phòng giữa lúc cup đang diễn ra: xem bằng hồn ma, trận sau mới được chơi. */
export function cupPlayerJoined(w: World, p: Player) {
  if (w.mode === "cup" && w.phase === "playing" && w.cup) makeSpectator(p, { x: w.map.width / 2, y: w.map.height / 2 });
}
