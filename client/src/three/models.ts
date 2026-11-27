// Mô hình 3D tạo hoàn toàn bằng code (không dùng file asset ngoài) — phong cách "đồ chơi nhựa / kẹo".
// Đơn vị: 1 = 50px của bản đồ game.

import * as THREE from "three";
import type { Skin } from "../../../shared/config";

// ───────── Vật liệu kiểu hoạt hình ─────────

const gradient = (() => {
  const data = new Uint8Array([90, 170, 255]); // 3 bậc sáng → đổ bóng kiểu cel-shading
  const t = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();

export const toon = (color: number, extra: THREE.MeshToonMaterialParameters = {}) =>
  new THREE.MeshToonMaterial({ color, gradientMap: gradient, ...extra });

export const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x2b1d2e, side: THREE.BackSide });

/** Viền đen kiểu hoạt hình: vỏ lật mặt hơi to hơn vật thể. */
function outlined<T extends THREE.Mesh>(mesh: T, k = 0.045): T {
  const shell = new THREE.Mesh(mesh.geometry, OUTLINE);
  shell.scale.setScalar(1 + k);
  shell.userData.outline = true;
  mesh.add(shell);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, outline = 0.045) {
  const m = new THREE.Mesh(geo, mat);
  if (outline) return outlined(m, outline);
  m.castShadow = true;
  return m;
}

// ───────── Mặt ─────────

function eyes(spread = 0.22, size = 0.16, y = 0, z = 0) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const white = mesh(new THREE.SphereGeometry(size, 24, 16), toon(0xffffff), 0.08);
    white.scale.set(1, 1.15, 0.6);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(size * 0.55, 20, 12), new THREE.MeshBasicMaterial({ color: 0x1a1220 }));
    pupil.position.set(0, -size * 0.1, size * 0.8);
    pupil.scale.set(1, 1.1, 0.5);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(size * 0.18, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    shine.position.set(size * 0.22, size * 0.18, size * 1.02);
    white.add(pupil, shine);
    white.position.set(s * spread, y, z);
    g.add(white);
  }
  return g;
}

function cheeks(spread: number, y: number, z: number, r = 0.07) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CircleGeometry(r, 16), new THREE.MeshBasicMaterial({ color: 0xff7fa8, transparent: true, opacity: 0.7 }));
    c.position.set(s * spread, y, z);
    c.rotation.y = s * 0.5;
    g.add(c);
  }
  return g;
}

function feet(color: number, spread = 0.2, y = 0.06) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const f = mesh(new THREE.SphereGeometry(0.13, 16, 10), toon(color));
    f.scale.set(1, 0.6, 1.4);
    f.position.set(s * spread, y, 0.05);
    f.name = s < 0 ? "footL" : "footR";
    g.add(f);
  }
  return g;
}

// ───────── Mũ (mỗi màu người chơi một kiểu cho dễ nhận) ─────────

export type HatKind = "nonla" | "helmet" | "propeller" | "bow";
export const HATS: HatKind[] = ["nonla", "helmet", "propeller", "bow", "nonla", "helmet", "propeller", "bow"];

export function hat(kind: HatKind, color: number) {
  const g = new THREE.Group();
  if (kind === "nonla") {
    const cone = mesh(new THREE.ConeGeometry(0.44, 0.26, 32, 1, true), toon(0xf3d98b, { side: THREE.DoubleSide }), 0.03);
    cone.position.y = 0.16;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 8, 32), toon(color));
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.08;
    g.add(cone, band);
  } else if (kind === "helmet") {
    const dome = mesh(new THREE.SphereGeometry(0.42, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), toon(color));
    const visor = mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.04, 20, 1, false, -Math.PI / 2, Math.PI), toon(0x333344));
    visor.position.set(0, 0.02, 0.32);
    visor.scale.z = 1.4;
    g.add(dome, visor);
  } else if (kind === "propeller") {
    const cap = mesh(new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon(color));
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18), toon(0x444444));
    stick.position.y = 0.36;
    const blade = mesh(new THREE.BoxGeometry(0.6, 0.02, 0.1), toon(0xffe066));
    blade.position.y = 0.45;
    blade.name = "spin";
    g.add(cap, stick, blade);
  } else {
    for (const s of [-1, 1]) {
      const lobe = mesh(new THREE.ConeGeometry(0.13, 0.26, 16), toon(color));
      lobe.rotation.z = (s * Math.PI) / 2;
      lobe.position.x = s * 0.13;
      g.add(lobe);
    }
    g.add(mesh(new THREE.SphereGeometry(0.07, 12, 8), toon(color)));
    g.position.x = 0.22;
    g.rotation.z = -0.4;
  }
  return g;
}

