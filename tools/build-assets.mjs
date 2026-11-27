// Chuyển asset Unity của Gunner 1 thành spritesheet nhỏ gọn cho web.
//
//   npm run assets -- <đường dẫn tới thư mục Assets của Gunner 1>
//
// Ảnh gốc mỗi khung 2048×2048 nhưng nhân vật chỉ chiếm một góc → cắt phần trong suốt,
// thu nhỏ, ghép mỗi animation thành một spritesheet (mọi animation của một nhân vật dùng chung tâm),
// rồi sinh client/src/assets.gen.ts để client biết khung/animation nào nằm ở đâu.

import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const SRC = process.argv[2];
if (!SRC) {
  console.error("Cách dùng: npm run assets -- <thư mục Assets của Gunner 1>");
  process.exit(1);
}
const ANIM = path.join(SRC, "_Animation");
const OUT_GFX = path.resolve("client/public/gfx");
const OUT_SFX = path.resolve("client/public/sfx");
const OUT_TS = path.resolve("client/src/assets.gen.ts");

/** Ảnh xuất ra ở độ phân giải gấp đôi kích thước hiển thị → nét khi zoom / màn hình HiDPI. */
const RES = 2;

/** Màu tóc của từng người chơi — khớp với PLAYER_COLORS trong shared/config.ts */
const PLAYER_COLORS = [0x4fc3f7, 0xffb74d, 0x81c784, 0xf06292, 0xba68c8, 0xfff176];

const seq = (dir, prefix, idx) => idx.map((i) => path.join(dir, `${prefix}${i}.png`));
const range = (n) => [...Array(n).keys()];

const CHARACTERS = {
  player: {
    dir: "_Sprites/Player",
    refAnim: "idle",
    refHeight: 58, // chiều cao hiển thị (px trong game) của animation tham chiếu
    anims: {
      idle: { files: seq("", "idle_", range(6)), fps: 8, loop: true },
      walk: { files: seq("", "walk_", range(8)), fps: 14, loop: true },
      walkLeft: { files: seq("", "walk_left_", range(8)), fps: 14, loop: true },
      death: { files: seq("", "death_", range(10)), fps: 16, loop: false },
    },
    recolor: true,
  },
  grunt: {
    dir: "_Sprites/Enemy_1",
    refAnim: "idle",
    refHeight: 46,
    anims: {
      idle: { files: seq("", "idle_", range(6)), fps: 8, loop: true },
      walk: { files: seq("", "walk_", range(8)), fps: 14, loop: true },
      death: { files: seq("", "death_", range(10)), fps: 20, loop: false },
    },
  },
  shooter: {
    dir: "_Sprites/Enemy_2",
    refAnim: "fly",
    refHeight: 44,
    anims: {
      fly: { files: seq("", "fly_", [0, 1, 2, 4, 5]), fps: 12, loop: true },
      death: { files: seq("", "death_", range(4)), fps: 10, loop: false },
    },
  },
  boss: {
    dir: "_Sprites/Boss",
    refAnim: "walk",
    refHeight: 118,
    anims: {
      walk: { files: seq("", "walk_", range(8)), fps: 12, loop: true },
      roll: { files: seq("", "roll_", range(5)), fps: 18, loop: true },
      windup: {
        files: ["jumpStart_1", "fall_0", "fall_1", "fall_2", "fall_3", "fall_4", "jumpStart_0", "jumpEnd_0"].map((f) => `${f}.png`),
        fps: 12,
        loop: true,
      },
      cast: { files: ["hit_2.png", "hit_1.png", "hit_0.png"], fps: 8, loop: true },
      death: { files: seq("", "death_", range(10)), fps: 14, loop: false },
    },
  },
  xsign: {
    dir: "_Sprites/Xsign",
    refAnim: "x",
    refHeight: 40,
    anims: { x: { files: [1, 2, 3, 4, 5].map((i) => `xsign ${i}.png`), fps: 10, loop: false } },
  },
  explosion: {
    dir: "_Sprites/Weapon/HitSprites",
    refAnim: "boom",
    refHeight: 40,
    pixelArt: true,
    anims: { boom: { files: range(6).map((i) => `explosion${i + 1}.png`), fps: 24, loop: false } },
  },
};

