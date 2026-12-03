// Thay nhân vật + chướng ngại vật bằng sprite CC0 của Kenney (www.kenney.nl).
//
//   npm run assets:kenney -- <thư mục chứa 2 bộ đã giải nén>
//
// Thư mục đó cần có:
//   toon/   ← https://opengameart.org/sites/default/files/kenney_toonCharacters1.zip
//   redux/  ← https://opengameart.org/sites/default/files/Platformer%20Pack%20Redux%20%28360%20assets%29.zip
//
// Chạy SAU `npm run assets` (Gunner 1): script này chỉ ghi đè người chơi, quái, boss và đá;
// các thứ khác (súng, đạn, nổ, dấu X, âm thanh) giữ nguyên trong client/src/assets.gen.ts.

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const SRC = process.argv[2];
if (!SRC) {
  console.error("Cách dùng: npm run assets:kenney -- <thư mục chứa toon/ và redux/>");
  process.exit(1);
}
const OUT_GFX = path.resolve("client/public/gfx");
const OUT_TS = path.resolve("client/src/assets.gen.ts");
const RES = 2;

const toon = (who, pose) => {
  const dir = { femaleAdventurer: "Female adventurer", maleAdventurer: "Male adventurer", femalePerson: "Female person", malePerson: "Male person", robot: "Robot", zombie: "Zombie" }[who];
  return path.join(SRC, "toon", dir, "PNG", "Poses HD", `character_${who}_${pose}.png`);
};
const redux = (f) => path.join(SRC, "redux", "PNG", f);
const walk = (who) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => toon(who, `walk${i}`));

/**
 * Đổi màu một dải hue (độ) sang hue khác, giữ độ sáng tối.
 * Dùng để mỗi người chơi mặc áo đúng màu của mình, boss thành zombie đỏ.
 */
const shift = (from, to, toHue, minSat = 0.2, satMul = 1, lightAdd = 0) => ({ from, to, toHue, minSat, satMul, lightAdd });

/** Người chơi: 6 nhân vật khác nhau, áo theo màu PLAYER_COLORS (xanh dương, cam, xanh lá, hồng, tím, vàng). */
const PLAYERS = [
  { who: "femaleAdventurer", shifts: [] },
  { who: "malePerson", shifts: [] },
  { who: "maleAdventurer", shifts: [] },
  { who: "femalePerson", shifts: [shift(90, 175, 330, 0.25, 1, 0.08)] },
  { who: "robot", shifts: [shift(185, 235, 275, 0.12, 1.6)] },
  { who: "maleAdventurer", shifts: [shift(90, 175, 50, 0.25, 1.1, 0.12)] },
];

const playerAnims = (who) => ({
  idle: { files: [toon(who, "idle")], fps: 1, loop: true },
  walk: { files: walk(who), fps: 14, loop: true },
  walkLeft: { files: walk(who), fps: 14, loop: true, flop: true },
  death: { files: [toon(who, "hit"), toon(who, "fallDown"), toon(who, "down")], fps: 8, loop: false },
  roll: { files: [toon(who, "duck")], fps: 1, loop: true },
  // Biểu cảm 1–4: 😂 nhảy cẫng · 😡 đá chân · 🙏 vừa nói vừa chìa tay · 💀 nằm vật ra
  emote0: { files: [toon(who, "cheer0"), toon(who, "cheer1")], fps: 6, loop: true },
  emote1: { files: [toon(who, "kick"), toon(who, "attackKick")], fps: 5, loop: true },
  emote2: { files: [toon(who, "talk"), toon(who, "show")], fps: 4, loop: true },
  emote3: { files: [toon(who, "down")], fps: 1, loop: true },
});

/** Quái nhỏ từ Platformer Redux (ảnh gốc quay trái → lật lại). */
const redEnemy = (refAnim, refHeight, anims) => ({ refAnim, refHeight, flop: true, bottomAlign: true, anims });
const en = (n) => redux(`Enemies/${n}.png`);

