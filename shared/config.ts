// Mọi con số cân bằng game nằm ở đây — chỉnh ở một chỗ, test tự kiểm tra lại.

export const TICK_RATE = 30; // số lần mô phỏng mỗi giây trên server
export const MAX_PLAYERS = 6;

export const ARENA = { width: 1600, height: 1000 };

export const PLAYER = {
  radius: 16,
  speed: 230,
  hpMax: 5,
  hitInvuln: 0.5, // giây bất tử sau khi trúng đòn
  reviveTime: 3, // đứng cạnh bia mộ bao lâu để hồi sinh
  reviveRadius: 56,
  reviveHp: 2,
  lobbyAutoRevive: 2, // trong sảnh chờ: chết xong tự sống lại sau 2s
  pushCreditTime: 1.5, // bị đẩy trong 1.5s trước khi rơi hố → tính công cho người đẩy
};

/** Lăn né: xung lực về hướng đang chạy (đứng yên thì theo hướng ngắm). Đang lăn thì đạn bay xuyên qua, không bị văng, không bắn được. */
export const ROLL = { impulse: 950, time: 0.32, cooldown: 1.0 };

/** Knockback giảm dần theo hàm mũ: k *= exp(-friction * dt) */
export const KNOCKBACK_FRICTION = 7;

export const PISTOL = {
  fireDelay: 0.22,
  bulletSpeed: 760,
  bulletLife: 1.2,
  damage: 1,
  recoil: 110, // lực giật đẩy người bắn lùi lại
  enemyKnockback: 260,
  friendlyKnockback: 430, // bắn trúng đồng đội: không mất máu nhưng văng xa
};

export type EnemyType = "grunt" | "shooter" | "boss" | "frog" | "snail" | "slime" | "slimelet";

export const ENEMIES = {
  grunt: { hp: 2, radius: 16, speed: 120, contactDamage: 1, contactCooldown: 0.8, contactKnockback: 260 },
  shooter: {
    hp: 3,
    radius: 16,
    speed: 95,
    contactDamage: 1,
    contactCooldown: 0.8,
    contactKnockback: 220,
    keepDistance: 280,
    fireDelay: 2.4,
    fireRange: 560,
    bulletSpeed: 330,
  },
  /** Ếch: nháy đỏ rồi phóng tới (phóng = bị "văng" → phóng qua hố là rơi luôn). Trúng ai người đó văng xa. */
  frog: {
    hp: 2,
    radius: 15,
    speed: 80,
    contactDamage: 1,
    contactCooldown: 0.8,
    contactKnockback: 260,
    leapRange: 300,
    leapCooldown: 2.6,
    windup: 0.6,
    leapTime: 0.45,
    leapImpulse: 1100,
    leapKnockback: 560,
  },
  /** Ốc: trúng đạn thì rụt vào vỏ (miễn sát thương) và trơn như đá — đẩy vỏ xuống hố hoặc húc quái khác. */
  snail: {
    hp: 4,
    radius: 18,
    speed: 50,
    contactDamage: 1,
    contactCooldown: 0.8,
    contactKnockback: 240,
    shellTime: 2.5,
    shellFriction: 0.3, // nhân với KNOCKBACK_FRICTION → trượt xa hơn ~3 lần
    bowlSpeed: 220, // vỏ trượt nhanh hơn mức này thì húc văng quái/người
    bowlKnockback: 420,
  },
  /** Slime: chết (không phải rơi hố) thì tách thành 2 slime con. */
  slime: { hp: 3, radius: 18, speed: 85, contactDamage: 1, contactCooldown: 0.8, contactKnockback: 220, splitInto: 2, splitImpulse: 380 },
  slimelet: { hp: 1, radius: 11, speed: 140, contactDamage: 1, contactCooldown: 0.8, contactKnockback: 160 },
  boss: {
    hp: 45,
    radius: 42,
    speed: 75,
    contactDamage: 2,
    contactCooldown: 0.8,
    contactKnockback: 520,
    abilityCooldown: 3.5,
    rollRange: 320, // gần hơn → lăn húc, xa hơn → bắn 8 hướng
    rollWindup: 0.8,
    rollSpeed: 820,
    rollDuration: 0.65,
    castWindup: 0.5,
    bulletSpeed: 300,
  },
} as const;