/** Ảnh đơn: [tên, file nguồn, kích thước hiển thị theo cạnh dài] */
const SINGLES = [
  ["weapon", "_Sprites/Weapon/weaponR1.png", 48],
  ["bullet", "_Sprites/Weapon/bullet.png", 18],
  ["muzzle", "_Sprites/Weapon/muzzle.png", 30],
  ["rock1", "Map/Map_1/rock1.png", 120],
  ["rock2", "Map/Map_1/rock2.png", 120],
  ["rock3", "Map/Map_1/rock3.png", 120],
  ["groundSpots", "Map/Map_1/ground2_white.png", 512, { noTrim: true }],
  ["groundBlob", "Map/Map_1/ground3_white.png", 220],
];

const SOUNDS = [
  ["shot", "_Audio/Fireball.wav"],
  ["enemyDeath", "_Audio/Hit.wav"],
  ["impact", "_Audio/musket-explosion-6383.mp3"],
  ["gameOver", "_Audio/GameOver.wav"],
  ["explosion", "_Audio/Explosion.wav"],
  ["enemyShot", "_Audio/toy-pistol-82582.mp3"],
];

// ───────────────────────────── Tiện ích ảnh ─────────────────────────────

async function readRaw(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function alphaBBox({ data, width, height }, threshold = 8) {
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (data[row + x * 4 + 3] > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { minX, minY, maxX, maxY };
}

const union = (a, b) =>
  !a ? b : !b ? a : { minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) };

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

/** Đổi màu tóc xanh dương (hue ~215–260°) sang màu của người chơi, giữ nguyên độ sáng tối. */
function recolorHair(data, color) {
  const [th, ts, tl] = rgbToHsl((color >> 16) & 255, (color >> 8) & 255, color & 255);
  const out = Buffer.from(data);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] < 8) continue;
    const [h, s, l] = rgbToHsl(out[i], out[i + 1], out[i + 2]);
    if (h < 215 || h > 262 || s < 0.3) continue;
    // Tóc gốc sáng ~0.6; dời độ sáng theo màu đích để màu vàng/cam không bị xỉn
    const nl = Math.max(0, Math.min(1, l + (tl - 0.62) * 0.9));
    const [r, g, b] = hslToRgb(th, Math.min(1, Math.max(s, ts) * 0.95), nl);
    out[i] = r; out[i + 1] = g; out[i + 2] = b;
  }
  return out;
}

// ───────────────────────────── Nhân vật ─────────────────────────────

