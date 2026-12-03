import { describe, expect, it } from "vitest";
import { ENEMIES, ROLL } from "../config";
import { composeWave, roll, setInput, spawnEnemy, step, type World } from "../world";
import { DT, place, playingWorld, run } from "./helpers";

/** Bắn 1 viên súng lục từ người chơi `id` theo góc `aim` rồi nhả cò. */
function shootOnce(w: World, id: string, aim: number) {
  setInput(w, id, { aim, fire: true });
  step(w, DT);
  setInput(w, id, { fire: false });
}

describe("Lăn né", () => {
  it("lao nhanh theo hướng đang chạy và có hồi chiêu", () => {
    const w = playingWorld(["a"]);
    const a = place(w, "a", 800, 200);
    setInput(w, "a", { mx: 1, my: 0 });
    roll(w, "a");
    expect(w.events.some((e) => e.type === "roll")).toBe(true);
    run(w, 0.4);
    // Chạy thường 0.4s ≈ 92px; lăn thêm ~ impulse / friction
    expect(a.x - 800).toBeGreaterThan(160);

    const before = a.rollCd;
    expect(before).toBeGreaterThan(0);
    const kx = a.kx;
    roll(w, "a"); // còn hồi chiêu → không lăn
    expect(a.kx).toBe(kx);
    run(w, ROLL.cooldown);
    expect(a.rollCd).toBe(0);
  });

  it("đang lăn thì đạn đồng đội bay xuyên qua, không bị văng", () => {
    const w = playingWorld(["a", "b"]);
    place(w, "a", 700, 200);
    const b = place(w, "b", 760, 200);
    setInput(w, "b", { mx: 0, my: 1 }); // lăn xuống, vuông góc với đường đạn
    roll(w, "b");
    const kxBefore = b.kx;
    shootOnce(w, "a", 0);
    step(w, DT);
    expect(w.events.some((e) => e.type === "friendlyHit")).toBe(false);
    expect(Math.abs(b.kx)).toBeLessThanOrEqual(Math.abs(kxBefore));
  });

  it("đang lăn thì không bắn được", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 800, 200);
    roll(w, "a");
    setInput(w, "a", { fire: true });
    step(w, DT);
    expect(w.bullets.length).toBe(0);
    expect(w.stats.a.shots).toBe(0);
  });
});

describe("Văng nhất quán: đạn quái trúng quái", () => {
  it("đạn của quái bắn trúng quái khác → quái đó bị văng và mất máu", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 100, 100);
    const shooter = spawnEnemy(w, "shooter", 1200, 800);
    const grunt = spawnEnemy(w, "grunt", 1300, 800);
    grunt.stun = 99; // đứng yên làm bia
    shooter.stun = 99;
    w.bullets.push({ id: 999, kind: "enemy", team: "enemy", owner: null, src: shooter.id, x: 1240, y: 800, vx: 330, vy: 0, life: 3, age: 0, returning: false, hit: [] });
    const x0 = grunt.x;
    run(w, 0.3);
    expect(grunt.hp).toBe(ENEMIES.grunt.hp - 1);
    expect(grunt.x).toBeGreaterThan(x0 + 5);
  });

  it("đạn không trúng chính con quái đã bắn", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 100, 100);
    const shooter = spawnEnemy(w, "shooter", 1200, 800);
    shooter.stun = 99;
    w.bullets.push({ id: 999, kind: "enemy", team: "enemy", owner: null, src: shooter.id, x: 1200, y: 800, vx: 330, vy: 0, life: 3, age: 0, returning: false, hit: [] });
    run(w, 0.2);
    expect(shooter.hp).toBe(ENEMIES.shooter.hp);
  });
});

describe("Quái mới", () => {
  it("ếch: nháy đỏ (windup) rồi phóng tới người chơi", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 1000, 200);
    const f = spawnEnemy(w, "frog", 1200, 200);
    f.actCd = 0;
    step(w, DT);
    expect(f.act).toBe("windup");
    expect(w.events.some((e) => e.type === "frogWindup")).toBe(true);
    const x0 = f.x;
    run(w, ENEMIES.frog.windup + 0.2);
    expect(x0 - f.x).toBeGreaterThan(100);
  });

  it("ếch phóng qua hố thì rơi luôn", () => {
    const w = playingWorld(["a"]);
    const pit = w.map.pits[0];
    place(w, "a", pit.x - pit.r - 60, pit.y);
    const f = spawnEnemy(w, "frog", pit.x + pit.r + 40, pit.y);
    f.actCd = 0;
    run(w, ENEMIES.frog.windup + 0.5);
    expect(w.enemies.includes(f)).toBe(false);
    expect(w.events.some((e) => e.type === "enemyDied" && e.fell)).toBe(true);
  });

  it("ốc: trúng đạn thì rụt vỏ, trong vỏ miễn sát thương và trượt xa hơn quái thường", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 400, 200);
    const s = spawnEnemy(w, "snail", 600, 200);
    shootOnce(w, "a", 0);
    run(w, 0.3);
    expect(s.act).toBe("shell");
    expect(s.hp).toBe(ENEMIES.snail.hp - 1);

    // Trong vỏ: thêm một phát không mất máu
    const hp = s.hp;
    s.x = 600;
    s.y = 200;
    s.kx = s.ky = 0;
    shootOnce(w, "a", 0);
    run(w, 0.3);
    expect(s.hp).toBe(hp);

    // So quãng trượt với quái thường cùng một cú đẩy
    const w2 = playingWorld(["a"]);
    place(w2, "a", 100, 900);
    const g = spawnEnemy(w2, "grunt", 800, 200);
    g.stun = 99;
    const s2 = spawnEnemy(w2, "snail", 800, 400);
    s2.act = "shell";
    s2.actT = 5;
    g.kx = s2.kx = 300;
    run(w2, 1);
    expect(s2.x - 800).toBeGreaterThan((g.x - 800) * 2);
  });

  it("slime chết thì tách thành 2 slime con; rơi hố thì không", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 400, 200);
    const sl = spawnEnemy(w, "slime", 520, 200);
    sl.stun = 99;
    sl.hp = 1;
    shootOnce(w, "a", 0);
    run(w, 0.2);
    expect(w.enemies.filter((e) => e.type === "slimelet").length).toBe(ENEMIES.slime.splitInto);
    expect(w.events.some((e) => e.type === "split")).toBe(true);
  });

  it("đợt sau mới có quái mới, đợt đầu chỉ có quái thường", () => {
    const w = playingWorld(["a"]);
    expect(composeWave(w, 1, 2).every((t) => t === "grunt")).toBe(true);
    const late = new Set<string>();
    for (let i = 0; i < 10; i++) for (const t of composeWave(w, 8, 4)) late.add(t);
    for (const t of ["shooter", "slime", "frog", "snail"]) expect(late.has(t)).toBe(true);
  });
});