/** enemyKnockback: đạn quái trúng quái khác (bắn nhầm đồng bọn — luật văng áp dụng cho cả quái). */
export const ENEMY_BULLET = { damage: 1, knockback: 160, life: 3, enemyKnockback: 240 };

/** Quái chỉ rơi xuống hố khi đang bị đẩy đủ mạnh (tự đi thì biết né). */
export const ENEMY_PIT_FALL_SPEED = 120;

export const WAVES = {
  total: 10,
  bossWaves: [5, 10],
  breakTime: 12, // nghỉ giữa các đợt = thời gian mua sắm (mọi người bấm Sẵn sàng thì vào luôn)
  firstBreak: 2,
  spawnWarning: 1, // dấu X báo trước 1s rồi quái mới xuất hiện
  spawnInterval: 0.6,
  maxAliveBase: 8,
  maxAlivePerPlayer: 2,
  minSpawnDistance: 260, // không cho quái mọc ngay sát người chơi
};

// ───────────────────────────── Bối cảnh theo đợt ─────────────────────────────

export type Biome = "grass" | "desert" | "snow" | "lava";

/** friction: nhân với KNOCKBACK_FRICTION — tuyết trơn nên văng xa gấp đôi. */
export const BIOMES: Record<Biome, { name: string; emoji: string; note: string; friction: number }> = {
  grass: { name: "Đồng cỏ", emoji: "🌿", note: "", friction: 1 },
  desert: { name: "Sa mạc", emoji: "🏜️", note: "Nắng gắt, xương rồng chắn đường", friction: 1 },
  snow: { name: "Xứ tuyết", emoji: "❄️", note: "Đất trơn — bị bắn văng xa gấp đôi!", friction: 0.5 },
  lava: { name: "Hang dung nham", emoji: "🌋", note: "Trận cuối. Hố toàn dung nham…", friction: 1 },
};

/** Đợt 1–3 cỏ, 4–6 sa mạc, 7–9 tuyết, 10 dung nham. */
export function biomeForWave(wave: number): Biome {
  return wave <= 3 ? "grass" : wave <= 6 ? "desert" : wave <= 9 ? "snow" : "lava";
}

export const PLAYER_COLORS = [0x4fc3f7, 0xffb74d, 0x81c784, 0xf06292, 0xba68c8, 0xfff176];

// ───────────────────────────── Vũ khí nhặt được ─────────────────────────────

export type WeaponType = "pistol" | "chicken" | "slipper" | "speaker" | "magnet" | "swap" | "water" | "cracker";
export const SPECIAL_WEAPONS = ["chicken", "slipper", "speaker", "magnet", "swap", "water", "cracker"] as const;