async function buildCharacter(key, def) {
  const dir = path.join(ANIM, def.dir);
  const animNames = Object.keys(def.anims);
  const raws = {};
  const boxes = {};
  for (const name of animNames) {
    raws[name] = [];
    let animBox = null;
    for (const f of def.anims[name].files) {
      const raw = await readRaw(path.join(dir, f));
      raws[name].push(raw);
      animBox = union(animBox, alphaBBox(raw));
    }
    boxes[name] = animBox;
  }

  // Tỉ lệ thu nhỏ + tâm nhân vật lấy theo animation tham chiếu (vd. idle cao 58px trong game).
  // Mọi animation dùng chung tỉ lệ và tâm này → đổi animation không bị "giật" vị trí.
  const refBox = boxes[def.refAnim];
  const scale = (def.refHeight * RES) / (refBox.maxY - refBox.minY + 1);
  const cx = (refBox.minX + refBox.maxX) / 2;
  const cy = (refBox.minY + refBox.maxY) / 2;
  const pad = 2;
  const variants = def.recolor ? PLAYER_COLORS.map((c, i) => [`${key}${i}`, c]) : [[key, null]];

  // Mỗi animation một spritesheet riêng (khung riêng): animation chết bay vọt lên cao
  // không làm phình khung của animation đứng/đi.
  const anims = {};
  for (const name of animNames) {
    const box = boxes[name];
    const srcW = box.maxX - box.minX + 1;
    const srcH = box.maxY - box.minY + 1;
    const fw = Math.ceil(srcW * scale) + pad * 2;
    const fh = Math.ceil(srcH * scale) + pad * 2;
    const frames = [];
    for (const raw of raws[name]) {
      frames.push(
        await sharp(raw.data, { raw: { width: raw.width, height: raw.height, channels: 4 } })
          .extract({ left: box.minX, top: box.minY, width: srcW, height: srcH })
          .resize(fw - pad * 2, fh - pad * 2, { fit: "fill", kernel: def.pixelArt ? "nearest" : "lanczos3" })
          .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .raw()
          .toBuffer(),
      );
    }
    const cols = Math.min(frames.length, 8);
    const rows = Math.ceil(frames.length / cols);
    for (const [vname, color] of variants) {
      await sharp({ create: { width: cols * fw, height: rows * fh, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite(
          frames.map((f, i) => ({
            input: color === null ? f : recolorHair(f, color),
            raw: { width: fw, height: fh, channels: 4 },
            left: (i % cols) * fw,
            top: Math.floor(i / cols) * fh,
          })),
        )
        .png({ compressionLevel: 9 })
        .toFile(path.join(OUT_GFX, `${vname}_${name}.png`));
    }
    anims[name] = {
      file: `gfx/${key}${def.recolor ? "{i}" : ""}_${name}.png`,
      frameWidth: fw,
      frameHeight: fh,
      frames: frames.length,
      fps: def.anims[name].fps,
      loop: def.anims[name].loop,
      origin: { x: +(((cx - box.minX) * scale + pad) / fw).toFixed(4), y: +(((cy - box.minY) * scale + pad) / fh).toFixed(4) },
    };
    console.log(`  ${key}.${name}: ${frames.length} khung ${fw}×${fh}${def.recolor ? ` × ${PLAYER_COLORS.length} màu` : ""}`);
  }
  return { variants: def.recolor ? PLAYER_COLORS.length : 1, anims };
}

async function buildSingle([key, file, size, opts = {}]) {
  const src = path.join(ANIM, file);
  let img = sharp(src).ensureAlpha();
  if (!opts.noTrim) {
    const box = alphaBBox(await readRaw(src));
    img = sharp(src).ensureAlpha().extract({ left: box.minX, top: box.minY, width: box.maxX - box.minX + 1, height: box.maxY - box.minY + 1 });
  }
  const buf = await img.png().toBuffer();
  const meta = await sharp(buf).metadata();
  const long = Math.max(meta.width, meta.height);
  const w = Math.round((meta.width / long) * size * RES);
  const h = Math.round((meta.height / long) * size * RES);
  await sharp(buf).resize(w, h).png({ compressionLevel: 9 }).toFile(path.join(OUT_GFX, `${key}.png`));
  console.log(`  ${key}: ${w}×${h}`);
  return { file: `gfx/${key}.png`, width: w, height: h };
}

// ───────────────────────────── Chạy ─────────────────────────────

await rm(OUT_GFX, { recursive: true, force: true });
await rm(OUT_SFX, { recursive: true, force: true });
await mkdir(OUT_GFX, { recursive: true });
await mkdir(OUT_SFX, { recursive: true });

console.log("Nhân vật:");
const characters = {};
for (const [key, def] of Object.entries(CHARACTERS)) characters[key] = await buildCharacter(key, def);

console.log("Ảnh đơn:");
const images = {};
for (const s of SINGLES) images[s[0]] = await buildSingle(s);

// Tâm ngắm làm con trỏ chuột (CSS cursor, 32×32)
await sharp(path.join(ANIM, "_Sprites/Weapon/crosshair.png")).resize(32, 32).png().toFile(path.join(OUT_GFX, "crosshair.png"));

console.log("Âm thanh:");
const sounds = {};
for (const [key, file] of SOUNDS) {
  const ext = path.extname(file);
  await copyFile(path.join(SRC, file), path.join(OUT_SFX, `${key}${ext}`));
  sounds[key] = `sfx/${key}${ext}`;
  console.log(`  ${key} ← ${file}`);
}

const manifest = { res: RES, characters, images, sounds };
await writeFile(
  OUT_TS,
  `// TỰ SINH bởi tools/build-assets.mjs — đừng sửa tay. Chạy lại: npm run assets -- <Assets Gunner 1>\n` +
    `export const ASSETS = ${JSON.stringify(manifest, null, 2)} as const;\n`,
);
console.log(`\nXong → ${path.relative(process.cwd(), OUT_GFX)}, ${path.relative(process.cwd(), OUT_SFX)}, ${path.relative(process.cwd(), OUT_TS)}`);
