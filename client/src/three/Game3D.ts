// Bộ vẽ 3D (Three.js). Giống GameScene 2D: chỉ VẼ snapshot từ server + gửi input.
// Logic game vẫn nằm trong shared/ (đã có test). Thêm dự đoán chuyển động cho chính mình.

import type { Room } from "@colyseus/sdk";
import * as THREE from "three";
import { EMOTES, PLAYER, PLAYER_COLORS, ROUND_INFO, SHOP, TICK_RATE, UPGRADE_EFFECT, WEAPONS, type Skin, type WeaponType } from "../../../shared/config";
import { mapById, type Floor, type MapDef } from "../../../shared/map";
import { reconcile, predictStep, type PredInput, type PredState } from "../../../shared/predict";
import { PROJECTILE_CODES, type EnemySnap, type PlayerSnap, type Snapshot } from "../../../shared/protocol";
import type { GameEvent } from "../../../shared/world";
import { ASSETS } from "../assets.gen";
import { Hud } from "../hud";
import { sfx } from "../sfx";
import * as M from "./models";

const S = 1 / 50; // 1 đơn vị 3D = 50px bản đồ
const DT = 1 / TICK_RATE;
const CHAR_SCALE = 0.95;
const SMOOTHING = 18;

const v3 = (x: number, y: number, h = 0) => new THREE.Vector3(x * S, h, y * S);

interface PView {
  skin: Skin;
  model: M.CharacterModel;
  ghost: M.CharacterModel;
  disguise: M.EnemyModel;
  grave: THREE.Group;
  ring: THREE.Mesh;
  reviveRing: THREE.Mesh;
  label: HTMLDivElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gx: number;
  gy: number;
  walk: number;
  wobble: number;
  recoil: number;
  weapon: WeaponType;
  held: THREE.Object3D | null;
}

interface EView {
  model: M.EnemyModel;
  stars: THREE.Group;
  ring: THREE.Mesh;
  label: HTMLDivElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  walk: number;
}

interface BView {
  obj: THREE.Object3D;
  kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  at: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  max: number;
  gravity: number;
  spin: number;
}

interface Popup {
  el: HTMLDivElement;
  pos: THREE.Vector3;
  t: number;
  max: number;
}

interface TileView {
  obj: THREE.Group;
  state: string;
  fallV: number;
  baseColor: number;
}

/** Màu quái thường trong bản 3D (bản 2D dùng sprite Kenney). */
const BLOB_COLORS: Record<string, number> = { grunt: 0x8e5bd6, frog: 0x7cb342, snail: 0xf06292, slime: 0x9ccc65, slimelet: 0x4fc3f7 };