// ───────── Súng xốp đồ chơi ─────────

export function blaster(color = 0xff8a3d) {
  const g = new THREE.Group();
  const body = mesh(new THREE.BoxGeometry(0.22, 0.2, 0.46), toon(color));
  const barrel = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.32, 16), toon(0xffe066));
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.03, 0.36);
  const tip = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 16), toon(0x4fc3f7));
  tip.rotation.x = Math.PI / 2;
  tip.position.set(0, 0.03, 0.54);
  const grip = mesh(new THREE.BoxGeometry(0.14, 0.24, 0.12), toon(0x5b4a6b));
  grip.position.set(0, -0.17, -0.1);
  grip.rotation.x = -0.3;
  const tank = mesh(new THREE.SphereGeometry(0.1, 14, 10), toon(0x81c784));
  tank.position.set(0, 0.17, -0.05);
  g.add(body, barrel, tip, grip, tank);
  return g;
}

// ───────── Nhân vật ─────────

export interface CharacterModel {
  root: THREE.Group; // đặt vị trí + hướng
  body: THREE.Group; // co giãn / lắc lư
  gun: THREE.Group;
  /** Chỗ cầm vũ khí đặc biệt (gà, dép…) thay súng */
  hand: THREE.Group;
}

function character(build: (body: THREE.Group) => { gunAt: THREE.Vector3; footColor: number }): CharacterModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const { gunAt, footColor } = build(body);
  const gun = blaster();
  gun.position.copy(gunAt);
  const hand = new THREE.Group();
  hand.position.copy(gunAt);
  body.add(gun, hand, feet(footColor));
  return { root, body, gun, hand };
}

/** "Kẹo Dẻo": viên kẹo dẻo trong veo, bóng loáng. */
function gummy(color: number, hatKind: HatKind): CharacterModel {
  return character((body) => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const r = 0.52 * Math.sin(Math.PI * (0.08 + t * 0.92)) ** 0.7 * (1 - 0.18 * t) + (t < 0.1 ? 0.02 : 0);
      pts.push(new THREE.Vector2(Math.max(0.001, r), t * 1.25));
    }
    const mat = new THREE.MeshPhysicalMaterial({ color, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1, transmission: 0.3, thickness: 0.6 });
    const shape = mesh(new THREE.LatheGeometry(pts, 40), mat, 0.035);
    shape.position.y = 0.05;
    const gloss = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    gloss.scale.set(0.6, 1.4, 0.4);
    gloss.position.set(-0.22, 0.95, 0.34);
    gloss.rotation.z = 0.5;
    const h = hat(hatKind, new THREE.Color(color).offsetHSL(0.45, 0, 0.05).getHex());
    h.position.y = 1.24;
    body.add(shape, gloss, eyes(0.17, 0.13, 0.8, 0.43), cheeks(0.3, 0.66, 0.43), h);
    return { gunAt: new THREE.Vector3(0.48, 0.5, 0.18), footColor: new THREE.Color(color).multiplyScalar(0.75).getHex() };
  });
}

/** "Bánh Bao": bánh bao trắng, nếp xoắn trên đỉnh, khăn màu người chơi. */
function banhBao(color: number, hatKind: HatKind): CharacterModel {
  return character((body) => {
    const dough = toon(0xfff6e8);
    const bun = mesh(new THREE.SphereGeometry(0.58, 40, 24), dough, 0.035);
    bun.scale.set(1, 0.85, 1);
    bun.position.y = 0.52;
    const pleats = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const p = mesh(new THREE.ConeGeometry(0.09, 0.32, 8), dough, 0.06);
      const a = (i / 10) * Math.PI * 2;
      p.position.set(Math.cos(a) * 0.12, 0.98, Math.sin(a) * 0.12);
      p.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
      pleats.add(p);
    }
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), toon(0xe53935));
    dot.position.y = 1.12;
    const scarf = mesh(new THREE.TorusGeometry(0.47, 0.08, 12, 40), toon(color), 0.06);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 0.28;
    const tail = mesh(new THREE.BoxGeometry(0.14, 0.32, 0.06), toon(color), 0.08);
    tail.position.set(-0.32, 0.16, 0.36);
    tail.rotation.z = 0.35;
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 16, Math.PI), new THREE.MeshBasicMaterial({ color: 0x2b1d2e }));
    mouth.rotation.z = Math.PI;
    mouth.position.set(0, 0.5, 0.56);
    const h = hat(hatKind, color);
    h.position.set(0, 0.95, 0.15);
    body.add(bun, pleats, dot, scarf, tail, eyes(0.19, 0.12, 0.62, 0.52), cheeks(0.32, 0.48, 0.5), mouth, h);
    return { gunAt: new THREE.Vector3(0.55, 0.45, 0.2), footColor: 0xf0dcc0 };
  });
}

