import { describe, expect, it } from "vitest";
import { computeAwards } from "../awards";
import { ENEMIES, PLAYER, WAVES } from "../config";
import { makeSnapshot } from "../protocol";
import { addPlayer, composeWave, createWorld, setInput, spawnEnemy, startGame, step } from "../world";
import { DT, place, playingWorld, run, runUntil } from "./helpers";

describe("quái", () => {
  it("grunt đuổi theo người chơi gần nhất", () => {
    const w = playingWorld(["a", "b"]);
    place(w, "a", 1300, 950);
    place(w, "b", 200, 950);
    const e = spawnEnemy(w, "grunt", 1300, 750);
    const d0 = Math.hypot(e.x - 1300, e.y - 950);
    run(w, 0.5);
    expect(Math.hypot(e.x - 1300, e.y - 950)).toBeLessThan(d0);
  });

  it("đứng dính vào quái bị trừ máu liên tục (sửa lỗi Gunner 1 chỉ trừ 1 lần)", () => {
    const w = playingWorld(["a"]);
    const p = place(w, "a", 1300, 950);
    const e = spawnEnemy(w, "grunt", 1305, 950);
    for (let i = 0; i < 60; i++) {
      e.x = p.x + 5;
      e.y = p.y;
      step(w, DT);
    }
    expect(p.hp).toBeLessThanOrEqual(PLAYER.hpMax - 2);
  });

  it("bắn chết quái thì người bắn được tính kill", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 1100, 950);
    const e = spawnEnemy(w, "grunt", 1250, 950);
    e.hp = 1;
    setInput(w, "a", { aim: 0, fire: true });
    runUntil(w, () => w.enemies.length === 0, 1);
    expect(w.stats.a.kills).toBe(1);
  });

  it("quái bị bắn văng xuống hố thì chết, người bắn được tính kill", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 380, 500);
    const e = spawnEnemy(w, "grunt", 478, 500); // sát mép hố (560,500 r70)
    e.hp = 99;
    setInput(w, "a", { aim: 0, fire: true });
    runUntil(w, () => w.enemies.length === 0, 2);
    expect(w.stats.a.kills).toBe(1);
    expect(w.events.some((ev) => ev.type === "enemyDied" && ev.fell)).toBe(true);
  });

  it("shooter giữ khoảng cách và bắn", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 1300, 950);
    spawnEnemy(w, "shooter", 1300, 600);
    run(w, ENEMIES.shooter.fireDelay + 0.2);
    expect(w.events.some((ev) => ev.type === "enemyShot")).toBe(true);
    const e = w.enemies[0];
    const d = Math.hypot(e.x - 1300, e.y - 950);
    expect(d).toBeGreaterThan(ENEMIES.shooter.keepDistance - 60);
    expect(d).toBeLessThan(ENEMIES.shooter.keepDistance + 80);
  });
});

describe("boss", () => {
  it("người chơi ở gần → gồng rồi lăn húc", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 1300, 950);
    const boss = spawnEnemy(w, "boss", 1300, 750);
    boss.boss!.abilityCd = 0;
    step(w, DT);
    expect(boss.boss!.state).toBe("rollWindup");
    run(w, ENEMIES.boss.rollWindup + 0.05);
    expect(boss.boss!.state).toBe("roll");
  });

  it("người chơi ở xa → bắn 8 hướng, dưới nửa máu thì 16 hướng", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 100, 950);
    const boss = spawnEnemy(w, "boss", 1400, 150);
    boss.boss!.abilityCd = 0;
    run(w, ENEMIES.boss.castWindup + 0.1);
    expect(w.bullets.filter((b) => b.team === "enemy")).toHaveLength(8);

    w.bullets = [];
    boss.hp = 10;
    boss.boss!.abilityCd = 0;
    boss.x = 1400;
    boss.y = 150;
    run(w, ENEMIES.boss.castWindup + 0.1);
    expect(w.bullets.filter((b) => b.team === "enemy")).toHaveLength(16);
  });
});