const CHARACTERS = {
  grunt: {
    refAnim: "idle",
    refHeight: 50,
    anims: {
      idle: { files: [toon("zombie", "idle"), toon("zombie", "hold")], fps: 2, loop: true },
      walk: { files: walk("zombie"), fps: 12, loop: true },
      death: { files: [toon("zombie", "hit"), toon("zombie", "fallDown"), toon("zombie", "down")], fps: 10, loop: false },
    },
  },
  shooter: {
    refAnim: "fly",
    refHeight: 34,
    flop: true, // ảnh Platformer Redux quay mặt sang trái, game cần mặc định quay phải
    bottomAlign: true,
    anims: {
      fly: { files: [redux("Enemies/bee.png"), redux("Enemies/bee_move.png")], fps: 12, loop: true },
      death: { files: [redux("Enemies/bee_dead.png")], fps: 4, loop: false },
    },
  },
  frog: redEnemy("idle", 30, {
    idle: { files: [en("frog")], fps: 1, loop: true },
    leap: { files: [en("frog_move")], fps: 1, loop: true },
    death: { files: [en("frog_dead")], fps: 1, loop: false },
  }),
  snail: redEnemy("walk", 30, {
    walk: { files: [en("snail"), en("snail_move")], fps: 4, loop: true },
    shell: { files: [en("snail_shell")], fps: 1, loop: true },
    death: { files: [en("snail_shell")], fps: 1, loop: false },
  }),
  slime: redEnemy("walk", 30, {
    walk: { files: [en("slimeGreen"), en("slimeGreen_move")], fps: 5, loop: true },
    death: { files: [en("slimeGreen_hit"), en("slimeGreen_dead")], fps: 8, loop: false },
  }),
  slimelet: redEnemy("walk", 18, {
    walk: { files: [en("slimeBlue"), en("slimeBlue_move")], fps: 8, loop: true },
    death: { files: [en("slimeBlue_hit"), en("slimeBlue_dead")], fps: 10, loop: false },
  }),
  boss: {
    refAnim: "walk",
    refHeight: 118,
    shifts: [shift(120, 200, 2, 0.15, 1.1, -0.04)], // da zombie xanh → đỏ
    anims: {
      walk: { files: walk("zombie"), fps: 10, loop: true },
      roll: { files: [0, 1, 2].map((i) => toon("zombie", `run${i}`)), fps: 14, loop: true },
      windup: { files: [toon("zombie", "attack0"), toon("zombie", "attack1")], fps: 8, loop: true },
      cast: { files: [toon("zombie", "cheer0"), toon("zombie", "cheer1")], fps: 6, loop: true },
      death: { files: [toon("zombie", "hit"), toon("zombie", "fallDown"), toon("zombie", "down")], fps: 6, loop: false },
    },
  },
};

/** Chướng ngại vật (cột) trên bản đồ: [tên, file, cạnh dài khi hiển thị] */
const SINGLES = [
  ["rock1", redux("Tiles/rock.png"), 120],
  ["rock2", redux("Tiles/bush.png"), 120],
  ["rock3", redux("Tiles/boxCrate.png"), 100],
  ["cactus", redux("Tiles/cactus.png"), 120], // sa mạc
  ["crateTnt", redux("Tiles/boxExplosive.png"), 100], // hang dung nham
];

/**
 * Súng lục + đạn vẽ bằng SVG theo kiểu phẳng của Kenney (màu khối, viền đậm mềm, vệt sáng).
 * Ảnh súng hướng sang phải, báng ở ~30% bên trái (khớp setOrigin(0.3, 0.5) trong GameScene).
 */
const OUTLINE = "#2d3142";
const VECTORS = [
  [
    "weapon",
    48,
    `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="48" viewBox="0 0 96 48">
      <g stroke="${OUTLINE}" stroke-width="3.5" stroke-linejoin="round">
        <path d="M18 22 h16 l-3 20 a3 3 0 0 1 -3 3 h-10 a3 3 0 0 1 -3 -3.5 z" fill="#a0603a"/>
        <path d="M34 26 q4 10 12 6" fill="none"/>
        <rect x="74" y="13" width="16" height="10" rx="3" fill="#4a5568"/>
        <rect x="10" y="9" width="68" height="17" rx="6" fill="#8fa3bf"/>
      </g>
      <rect x="15" y="12" width="56" height="4" rx="2" fill="#fff" opacity="0.45"/>
      <rect x="22" y="20" width="3" height="3" rx="1" fill="${OUTLINE}" opacity="0.5"/>
      <rect x="30" y="20" width="3" height="3" rx="1" fill="${OUTLINE}" opacity="0.5"/>
      <rect x="21" y="27" width="9" height="3" rx="1.5" fill="#c98455"/>
    </svg>`,
  ],
  [
    "bullet",
    18,
    `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
      <circle cx="18" cy="18" r="15" fill="#ffb74d" opacity="0.35"/>
      <circle cx="18" cy="18" r="9" fill="#ffd54f" stroke="#f57c00" stroke-width="3"/>
      <circle cx="15" cy="15" r="3" fill="#fff" opacity="0.8"/>
    </svg>`,
  ],
];