export function makeCharacter(skin: Skin, color: number, hatKind: HatKind): CharacterModel {
  return skin === "bun" ? banhBao(color, hatKind) : gummy(color, hatKind);
}

const GHOST_MAT = new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.42, depthWrite: false });

/** Bản hồn ma: trong suốt, không viền, không súng. */
export function makeGhost(skin: Skin, color: number, hatKind: HatKind): CharacterModel {
  const c = makeCharacter(skin, color, hatKind);
  c.gun.visible = false;
  c.root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.userData.outline) o.visible = false;
    else o.material = GHOST_MAT;
    o.castShadow = false;
  });
  return c;
}

// ───────── Quái ─────────

export interface EnemyModel {
  root: THREE.Group;
  body: THREE.Group;
  skin: THREE.MeshToonMaterial; // để nhuộm màu khi bị nhập hồn / boss vận chiêu
  wings: THREE.Object3D[];
}

/** "Cục Cáu": cục thạch có sừng, mặt cau có. */
export function grumpBlob(color = 0x8e5bd6, scale = 1, flying = false): EnemyModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = toon(color);
  const blob = mesh(new THREE.SphereGeometry(0.5, 32, 20), skin);
  blob.scale.set(1.1, 0.8, 1);
  blob.position.y = 0.42;
  body.add(blob);
  for (const s of [-1, 1]) {
    const horn = mesh(new THREE.ConeGeometry(0.09, 0.3, 12), toon(0xfff1c1));
    horn.position.set(s * 0.25, 0.85, 0);
    horn.rotation.z = -s * 0.4;
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: 0x2b1d2e }));
    brow.position.set(s * 0.16, 0.66, 0.42);
    brow.rotation.z = s * 0.45;
    body.add(horn, brow);
  }
  const teeth = new THREE.Group();
  for (let i = -1; i <= 1; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.08, 4), toon(0xffffff));
    t.rotation.x = Math.PI;
    t.position.set(i * 0.08, 0.32, 0.5);
    teeth.add(t);
  }
  body.add(eyes(0.16, 0.1, 0.52, 0.4), teeth);
  const wings: THREE.Object3D[] = [];
  if (flying) {
    for (const s of [-1, 1]) {
      const wing = mesh(new THREE.SphereGeometry(0.28, 16, 8), toon(0xffffff), 0.06);
      wing.scale.set(1, 0.15, 0.6);
      wing.position.set(s * 0.6, 0.6, -0.05);
      wing.userData.side = s;
      wings.push(wing);
      body.add(wing);
    }
  } else {
    body.add(feet(new THREE.Color(color).multiplyScalar(0.7).getHex(), 0.25));
  }
  root.scale.setScalar(scale);
  return { root, body, skin, wings };
}

// ───────── Vũ khí đặc biệt & đạn ─────────

export function chicken() {
  const g = new THREE.Group();
  const body = mesh(new THREE.SphereGeometry(0.28, 20, 14), toon(0xffffff));
  body.scale.set(1, 0.9, 1.2);
  body.position.y = 0.3;
  const head = mesh(new THREE.SphereGeometry(0.16, 16, 12), toon(0xffffff));
  head.position.set(0, 0.55, 0.22);
  const comb = mesh(new THREE.BoxGeometry(0.04, 0.12, 0.16), toon(0xe53935), 0.1);
  comb.position.set(0, 0.72, 0.2);
  const beak = mesh(new THREE.ConeGeometry(0.06, 0.14, 8), toon(0xffb300), 0.1);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.53, 0.4);
  g.add(body, head, comb, beak, eyes(0.08, 0.05, 0.6, 0.33), feet(0xffb300, 0.1, 0.04));
  return g;
}

export function slipper() {
  const g = new THREE.Group();
  const sole = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 20), toon(0x42a5f5), 0.08);
  sole.scale.set(0.7, 1, 1.5);
  const strap = mesh(new THREE.TorusGeometry(0.14, 0.04, 8, 16, Math.PI), toon(0xffeb3b), 0.1);
  strap.position.set(0, 0.03, 0.1);
  g.add(sole, strap);
  return g;
}

