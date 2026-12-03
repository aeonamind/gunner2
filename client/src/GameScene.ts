import type { Room } from "@colyseus/sdk";
import Phaser from "phaser";
import { BIOMES, EMOTES, PLAYER, PLAYER_COLORS, ROUND_INFO, SHOP, WEAPONS, biomeForWave, type Biome } from "../../shared/config";
import { mapById, type MapDef } from "../../shared/map";
import { PROJECTILE_CODES, type EnemySnap, type PlayerSnap, type Snapshot } from "../../shared/protocol";
import type { GameEvent } from "../../shared/world";
import { ASSETS } from "./assets.gen";
import { Hud } from "./hud";
import { sfx } from "./sfx";

const SCALE = 1 / ASSETS.res; // ảnh xuất ở độ phân giải x2
const SMOOTHING = 20; // càng lớn càng bám sát snapshot
const BIG_HEAD_SCALE = 1.5;

type CharKey = keyof typeof ASSETS.characters;
type AnimDef = { file: string; frameWidth: number; frameHeight: number; frames: number; fps: number; loop: boolean; origin: { x: number; y: number } };

/** Tên texture/animation của một animation nhân vật (người chơi có 6 bản màu tóc). */
const animKey = (char: CharKey, anim: string, variant = 0) => (char === "player" ? `player${variant}_${anim}` : `${char}_${anim}`);
const animDef = (char: CharKey, anim: string) => (ASSETS.characters[char].anims as Record<string, AnimDef>)[anim];
const enemyChar = (type: string): CharKey => (type in ASSETS.characters && type !== "player" ? (type as CharKey) : "grunt");
/** Animation đầu tiên của một nhân vật (dùng khi vừa tạo sprite / hiệu ứng rơi hố). */
const firstAnim = (char: CharKey) => Object.keys(ASSETS.characters[char].anims)[0];
/** Màu vết loang quái để lại trên nền khi chết. */
const SPLAT: Record<string, number> = { grunt: 0x2e7d5b, shooter: 0xc9a227, boss: 0x8e1b1b, frog: 0x5a9e2a, snail: 0xc06bd0, slime: 0x6aa52a, slimelet: 0x3aa0d0 };
const EMOTE_TIME = 1300;

/** Màu nền + chướng ngại vật của từng bối cảnh. */
const BIOME_LOOK: Record<Biome, { bg: string; base: number; spots: number; blob: number; border: number; props: string[]; propTint: number }> = {
  grass: { bg: "#1d2a1f", base: 0x40603f, spots: 0x557a55, blob: 0x2f4a31, border: 0x2a3a2b, props: ["rock1", "rock2", "rock3"], propTint: 0xffffff },
  desert: { bg: "#3b2f1e", base: 0xc8a165, spots: 0xe2c48c, blob: 0xa98150, border: 0x7a5a32, props: ["rock1", "cactus", "rock3"], propTint: 0xfff3e0 },
  snow: { bg: "#24303c", base: 0xdce8f2, spots: 0xffffff, blob: 0xb6cadb, border: 0x8fa6ba, props: ["rock1", "rock3", "rock1"], propTint: 0xe3f2ff },
  lava: { bg: "#160b0b", base: 0x4b3a38, spots: 0x6e5450, blob: 0x2b1f1e, border: 0x8a2c0f, props: ["rock1", "crateTnt", "rock1"], propTint: 0xb09490 },
};
const MAX_DECALS = 40;
const hexColor = (c: number) => "#" + c.toString(16).padStart(6, "0");

// Độ sâu (thứ tự vẽ)
const D = { floor: 0, decor: 1, pits: 2, warn: 3, under: 4, entity: 100, bullets: 5000, fx: 6000, over: 7000, labels: 7500, popup: 8000 };

const TEXT_STYLE = { fontFamily: "system-ui, 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif" };

interface View {
  x: number;
  y: number;
  vx: number; // vận tốc ước lượng (để chọn animation đi/đứng, hướng mặt)
  sprite: Phaser.GameObjects.Sprite;
  anim: string; // "char:anim" đang chạy
}

interface PlayerView extends View {
  gun: Phaser.GameObjects.Image;
  weaponIcon: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
  ghost: Phaser.GameObjects.Sprite;
  ghostLabel: Phaser.GameObjects.Text;
  gx: number;
  gy: number;
  variant: number;
  downed: boolean;
  emote: number;
  emoteUntil: number;
  flashUntil: number;
  rolling: boolean;
  rollStart: number;
  rollDir: number;
}

interface EnemyView extends View {
  ghostLabel: Phaser.GameObjects.Text | null;
  hp: number;
  flashUntil: number;
}

interface BulletView {
  obj: Phaser.GameObjects.Image | Phaser.GameObjects.Text | null; // null = vẽ bằng graphics
  kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  at: number;
}

/**
 * Scene duy nhất: chỉ VẼ lại snapshot từ server + gửi input.
 * Không có logic game ở đây — logic nằm trong shared/world.ts (đã có test).
 */
export class GameScene extends Phaser.Scene {
  private room!: Room;
  private map!: MapDef;
  private me!: string;
  private hud!: Hud;

  snap: Snapshot | null = null;
  private players = new Map<string, PlayerView>();
  private enemies = new Map<number, EnemyView>();
  private bullets = new Map<number, BulletView>();
  private warnings = new Map<string, Phaser.GameObjects.Sprite>();
  private crates = new Map<number, Phaser.GameObjects.Text>();
  private under!: Phaser.GameObjects.Graphics; // bóng, vòng màu dưới chân, vòng hồi sinh
  private over!: Phaser.GameObjects.Graphics; // thanh máu, đạn quái
  private camTarget = { x: 0, y: 0 };
  private mapObjects: Phaser.GameObjects.GameObject[] = [];
  private floorG!: Phaser.GameObjects.Graphics;
  private lastTiles = "";
  private bossFlash = 0;
  /** Camera giật lùi khi mình bắn (cộng vào điểm camera bám theo, tự hồi về 0). */
  private kick = { x: 0, y: 0 };
  /** "Khựng hình" vài chục ms khi có pha đã tay (đẩy bạn xuống hố, hạ boss…). */
  private hitStop = 0;
  private decals: Phaser.GameObjects.Ellipse[] = [];
  private lastRollSent = 0;
  private biome: Biome = "grass";
  /** Tuyết rơi (xứ tuyết, sân băng). */
  private flakes: Phaser.GameObjects.Arc[] = [];

  private keys!: Record<
    "W" | "A" | "S" | "D" | "UP" | "DOWN" | "LEFT" | "RIGHT" | "M" | "B" | "ONE" | "TWO" | "THREE" | "FOUR" | "SPACE",
    Phaser.Input.Keyboard.Key
  >;
  private lastSent = "";
  private lastSentAt = 0;

  constructor() {
    super("game");
  }

  init(data: { room: Room; map: MapDef; me: string; code: string }) {
    this.room = data.room;
    this.map = data.map;
    this.me = data.me;
    this.hud = new Hud(data.room, data.me, data.code);
  }

  preload() {
    for (const [char, def] of Object.entries(ASSETS.characters) as [CharKey, (typeof ASSETS.characters)[CharKey]][]) {
      for (const [anim, a] of Object.entries(def.anims) as [string, AnimDef][]) {
        for (let v = 0; v < def.variants; v++) {
          this.load.spritesheet(animKey(char, anim, v), a.file.replace("{i}", String(v)), {
            frameWidth: a.frameWidth,
            frameHeight: a.frameHeight,
          });
        }
      }
    }
    for (const [key, img] of Object.entries(ASSETS.images)) this.load.image(key, img.file);
    for (const [key, file] of Object.entries(ASSETS.sounds)) this.load.audio(key, file);
  }