// ───────────────────────────── Tiện ích ảnh ─────────────────────────────

async function readRaw(file, { flop = false, shifts = [] } = {}) {
  let img = sharp(file).ensureAlpha();
  if (flop) img = img.flop();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { data: shifts.length ? hueShift(data, shifts) : data, width: info.width, height: info.height };
}

function alphaBBox({ data, width, height }, threshold = 8) {
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > threshold) {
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

function hueShift(data, shifts) {
  const out = Buffer.from(data);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] < 8) continue;
    const [h, s, l] = rgbToHsl(out[i], out[i + 1], out[i + 2]);
    const sh = shifts.find((x) => h >= x.from && h <= x.to && s >= x.minSat);
    if (!sh) continue;
    const [r, g, b] = hslToRgb(sh.toHue, Math.min(1, s * sh.satMul), Math.max(0, Math.min(1, l + sh.lightAdd)));
    out[i] = r; out[i + 1] = g; out[i + 2] = b;
  }
  return out;
}

/** Ghép ảnh khác cỡ vào cùng một khung (căn giữa, chạm đáy) — ảnh Platformer Redux mỗi file một cỡ. */
function toCommonCanvas(raws) {
  const W = Math.max(...raws.map((r) => r.width));
  const H = Math.max(...raws.map((r) => r.height));
  return raws.map((r) => {
    if (r.width === W && r.height === H) return r;
    const data = Buffer.alloc(W * H * 4);
    const ox = Math.floor((W - r.width) / 2);
    const oy = H - r.height;
    for (let y = 0; y < r.height; y++) r.data.copy(data, ((y + oy) * W + ox) * 4, y * r.width * 4, (y + 1) * r.width * 4);
    return { data, width: W, height: H };
  });
}

// ───────────────────────────── Nhân vật ─────────────────────────────

/** variants: [[tên file, các lần đổi màu]] — mọi biến thể phải cùng cỡ ảnh gốc (khung dùng chung). */
async function buildCharacter(key, def, variants) {
  const names = Object.keys(def.anims);
  // raws[variant][anim] = các khung
  const raws = [];
  for (const [, shifts, anims] of variants) {
    const byAnim = {};
    for (const name of names) {
      const a = (anims ?? def.anims)[name];
      const list = [];
      for (const f of a.files) list.push(await readRaw(f, { flop: !!def.flop !== !!a.flop, shifts }));
      byAnim[name] = list;
    }
    raws.push(byAnim);
  }
  if (def.bottomAlign) {
    // Tất cả khung (mọi animation) về chung một khung → tâm không nhảy khi đổi animation
    const all = toCommonCanvas(raws.flatMap((v) => names.flatMap((n) => v[n])));
    let i = 0;
    for (const v of raws) for (const n of names) v[n] = v[n].map(() => all[i++]);
  }

  // Khung bao của mỗi animation = hợp mọi biến thể (6 nhân vật người chơi dùng chung khung)
  const boxes = {};
  for (const name of names) boxes[name] = raws.reduce((acc, v) => v[name].reduce((b, r) => union(b, alphaBBox(r)), acc), null);
  const refBox = boxes[def.refAnim];
  const scale = (def.refHeight * RES) / (refBox.maxY - refBox.minY + 1);
  const cx = (refBox.minX + refBox.maxX) / 2;
  const cy = (refBox.minY + refBox.maxY) / 2;
  const pad = 2;

  const anims = {};
  for (const name of names) {
    const box = boxes[name];
    const srcW = box.maxX - box.minX + 1;
    const srcH = box.maxY - box.minY + 1;
    const fw = Math.ceil(srcW * scale) + pad * 2;
    const fh = Math.ceil(srcH * scale) + pad * 2;
    let count = 0;
    for (let vi = 0; vi < variants.length; vi++) {
      const frames = [];
      for (const raw of raws[vi][name]) {
        frames.push(
          await sharp(raw.data, { raw: { width: raw.width, height: raw.height, channels: 4 } })
            .extract({ left: box.minX, top: box.minY, width: srcW, height: srcH })
            .resize(fw - pad * 2, fh - pad * 2, { fit: "fill", kernel: "lanczos3" })
            .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } })
            .raw()
            .toBuffer(),
        );
      }
      count = frames.length;
      const cols = Math.min(frames.length, 8);
      const rows = Math.ceil(frames.length / cols);
      await sharp({ create: { width: cols * fw, height: rows * fh, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite(frames.map((f, i) => ({ input: f, raw: { width: fw, height: fh, channels: 4 }, left: (i % cols) * fw, top: Math.floor(i / cols) * fh })))
        .png({ compressionLevel: 9 })
        .toFile(path.join(OUT_GFX, `${variants[vi][0]}_${name}.png`));
    }
    const a = def.anims[name];
    anims[name] = {
      file: `gfx/${key}${variants.length > 1 ? "{i}" : ""}_${name}.png`,
      frameWidth: fw,
      frameHeight: fh,
      frames: count,
      fps: a.fps,
      loop: a.loop,
      origin: { x: +(((cx - box.minX) * scale + pad) / fw).toFixed(4), y: +(((cy - box.minY) * scale + pad) / fh).toFixed(4) },
    };
    console.log(`  ${key}.${name}: ${count} khung ${fw}×${fh}${variants.length > 1 ? ` × ${variants.length}` : ""}`);
  }
  return { variants: variants.length, anims };
}