export function speaker() {
  const g = new THREE.Group();
  const horn = mesh(new THREE.CylinderGeometry(0.22, 0.07, 0.36, 16, 1, true), toon(0xeeeeee, { side: THREE.DoubleSide }), 0.05);
  horn.rotation.x = Math.PI / 2;
  horn.position.z = 0.2;
  const back = mesh(new THREE.BoxGeometry(0.14, 0.14, 0.16), toon(0x9e9e9e));
  g.add(horn, back);
  return g;
}

export function magnet() {
  const g = new THREE.Group();
  const u = mesh(new THREE.TorusGeometry(0.15, 0.06, 8, 16, Math.PI), toon(0xe53935), 0.08);
  u.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  u.position.z = 0.2;
  for (const s of [-1, 1]) {
    const tip = mesh(new THREE.BoxGeometry(0.12, 0.12, 0.08), toon(0xeeeeee), 0.08);
    tip.position.set(s * 0.15, 0, 0.36);
    g.add(tip);
  }
  g.add(u);
  return g;
}

export function glowBall(color: number, r = 0.12) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color })));
  const halo = new THREE.Mesh(new THREE.SphereGeometry(r * 1.8, 12, 8), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false }));
  g.add(halo);
  return g;
}

// ───────── Cảnh vật ─────────

export function giftCrate() {
  const g = new THREE.Group();
  const box = mesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), toon(0xffd54f));
  box.position.y = 0.25;
  const r1 = mesh(new THREE.BoxGeometry(0.62, 0.52, 0.12), toon(0xe53935), 0);
  r1.position.y = 0.25;
  const r2 = r1.clone();
  r2.rotation.y = Math.PI / 2;
  const bow = hat("bow", 0xe53935);
  bow.position.set(0, 0.55, 0);
  bow.rotation.set(0, 0, 0);
  g.add(box, r1, r2, bow);
  return g;
}

export function tombstone() {
  const g = new THREE.Group();
  const stone = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 20, 1, false, 0, Math.PI), toon(0xb0bec5));
  stone.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  stone.position.y = 0.3;
  const base = mesh(new THREE.BoxGeometry(0.6, 0.3, 0.16), toon(0xb0bec5));
  base.position.y = 0.15;
  const cross = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.02), new THREE.MeshBasicMaterial({ color: 0x546e7a }));
  cross.position.set(0, 0.32, 0.09);
  const cross2 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: 0x546e7a }));
  cross2.position.set(0, 0.36, 0.09);
  g.add(stone, base, cross, cross2);
  return g;
}

export function warningX() {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xff1744, transparent: true, opacity: 0.85 });
  for (const a of [Math.PI / 4, -Math.PI / 4]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.16), mat);
    bar.rotation.y = a;
    bar.position.y = 0.03;
    g.add(bar);
  }
  g.userData.mat = mat;
  return g;
}

/** Sàn ô vuông pastel kiểu sàn chơi trẻ em, mép là dải kẹo trắng hồng. */
export function ground(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d")!;
  const cols = ["#9be7a0", "#8fdc95"];
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      x.fillStyle = cols[(i + j) % 2];
      x.fillRect(i * 64, j * 64, 64, 64);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(w / 4, h / 4);
  tex.magFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  const side = toon(0x7fcf86);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, h), [side, side, toon(0xffffff, { map: tex }), toon(0x6dbb73), side, side]);
  m.position.set(w / 2, -0.3, h / 2);
  m.receiveShadow = true;
  const g = new THREE.Group();
  g.add(m);
  const n = Math.round(((w + h) * 2) / 0.8);
  const ball = new THREE.SphereGeometry(0.32, 12, 8);
  const pink = toon(0xff6f91);
  const white = toon(0xffffff);
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 2 * (w + h);
    let px: number;
    let pz: number;
    if (t < w) [px, pz] = [t, 0];
    else if (t < w + h) [px, pz] = [w, t - w];
    else if (t < 2 * w + h) [px, pz] = [w - (t - w - h), h];
    else [px, pz] = [0, h - (t - 2 * w - h)];
    const b = new THREE.Mesh(ball, i % 2 ? white : pink);
    b.position.set(px, 0.05, pz);
    b.castShadow = true;
    g.add(b);
  }
  return g;
}