export class Game3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(40, 1, 0.1, 300);
  private sun = new THREE.DirectionalLight(0xffffff, 2.1);
  private hud: Hud;
  private labels: HTMLDivElement;

  private map: MapDef;
  private mapGroup = new THREE.Group();
  private tiles: TileView[] = [];
  private islandObj: THREE.Group | null = null;
  private zone: THREE.Group;

  snap: Snapshot | null = null;
  private players = new Map<string, PView>();
  private enemies = new Map<number, EView>();
  private bullets = new Map<number, BView>();
  private crates = new Map<number, THREE.Group>();
  private warnings = new Map<string, THREE.Group>();
  private particles: Particle[] = [];
  private rings: { mesh: THREE.Mesh; t: number; max: number; to: number }[] = [];
  private popups: Popup[] = [];

  private camTarget = new THREE.Vector3();
  private shake = 0;
  private clock = new THREE.Clock();
  private acc = 0;
  private time = 0;

  // Input
  private keys = new Set<string>();
  private pointer = new THREE.Vector2();
  private fire = false;
  private seq = 0;
  private raycaster = new THREE.Raycaster();
  private aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.4);
  private aim = 0;

  // Dự đoán chuyển động của chính mình
  private pred: PredState | null = null;
  private pending: PredInput[] = [];
  private visualOffset = { x: 0, y: 0 };
  private prevPred = { x: 0, y: 0 };

  private sounds = new Map<string, HTMLAudioElement>();
  private muted = false;

  constructor(
    private container: HTMLElement,
    private room: Room,
    private me: string,
    code: string,
    map: MapDef,
  ) {
    this.hud = new Hud(room, me, code);
    this.map = map;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.cursor = "url(gfx/crosshair.png) 16 16, crosshair";

    this.labels = document.createElement("div");
    this.labels.className = "labels3d";
    container.appendChild(this.labels);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb8a6d9, 1.5));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target, this.mapGroup);

    this.zone = this.makeZone();
    this.scene.add(this.zone);
    this.buildMap();

    for (const [key, file] of Object.entries(ASSETS.sounds)) {
      const a = new Audio(file);
      a.preload = "auto";
      this.sounds.set(key, a);
    }

    this.bindInput();
    this.resize();
    addEventListener("resize", () => this.resize());
    room.onMessage("snap", (s: Snapshot) => this.onSnapshot(s));
    room.onLeave(() => this.hud.feed("⚠️ Mất kết nối với server. Tải lại trang để vào lại."));
    if (import.meta.env.DEV) (window as unknown as { __game: unknown }).__game = this;
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ───────────────────────── Khung cảnh ─────────────────────────

  private sky(top: string, bottom: string) {
    const c = document.createElement("canvas");
    c.width = 2;
    c.height = 256;
    const x = c.getContext("2d")!;
    const gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, top);
    gr.addColorStop(1, bottom);
    x.fillStyle = gr;
    x.fillRect(0, 0, 2, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  private buildMap() {
    for (const o of [...this.mapGroup.children]) this.mapGroup.remove(o);
    this.tiles = [];
    this.islandObj = null;
    const m = this.map;
    const W = m.width * S;
    const H = m.height * S;
    const f = m.floor;

    // Ánh sáng & bóng đổ phủ cả bản đồ
    this.sun.position.set(W / 2 + 8, 22, H / 2 + 12);
    this.sun.target.position.set(W / 2, 0, H / 2);
    Object.assign(this.sun.shadow.camera, { left: -W / 2 - 4, right: W / 2 + 4, top: H / 2 + 4, bottom: -H / 2 - 4, near: 1, far: 80 });
    this.sun.shadow.camera.updateProjectionMatrix();

    const decor = (g: THREE.Object3D, x: number, y: number, z: number, s = 1) => {
      g.position.set(x, y, z);
      g.scale.setScalar(s);
      this.mapGroup.add(g);
    };

    if (f.kind === "full") {
      this.scene.background = this.sky("#7ec8ff", "#ffe3f3");
      this.mapGroup.add(M.ground(W, H));
      m.pits.forEach((p) => decor(M.pit(p.r * S), p.x * S, 0, p.y * S));
      const palettes = [
        [0xff8fab, 0xffd166, 0x8ecae6],
        [0x8ecae6, 0xb5e48c, 0xffd166],
        [0xcdb4db, 0xff8fab, 0xa2d2ff],
      ];
      m.pillars.forEach((p, i) => decor(M.candyPillar(p.r * S * 1.1, palettes[i % 3]), p.x * S, 0, p.y * S));
      const trees: [number, number][] = [
        [-1.8, -1.8],
        [W + 1.8, -1.8],
        [-1.8, H + 1.8],
        [W + 1.8, H + 1.8],
        [W / 2, -2.2],
        [-2.2, H / 2],
        [W + 2.2, H / 2],
        [W / 2, H + 2.4],
      ];
      trees.forEach(([x, z], i) => decor(M.lollipopTree([0xff9ecd, 0x9be7ff, 0xffe08a][i % 3]), x, -0.3, z, 1.4));
    } else if (f.kind === "tiles") {
      this.scene.background = this.sky("#3a1c71", "#d76d77");
      for (let i = 0; i < f.cols * f.rows; i++) {
        const c = i % f.cols;
        const r = Math.floor(i / f.cols);
        const checker = (c + r) % 2 === 1;
        const t = M.floorTile(f.size * S, checker);
        t.position.set((f.x0 + (c + 0.5) * f.size) * S, 0, (f.y0 + (r + 0.5) * f.size) * S);
        this.mapGroup.add(t);
        this.tiles.push({ obj: t, state: "4", fallV: 0, baseColor: checker ? 0xffe0b2 : 0xfff3e0 });
      }
    } else {
      this.scene.background = this.sky("#5ec2ff", "#c9f1ff");
      decor(M.water(W + 80, H + 80), W / 2, 0, H / 2);
      this.islandObj = M.island(f.r * S);
      decor(this.islandObj, f.x * S, 0, f.y * S);
    }

    // Mây lơ lửng xung quanh
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      decor(M.cloud(), W / 2 + Math.cos(a) * (W * 1.25), -9 + (i % 3), H / 2 + Math.sin(a) * (H * 1.5), 2 + (i % 3));
    }
  }

  private makeZone() {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.35, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.02;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 64), M.toon(0xffb300));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.06;
    // tua rua của "chiếu"
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const tassel = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M.toon(i % 2 ? 0xffffff : 0xe53935));
      tassel.position.set(Math.cos(a), 0.08, Math.sin(a));
      g.add(tassel);
    }
    g.add(disc, ring);
    g.visible = false;
    return g;
  }

  // ───────────────────────── Input ─────────────────────────

  private typing() {
    const a = document.activeElement;
    return a instanceof HTMLInputElement || a instanceof HTMLSelectElement || a instanceof HTMLTextAreaElement;
  }

  private bindInput() {
    addEventListener("keydown", (e) => {
      if (this.typing()) return;
      this.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === "KeyM") {
        this.muted = !this.muted;
        sfx.toggleMute();
        this.hud.feed(this.muted ? "🔇 Tắt âm thanh" : "🔊 Bật âm thanh");
      }
      if (e.code === "KeyB") this.hud.toggleShop();
      const n = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(e.code);
      if (n >= 0) this.room.send("emote", { emote: n });
      if (e.code === "Space") {
        e.preventDefault();
        this.room.send("roll");
      }
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => {
      this.keys.clear();
      this.fire = false;
    });
    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointerdown", (e) => {
      if (e.button === 0) this.fire = true;
      if (e.button === 2) this.room.send("roll");
      (document.activeElement as HTMLElement | null)?.blur?.();
    });
    addEventListener("pointerup", (e) => {
      if (e.button === 0) this.fire = false;
    });
    addEventListener("pointermove", (e) => {
      const r = canvas.getBoundingClientRect();
      this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  private axis(pos: string[], neg: string[]) {
    return (pos.some((k) => this.keys.has(k)) ? 1 : 0) - (neg.some((k) => this.keys.has(k)) ? 1 : 0);
  }

  /** Vị trí hiển thị của chính mình (người sống: vị trí dự đoán; hồn ma: vị trí hồn). */
  private myPos(): { x: number; y: number } | null {
    const v = this.players.get(this.me);
    const p = this.snap?.players.find((x) => x.id === this.me);
    if (!v || !p) return null;
    return p.downed ? { x: v.gx, y: v.gy } : { x: v.x, y: v.y };
  }

  /** Mỗi tick (30 lần/giây): gửi input + bước dự đoán. */
  private tick() {
    const mx = this.typing() ? 0 : this.axis(["KeyD", "ArrowRight"], ["KeyA", "ArrowLeft"]);
    const my = this.typing() ? 0 : this.axis(["KeyS", "ArrowDown"], ["KeyW", "ArrowUp"]);
    const from = this.myPos();
    if (from) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hit = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.aimPlane, hit)) this.aim = Math.atan2(hit.z / S - from.y, hit.x / S - from.x);
    }
    const seq = ++this.seq;
    this.room.send("input", { mx, my, aim: Math.round(this.aim * 100) / 100, fire: this.fire, seq });

    const me = this.snap?.players.find((p) => p.id === this.me);
    if (this.pred && me && this.canPredict(me)) {
      const input = { seq, mx, my };
      this.pending.push(input);
      if (this.pending.length > 90) this.pending.shift();
      predictStep(this.map, this.pred, input, this.speedOf(me), me.curses.includes("reverse"), DT, this.snap?.friction ?? 1);
    }
  }

  private canPredict(me: PlayerSnap) {
    const s = this.snap;
    if (!s || me.downed || s.phase === "gameover" || s.phase === "victory") return false;
    return !(s.mode === "cup" && s.phase === "playing" && s.cup && s.cup.stage !== "play");
  }

  private speedOf(p: PlayerSnap) {
    return PLAYER.speed * (1 + UPGRADE_EFFECT.speedPerLevel * p.upgrades.speed);
  }

  // ───────────────────────── Mạng ─────────────────────────

  private onSnapshot(s: Snapshot) {
    if (s.map !== this.map.id) {
      this.map = mapById(s.map);
      this.buildMap();
    }
    const now = performance.now();
    const seen = new Set<number>();
    for (const [id, x, y, code] of s.bullets) {
      seen.add(id);
      let b = this.bullets.get(id);
      if (!b) {
        const kind = PROJECTILE_CODES[code] ?? "pistol";
        b = { obj: this.makeProjectile(kind), kind, x, y, vx: 0, vy: 0, at: now };
        this.scene.add(b.obj);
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
        this.scene.remove(b.obj);
        this.bullets.delete(id);
      }
    }

    // Đối chiếu dự đoán với server
    const me = s.players.find((p) => p.id === this.me);
    this.snap = s;
    if (me && this.canPredict(me)) {
      const server = { x: me.x, y: me.y, kx: me.k[0], ky: me.k[1] };
      const r = reconcile(this.map, server, me.ack, this.pending, this.speedOf(me), me.curses.includes("reverse"), DT, s.friction);
      this.pending = r.pending;
      if (this.pred) {
        const dx = this.pred.x - r.state.x;
        const dy = this.pred.y - r.state.y;
        if (Math.hypot(dx, dy) < 150) {
          this.visualOffset.x += dx;
          this.visualOffset.y += dy;
        } else {
          this.visualOffset = { x: 0, y: 0 }; // dịch chuyển xa (hồi sinh, hoán đổi): nhảy thẳng
        }
      }
      this.pred = r.state;
    } else {
      this.pred = me ? { x: me.x, y: me.y, kx: 0, ky: 0 } : null;
      this.pending = [];
      this.visualOffset = { x: 0, y: 0 };
    }

    this.syncCrates(s);
    for (const ev of s.events) this.onEvent(ev, s);
    this.hud.update(s);
  }

  private makeProjectile(kind: string): THREE.Object3D {
    switch (kind) {
      case "pistol":
        return M.glowBall(0xffa726, 0.1);
      case "enemy":
        return M.glowBall(0xff4081, 0.13);
      case "chicken": {
        const c = M.chicken();
        c.scale.setScalar(0.7);
        return c;
      }
      case "slipper":
        return M.slipper();
      case "magnet":
        return M.glowBall(0x40c4ff, 0.12);
      case "water":
        return M.glowBall(0x81d4fa, 0.07);
      case "cracker":
        return M.glowBall(0xe53935, 0.12);
      default:
        return M.glowBall(0xb388ff, 0.13);
    }
  }

  private syncCrates(s: Snapshot) {
    const seen = new Set<number>();
    for (const [id, x, y] of s.crates) {
      seen.add(id);
      if (!this.crates.has(id)) {
        const g = M.giftCrate();
        g.position.copy(v3(x, y));
        this.scene.add(g);
        this.crates.set(id, g);
      }
    }
    for (const [id, g] of this.crates) {
      if (!seen.has(id)) {
        this.scene.remove(g);
        this.crates.delete(id);
      }
    }
  }

  // ───────────────────────── Âm thanh & hiệu ứng ─────────────────────────

  private play(key: string, volume: number) {
    if (this.muted) return;
    const a = this.sounds.get(key);
    if (!a) return;
    const c = a.cloneNode() as HTMLAudioElement;
    c.volume = volume;
    void c.play().catch(() => {});
  }

  private nameOf(id: string | null, s: Snapshot) {
    return s.players.find((p) => p.id === id)?.name ?? "???";
  }

  private burst(x: number, y: number, colors: number[], n = 14, speed = 4, h = 0.5, gravity = 9) {
    for (let i = 0; i < n; i++) {
      if (this.particles.length > 400) break;
      const mat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true });
      const m = new THREE.Mesh(PARTICLE_GEO, mat);
      m.position.copy(v3(x, y, h));
      const a = Math.random() * Math.PI * 2;
      const up = Math.random();
      m.scale.setScalar(0.6 + Math.random() * 0.8);
      const vel = new THREE.Vector3(Math.cos(a) * speed * (0.4 + Math.random()), speed * (0.4 + up), Math.sin(a) * speed * (0.4 + Math.random()));
      this.scene.add(m);
      this.particles.push({ mesh: m, vel, life: 0, max: 0.6 + Math.random() * 0.4, gravity, spin: Math.random() * 10 });
    }
  }

  private ring(x: number, y: number, color: number, to: number, dur = 0.45) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(v3(x, y, 0.08));
    m.scale.setScalar(0.2);
    this.scene.add(m);
    this.rings.push({ mesh: m, t: 0, max: dur, to: to * S });
  }

  private popup(x: number, y: number, text: string, color: number, size = 20, h = 1.6) {
    const el = document.createElement("div");
    el.className = "popup3d";
    el.textContent = text;
    el.style.color = "#" + color.toString(16).padStart(6, "0");
    el.style.fontSize = `${size}px`;
    this.labels.appendChild(el);
    this.popups.push({ el, pos: v3(x, y, h), t: 0, max: 1.2 });
  }

  private onEvent(ev: GameEvent, s: Snapshot) {
    switch (ev.type) {
      case "shot": {
        const v = this.players.get(ev.by);
        if (v) v.recoil = 1;
        if (ev.weapon === "pistol") this.play("shot", ev.by === this.me ? 0.22 : 0.1);
        if (ev.weapon === "chicken") sfx.cluck();
        if (ev.fart) {
          sfx.fart();
          this.burst(ev.x, ev.y, [0x9ccc65, 0xc5e1a5], 10, 2.5, 0.4, -1);
        }
        break;
      }
      case "enemyShot":
        this.play("enemyShot", 0.12);
        break;
      case "hit":
        this.burst(ev.x, ev.y, [0xffd54f, 0xff8a65, 0xffffff], 8, 3);
        this.play("impact", 0.08);
        break;
      case "friendlyHit": {
        sfx.boing();
        const target = this.players.get(ev.target);
        if (target) target.wobble = 1;
        const shooter = s.players.find((p) => p.id === ev.by);
        this.popup(ev.x, ev.y, pick(["BÁO!", "Ối!", "Xin lỗi 🙏", "Cố ý đấy 😈", "BOING!"]), shooter?.color ?? 0xffffff);
        if (ev.target === this.me) this.shake = Math.max(this.shake, 0.25);
        break;
      }
      case "playerHurt": {
        const v = this.players.get(ev.id);
        if (v) v.wobble = 1;
        if (ev.id === this.me) {
          sfx.hurt();
          this.shake = Math.max(this.shake, 0.3);
        }
        break;
      }
      case "enemyDied":
        if (ev.fell) {
          this.sinkFx(M.grumpBlob(ev.enemyType === "shooter" ? 0x4db6ac : 0x8e5bd6, 0.6).root, ev.x, ev.y);
          this.popup(ev.x, ev.y, "Rơi hố! 🕳️", 0xffffff);
          sfx.fall();
        } else {
          this.burst(ev.x, ev.y, ev.enemyType === "boss" ? [0xd64b6b, 0xffd54f, 0xffffff] : [0x8e5bd6, 0xb39ddb, 0xffffff], ev.enemyType === "boss" ? 50 : 16, 4.5);
        }
        if (ev.enemyType === "boss") {
          this.play("explosion", 0.6);
          this.shake = 0.8;
        } else this.play("enemyDeath", 0.35);
        if (s.phase === "playing" && s.mode === "survival") sfx.coin();
        break;
      case "playerDowned": {
        const victim = this.nameOf(ev.id, s);
        const v = this.players.get(ev.id);
        if (ev.cause === "pit" && v) {
          const clone = M.makeCharacter(v.skin, s.players.find((p) => p.id === ev.id)?.color ?? 0xffffff, M.HATS[this.variant(ev.id, s)]);
          clone.root.scale.setScalar(CHAR_SCALE);
          this.sinkFx(clone.root, ev.x, ev.y);
        }
        sfx.fall();
        if (s.mode === "cup") {
          const how = ev.cause === "pit" ? (ev.by ? `bị ${this.nameOf(ev.by, s)} hất xuống vực` : "tự rơi xuống vực") : "bị quái hạ gục";
          this.hud.feed(`💫 ${victim} ${how}`);
        } else if (ev.cause === "pit") {
          this.hud.feed(ev.by ? `😈 ${this.nameOf(ev.by, s)} đẩy ${victim} xuống hố` : `🤡 ${victim} tự đi xuống hố`);
        } else {
          sfx.hurt();
          this.hud.feed(`🕊️ ${victim} đã hy sinh`);
        }
        break;
      }
      case "revived": {
        sfx.revive();
        const v = this.players.get(ev.id);
        if (v) this.burst(v.x, v.y, [0x69f0ae, 0xffffff], 14, 3);
        if (ev.by) this.hud.feed(`🙏 ${this.nameOf(ev.by, s)} hồi sinh ${this.nameOf(ev.id, s)}`);
        break;
      }
      case "wave":
        sfx.wave();
        this.hud.banner(ev.boss ? `ĐỢT ${ev.wave} · BOSS!` : `ĐỢT ${ev.wave}`);
        break;
      case "waveCleared":
        sfx.coin();
        this.hud.banner(`QUA ĐỢT ${ev.wave}! +${ev.bonus} 💰`);
        this.hud.feed("🛒 Cửa hàng mở! Mua nâng cấp… hoặc mua lời nguyền cho bạn 😈");
        this.confetti();
        break;
      case "bossWindup":
        break;
      case "phase":
        if (ev.phase === "playing" && s.mode === "survival") this.hud.banner("CHIẾN!");
        if (ev.phase === "gameover") this.play("gameOver", 0.6);
        break;
      case "crate":
        this.popup(ev.x, ev.y, "Hộp vũ khí!", 0xffd54f);
        break;
      case "pickup": {
        sfx.pickup();
        const v = this.players.get(ev.id);
        const def = WEAPONS[ev.weapon as keyof typeof WEAPONS];
        if (v && def) this.popup(v.x, v.y, `${def.emoji} ${def.name}!`, 0xffd54f, 20, 2.2);
        if (ev.id !== this.me && def) this.hud.feed(`${def.emoji} ${this.nameOf(ev.id, s)} nhặt được ${def.name}`);
        break;
      }
      case "ammoOut":
        if (ev.id === this.me) this.hud.feed("🔫 Hết đạn xịn, quay về súng lục");
        break;
      case "explode":
        this.burst(ev.x, ev.y, [0xffffff, 0xffd54f, 0xff7043, 0xfff59d], 40, 6);
        this.ring(ev.x, ev.y, 0xffab40, WEAPONS.chicken.explodeRadius, 0.35);
        this.play("explosion", 0.35);
        this.popup(ev.x, ev.y, pick(["CỤC TÁC!", "Ò Ó O!", "BÙM 🐔"]), 0xffffff, 24);
        this.shake = Math.max(this.shake, 0.3);
        break;
      case "speaker":
        sfx.alo();
        this.ring(ev.x, ev.y, 0xffeb3b, WEAPONS.speaker.radius);
        this.popup(ev.x, ev.y, pick(["A LÔ A LÔ!", "THÔNG BÁO!!!", "LOA LOA LOA!"]), 0xffeb3b, 24, 2.4);
        break;
      case "swap":
        sfx.swap();
        this.burst(ev.x1, ev.y1, [0xb388ff, 0xffffff], 12, 3);
        this.burst(ev.x2, ev.y2, [0xb388ff, 0xffffff], 12, 3);
        this.popup(ev.x2, ev.y2, "ĐỔI CHỖ!", 0xb388ff, 22, 2.2);
        break;
      case "slipperCatch": {
        sfx.bop();
        const v = this.players.get(ev.id);
        if (v) v.wobble = 0.7;
        this.popup(ev.x, ev.y, "BỐP!", 0xffffff, 24);
        break;
      }
      case "possess":
        sfx.ghost();
        this.hud.feed(`👻 Hồn ma ${this.nameOf(ev.id, s)} đã nhập vào một con quái!`);
        break;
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
        const v = this.players.get(ev.target);
        if (v) this.popup(v.x, v.y, def.emoji, 0xffffff, 40, 2.4);
        break;
      }
      case "emote": {
        const v = this.players.get(ev.id);
        const p = s.players.find((x) => x.id === ev.id);
        if (v) this.popup(p?.downed ? v.gx : v.x, p?.downed ? v.gy : v.y, EMOTES[ev.emote] ?? "", 0xffffff, 44, 2.6);
        break;
      }
      case "boo":
        sfx.ghost();
        this.ring(ev.x, ev.y, 0xcfefff, 86, 0.4);
        this.popup(ev.x, ev.y, "HÙ!", 0xcfefff, 30);
        break;
      case "round":
        sfx.wave();
        this.hud.feed(`${ROUND_INFO[ev.kind].emoji} Vòng ${ev.roundNo}: ${ROUND_INFO[ev.kind].name}`);
        break;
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
        this.popup(ev.x, ev.y, "CHIẾU Ở ĐÂY!", 0xffd54f, 26, 1);
        break;
      case "finalPoint":
        sfx.coin();
        this.hud.banner(ev.winner ? `${this.nameOf(ev.winner, s)} thắng ván ${ev.game}!` : `Ván ${ev.game}: HÒA — đá lại!`);
        break;
      case "champion":
        this.play("explosion", 0.4);
        this.hud.banner(`👑 ${this.nameOf(ev.id, s)} VÔ ĐỊCH!`);
        this.confetti();
        break;
      case "out":
        break;
    }
  }

  private confetti() {
    const c = this.camTarget;
    for (let i = 0; i < 4; i++) {
      this.burst(c.x / S + (Math.random() - 0.5) * 500, c.z / S + (Math.random() - 0.5) * 300, [0xff5252, 0xffd54f, 0x69f0ae, 0x40c4ff, 0xe040fb], 25, 6, 4, 6);
    }
  }

  /** Rơi xuống hố/vực: xoay tròn, chìm xuống và nhỏ dần. */
  private sinkFx(obj: THREE.Object3D, x: number, y: number) {
    obj.position.copy(v3(x, y));
    this.scene.add(obj);
    const start = this.time;
    const s0 = obj.scale.x;
    const anim = () => {
      const t = (this.time - start) / 0.9;
      if (t >= 1) {
        this.scene.remove(obj);
        return;
      }
      obj.position.y = -t * t * 3;
      obj.rotation.y = t * 12;
      obj.scale.setScalar(s0 * (1 - t * 0.7));
      requestAnimationFrame(anim);
    };
    anim();
  }

  // ───────────────────────── Vòng vẽ ─────────────────────────

  private resize() {
    const w = this.container.clientWidth || innerWidth;
    const h = this.container.clientHeight || innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame() {
    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;
    this.acc += dt;
    while (this.acc >= DT) {
      this.acc -= DT;
      if (this.snap) this.tick();
    }
    const s = this.snap;
    if (s) {
      const k = 1 - Math.exp(-SMOOTHING * dt);
      // Lệch giữa dự đoán và server: kéo về từ từ thay vì giật
      const decay = Math.exp(-10 * dt);
      this.visualOffset.x *= decay;
      this.visualOffset.y *= decay;
      this.updateFloor(s, dt);
      this.syncPlayers(s, k, dt);
      this.syncEnemies(s, k, dt);
      this.syncWarnings(s);
      this.updateBullets();
      this.updateCrates();
      this.updateCamera(dt);
    }
    this.updateFx(dt);
    this.renderer.render(this.scene, this.camera);
    this.updateLabels();
  }

  private updateCamera(dt: number) {
    const p = this.myPos();
    if (p) this.camTarget.lerp(v3(p.x, p.y), 1 - Math.exp(-6 * dt));
    const aspect = this.camera.aspect;
    const dist = aspect < 1.2 ? 1.45 : aspect < 1.6 ? 1.15 : 1;
    const shake = this.shake > 0 ? this.shake * 0.25 : 0;
    this.shake = Math.max(0, this.shake - dt * 1.5);
    this.camera.position.set(
      this.camTarget.x + (Math.random() - 0.5) * shake,
      this.camTarget.y + 9.5 * dist,
      this.camTarget.z + 9.5 * dist + (Math.random() - 0.5) * shake,
    );
    this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z + 0.6);
  }

  private updateFloor(s: Snapshot, dt: number) {
    const cup = s.cup;
    const f: Floor = this.map.floor;
    // Gạch bông
    if (f.kind === "tiles" && this.tiles.length) {
      const states = cup?.tiles ?? "4".repeat(this.tiles.length);
      this.tiles.forEach((t, i) => {
        const st = states[i] ?? "4";
        const top = t.obj.userData.top as THREE.MeshToonMaterial;
        if (st !== t.state) {
          t.state = st;
          top.color.setHex(st === "4" ? t.baseColor : st === "3" ? 0xffcc80 : st === "2" ? 0xe57373 : 0xd84315);
          if (st === "0") t.fallV = 0.5;
          if (st === "4") {
            t.obj.visible = true;
            t.obj.position.y = 0;
            t.fallV = 0;
          }
        }
        const baseX = (f.x0 + ((i % f.cols) + 0.5) * f.size) * S;
        const baseZ = (f.y0 + (Math.floor(i / f.cols) + 0.5) * f.size) * S;
        if (st === "1") {
          t.obj.position.x = baseX + Math.sin(this.time * 50 + i) * 0.05;
          t.obj.position.z = baseZ + Math.cos(this.time * 43 + i) * 0.05;
        } else {
          t.obj.position.x = baseX;
          t.obj.position.z = baseZ;
        }
        if (st === "0" && t.obj.visible) {
          t.fallV += dt * 18;
          t.obj.position.y -= t.fallV * dt;
          t.obj.rotation.x += dt * 1.5;
          if (t.obj.position.y < -12) t.obj.visible = false;
        }
      });
    }
    // Đảo co lại
    if (f.kind === "island" && this.islandObj) {
      const r = cup?.islandR || f.r;
      const k = r / f.r;
      this.islandObj.scale.set(k, 1, k);
    }
    // Chiếu
    if (cup?.zone && cup.kind === "zone" && s.phase === "playing") {
      const [x, y, r] = cup.zone;
      this.zone.visible = true;
      const target = v3(x, y);
      this.zone.position.lerp(target, this.zone.position.distanceTo(target) > 3 ? 1 : 0.15);
      this.zone.scale.setScalar(r * S);
      this.zone.rotation.y += dt * 0.3;
      const disc = this.zone.children.at(-2) as THREE.Mesh;
      (disc.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(this.time * 5) * 0.08;
    } else {
      this.zone.visible = false;
    }
  }

  // ───────────────────────── Người chơi ─────────────────────────

  private variant(id: string, s: Snapshot) {
    const p = s.players.find((x) => x.id === id);
    return Math.max(0, PLAYER_COLORS.indexOf(p?.color ?? PLAYER_COLORS[0]));
  }

  private createPlayer(p: PlayerSnap): PView {
    const idx = Math.max(0, PLAYER_COLORS.indexOf(p.color));
    const hatKind = M.HATS[idx];
    const model = M.makeCharacter(p.skin, p.color, hatKind);
    model.root.scale.setScalar(CHAR_SCALE);
    const ghost = M.makeGhost(p.skin, p.color, hatKind);
    ghost.root.scale.setScalar(CHAR_SCALE);
    const disguise = M.grumpBlob(0x8e5bd6, 0.8);
    const grave = M.tombstone();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.44, 32), new THREE.MeshBasicMaterial({ color: p.id === this.me ? 0xffffff : p.color, transparent: true, opacity: 0.9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    const reviveRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 48, 1, 0, 0.01), new THREE.MeshBasicMaterial({ color: 0x69f0ae, side: THREE.DoubleSide }));
    reviveRing.rotation.x = -Math.PI / 2;
    this.scene.add(model.root, ghost.root, disguise.root, grave, ring, reviveRing);
    const label = document.createElement("div");
    label.className = "label3d";
    this.labels.appendChild(label);
    const v: PView = {
      skin: p.skin,
      model,
      ghost,
      disguise,
      grave,
      ring,
      reviveRing,
      label,
      x: p.x,
      y: p.y,
      vx: 0,
      vy: 0,
      gx: p.x,
      gy: p.y,
      walk: 0,
      wobble: 0,
      recoil: 0,
      weapon: "pistol",
      held: null,
    };
    this.players.set(p.id, v);
    return v;
  }

  private destroyPlayer(id: string, v: PView) {
    this.scene.remove(v.model.root, v.ghost.root, v.disguise.root, v.grave, v.ring, v.reviveRing);
    v.label.remove();
    this.players.delete(id);
  }

  private syncPlayers(s: Snapshot, k: number, dt: number) {
    const seen = new Set<string>();
    for (const p of s.players) {
      seen.add(p.id);
      let v = this.players.get(p.id);
      if (v && v.skin !== p.skin) {
        this.destroyPlayer(p.id, v);
        v = undefined;
      }
      v ??= this.createPlayer(p);

      // Vị trí: chính mình dùng dự đoán, người khác làm mượt theo snapshot
      const ox = v.x;
      const oy = v.y;
      if (p.id === this.me && this.pred && !p.downed) {
        v.x = this.pred.x + this.visualOffset.x;
        v.y = this.pred.y + this.visualOffset.y;
      } else if (Math.hypot(p.x - v.x, p.y - v.y) > 200) {
        v.x = p.x;
        v.y = p.y;
      } else {
        v.x += (p.x - v.x) * k;
        v.y += (p.y - v.y) * k;
      }
      if (dt > 0) {
        v.vx = v.vx * 0.75 + ((v.x - ox) / dt) * 0.25;
        v.vy = v.vy * 0.75 + ((v.y - oy) / dt) * 0.25;
      }
      if (p.ghost) {
        v.gx += (p.ghost[0] - v.gx) * k;
        v.gy += (p.ghost[1] - v.gy) * k;
      } else {
        v.gx = v.x;
        v.gy = v.y;
      }
      this.drawPlayer(v, p, s, dt);
    }
    for (const [id, v] of this.players) if (!seen.has(id)) this.destroyPlayer(id, v);
  }

  private setHeld(v: PView, weapon: WeaponType) {
    if (v.weapon === weapon) return;
    v.weapon = weapon;
    if (v.held) v.model.hand.remove(v.held);
    v.held = null;
    v.model.gun.visible = weapon === "pistol";
    if (weapon === "pistol") return;
    const held =
      weapon === "chicken" ? M.chicken() : weapon === "slipper" ? M.slipper() : weapon === "speaker" ? M.speaker() : weapon === "magnet" ? M.magnet() : M.blaster(0xb388ff);
    held.scale.setScalar(weapon === "chicken" ? 0.7 : 1);
    if (weapon === "chicken") held.position.y = -0.25;
    v.held = held;
    v.model.hand.add(held);
  }

  private drawPlayer(v: PView, p: PlayerSnap, s: Snapshot, dt: number) {
    const cupMode = s.mode === "cup";
    const t = this.time;
    const aim = p.id === this.me ? this.aim : p.aim;
    const disguised = p.curses.includes("disguise") && p.id !== this.me;
    const big = p.curses.includes("bigHead");
    const pos = v3(v.x, v.y);

    // Hồn ma
    const possessing = !!p.ghost && p.ghost[2] !== 0;
    v.ghost.root.visible = !!p.ghost && !possessing;
    if (v.ghost.root.visible) {
      v.ghost.root.position.copy(v3(v.gx, v.gy, 0.9 + Math.sin(t * 3) * 0.15));
      v.ghost.root.rotation.y = Math.atan2(Math.cos(aim), Math.sin(aim));
      v.ghost.body.rotation.z = Math.sin(t * 2) * 0.15;
    }

    v.wobble *= Math.exp(-4 * dt);
    v.recoil *= Math.exp(-14 * dt);

    // Đang nằm
    if (p.downed) {
      v.model.root.visible = !cupMode && !p.spectator;
      v.disguise.root.visible = false;
      v.ring.visible = false;
      v.grave.visible = !cupMode && !p.spectator;
      v.reviveRing.visible = !cupMode && p.revive > 0;
      if (v.model.root.visible) {
        v.model.root.position.copy(pos);
        v.model.body.rotation.set(-1.35, 0, 0);
        v.model.body.position.set(0, 0.25, 0);
        v.model.gun.visible = false;
        v.grave.position.copy(v3(v.x, v.y - 26));
      }
      if (v.reviveRing.visible) {
        v.reviveRing.geometry.dispose();
        v.reviveRing.geometry = new THREE.RingGeometry(0.9, 1.05, 48, 1, Math.PI / 2, -Math.PI * 2 * p.revive);
        v.reviveRing.position.copy(v3(v.x, v.y, 0.06));
      }
      v.label.style.display = cupMode || p.spectator ? "none" : "";
      v.label.style.opacity = "0.6";
      this.setLabel(v, p, s);
      return;
    }

    v.grave.visible = false;
    v.reviveRing.visible = false;
    v.model.body.rotation.x = 0;
    const blink = p.invuln && Math.floor(t * 8) % 2 === 0;
    const speed = Math.hypot(v.vx, v.vy);
    const moving = speed > 30;
    v.walk += dt * (moving ? 14 : 3);

    if (disguised) {
      v.model.root.visible = false;
      v.disguise.root.visible = !blink;
      v.disguise.root.position.copy(pos);
      v.disguise.root.rotation.y = moving ? Math.atan2(v.vx, v.vy) : Math.atan2(Math.cos(aim), Math.sin(aim));
      v.disguise.body.position.y = moving ? Math.abs(Math.sin(v.walk)) * 0.1 : 0;
      v.ring.visible = false;
      v.label.style.display = "none";
      return;
    }
    v.disguise.root.visible = false;
    v.model.root.visible = !blink;
    v.model.root.position.copy(pos);
    v.model.root.rotation.y = Math.atan2(Math.cos(aim), Math.sin(aim));
    v.model.root.scale.setScalar(CHAR_SCALE * (big ? 1.45 : 1));

    // Chạy: nhún nhảy + co giãn; đứng yên: thở; trúng đạn: lắc như thạch
    const b = v.model.body;
    const bounce = moving ? Math.abs(Math.sin(v.walk)) : 0;
    const squash = moving ? Math.cos(v.walk * 2) * 0.07 : Math.sin(t * 2.5) * 0.025;
    const jelly = v.wobble * Math.sin(t * 32) * 0.18;
    b.position.set(0, bounce * 0.16, 0);
    b.scale.set(1 + jelly - squash * 0.5, 1 + squash - jelly, 1 + jelly - squash * 0.5);
    b.rotation.z = v.wobble * Math.sin(t * 26) * 0.35 + (moving ? Math.sin(v.walk) * 0.08 : 0);
    b.rotation.x = moving ? 0.12 : 0;
    this.setHeld(v, p.weapon);
    v.model.gun.position.z = 0.18 - v.recoil * 0.12;
    v.model.hand.position.z = 0.18 - v.recoil * 0.12;
    v.model.root.traverse((o) => {
      if (o.name === "spin") o.rotation.y = t * 12;
    });

    v.ring.visible = true;
    v.ring.position.copy(v3(v.x, v.y, 0.03));
    v.ring.scale.setScalar(big ? 1.4 : 1);
    v.label.style.display = "";
    v.label.style.opacity = "1";
    this.setLabel(v, p, s);
  }

  private setLabel(v: PView, p: PlayerSnap, s: Snapshot) {
    const hearts = s.mode === "survival" && s.phase !== "lobby" && !p.downed ? "❤️".repeat(Math.max(0, p.hp)) : s.mode === "cup" && s.cup?.kind === "fort" && !p.downed ? "❤️".repeat(Math.max(0, p.hp)) : "";
    const key = `${p.name}|${hearts}|${p.color}`;
    if (v.label.dataset.key !== key) {
      v.label.dataset.key = key;
      v.label.innerHTML = `<b style="color:#${p.color.toString(16).padStart(6, "0")}">${escapeHtml(p.name)}</b>${hearts ? `<small>${hearts}</small>` : ""}`;
    }
  }

  // ───────────────────────── Quái ─────────────────────────

  private syncEnemies(s: Snapshot, k: number, dt: number) {
    const seen = new Set<number>();
    for (const e of s.enemies) {
      seen.add(e.id);
      let v = this.enemies.get(e.id);
      if (!v) {
        const model =
          e.type === "boss"
            ? M.grumpBlob(0xd64b6b, 1.9)
            : e.type === "shooter"
              ? M.grumpBlob(0x4db6ac, 0.8, true)
              : M.grumpBlob(BLOB_COLORS[e.type] ?? 0x8e5bd6, e.type === "slimelet" ? 0.55 : 0.8);
        const stars = new THREE.Group();
        for (let i = 0; i < 3; i++) stars.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.08), new THREE.MeshBasicMaterial({ color: 0xffeb3b })));
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));
        ring.rotation.x = -Math.PI / 2;
        const label = document.createElement("div");
        label.className = "label3d enemy";
        this.labels.appendChild(label);
        this.scene.add(model.root, stars, ring);
        v = { model, stars, ring, label, x: e.x, y: e.y, vx: 0, vy: 0, walk: Math.random() * 6 };
        this.enemies.set(e.id, v);
      }
      const ox = v.x;
      const oy = v.y;
      v.x += (e.x - v.x) * k;
      v.y += (e.y - v.y) * k;
      if (dt > 0) {
        v.vx = v.vx * 0.8 + ((v.x - ox) / dt) * 0.2;
        v.vy = v.vy * 0.8 + ((v.y - oy) / dt) * 0.2;
      }
      this.drawEnemy(v, e, s, dt);
    }
    for (const [id, v] of this.enemies) {
      if (!seen.has(id)) {
        this.scene.remove(v.model.root, v.stars, v.ring);
        v.label.remove();
        this.enemies.delete(id);
      }
    }
  }

  private drawEnemy(v: EView, e: EnemySnap, s: Snapshot, dt: number) {
    const t = this.time;
    const m = v.model;
    m.root.position.copy(v3(v.x, v.y));
    const speed = Math.hypot(v.vx, v.vy);
    v.walk += dt * (speed > 10 ? 12 : 2);
    let face: number;
    if (speed > 10) face = Math.atan2(v.vx, v.vy);
    else {
      const target = this.nearestPlayer(v);
      face = target ? Math.atan2(target.x - v.x, target.y - v.y) : 0;
    }
    m.root.rotation.y = face;

    if (e.type === "shooter") {
      m.body.position.y = 0.6 + Math.sin(t * 3 + v.walk) * 0.12;
      for (const w of m.wings) w.rotation.z = Math.sin(t * 18) * 0.6 * (w.userData.side as number);
    } else {
      m.body.position.y = speed > 10 ? Math.abs(Math.sin(v.walk)) * 0.12 : 0;
      m.body.scale.y = 1 + (speed > 10 ? Math.cos(v.walk * 2) * 0.06 : Math.sin(t * 2) * 0.02);
    }
    // Boss: lăn thì xoay vòng, vận chiêu thì nhấp nháy
    m.body.rotation.x = e.st === "roll" ? t * 14 : 0;
    const winding = e.st === "rollWindup" || e.st === "castWindup";
    const owner = e.ghost ? s.players.find((p) => p.id === e.ghost) : undefined;
    m.skin.emissive.setHex(owner ? owner.color : winding && Math.floor(t * 8) % 2 ? 0xffe082 : 0x000000);
    m.skin.emissiveIntensity = owner ? 0.35 : 0.6;

    v.ring.visible = !!owner;
    if (owner) {
      v.ring.position.copy(v3(v.x, v.y, 0.04));
      v.ring.scale.setScalar(e.r / 16);
      (v.ring.material as THREE.MeshBasicMaterial).color.setHex(owner.color);
    }
    v.stars.visible = e.stun;
    if (e.stun) {
      const h = e.type === "boss" ? 2.4 : 1.3;
      v.stars.children.forEach((c, i) => {
        const a = t * 5 + (i * Math.PI * 2) / 3;
        c.position.copy(v3(v.x, v.y, h).add(new THREE.Vector3(Math.cos(a) * 0.35, Math.sin(t * 8 + i) * 0.05, Math.sin(a) * 0.35)));
        c.rotation.y = t * 6;
      });
    }

    const showBar = e.type === "boss" || e.hp < e.hpMax;
    const key = `${showBar ? Math.round((e.hp / e.hpMax) * 100) : -1}|${owner?.name ?? ""}`;
    if (v.label.dataset.key !== key) {
      v.label.dataset.key = key;
      v.label.innerHTML =
        (owner ? `<b style="color:#${owner.color.toString(16).padStart(6, "0")}">👻 ${escapeHtml(owner.name)}</b>` : "") +
        (showBar ? `<i class="${e.type === "boss" ? "boss" : ""}"><span style="width:${(e.hp / e.hpMax) * 100}%"></span></i>` : "");
    }
    v.label.dataset.h = String(e.type === "boss" ? 2.9 : 1.4);
  }

  private nearestPlayer(from: { x: number; y: number }) {
    let best: PView | null = null;
    let bestD = Infinity;
    for (const [id, p] of this.players) {
      if (this.snap?.players.find((x) => x.id === id)?.downed) continue;
      const d = Math.hypot(p.x - from.x, p.y - from.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  // ───────────────────────── Đạn, hộp, dấu X ─────────────────────────

  private updateBullets() {
    const now = performance.now();
    for (const b of this.bullets.values()) {
      const ahead = Math.min(0.05, (now - b.at) / 1000);
      const x = b.x + b.vx * ahead;
      const y = b.y + b.vy * ahead;
      const h = b.kind === "chicken" ? 0 : b.kind === "slipper" ? 0.5 : 0.55;
      b.obj.position.copy(v3(x, y, h));
      if (b.kind === "chicken") {
        b.obj.rotation.y = Math.atan2(b.vx, b.vy);
        b.obj.position.y = Math.abs(Math.sin(this.time * 20)) * 0.12;
      } else if (b.kind === "slipper") {
        b.obj.rotation.y = this.time * 18;
      }
    }
  }

  private updateCrates() {
    for (const g of this.crates.values()) {
      g.rotation.y = this.time * 1.2;
      g.position.y = 0.1 + Math.sin(this.time * 3) * 0.1;
    }
  }

  private syncWarnings(s: Snapshot) {
    const seen = new Set<string>();
    for (const [x, y] of s.warnings) {
      const id = `${x},${y}`;
      seen.add(id);
      let g = this.warnings.get(id);
      if (!g) {
        g = M.warningX();
        g.position.copy(v3(x, y));
        this.scene.add(g);
        this.warnings.set(id, g);
      }
      (g.userData.mat as THREE.MeshBasicMaterial).opacity = 0.5 + Math.sin(this.time * 14) * 0.4;
      g.rotation.y = this.time * 2;
    }
    for (const [id, g] of this.warnings) {
      if (!seen.has(id)) {
        this.scene.remove(g);
        this.warnings.delete(id);
      }
    }
  }

  // ───────────────────────── Hiệu ứng & nhãn ─────────────────────────

  private updateFx(dt: number) {
    this.particles = this.particles.filter((p) => {
      p.life += dt;
      if (p.life >= p.max) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        return false;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.05 && p.gravity > 0) {
        p.mesh.position.y = 0.05;
        p.vel.multiplyScalar(0.6);
        p.vel.y = Math.abs(p.vel.y) * 0.3;
      }
      p.mesh.rotation.x += p.spin * dt;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - (p.life / p.max) ** 2;
      return true;
    });
    this.rings = this.rings.filter((r) => {
      r.t += dt;
      const k = r.t / r.max;
      if (k >= 1) {
        this.scene.remove(r.mesh);
        return false;
      }
      r.mesh.scale.setScalar(0.2 + (r.to - 0.2) * (1 - (1 - k) ** 3));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      return true;
    });
  }

  private project(p: THREE.Vector3): [number, number, boolean] {
    const v = p.clone().project(this.camera);
    const w = this.renderer.domElement.clientWidth;
    const h = this.renderer.domElement.clientHeight;
    return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h, v.z < 1];
  }

  private updateLabels() {
    for (const [id, v] of this.players) {
      const p = this.snap?.players.find((x) => x.id === id);
      const big = p?.curses.includes("bigHead");
      const [x, y, ok] = this.project(v3(v.x, v.y, big ? 2.0 : 1.45));
      v.label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      if (!ok) v.label.style.display = "none";
    }
    for (const v of this.enemies.values()) {
      const [x, y, ok] = this.project(v3(v.x, v.y, Number(v.label.dataset.h ?? 1.4)));
      v.label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      v.label.style.display = ok && v.label.innerHTML ? "" : "none";
    }
    const dt = 1 / 60;
    this.popups = this.popups.filter((p) => {
      p.t += dt;
      if (p.t >= p.max) {
        p.el.remove();
        return false;
      }
      const [x, y] = this.project(p.pos.clone().add(new THREE.Vector3(0, p.t * 1.4, 0)));
      p.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${Math.min(1, 0.4 + p.t * 5)})`;
      p.el.style.opacity = String(1 - (p.t / p.max) ** 2);
      return true;
    });
  }
}

const PARTICLE_GEO = new THREE.IcosahedronGeometry(0.08, 0);

function pick<T>(a: T[]): T {
  return a[Math.floor(Math.random() * a.length)];
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