async function buildSingle([key, file, size]) {
  const raw = await readRaw(file);
  const box = alphaBBox(raw);
  const buf = await sharp(file).ensureAlpha().extract({ left: box.minX, top: box.minY, width: box.maxX - box.minX + 1, height: box.maxY - box.minY + 1 }).png().toBuffer();
  const meta = await sharp(buf).metadata();
  const long = Math.max(meta.width, meta.height);
  const w = Math.round((meta.width / long) * size * RES);
  const h = Math.round((meta.height / long) * size * RES);
  await sharp(buf).resize(w, h).png({ compressionLevel: 9 }).toFile(path.join(OUT_GFX, `${key}.png`));
  console.log(`  ${key}: ${w}×${h}`);
  return { file: `gfx/${key}.png`, width: w, height: h };
}

// ───────────────────────────── Chạy ─────────────────────────────

const src = await readFile(OUT_TS, "utf8");
const json = src.slice(src.indexOf("{"), src.lastIndexOf("}") + 1);
const manifest = JSON.parse(json);

console.log("Nhân vật (Kenney):");
const playerDef = { refAnim: "idle", refHeight: 58, anims: playerAnims(PLAYERS[0].who) };
manifest.characters.player = await buildCharacter(
  "player",
  playerDef,
  PLAYERS.map((p, i) => [`player${i}`, p.shifts, playerAnims(p.who)]),
);
for (const [key, def] of Object.entries(CHARACTERS)) manifest.characters[key] = await buildCharacter(key, def, [[key, def.shifts ?? []]]);

console.log("Chướng ngại vật:");
for (const s of SINGLES) manifest.images[s[0]] = await buildSingle(s);

console.log("Súng & đạn (SVG):");
for (const [key, size, svg] of VECTORS) {
  const meta = await sharp(Buffer.from(svg)).metadata();
  const long = Math.max(meta.width, meta.height);
  const w = Math.round((meta.width / long) * size * RES);
  const h = Math.round((meta.height / long) * size * RES);
  await sharp(Buffer.from(svg), { density: 300 }).resize(w, h).png({ compressionLevel: 9 }).toFile(path.join(OUT_GFX, `${key}.png`));
  manifest.images[key] = { file: `gfx/${key}.png`, width: w, height: h };
  console.log(`  ${key}: ${w}×${h}`);
}

await writeFile(
  OUT_TS,
  `// TỰ SINH bởi tools/build-assets.mjs + tools/build-kenney.mjs — đừng sửa tay.\n` +
    `// Nhân vật & chướng ngại vật: Kenney (CC0, www.kenney.nl). Còn lại: Gunner 1.\n` +
    `export const ASSETS = ${JSON.stringify(manifest, null, 2)} as const;\n`,
);
console.log(`\nXong → ${path.relative(process.cwd(), OUT_TS)}`);
