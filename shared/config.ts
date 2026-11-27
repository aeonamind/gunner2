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

export type EnemyType = "grunt" | "shooter" | "boss";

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

export const ENEMY_BULLET = { damage: 1, knockback: 160, life: 3 };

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

export const PLAYER_COLORS = [0x4fc3f7, 0xffb74d, 0x81c784, 0xf06292, 0xba68c8, 0xfff176];

// ───────────────────────────── Vũ khí nhặt được ─────────────────────────────

export type WeaponType = "pistol" | "chicken" | "slipper" | "speaker" | "magnet" | "swap";
export const SPECIAL_WEAPONS = ["chicken", "slipper", "speaker", "magnet", "swap"] as const;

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
} as const;

export const CRATES = { interval: 10, lobbyInterval: 4, firstDelay: 4, max: 2, pickupRadius: 30 };

// ───────────────────────────── Hồn ma ─────────────────────────────

export const GHOST = { speed: 270, possessRange: 50, possessTime: 8, possessCooldown: 6 };

// ───────────────────────────── Tiền & cửa hàng ─────────────────────────────

export const ECONOMY = {
  killReward: { grunt: 1, shooter: 2, boss: 15 } as Record<EnemyType, number>,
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