  create() {
    for (const [char, def] of Object.entries(ASSETS.characters) as [CharKey, (typeof ASSETS.characters)[CharKey]][]) {
      for (const [anim, a] of Object.entries(def.anims) as [string, AnimDef][]) {
        for (let v = 0; v < def.variants; v++) {
          const key = animKey(char, anim, v);
          this.anims.create({
            key,
            frames: this.anims.generateFrameNumbers(key, { start: 0, end: a.frames - 1 }),
            frameRate: a.fps,
            repeat: a.loop ? -1 : 0,
          });
        }
      }
    }

    this.floorG = this.add.graphics().setDepth(D.floor + 0.5);
    this.drawMap();
    this.under = this.add.graphics().setDepth(D.under);
    this.over = this.add.graphics().setDepth(D.over);

    const cam = this.cameras.main;
    cam.setBounds(-200, -200, this.map.width + 400, this.map.height + 400);
    cam.startFollow(this.camTarget, true, 0.12, 0.12);
    this.fitZoom();
    this.scale.on("resize", () => this.fitZoom());

    this.keys = this.input.keyboard!.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT,M,B,ONE,TWO,THREE,FOUR,SPACE") as typeof this.keys;
    this.keys.M.on("down", () => {
      this.sound.mute = !this.sound.mute;
      sfx.toggleMute();
      this.hud.feed(this.sound.mute ? "🔇 Tắt âm thanh" : "🔊 Bật âm thanh");
    });
    this.keys.B.on("down", () => this.hud.toggleShop());
    (["ONE", "TWO", "THREE", "FOUR"] as const).forEach((k, i) => this.keys[k].on("down", () => this.room.send("emote", { emote: i })));
    // Gõ trong ô chọn của cửa hàng không bị Phaser "nuốt" phím
    this.input.keyboard!.disableGlobalCapture();
    this.input.mouse?.disableContextMenu();
    // Lăn né: Space hoặc chuột phải
    this.keys.SPACE.on("down", () => this.tryRoll());
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => p.rightButtonDown() && this.tryRoll());
    this.game.canvas.style.cursor = "url(gfx/crosshair.png) 16 16, crosshair";