describe("đợt quái", () => {
  it("đợt 5 và đợt 10 có boss, các đợt khác thì không", () => {
    const w = createWorld({ seed: 7 });
    for (let wave = 1; wave <= WAVES.total; wave++) {
      expect(composeWave(w, wave, 2).includes("boss")).toBe(WAVES.bossWaves.includes(wave));
    }
  });

  it("đông người thì nhiều quái hơn", () => {
    const w = createWorld({ seed: 7 });
    expect(composeWave(w, 3, 4).length).toBeGreaterThan(composeWave(w, 3, 1).length);
  });

  it("dấu X xuất hiện trước, 1 giây sau mới mọc quái, không mọc sát người chơi", () => {
    const w = createWorld({ seed: 3 });
    addPlayer(w, "a");
    startGame(w);
    runUntil(w, () => w.warnings.length > 0, WAVES.firstBreak + 1);
    expect(w.enemies).toHaveLength(0);
    const warn = { ...w.warnings[0] };
    run(w, WAVES.spawnWarning - 0.1);
    expect(w.enemies).toHaveLength(0);
    run(w, 0.15);
    expect(w.enemies).toHaveLength(1);
    expect(Math.hypot(w.enemies[0].x - warn.x, w.enemies[0].y - warn.y)).toBeLessThan(20);
    const p = w.players.get("a")!;
    expect(Math.hypot(warn.x - p.x, warn.y - p.y)).toBeGreaterThanOrEqual(WAVES.minSpawnDistance);
  });

  it("dọn sạch quái → sang đợt mới và người nằm bia mộ được sống lại", () => {
    const w = createWorld({ seed: 3 });
    addPlayer(w, "a");
    addPlayer(w, "b");
    startGame(w);
    runUntil(w, () => w.wave === 1);
    const b = w.players.get("b")!;
    b.state = "downed";
    b.hp = 0;
    // "Hack" cho chết hết quái mỗi tick để kiểm tra luồng đợt
    runUntil(w, () => {
      for (const e of w.enemies) e.hp = 0;
      for (const p of w.players.values()) if (p.id === "a") p.invuln = 1;
      return w.wave === 2;
    });
    expect(b.state).toBe("alive");
  });

  it("qua hết 10 đợt thì thắng", () => {
    const w = createWorld({ seed: 3 });
    addPlayer(w, "a");
    startGame(w);
    runUntil(
      w,
      () => {
        for (const e of w.enemies) e.hp = 0;
        w.players.get("a")!.invuln = 1;
        return w.phase !== "playing";
      },
      300,
    );
    expect(w.phase).toBe("victory");
    expect(w.wave).toBe(WAVES.total);
  });

  it("tất cả cùng nằm bia mộ thì thua", () => {
    const w = playingWorld(["a", "b"]);
    for (const id of ["a", "b"]) {
      place(w, id, 450, 500 + (id === "a" ? -10 : 10));
      setInput(w, id, { mx: 1 });
    }
    runUntil(w, () => w.phase === "gameover", 2);
    expect(w.phase).toBe("gameover");
  });
});

describe("tính lặp lại", () => {
  it("cùng seed + cùng input → cùng kết quả (để tái hiện bug)", () => {
    const sim = () => {
      const w = createWorld({ seed: 42 });
      addPlayer(w, "a");
      addPlayer(w, "b");
      startGame(w);
      setInput(w, "a", { mx: 1, aim: 0.3, fire: true });
      setInput(w, "b", { my: -1, aim: 2, fire: true });
      run(w, 8);
      w.events = [];
      return JSON.stringify(makeSnapshot(w));
    };
    expect(sim()).toBe(sim());
  });
});

describe("danh hiệu cuối trận", () => {
  it("trao danh hiệu cho người có chỉ số cao nhất, bỏ qua chỉ số bằng 0", () => {
    const w = createWorld({ seed: 1 });
    addPlayer(w, "a");
    addPlayer(w, "b");
    w.stats.a.friendlyHits = 7;
    w.stats.b.friendlyHits = 2;
    w.stats.b.kills = 12;
    const awards = computeAwards(w);
    expect(awards.find((x) => x.title === "Báo Thủ Của Trận")?.playerId).toBe("a");
    expect(awards.find((x) => x.title === "Trùm Diệt Quái")?.playerId).toBe("b");
    expect(awards.find((x) => x.title === "Tự Hủy")).toBeUndefined();
  });
});
