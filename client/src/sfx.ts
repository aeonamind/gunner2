// Âm thanh tổng hợp bằng WebAudio — không cần file âm thanh nào.

let ctx: AudioContext | null = null;
let muted = false;

function ac(): AudioContext | null {
  if (muted) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(freq: number, endFreq: number, duration: number, type: OscillatorType, volume: number) {
  const a = ac();
  if (!a) return;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, a.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), a.currentTime + duration);
  gain.gain.setValueAtTime(volume, a.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + duration);
  osc.connect(gain).connect(a.destination);
  osc.start();
  osc.stop(a.currentTime + duration);
}

export const sfx = {
  shot: (mine: boolean) => tone(mine ? 900 : 700, 200, 0.07, "square", mine ? 0.05 : 0.02),
  enemyShot: () => tone(300, 120, 0.12, "sawtooth", 0.03),
  hit: () => tone(220, 80, 0.08, "triangle", 0.06),
  boing: () => tone(180, 620, 0.25, "sine", 0.12), // bắn trúng đồng đội
  fall: () => tone(900, 60, 0.9, "sine", 0.1), // rơi hố: tiếng "víuuu"
  hurt: () => tone(160, 60, 0.18, "sawtooth", 0.08),
  enemyDied: () => tone(500, 50, 0.15, "square", 0.04),
  revive: () => tone(400, 1200, 0.35, "sine", 0.08),
  wave: () => tone(300, 600, 0.4, "square", 0.05),
  fart: () => {
    tone(95, 55, 0.35, "sawtooth", 0.14);
    setTimeout(() => tone(80, 45, 0.25, "sawtooth", 0.1), 120);
  },
  cluck: () => {
    tone(900, 650, 0.06, "square", 0.04);
    setTimeout(() => tone(1000, 700, 0.06, "square", 0.04), 90);
  },
  alo: () => {
    // "A lô… a lô…" kiểu loa phường
    tone(520, 500, 0.18, "square", 0.08);
    setTimeout(() => tone(390, 380, 0.25, "square", 0.08), 200);
    setTimeout(() => tone(520, 500, 0.18, "square", 0.06), 520);
    setTimeout(() => tone(390, 380, 0.25, "square", 0.06), 720);
  },
  swap: () => tone(200, 1400, 0.2, "triangle", 0.08),
  bop: () => tone(260, 90, 0.12, "square", 0.12),
  pickup: () => {
    tone(600, 900, 0.08, "square", 0.05);
    setTimeout(() => tone(900, 1300, 0.1, "square", 0.05), 80);
  },
  coin: () => tone(1300, 1800, 0.12, "square", 0.04),
  ghost: () => tone(700, 250, 0.6, "sine", 0.08),
  curse: () => tone(300, 120, 0.5, "triangle", 0.08),
  whoosh: () => tone(500, 140, 0.18, "triangle", 0.06), // lăn né
  ribbit: () => {
    tone(260, 180, 0.08, "square", 0.05);
    setTimeout(() => tone(300, 160, 0.1, "square", 0.05), 110);
  },
  clack: () => tone(1500, 700, 0.05, "square", 0.06), // ốc rụt vỏ
  splat: () => tone(140, 60, 0.2, "sine", 0.12), // slime tách đôi
  toggleMute: () => (muted = !muted),
};