    this.room.onMessage("snap", (s: Snapshot) => this.onSnapshot(s));
    // Chỉ khi chạy dev: cho script tự động (test trình duyệt) đọc trạng thái game
    if (import.meta.env.DEV) (window as unknown as { __game: unknown }).__game = this;
    this.room.onLeave(() => this.hud.feed("⚠️ Mất kết nối với server. Tải lại trang để vào lại."));
  }

  private fitZoom() {
    const { width, height } = this.scale;
    this.cameras.main.setZoom(Phaser.Math.Clamp(Math.min(width / 1100, height / 700), 0.45, 1.5));
  }

  private tryRoll() {
    const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLSelectElement;
    if (typing || this.time.now - this.lastRollSent < 150) return;
    this.lastRollSent = this.time.now;
    this.room.send("roll");
  }

  /** Khựng hình + camera "đấm" nhẹ vào. */
  private punch(stop: number, zoom = 1.05) {
    this.hitStop = Math.max(this.hitStop, stop);
    const cam = this.cameras.main;
    const z = cam.zoom;
    this.tweens.add({ targets: cam, zoom: z * zoom, duration: 80, yoyo: true, ease: "Quad.easeOut", onComplete: () => this.fitZoom() });
  }

  /** Vết loang trên nền chỗ quái chết (mờ dần, giữ tối đa MAX_DECALS vết). */
  private splat(x: number, y: number, color: number, size: number) {
    const d = this.add
      .ellipse(x + Phaser.Math.Between(-4, 4), y + size * 0.4, size * Phaser.Math.FloatBetween(1.4, 2), size * Phaser.Math.FloatBetween(0.6, 0.9), color, 0.4)
      .setAngle(Phaser.Math.Between(-20, 20))
      .setDepth(D.decor + 0.5);
    this.decals.push(d);
    if (this.decals.length > MAX_DECALS) this.decals.shift()!.destroy();
    this.tweens.add({ targets: d, alpha: 0, delay: 12000, duration: 3000, onComplete: () => d.destroy() });
  }

  /** Bụi dưới chân (lăn né, ếch phóng). */
  private dust(x: number, y: number, n = 5) {
    for (let i = 0; i < n; i++) {
      const c = this.add.circle(x + Phaser.Math.Between(-12, 12), y + 22, Phaser.Math.Between(4, 8), 0xe8dcc4, 0.7).setDepth(D.fx);
      this.tweens.add({ targets: c, x: c.x + Phaser.Math.Between(-30, 30), y: c.y - Phaser.Math.Between(4, 16), scale: 1.8, alpha: 0, duration: 450, onComplete: () => c.destroy() });
    }
  }

  private play(key: string, volume: number) {
    if (this.cache.audio.exists(key)) this.sound.play(key, { volume });
  }

  // ───────────── Bản đồ ─────────────

  /** Vẽ (lại) bản đồ. Mỗi vòng Báo Thủ Cup có thể đổi bản đồ nên giữ danh sách để xóa. */
  private drawMap() {
    for (const o of this.mapObjects) o.destroy();
    this.mapObjects = [];
    this.lastTiles = "";
    const keep = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.mapObjects.push(o), o);
    const { width, height, pillars, pits, floor } = this.map;
    const cam = this.cameras.main;

    const look = BIOME_LOOK[this.biome];
    this.flakes = [];
    if (floor.kind === "full") {
      cam.setBackgroundColor(look.bg);
      keep(this.add.rectangle(0, 0, width, height, look.base).setOrigin(0).setDepth(D.floor));
      keep(this.add.tileSprite(0, 0, width, height, "groundSpots").setOrigin(0).setTileScale(SCALE).setTint(look.spots).setAlpha(0.55).setDepth(D.floor));
      // Mảng cỏ đậm trang trí (vị trí cố định theo bản đồ)
      const rnd = new Phaser.Math.RandomDataGenerator(["gunner2"]);
      for (let i = 0; i < 14; i++) {
        keep(
          this.add
            .image(rnd.between(60, width - 60), rnd.between(60, height - 60), "groundBlob")
            .setScale(SCALE * rnd.realInRange(0.6, 1.3))
            .setAngle(rnd.angle())
            .setTint(look.blob)
            .setAlpha(0.5)
            .setDepth(D.decor),
        );
      }
      const border = keep(this.add.graphics().setDepth(D.pits));
      border.lineStyle(6, look.border, 1).strokeRect(-3, -3, width + 6, height + 6);
    } else if (floor.kind === "tiles") {
      cam.setBackgroundColor("#120d1f"); // vực sâu
    } else {
      const rink = this.map.id === "rink";
      cam.setBackgroundColor(rink ? "#0d3b66" : "#1565c0"); // hồ nước lạnh / biển
      const waves = keep(this.add.tileSprite(-400, -400, width + 800, height + 800, "groundSpots").setOrigin(0).setTileScale(SCALE).setTint(rink ? 0x90caf9 : 0x64b5f6).setAlpha(0.25).setDepth(D.floor));
      this.tweens.add({ targets: waves, tilePositionX: 200, duration: 8000, repeat: -1, yoyo: true });
    }

    const g = keep(this.add.graphics().setDepth(D.pits));
    const lava = this.biome === "lava" && floor.kind === "full";
    for (const p of pits) {
      if (lava) {
        // Hố dung nham: cam rực, viền đá cháy, ánh sáng phập phồng
        const glow = keep(this.add.circle(p.x, p.y, p.r + 26, 0xff6d00, 0.25).setDepth(D.pits));
        this.tweens.add({ targets: glow, alpha: 0.08, scale: 1.08, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        for (let i = 0; i < 6; i++) g.fillStyle([0x5d1a00, 0xbf360c, 0xe65100, 0xff6d00, 0xff9100, 0xffc400][i], 1).fillCircle(p.x, p.y, p.r + 4 - i * (p.r / 6.5));
        g.lineStyle(4, 0x3e2723, 1).strokeCircle(p.x, p.y, p.r + 4);
        continue;
      }
      for (let i = 0; i < 7; i++) g.fillStyle(0x000000, 0.2 + i * 0.12).fillCircle(p.x, p.y, p.r + 12 - i * (p.r / 6));
      g.lineStyle(3, this.map.id === "rink" ? 0xe1f5fe : 0x8d6e63, 0.9).strokeCircle(p.x, p.y, p.r + 2);
    }

    // Tuyết rơi
    if (this.biome === "snow") {
      for (let i = 0; i < 70; i++) {
        this.flakes.push(
          keep(this.add.circle(Phaser.Math.Between(-100, width + 100), Phaser.Math.Between(-100, height + 100), Phaser.Math.FloatBetween(1.5, 3.5), 0xffffff, Phaser.Math.FloatBetween(0.5, 0.9)).setDepth(D.over - 1)),
        );
      }
    }

    pillars.forEach((p, i) => {
      const key = look.props[i % 3];
      const img = keep(this.add.image(p.x, p.y, key).setTint(look.propTint));
      const s = (p.r * 2.7) / img.width;
      keep(this.add.ellipse(p.x + 4, p.y + p.r * 0.45, p.r * 2.4, p.r * 1.1, 0x000000, 0.3).setDepth(D.entity + p.y - 1));
      img.setScale(s).setOrigin(0.5, 0.62).setDepth(D.entity + p.y);
    });
  }

  /** Phần sàn thay đổi theo thời gian: gạch nứt/sập, đảo co lại, chiếu. */
  private drawDynamicFloor(s: Snapshot, time: number) {
    const f = this.map.floor;
    const g = this.floorG;
    const cup = s.cup;
    if (f.kind === "tiles") {
      const tiles = cup?.tiles ?? "4".repeat(f.cols * f.rows);
      const shaking = tiles.includes("1");
      if (tiles !== this.lastTiles || shaking) {
        this.lastTiles = tiles;
        g.clear();
        const colors = [0, 0xd84315, 0xe57373, 0xffcc80, 0xfff3e0];
        for (let i = 0; i < tiles.length; i++) {
          const st = Number(tiles[i]);
          if (st === 0) continue;
          const x = f.x0 + (i % f.cols) * f.size;
          const y = f.y0 + Math.floor(i / f.cols) * f.size;
          const jig = st === 1 ? Math.sin(time / 25 + i) * 3 : 0;
          const checker = (i % f.cols) + Math.floor(i / f.cols);
          g.fillStyle(0x5d4037, 1).fillRect(x + 2 + jig, y + 8, f.size - 4, f.size - 4); // cạnh gạch (độ dày)
          g.fillStyle(st === 4 && checker % 2 ? 0xffe0b2 : colors[st], 1).fillRect(x + 2 + jig, y + 2, f.size - 4, f.size - 6);
          // hoa văn gạch bông
          if (st >= 3) {
            g.fillStyle(0x4db6ac, 0.8).fillCircle(x + f.size / 2 + jig, y + f.size / 2 - 2, 10);
            g.fillStyle(0xf06292, 0.8).fillCircle(x + f.size / 2 + jig, y + f.size / 2 - 2, 4);
          }
          if (st === 2) g.lineStyle(2, 0x4e342e, 0.8).lineBetween(x + 10, y + 14, x + f.size - 18, y + f.size - 16);
        }
      }
    } else if (f.kind === "island") {
      const r = cup?.islandR || f.r;
      g.clear();
      g.fillStyle(0x90caf9, 0.5).fillCircle(f.x, f.y, r + 14 + Math.sin(time / 300) * 4); // sóng vỗ
      if (this.map.id === "rink") {
        // Sân băng: mép tuyết, mặt băng xanh nhạt có vệt trượt
        g.fillStyle(0xf5fbff).fillCircle(f.x, f.y, r);
        g.fillStyle(0xbfe3f7).fillCircle(f.x, f.y, Math.max(0, r - 18));
        g.lineStyle(2, 0xffffff, 0.7);
        for (let i = 0; i < 6; i++) {
          const a0 = i * 1.1;
          g.beginPath();
          g.arc(f.x, f.y, r * (0.3 + i * 0.1), a0, a0 + 0.9);
          g.strokePath();
        }
        g.lineStyle(3, 0xffffff, 0.8).strokeCircle(f.x, f.y, r + 6);
      } else {
        g.fillStyle(0xffe082).fillCircle(f.x, f.y, r);
        g.fillStyle(0x81c784).fillCircle(f.x, f.y, Math.max(0, r - 28));
        g.lineStyle(3, 0xffffff, 0.6).strokeCircle(f.x, f.y, r + 6);
      }
    } else if (this.lastTiles !== "full") {
      g.clear();
      this.lastTiles = "full";
    }

    // Chiếu (vòng Chiếm Cái Chiếu): thảm vàng nhấp nháy
    if (cup?.zone && cup.kind === "zone") {
      const [x, y, r] = cup.zone;
      const pulse = 0.25 + Math.sin(time / 200) * 0.1;
      this.under.fillStyle(0xffd54f, pulse).fillCircle(x, y, r);
      this.under.lineStyle(5, 0xffb300, 0.9).strokeCircle(x, y, r);
      for (let i = 0; i < 8; i++) {
        const a = time / 900 + (i / 8) * Math.PI * 2;
        this.under.fillStyle(0xffffff, 0.8).fillCircle(x + Math.cos(a) * r, y + Math.sin(a) * r, 4);
      }
    }
  }

  // ───────────── Mạng ─────────────

  private onSnapshot(s: Snapshot) {
    const now = this.time.now;
    // Ước lượng vận tốc đạn để vẽ mượt giữa hai snapshot
    const seen = new Set<number>();
    for (const [id, x, y, code] of s.bullets) {
      seen.add(id);
      let b = this.bullets.get(id);
      if (!b) {
        const kind = PROJECTILE_CODES[code] ?? "pistol";
        b = { obj: this.createProjectile(kind, x, y), kind, x, y, vx: 0, vy: 0, at: now };
        this.bullets.set(id, b);
      } else {
        const dt = (now - b.at) / 1000;
        if (dt > 0) {
          b.vx = (x - b.x) / dt;
          b.vy = (y - b.y) / dt;
        }
        b.x = x;
        b.y = y;
        b.at = now;
      }
    }
    for (const [id, b] of this.bullets) {
      if (!seen.has(id)) {
        b.obj?.destroy();
        this.bullets.delete(id);
      }
    }

    if (s.map !== this.map.id || s.biome !== this.biome) {
      this.map = mapById(s.map);
      this.biome = s.biome;
      this.drawMap();
    }
    this.syncCrates(s);
    this.snap = s;
    for (const ev of s.events) this.onEvent(ev, s);
    this.hud.update(s);
  }

  private createProjectile(kind: string, x: number, y: number) {
    switch (kind) {
      case "pistol":
        return this.add.image(x, y, "bullet").setScale(SCALE).setDepth(D.bullets);
      case "chicken":
        return this.add.text(x, y, "🐔", { ...TEXT_STYLE, fontSize: "28px" }).setOrigin(0.5).setDepth(D.bullets);
      case "slipper":
        return this.add.text(x, y, "🩴", { ...TEXT_STYLE, fontSize: "26px" }).setOrigin(0.5).setDepth(D.bullets);
      case "cracker":
        return this.add.text(x, y, "🧨", { ...TEXT_STYLE, fontSize: "24px" }).setOrigin(0.5).setDepth(D.bullets);
      default:
        return null; // đạn quái, nam châm, hoán đổi: vẽ bằng graphics
    }
  }

  private syncCrates(s: Snapshot) {
    const seen = new Set<number>();
    for (const [id, x, y] of s.crates) {
      seen.add(id);
      if (!this.crates.has(id)) {
        const t = this.add
          .text(x, y, "🎁", { ...TEXT_STYLE, fontSize: "34px" })
          .setOrigin(0.5)
          .setDepth(D.entity + y);
        this.tweens.add({ targets: t, y: y - 8, duration: 600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        this.crates.set(id, t);
      }
    }
    for (const [id, t] of this.crates) {
      if (!seen.has(id)) {
        t.destroy();
        this.crates.delete(id);
      }
    }
  }

  private sendInput(time: number) {
    const k = this.keys;
    const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLSelectElement;
    const mx = typing ? 0 : (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    const my = typing ? 0 : (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    const pointer = this.input.activePointer;
    const world = pointer.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
    const meView = this.players.get(this.me);
    const from = meView ? (meView.downed ? { x: meView.gx, y: meView.gy } : meView) : this.camTarget;
    const aim = Math.round(Math.atan2(world.y - from.y, world.x - from.x) * 100) / 100;
    const fire = pointer.leftButtonDown();
    const msg = { mx, my, aim, fire };
    const key = JSON.stringify(msg);
    // Gửi khi có thay đổi, hoặc định kỳ 10 lần/giây cho chắc
    if (key !== this.lastSent || time - this.lastSentAt > 100) {
      this.room.send("input", msg);
      this.lastSent = key;
      this.lastSentAt = time;
    }
  }

  // ───────────── Sự kiện → hiệu ứng ─────────────

  private nameOf(id: string | null, s: Snapshot) {
    return s.players.find((p) => p.id === id)?.name ?? "???";
  }

  private onEvent(ev: GameEvent, s: Snapshot) {
    switch (ev.type) {
      case "shot": {
        if (ev.weapon === "pistol") this.play("shot", ev.by === this.me ? 0.22 : 0.1);
        if (ev.weapon === "chicken") sfx.cluck();
        if (ev.fart) {
          sfx.fart();
          this.puff(ev.x, ev.y);
        }
        const p = this.players.get(ev.by);
        const snapP = s.players.find((x) => x.id === ev.by);
        if (p && snapP && ev.weapon === "pistol") {
          const dx = Math.cos(snapP.aim);
          const dy = Math.sin(snapP.aim);
          const flash = this.add
            .image(p.x + dx * 46, p.y + 6 + dy * 46, "muzzle")
            .setScale(SCALE)
            .setRotation(snapP.aim + Math.PI) // ảnh gốc hướng sang trái
            .setDepth(D.fx);
          this.time.delayedCall(60, () => flash.destroy());
          // Vỏ đạn văng ra bên hông
          const side = dx >= 0 ? -1 : 1;
          const shell = this.add.rectangle(p.x + dx * 14, p.y + 4, 5, 3, 0xffd54f).setDepth(D.fx);
          this.tweens.add({ targets: shell, x: shell.x + side * Phaser.Math.Between(14, 26), angle: Phaser.Math.Between(200, 500), duration: 260, ease: "Quad.easeOut" });
          this.tweens.add({ targets: shell, y: shell.y + 18, duration: 260, ease: "Bounce.easeOut" });
          this.tweens.add({ targets: shell, alpha: 0, delay: 500, duration: 300, onComplete: () => shell.destroy() });
        }
        if (ev.by === this.me && snapP) {
          // Camera giật lùi ngược hướng bắn + rung rất nhẹ
          const force = ev.weapon === "speaker" ? 14 : ev.weapon === "pistol" ? 6 : 9;
          this.kick.x -= Math.cos(snapP.aim) * force;
          this.kick.y -= Math.sin(snapP.aim) * force;
          this.cameras.main.shake(50, 0.0015);
        }
        break;
      }
      case "enemyShot":
        this.play("enemyShot", 0.12);
        break;
      case "hit":
        this.fxOnce("explosion", "boom", ev.x, ev.y, 0.8);
        this.play("impact", 0.08);
        break;
      case "friendlyHit": {
        sfx.boing();
        const shooter = s.players.find((p) => p.id === ev.by);
        this.popup(ev.x, ev.y - 30, Phaser.Math.RND.pick(["BÁO!", "Ối!", "Xin lỗi 🙏", "Cố ý đấy 😈", "BOING!"]), shooter?.color ?? 0xffffff);
        if (ev.target === this.me) this.cameras.main.shake(150, 0.006);
        break;
      }
      case "playerHurt": {
        const v = this.players.get(ev.id);
        if (v) v.flashUntil = this.time.now + 110;
        if (ev.id === this.me) {
          sfx.hurt();
          this.cameras.main.shake(120, 0.008);
        }
        break;
      }
      case "enemyDied": {
        const char = enemyChar(ev.enemyType);
        if (ev.fell) {
          // Rơi hố: xoay tròn và nhỏ dần
          const spr = this.add.sprite(ev.x, ev.y, animKey(char, firstAnim(char))).setScale(SCALE).setDepth(D.pits + 0.5);
          this.punch(0.05, 1.03);
          this.tweens.add({ targets: spr, scale: 0, angle: 540, duration: 700, ease: "Cubic.easeIn", onComplete: () => spr.destroy() });
          this.popup(ev.x, ev.y - 20, "Rơi hố! 🕳️", 0xffffff);
          sfx.fall();
        } else {
          this.fxOnce(char, "death", ev.x, ev.y, 1, 500);
          this.splat(ev.x, ev.y, SPLAT[ev.enemyType] ?? 0x444444, ev.enemyType === "boss" ? 60 : ev.enemyType === "slimelet" ? 12 : 20);
        }
        if (ev.enemyType === "boss") {
          this.play("explosion", 0.6);
          this.cameras.main.shake(500, 0.02);
          this.cameras.main.flash(200, 255, 255, 255);
          this.punch(0.18, 1.1);
        } else {
          this.play("enemyDeath", 0.35);
        }
        if (s.phase === "playing") sfx.coin();
        break;
      }
      case "playerDowned": {
        const victim = this.nameOf(ev.id, s);
        if (s.mode === "cup") {
          const v = this.players.get(ev.id);
          if (ev.cause === "pit" && v) {
            // Rơi xuống vực: xoay tròn và nhỏ dần
            const spr = this.add.sprite(ev.x, ev.y, animKey("player", "idle", v.variant)).setScale(SCALE).setDepth(D.pits + 0.5);
            this.tweens.add({ targets: spr, scale: 0, angle: 720, duration: 900, ease: "Cubic.easeIn", onComplete: () => spr.destroy() });
          }
          sfx.fall();
          const how = ev.cause === "pit" ? (ev.by ? `bị ${this.nameOf(ev.by, s)} hất xuống vực` : "tự rơi xuống vực") : "bị quái hạ gục";
          this.hud.feed(`💫 ${victim} ${how}`);
          break;
        }
        if (ev.cause === "pit") {
          sfx.fall();
          if (ev.by && ev.by !== ev.id) this.punch(0.1, 1.06); // pha "báo" đáng xem lại
          this.hud.feed(ev.by ? `😈 ${this.nameOf(ev.by, s)} đẩy ${victim} xuống hố` : `🤡 ${victim} tự đi xuống hố`);
        } else {
          sfx.hurt();
          this.hud.feed(`🕊️ ${victim} đã hy sinh`);
        }
        break;
      }
      case "revived":
        sfx.revive();
        if (ev.by) this.hud.feed(`🙏 ${this.nameOf(ev.by, s)} hồi sinh ${this.nameOf(ev.id, s)}`);
        break;
      case "wave": {
        sfx.wave();
        const biome = biomeForWave(ev.wave);
        const changed = ev.wave > 1 && biome !== biomeForWave(ev.wave - 1);
        const b = BIOMES[biome];
        this.hud.banner(`${changed ? `${b.emoji} ${b.name.toUpperCase()} · ` : ""}ĐỢT ${ev.wave}${ev.boss ? " · BOSS!" : ""}`);
        if (changed && b.note) this.hud.feed(`${b.emoji} ${b.name}: ${b.note}`);
        break;
      }
      case "waveCleared":
        sfx.coin();
        this.hud.banner(`QUA ĐỢT ${ev.wave}! +${ev.bonus} 💰`);
        this.hud.feed("🛒 Cửa hàng mở! Mua nâng cấp… hoặc mua lời nguyền cho bạn 😈");
        break;
      case "bossWindup":
        this.bossFlash = 0.6;
        break;
      case "phase":
        if (ev.phase === "playing") this.hud.banner("CHIẾN!");
        if (ev.phase === "gameover") this.play("gameOver", 0.6);
        break;
      case "crate":
        this.popup(ev.x, ev.y - 30, "Hộp vũ khí!", 0xffd54f);
        break;
      case "pickup": {
        sfx.pickup();
        const p = this.players.get(ev.id);
        const def = WEAPONS[ev.weapon as keyof typeof WEAPONS];
        if (p && def) this.popup(p.x, p.y - 50, `${def.emoji} ${def.name}!`, 0xffd54f);
        if (ev.id !== this.me && def) this.hud.feed(`${def.emoji} ${this.nameOf(ev.id, s)} nhặt được ${def.name}`);
        break;
      }
      case "ammoOut":
        if (ev.id === this.me) this.hud.feed("🔫 Hết đạn xịn, quay về súng lục");
        break;
      case "explode": {
        const r = ev.r ?? WEAPONS.chicken.explodeRadius;
        const big = r >= 60;
        this.fxOnce("explosion", "boom", ev.x, ev.y, (3 * r) / WEAPONS.chicken.explodeRadius);
        if (ev.kind === "cracker") {
          if (big) {
            this.play("explosion", 0.35);
            this.popup(ev.x, ev.y - 30, "ĐÙNG!", 0xff5252, 26);
            this.cameras.main.shake(160, 0.007);
          } else {
            this.popup(ev.x, ev.y - 20, "tạch", 0xffd54f, 14);
            // Giấy pháo đỏ bay tung tóe
            for (let i = 0; i < 5; i++) {
              const c = this.add.rectangle(ev.x, ev.y, 5, 3, 0xd32f2f).setDepth(D.fx);
              this.tweens.add({ targets: c, x: c.x + Phaser.Math.Between(-40, 40), y: c.y + Phaser.Math.Between(-40, 20), angle: Phaser.Math.Between(90, 540), alpha: 0, duration: 700, onComplete: () => c.destroy() });
            }
          }
        } else {
          this.play("explosion", 0.35);
          this.popup(ev.x, ev.y - 30, Phaser.Math.RND.pick(["CỤC TÁC!", "Ò Ó O!", "BÙM 🐔"]), 0xffffff);
          this.cameras.main.shake(120, 0.005);
        }
        break;
      }
      case "speaker": {
        sfx.alo();
        const ring = this.add.circle(ev.x, ev.y, 20).setStrokeStyle(6, 0xffeb3b, 0.9).setDepth(D.fx);
        this.tweens.add({ targets: ring, radius: WEAPONS.speaker.radius, alpha: 0, duration: 450, ease: "Cubic.easeOut", onComplete: () => ring.destroy() });
        this.popup(ev.x, ev.y - 50, Phaser.Math.RND.pick(["A LÔ A LÔ!", "THÔNG BÁO!!!", "LOA LOA LOA!"]), 0xffeb3b);
        break;
      }
      case "swap":
        sfx.swap();
        for (const [x, y] of [
          [ev.x1, ev.y1],
          [ev.x2, ev.y2],
        ]) {
          const c = this.add.circle(x, y, 30, 0xb388ff, 0.6).setDepth(D.fx);
          this.tweens.add({ targets: c, scale: 0, alpha: 0, duration: 400, onComplete: () => c.destroy() });
        }
        this.popup(ev.x2, ev.y2 - 40, "ĐỔI CHỖ!", 0xb388ff);
        break;
      case "slipperCatch":
        sfx.bop();
        this.popup(ev.x, ev.y - 30, "BỐP!", 0xffffff);
        break;
      case "possess": {
        sfx.ghost();
        this.hud.feed(`👻 Hồn ma ${this.nameOf(ev.id, s)} đã nhập vào một con quái!`);
        break;
      }
      case "unpossess":
        break;
      case "bought": {
        const def = SHOP[ev.item];
        this.hud.feed(`🛒 ${this.nameOf(ev.by, s)} mua ${def.emoji} ${def.name}`);
        break;
      }
      case "cursed": {
        sfx.curse();
        const def = SHOP[ev.curse];
        const who = ev.target === this.me ? "BẠN" : this.nameOf(ev.target, s);
        this.hud.feed(`🎭 Ai đó vừa nguyền ${who}: ${def.emoji} ${def.name} 👀`);
        const p = this.players.get(ev.target);
        if (p) this.popup(p.x, p.y - 50, def.emoji, 0xffffff, 36);
        break;
      }
      case "round": {
        // Thẻ giới thiệu vòng (HUD) đã hiện tên + luật, chỉ cần âm thanh
        sfx.wave();
        this.hud.feed(`${ROUND_INFO[ev.kind].emoji} Vòng ${ev.roundNo}: ${ROUND_INFO[ev.kind].name}`);
        break;
      }
      case "roundStart":
        sfx.wave();
        this.hud.banner("BẮT ĐẦU!");
        break;
      case "roundEnd":
        this.play("gameOver", 0.3);
        for (const id of ev.eliminated) this.hud.feed(`❌ ${this.nameOf(id, s)} bị loại!`);
        break;
      case "zoneMove":
        this.hud.feed("👑 Chiếu dời chỗ rồi! Chạy mau!");
        this.popup(ev.x, ev.y - 40, "CHIẾU Ở ĐÂY!", 0xffd54f, 26);
        break;
      case "finalPoint":
        sfx.coin();
        this.hud.banner(ev.winner ? `${this.nameOf(ev.winner, s)} thắng ván ${ev.game}!` : `Ván ${ev.game}: HÒA — đá lại!`);
        break;
      case "champion":
        this.play("explosion", 0.4);
        this.hud.banner(`👑 ${this.nameOf(ev.id, s)} VÔ ĐỊCH!`);
        for (let i = 0; i < 30; i++) {
          const c = this.add.rectangle(this.camTarget.x + Phaser.Math.Between(-400, 400), this.camTarget.y - 400, 10, 6, Phaser.Math.RND.pick([0xff5252, 0xffd54f, 0x69f0ae, 0x40c4ff, 0xe040fb])).setDepth(D.popup);
          this.tweens.add({ targets: c, y: c.y + Phaser.Math.Between(600, 900), angle: Phaser.Math.Between(180, 900), duration: Phaser.Math.Between(1500, 2600), onComplete: () => c.destroy() });
        }
        break;
      case "boo": {
        sfx.ghost();
        const ring = this.add.circle(ev.x, ev.y, 10).setStrokeStyle(5, 0xcfefff, 0.9).setDepth(D.fx);
        this.tweens.add({ targets: ring, radius: 86, alpha: 0, duration: 400, onComplete: () => ring.destroy() });
        this.popup(ev.x, ev.y - 40, "HÙ!", 0xcfefff, 28);
        break;
      }
      case "out":
        break;
      case "emote": {
        const p = this.players.get(ev.id);
        if (p) {
          this.popup(p.downed ? p.gx : p.x, (p.downed ? p.gy : p.y) - 60, EMOTES[ev.emote] ?? "", 0xffffff, 40);
          p.emote = ev.emote;
          p.emoteUntil = this.time.now + EMOTE_TIME;
        }
        break;
      }
      case "roll": {
        const p = this.players.get(ev.id);
        if (p) this.dust(p.x, p.y);
        if (ev.id === this.me) sfx.whoosh();
        break;
      }
      case "frogWindup": {
        const e = this.enemies.get(ev.id);
        if (e) this.popup(e.x, e.y - 34, "!", 0xff5252, 26);
        sfx.ribbit();
        break;
      }
      case "shell": {
        const e = this.enemies.get(ev.id);
        if (e) this.popup(e.x, e.y - 30, "CỐP!", 0xf8bbd0, 16);
        sfx.clack();
        break;
      }
      case "split":
        sfx.splat();
        this.puff(ev.x, ev.y);
        this.popup(ev.x, ev.y - 30, "Tách đôi!", 0x9ccc65, 16);
        break;
    }
  }

  /** Chạy một animation một lần tại chỗ rồi tự hủy. */
  private fxOnce(char: CharKey, anim: string, x: number, y: number, scale = 1, linger = 0) {
    const key = animKey(char, anim);
    const o = animDef(char, anim).origin;
    const spr = this.add.sprite(x, y, key).setOrigin(o.x, o.y).setScale(SCALE * scale).setDepth(D.fx);
    spr.play(key);
    spr.once("animationcomplete", () => {
      if (linger <= 0) spr.destroy();
      else this.tweens.add({ targets: spr, alpha: 0, delay: linger, duration: 400, onComplete: () => spr.destroy() });
    });
  }

  private puff(x: number, y: number) {
    for (let i = 0; i < 6; i++) {
      const c = this.add.circle(x + Phaser.Math.Between(-10, 10), y + 10, Phaser.Math.Between(8, 14), 0x9ccc65, 0.55).setDepth(D.fx);
      this.tweens.add({
        targets: c,
        x: c.x + Phaser.Math.Between(-40, 40),
        y: c.y + Phaser.Math.Between(-20, 30),
        scale: 2.2,
        alpha: 0,
        duration: 700,
        onComplete: () => c.destroy(),
      });
    }
  }

  private popup(x: number, y: number, text: string, color: number, size = 20) {
    const t = this.add
      .text(x, y, text, {
        ...TEXT_STYLE,
        fontSize: `${size}px`,
        fontStyle: "bold",
        color: hexColor(color),
        stroke: "#000",
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(D.popup);
    this.tweens.add({ targets: t, y: y - 50, alpha: 0, duration: 1200, ease: "Cubic.easeOut", onComplete: () => t.destroy() });
  }

  // ───────────── Vòng vẽ ─────────────

  update(time: number, deltaMs: number) {
    if (!this.snap) return;
    this.sendInput(time);

    const s = this.snap;
    const dt = deltaMs / 1000;
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      return; // khựng hình: giữ nguyên khung hiện tại
    }
    for (const f of this.flakes) {
      f.y += (30 + f.radius * 12) * dt;
      f.x += Math.sin(time / 900 + f.radius * 3) * 12 * dt;
      if (f.y > this.map.height + 100) f.y = -100;
    }
    this.kick.x *= Math.exp(-14 * dt);
    this.kick.y *= Math.exp(-14 * dt);
    const k = 1 - Math.exp(-SMOOTHING * dt);
    const blink = Math.floor(time / 120) % 2 === 0;
    this.bossFlash = Math.max(0, this.bossFlash - dt);
    this.under.clear();
    this.over.clear();

    this.drawDynamicFloor(s, time);
    this.syncWarnings(s);
    this.syncEnemies(s, k, dt, blink, time);
    this.syncPlayers(s, k, dt, blink, time);
    this.drawBullets(time);
    for (const t of this.crates.values()) this.under.fillStyle(0xffd54f, 0.25).fillCircle(t.x, t.y + 6, 24);

    const me = this.players.get(this.me);
    if (me) {
      this.camTarget.x = (me.downed ? me.gx : me.x) + this.kick.x;
      this.camTarget.y = (me.downed ? me.gy : me.y) + this.kick.y;
    }
  }

  private follow(v: { x: number; y: number; vx: number }, x: number, y: number, k: number, dt: number) {
    if (Math.hypot(v.x - x, v.y - y) > 200) {
      v.x = x; // dịch chuyển xa (vd. hồi sinh ở mép hố, súng hoán đổi) → nhảy thẳng tới
      v.y = y;
      return;
    }
    const nx = v.x + (x - v.x) * k;
    const ny = v.y + (y - v.y) * k;
    if (dt > 0) v.vx = v.vx * 0.8 + ((nx - v.x) / dt) * 0.2;
    v.x = nx;
    v.y = ny;
  }

  private setAnim(v: View, char: CharKey, anim: string, variant = 0) {
    const id = `${char}:${anim}:${variant}`;
    if (v.anim === id) return;
    v.anim = id;
    const key = animKey(char, anim, variant);
    const o = animDef(char, anim).origin;
    v.sprite.setOrigin(o.x, o.y).play(key);
  }

  private syncWarnings(s: Snapshot) {
    const seen = new Set<string>();
    for (const [x, y] of s.warnings) {
      const id = `${x},${y}`;
      seen.add(id);
      if (!this.warnings.has(id)) {
        const spr = this.add.sprite(x, y, "xsign_x").setScale(SCALE).setDepth(D.warn).play("xsign_x");
        this.warnings.set(id, spr);
      }
      this.warnings.get(id)!.setAlpha(0.6 + Math.sin(this.time.now / 70) * 0.4);
    }
    for (const [id, spr] of this.warnings) {
      if (!seen.has(id)) {
        spr.destroy();
        this.warnings.delete(id);
      }
    }
  }

  // ───────────── Người chơi ─────────────

  private syncPlayers(s: Snapshot, k: number, dt: number, blink: boolean, time: number) {
    const seen = new Set<string>();
    for (const p of s.players) {
      seen.add(p.id);
      const v = this.players.get(p.id) ?? this.createPlayerView(p);
      this.follow(v, p.x, p.y, k, dt);
      if (p.ghost) {
        const g = { x: v.gx, y: v.gy, vx: 0 };
        this.follow(g, p.ghost[0], p.ghost[1], k, dt);
        v.gx = g.x;
        v.gy = g.y;
      } else {
        v.gx = v.x;
        v.gy = v.y;
      }
      this.drawPlayer(v, p, blink, time);
    }
    for (const [id, v] of this.players) {
      if (!seen.has(id)) {
        for (const o of [v.sprite, v.gun, v.weaponIcon, v.label, v.ghost, v.ghostLabel]) o.destroy();
        this.players.delete(id);
      }
    }
  }

  private createPlayerView(p: PlayerSnap): PlayerView {
    const variant = Math.max(0, PLAYER_COLORS.indexOf(p.color));
    const labelStyle = { ...TEXT_STYLE, fontSize: "13px", fontStyle: "bold", color: hexColor(p.color), stroke: "#000", strokeThickness: 3 };
    const v: PlayerView = {
      x: p.x,
      y: p.y,
      vx: 0,
      gx: p.x,
      gy: p.y,
      anim: "",
      variant,
      downed: false,
      emote: 0,
      emoteUntil: 0,
      flashUntil: 0,
      rolling: false,
      rollStart: 0,
      rollDir: 1,
      sprite: this.add.sprite(p.x, p.y, animKey("player", "idle", variant)).setScale(SCALE),
      gun: this.add.image(p.x, p.y, "weapon").setScale(SCALE).setOrigin(0.3, 0.5),
      weaponIcon: this.add.text(p.x, p.y, "", { ...TEXT_STYLE, fontSize: "24px" }).setOrigin(0.5),
      label: this.add.text(p.x, p.y, p.name, labelStyle).setOrigin(0.5, 1).setDepth(D.labels),
      ghost: this.add
        .sprite(p.x, p.y, animKey("player", "idle", variant))
        .setScale(SCALE)
        .setAlpha(0.45)
        .setTint(0xcfefff)
        .setDepth(D.fx - 1)
        .setVisible(false),
      ghostLabel: this.add.text(p.x, p.y, `👻 ${p.name}`, labelStyle).setOrigin(0.5, 1).setDepth(D.labels).setVisible(false),
    };
    v.ghost.play(animKey("player", "idle", variant));
    this.players.set(p.id, v);
    return v;
  }

  private drawPlayer(v: PlayerView, p: PlayerSnap, blink: boolean, time: number) {
    const g = this.under;
    const r = PLAYER.radius;
    const depth = D.entity + v.y;
    const big = p.curses.includes("bigHead");
    const disguised = p.curses.includes("disguise") && p.id !== this.me; // người khác thấy mình là quái
    v.sprite.setPosition(v.x, v.y).setDepth(depth).setScale(SCALE * (big ? BIG_HEAD_SCALE : 1));
    v.label.setPosition(v.x, v.y - (big ? 52 : 38));

    // Hồn ma (khi đang nằm)
    const possessing = p.ghost && p.ghost[2] !== 0;
    v.ghost.setVisible(!!p.ghost && !possessing);
    v.ghostLabel.setVisible(!!p.ghost && !possessing);
    if (p.ghost && !possessing) {
      const bob = Math.sin(time / 250) * 6;
      v.ghost.setPosition(v.gx, v.gy + bob).setFlipX(Math.cos(p.aim) < 0);
      v.ghostLabel.setPosition(v.gx, v.gy - 40 + bob);
      if (p.id === this.me && p.possessReady) this.under.lineStyle(2, 0xcfefff, 0.5).strokeCircle(v.gx, v.gy, 50);
    }

    if (p.downed || disguised) {
      v.sprite.setAngle(0);
      v.rolling = false;
    }
    v.sprite.setTintMode(Phaser.TintModes.MULTIPLY).clearTint();
    if (p.downed) {
      if (!v.downed) {
        v.downed = true;
        this.setAnim(v, "player", "death", v.variant);
        v.sprite.setScale(SCALE);
      }
      v.gun.setVisible(false);
      v.weaponIcon.setVisible(false);
      if (this.snap?.mode === "cup") {
        // Báo Thủ Cup: người bị loại/ra khỏi vòng không để lại xác, chỉ còn hồn ma
        v.sprite.setVisible(false);
        v.label.setVisible(false);
        return;
      }
      v.sprite.setVisible(true);
      v.sprite.setAlpha(0.85).setFlipX(false);
      v.label.setAlpha(0.6).setVisible(true);
      g.lineStyle(2, p.color, 0.45).strokeCircle(v.x, v.y, PLAYER.reviveRadius);
      if (p.revive > 0) {
        g.lineStyle(5, 0x69f0ae, 1);
        g.beginPath();
        g.arc(v.x, v.y, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.revive);
        g.strokePath();
      }
      return;
    }

    if (v.downed) {
      v.downed = false;
      v.anim = ""; // ép đổi animation
    }
    v.sprite.setVisible(true);
    const visible = !(p.invuln && !blink);
    const alpha = visible ? 1 : 0.25;
    v.sprite.setAlpha(alpha);

    const aimLeft = Math.cos(p.aim) < 0;
    const moving = Math.abs(v.vx) > 25 || this.isMovingVert(p);

    if (disguised) {
      // Lời nguyền giả làm quái: trông y hệt yêu tinh, không tên, không súng
      this.setAnim(v, "grunt", moving ? "walk" : "idle");
      v.sprite.setFlipX(moving ? v.vx < 0 : aimLeft);
      v.label.setVisible(false);
      v.gun.setVisible(false);
      v.weaponIcon.setVisible(false);
      g.fillStyle(0x000000, 0.28).fillEllipse(v.x, v.y + 20, 32, 10);
      return;
    }
    v.label.setVisible(true).setAlpha(1);

    if (v.flashUntil > time) v.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);

    // Lăn né: cuộn tròn và xoay 2 vòng theo hướng chạy
    if (p.roll) {
      if (!v.rolling) {
        v.rolling = true;
        v.rollStart = time;
        v.rollDir = v.vx < 0 ? -1 : 1;
      }
      this.setAnim(v, "player", "roll", v.variant);
      v.sprite.setFlipX(v.rollDir < 0).setAngle(v.rollDir * Math.min(720, (time - v.rollStart) * 2.25));
      v.gun.setVisible(false);
      v.weaponIcon.setVisible(false);
      g.fillStyle(0x000000, 0.28).fillEllipse(v.x, v.y + 27, 30, 9);
      return;
    }
    v.rolling = false;
    v.sprite.setAngle(0);

    // Animation: biểu cảm (đứng yên) / đi sang phải / trái / đứng yên; mặt quay theo hướng ngắm
    const emoting = !moving && v.emoteUntil > time;
    if (emoting) this.setAnim(v, "player", `emote${v.emote}`, v.variant);
    else if (moving) this.setAnim(v, "player", v.vx < 0 ? "walkLeft" : "walk", v.variant);
    else this.setAnim(v, "player", "idle", v.variant);
    v.sprite.setFlipX(!moving && aimLeft);
    // Đứng yên chỉ có 1 khung → "thở" nhẹ cho đỡ cứng
    if (!moving && !emoting) v.sprite.scaleY *= 1 + Math.sin(time / 260) * 0.025;

    // Súng: xoay theo hướng ngắm, lật dọc khi ngắm sang trái (như FlipWeapon của Gunner 1)
    const gunBehind = Math.sin(p.aim) < -0.3;
    const special = p.weapon !== "pistol";
    v.gun
      .setVisible(!special && !emoting)
      .setPosition(v.x, v.y + 8)
      .setRotation(p.aim)
      .setFlipY(aimLeft)
      .setAlpha(alpha)
      .setDepth(depth + (gunBehind ? -0.5 : 0.5));
    v.weaponIcon
      .setVisible(special)
      .setText(special ? WEAPONS[p.weapon as keyof typeof WEAPONS].emoji : "")
      .setPosition(v.x + Math.cos(p.aim) * 26, v.y + 8 + Math.sin(p.aim) * 26)
      .setAlpha(alpha)
      .setDepth(depth + 0.5);

    // Bóng + vòng màu dưới chân (vòng trắng = bạn)
    const ringW = big ? 52 : 38;
    g.fillStyle(0x000000, 0.28).fillEllipse(v.x, v.y + 27, ringW - 4, 11);
    g.lineStyle(p.id === this.me ? 3 : 2, p.id === this.me ? 0xffffff : p.color, 0.9).strokeEllipse(v.x, v.y + 27, ringW, 13);
    if (p.curses.includes("reverse")) this.over.lineStyle(2, 0xce93d8, 0.9).strokeCircle(v.x, v.y - 44, 7);

    // Máu dạng chấm
    for (let i = 0; i < p.hpMax; i++) {
      this.over.fillStyle(i < p.hp ? 0xef5350 : 0x333333).fillCircle(v.x - (p.hpMax - 1) * 4 + i * 8, v.y + r + 18, 3);
    }
  }

  /** Đi lên/xuống thuần thì vx ≈ 0 → dùng input của chính mình để biết đang đi. */
  private isMovingVert(p: PlayerSnap) {
    if (p.id !== this.me) return false;
    const k = this.keys;
    return k.W.isDown || k.S.isDown || k.UP.isDown || k.DOWN.isDown;
  }

  // ───────────── Quái ─────────────

  private syncEnemies(s: Snapshot, k: number, dt: number, blink: boolean, time: number) {
    const seen = new Set<number>();
    for (const e of s.enemies) {
      seen.add(e.id);
      let v = this.enemies.get(e.id);
      const char = enemyChar(e.type);
      if (!v) {
        v = { x: e.x, y: e.y, vx: 0, anim: "", sprite: this.add.sprite(e.x, e.y, animKey(char, firstAnim(char))).setScale(SCALE), ghostLabel: null, hp: e.hp, flashUntil: 0 };
        this.enemies.set(e.id, v);
      }
      this.follow(v, e.x, e.y, k, dt);
      this.drawEnemy(v, e, char, blink, time, s);
    }
    for (const [id, v] of this.enemies) {
      if (!seen.has(id)) {
        v.sprite.destroy();
        v.ghostLabel?.destroy();
        this.enemies.delete(id);
      }
    }
  }

  private drawEnemy(v: EnemyView, e: EnemySnap, char: CharKey, blink: boolean, time: number, s: Snapshot) {
    const g = this.under;
    v.sprite.setPosition(v.x, v.y).setDepth(D.entity + v.y).setAngle(0).setScale(SCALE);
    g.fillStyle(0x000000, 0.28).fillEllipse(v.x, v.y + e.r * 1.25, e.r * 2.2, e.r * 0.7);
    if (e.hp < v.hp) v.flashUntil = time + 80; // trúng đòn → nháy trắng
    v.hp = e.hp;

    // Hướng mặt: theo hướng di chuyển, đứng yên thì nhìn về phía người chơi gần nhất
    let faceLeft = v.vx < -10;
    if (Math.abs(v.vx) <= 10) {
      const t = this.nearestPlayer(v);
      faceLeft = t ? t.x < v.x : false;
    }
    v.sprite.setFlipX(faceLeft);

    // Bị hồn ma nhập: nhuộm màu người nhập + tên
    const ghostOwner = e.ghost ? s.players.find((p) => p.id === e.ghost) : undefined;
    if (ghostOwner) {
      v.ghostLabel ??= this.add
        .text(v.x, v.y, `👻 ${ghostOwner.name}`, { ...TEXT_STYLE, fontSize: "13px", fontStyle: "bold", color: hexColor(ghostOwner.color), stroke: "#000", strokeThickness: 3 })
        .setOrigin(0.5, 1)
        .setDepth(D.labels);
      v.ghostLabel.setPosition(v.x, v.y - e.r - 28);
      g.lineStyle(3, ghostOwner.color, 0.9).strokeEllipse(v.x, v.y + e.r * 1.25, e.r * 2.6, e.r * 0.9);
    } else if (v.ghostLabel) {
      v.ghostLabel.destroy();
      v.ghostLabel = null;
    }

    // Choáng: sao vàng quay trên đầu
    if (e.stun) {
      for (let i = 0; i < 3; i++) {
        const a = time / 200 + (i * Math.PI * 2) / 3;
        this.over.fillStyle(0xffeb3b).fillCircle(v.x + Math.cos(a) * e.r * 0.8, v.y - e.r - 10 + Math.sin(a) * 4, 3);
      }
    }

    let tint = ghostOwner ? ghostOwner.color : 0xffffff;
    if (char === "grunt") {
      this.setAnim(v, char, Math.abs(v.vx) > 10 ? "walk" : "idle");
    } else if (char === "shooter") {
      this.setAnim(v, char, "fly");
    } else if (char === "frog") {
      // Ếch: nhảy cóc khi đi, nháy đỏ + co người trước khi phóng
      this.setAnim(v, char, e.st === "leap" ? "leap" : "idle");
      if (e.st === "windup") {
        if (blink) tint = 0xff5252;
        v.sprite.setScale(SCALE * 1.15, SCALE * 0.8);
      } else if (!e.st && Math.abs(v.vx) > 10) {
        v.sprite.setY(v.y - Math.abs(Math.sin(time / 110)) * 7);
      }
    } else if (char === "snail") {
      // Ốc: trong vỏ thì xoay tít khi bị đẩy trượt
      this.setAnim(v, char, e.st === "shell" ? "shell" : "walk");
      if (e.st === "shell" && Math.abs(v.vx) > 40) v.sprite.setAngle((time * 0.9 * Math.sign(v.vx)) % 360);
    } else if (char === "slime" || char === "slimelet") {
      this.setAnim(v, char, "walk");
      const sq = Math.sin(time / (char === "slime" ? 130 : 90) + e.id);
      v.sprite.setScale(SCALE * (1 - sq * 0.06), SCALE * (1 + sq * 0.08));
    } else {
      const anim = e.st === "roll" ? "roll" : e.st === "rollWindup" ? "windup" : e.st === "castWindup" ? "cast" : "walk";
      this.setAnim(v, char, anim);
      const winding = e.st === "rollWindup" || e.st === "castWindup";
      if (winding && blink) tint = 0xffe082;
      if (this.bossFlash > 0) this.over.lineStyle(4, 0xffeb3b, this.bossFlash).strokeCircle(v.x, v.y, e.r + 16);
      this.over.fillStyle(0x000000, 0.6).fillRect(v.x - 60, v.y - e.r - 40, 120, 9);
      this.over.fillStyle(0xff7043).fillRect(v.x - 60, v.y - e.r - 40, (120 * e.hp) / e.hpMax, 9);
    }
    if (v.flashUntil > time) v.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else v.sprite.setTint(tint).setTintMode(Phaser.TintModes.MULTIPLY);
    if (char !== "boss" && e.hp < e.hpMax) {
      this.over.fillStyle(0x000000, 0.6).fillRect(v.x - 14, v.y - e.r - 20, 28, 4);
      this.over.fillStyle(0x66bb6a).fillRect(v.x - 14, v.y - e.r - 20, (28 * e.hp) / e.hpMax, 4);
    }
  }

  private nearestPlayer(from: { x: number; y: number }) {
    let best: PlayerView | null = null;
    let bestD = Infinity;
    for (const p of this.players.values()) {
      if (p.downed) continue;
      const d = Math.hypot(p.x - from.x, p.y - from.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  // ───────────── Đạn ─────────────

  private drawBullets(time: number) {
    const g = this.over;
    for (const b of this.bullets.values()) {
      // Ngoại suy vị trí giữa hai snapshot (tối đa 50ms) cho đạn bay mượt
      const ahead = Math.min(0.05, (time - b.at) / 1000);
      const x = b.x + b.vx * ahead;
      const y = b.y + b.vy * ahead;
      switch (b.kind) {
        case "pistol":
          b.obj?.setPosition(x, y);
          break;
        case "chicken":
          (b.obj as Phaser.GameObjects.Text | null)?.setPosition(x, y + Math.sin(time / 60) * 3).setFlipX(b.vx > 0);
          break;
        case "slipper":
          b.obj?.setPosition(x, y).setRotation(time / 60);
          break;
        case "cracker": {
          // Ngòi cháy xèo xèo
          b.obj?.setPosition(x, y).setRotation(time / 90);
          if (Math.random() < 0.5) g.fillStyle(0xffeb3b, 0.9).fillCircle(x + Phaser.Math.Between(-8, 8), y - 12 + Phaser.Math.Between(-4, 4), 2);
          break;
        }
        case "water":
          g.fillStyle(0x4fc3f7, 0.85).fillCircle(x, y, 5);
          g.fillStyle(0xe1f5fe, 0.9).fillCircle(x - 1.5, y - 1.5, 2);
          break;
        case "magnet":
          g.lineStyle(3, 0x40c4ff).strokeCircle(x, y, 7);
          g.fillStyle(0xff5252).fillCircle(x, y, 3);
          break;
        case "swap":
          g.fillStyle(0xb388ff, 0.9).fillCircle(x, y, 7);
          g.lineStyle(2, 0xffffff, 0.8).strokeCircle(x, y, 9 + Math.sin(time / 50) * 2);
          break;
        default:
          g.fillStyle(0xff4081).fillCircle(x, y, 7);
          g.fillStyle(0xffffff, 0.9).fillCircle(x, y, 3);
      }
    }
  }
}