export const WEAPONS = {
  /** Súng gà: gà chạy lung tung, chạm quái (hoặc hết giờ) thì nổ. Nổ văng luôn cả người chơi. */
  chicken: { name: "Súng gà", emoji: "🐔", ammo: 6, fireDelay: 0.45, speed: 230, life: 3.2, wander: 5, explodeRadius: 85, damage: 3, knockback: 420 },
  /** Dép tổ ong: bay ra rồi quay về, xuyên qua mọi thứ. Bắt hụt là ăn dép vào mặt. */
  slipper: { name: "Dép tổ ong", emoji: "🩴", ammo: 8, fireDelay: 0.55, speed: 640, outTime: 0.42, life: 2.5, damage: 2, knockback: 320, catchRadius: 22 },
  /** Loa phường: sóng âm làm choáng quái và thổi bay MỌI THỨ xung quanh, kể cả đồng đội. */
  speaker: { name: "Loa phường", emoji: "📢", ammo: 3, fireDelay: 1.1, radius: 175, stun: 2.2, damage: 1, knockback: 650 },
  /** Súng nam châm: bắn trúng thì HÚT mục tiêu về phía mình. */
  magnet: { name: "Súng nam châm", emoji: "🧲", ammo: 12, fireDelay: 0.28, speed: 660, life: 1.2, damage: 1, pull: 520 },
  /** Súng hoán đổi: đổi chỗ với thứ bị bắn trúng. */
  swap: { name: "Súng hoán đổi", emoji: "🔀", ammo: 4, fireDelay: 0.7, speed: 720, life: 1.2 },
  /** Súng nước: xịt liên tục, không gây sát thương nhưng đẩy mọi thứ — tưới bạn xuống hố. */
  water: { name: "Súng nước", emoji: "💦", ammo: 45, fireDelay: 0.07, speed: 560, life: 0.5, spread: 0.12, push: 115 },
  /** Pháo Tết: ném ra, lăn chậm dần rồi nổ ĐÙNG + 4 tiếng TẠCH xung quanh. */
  cracker: {
    name: "Pháo Tết",
    emoji: "🧨",
    ammo: 5,
    fireDelay: 0.6,
    speed: 560,
    fuse: 0.6,
    drag: 3,
    radius: 70,
    damage: 2,
    knockback: 380,
    pops: 4,
    popDistance: 60,
    popRadius: 45,
    popDamage: 1,
    popKnockback: 260,
  },
} as const;

export const CRATES = { interval: 10, lobbyInterval: 4, firstDelay: 4, max: 2, pickupRadius: 30 };

// ───────────────────────────── Hồn ma ─────────────────────────────

export const GHOST = { speed: 270, possessRange: 50, possessTime: 8, possessCooldown: 6 };

// ───────────────────────────── Tiền & cửa hàng ─────────────────────────────

export const ECONOMY = {
  killReward: { grunt: 1, shooter: 2, boss: 15, frog: 2, snail: 3, slime: 1, slimelet: 1 } as Record<EnemyType, number>,
  waveBonusPerPlayer: 3,
};

export type ShopItemId = "hp" | "speed" | "fireRate" | "heal" | "reverse" | "bigHead" | "fart" | "disguise";
export type CurseType = "reverse" | "bigHead" | "fart" | "disguise";
export type UpgradeType = "hp" | "speed" | "fireRate";

export interface ShopItem {
  kind: "upgrade" | "heal" | "curse";
  name: string;
  emoji: string;
  cost: number;
  max?: number; // số cấp tối đa (nâng cấp)
}

export const SHOP: Record<ShopItemId, ShopItem> = {
  hp: { kind: "upgrade", name: "+1 Máu tối đa", emoji: "❤️", cost: 6, max: 3 },
  speed: { kind: "upgrade", name: "+10% Tốc chạy", emoji: "👟", cost: 5, max: 3 },
  fireRate: { kind: "upgrade", name: "Bắn nhanh hơn", emoji: "⚡", cost: 6, max: 3 },
  heal: { kind: "heal", name: "Bát phở hồi đầy máu", emoji: "🍜", cost: 3 },
  reverse: { kind: "curse", name: "Đảo ngược phím", emoji: "🔄", cost: 4 },
  bigHead: { kind: "curse", name: "Đầu to (dễ trúng đạn)", emoji: "🎃", cost: 3 },
  fart: { kind: "curse", name: "Bắn ra tiếng xì hơi", emoji: "💨", cost: 2 },
  disguise: { kind: "curse", name: "Giả làm quái", emoji: "👺", cost: 4 },
};

export const UPGRADE_EFFECT = { speedPerLevel: 0.1, fireRatePerLevel: 0.12 };
export const BIG_HEAD_HIT_SCALE = 1.6; // đầu to: dễ bị đạn trúng hơn
export const FART = { radius: 70, knockback: 260 }; // xì hơi thổi văng người đứng sau lưng