/** Cột chướng ngại: khối kẹo xếp chồng. */
export function candyPillar(r: number, colors = [0xff8fab, 0xffd166, 0x8ecae6]) {
  const g = new THREE.Group();
  let y = 0;
  colors.forEach((col, i) => {
    const hgt = 0.55 - i * 0.08;
    const rr = r * (1 - i * 0.18);
    const m = mesh(new THREE.CylinderGeometry(rr, rr * 1.05, hgt, 28), toon(col));
    m.position.y = y + hgt / 2;
    y += hgt;
    g.add(m);
    const s = new THREE.Mesh(new THREE.TorusGeometry(rr * 1.01, 0.04, 6, 32), toon(0xffffff));
    s.rotation.x = Math.PI / 2;
    s.position.y = y - 0.06;
    g.add(s);
  });
  const top = mesh(new THREE.SphereGeometry(r * 0.35, 16, 12), toon(0xff5d8f));
  top.position.y = y + r * 0.15;
  g.add(top);
  return g;
}

/** Hố: lỗ đen có viền sọc cảnh báo đỏ trắng. */
export function pit(r: number) {
  const g = new THREE.Group();
  const hole = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: 0x120a1a }));
  hole.rotation.x = -Math.PI / 2;
  hole.position.y = 0.01;
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.6, 1.5, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0x24152e, side: THREE.BackSide }));
  inner.position.y = -0.74;
  g.add(hole, inner);
  const segs = 20;
  for (let i = 0; i < segs; i++) {
    const seg = mesh(new THREE.TorusGeometry(r + 0.08, 0.12, 8, 6, (Math.PI * 2) / segs), toon(i % 2 ? 0xffffff : 0xff3b3b), 0);
    seg.rotation.x = -Math.PI / 2;
    seg.rotation.z = (i / segs) * Math.PI * 2;
    seg.position.y = 0.05;
    g.add(seg);
  }
  return g;
}

export function lollipopTree(color = 0xff9ecd) {
  const g = new THREE.Group();
  const stick = mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8), toon(0xffffff));
  stick.position.y = 0.7;
  const top = mesh(new THREE.SphereGeometry(0.55, 24, 16), toon(color));
  top.position.y = 1.6;
  const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.05, 8, 32), toon(0xffffff));
  swirl.position.set(0, 1.6, 0.42);
  g.add(stick, top, swirl);
  return g;
}

export function cloud() {
  const g = new THREE.Group();
  const mat = toon(0xffffff);
  for (const [x, y, z, s] of [
    [0, 0, 0, 1],
    [0.9, -0.1, 0.1, 0.75],
    [-0.9, -0.15, 0, 0.7],
    [0.4, 0.4, -0.1, 0.7],
  ]) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(s, 18, 12), mat);
    p.position.set(x, y, z);
    g.add(p);
  }
  return g;
}

/** Một viên gạch bông (vòng Sàn Gạch Bông). */
export function floorTile(size: number, checker: boolean) {
  const g = new THREE.Group();
  const top = toon(checker ? 0xffe0b2 : 0xfff3e0);
  const box = mesh(new THREE.BoxGeometry(size * 0.94, 0.4, size * 0.94), [toon(0xa1887f), toon(0xa1887f), top, toon(0x8d6e63), toon(0xa1887f), toon(0xa1887f)] as unknown as THREE.Material, 0);
  box.position.y = -0.2;
  box.receiveShadow = true;
  const flower = new THREE.Mesh(new THREE.CircleGeometry(size * 0.16, 16), new THREE.MeshBasicMaterial({ color: 0x4db6ac }));
  flower.rotation.x = -Math.PI / 2;
  flower.position.y = 0.005;
  const center = new THREE.Mesh(new THREE.CircleGeometry(size * 0.06, 12), new THREE.MeshBasicMaterial({ color: 0xf06292 }));
  center.rotation.x = -Math.PI / 2;
  center.position.y = 0.01;
  g.add(box, flower, center);
  g.userData.top = top;
  return g;
}

/** Đảo tròn (chung kết): bờ cát + cỏ, co lại bằng cách scale theo X/Z. */
export function island(r: number) {
  const g = new THREE.Group();
  const sand = mesh(new THREE.CylinderGeometry(r, r * 0.92, 0.8, 64), toon(0xffe082), 0);
  sand.position.y = -0.4;
  sand.receiveShadow = true;
  const grass = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r * 0.88, 0.05, 64), toon(0x9be7a0));
  grass.position.y = 0.01;
  grass.receiveShadow = true;
  const foam = new THREE.Mesh(new THREE.RingGeometry(r * 0.97, r * 1.06, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
  foam.rotation.x = -Math.PI / 2;
  foam.position.y = -0.22;
  g.add(sand, grass, foam);
  return g;
}

export function water(w: number, h: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 1, 1), toon(0x4fc3f7, { transparent: true, opacity: 0.92 }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = -0.25;
  m.receiveShadow = true;
  return m;
}