export const EMOTES = ["😂", "😡", "🙏", "💀"] as const;
export const EMOTE_COOLDOWN = 0.8;

// ───────────────────────────── Báo Thủ Cup ─────────────────────────────

export type GameMode = "survival" | "cup";
export type RoundKind = "zone" | "fort" | "tiles" | "ice" | "island";
export const ELIMINATION_ROUNDS: RoundKind[] = ["zone", "fort", "tiles", "ice"];

export const ROUND_INFO: Record<RoundKind, { name: string; emoji: string; rules: string }> = {
  zone: { name: "Chiếm Cái Chiếu", emoji: "👑", rules: "Đứng trên chiếu để ghi điểm. Bắn bạn văng ra khỏi chiếu!" },
  fort: { name: "Thủ Thành", emoji: "🧟", rules: "Sống sót trước bầy quái. Bị hạ là bị loại — không ai hồi sinh đâu!" },
  tiles: { name: "Sàn Gạch Bông", emoji: "🧱", rules: "Gạch nứt khi bị giẫm và khi đạn bay qua. Bắn nát sàn dưới chân bạn bè!" },
  ice: { name: "Sân Băng", emoji: "🧊", rules: "Mặt băng trơn: trúng đạn là trượt dài. Rơi xuống hồ hay xuống hố là bị loại!" },
  island: { name: "Đảo Cuối Cùng", emoji: "🥊", rules: "Chung kết 1v1! Đảo co dần — hất đối thủ xuống nước. Thắng 2 ván là vô địch." },
};

export const CUP = {
  introTime: 4, // giới thiệu vòng: đứng yên đọc luật
  resultsTime: 6, // bảng kết quả vòng
  /** Số điểm theo thứ hạng mỗi vòng: hạng 1 = số người chơi vòng đó, hạng chót = 1. Vô địch được thêm: */
  championBonus: 5,
  zone: { duration: 40, radius: 95, moveEvery: 10, respawn: 2 },
  fort: { duration: 45, spawnEvery: 1.2, spawnEveryEnd: 0.45, maxAlive: 16, shooterChance: 0.3 },
  tiles: {
    duration: 90,
    hp: 3,
    standDamage: 0.9, // mỗi giây đứng trên gạch
    bulletDamage: 0.5, // mỗi viên đạn bay qua (6 viên là thủng một viên gạch)
    bulletArmTime: 0.12, // đạn bay được ~90px mới làm nứt gạch → không tự bắn thủng chỗ mình đứng
    crumbleTime: 0.7, // gạch rung bao lâu rồi mới rơi
    decayAfter: 35, // sau chừng này giây, gạch tự mục dần để vòng chắc chắn kết thúc
    decayRate: 0.12,
  },
  ice: { duration: 45, friction: 0.22 },
  island: { duration: 45, shrinkTime: 30, minRadiusRatio: 0.25, winsNeeded: 2 },
  ghostBoo: { radius: 70, knockback: 320, cooldown: 4 },
};

/** Số người đi tiếp sau một vòng loại: loại khoảng 1/3 (ít nhất 1 người), còn 2 thì vào chung kết. */
export function cupNextCount(n: number): number {
  return Math.max(2, n - Math.max(1, Math.floor(n / 3)));
}

/** Tổng số vòng (kể cả chung kết) cho n người chơi. */
export function cupTotalRounds(n: number): number {
  let rounds = 1;
  while (n > 2) {
    n = cupNextCount(n);
    rounds++;
  }
  return rounds;
}

// ───────────────────────────── Ngoại hình 3D ─────────────────────────────

export const SKINS = ["gummy", "bun"] as const;
export type Skin = (typeof SKINS)[number];
export const SKIN_NAMES: Record<Skin, string> = { gummy: "🍬 Kẹo Dẻo", bun: "🥟 Bánh Bao" };
export const isSkin = (x: unknown): x is Skin => typeof x === "string" && (SKINS as readonly string[]).includes(x);
