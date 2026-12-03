import { describe, expect, it } from "vitest";
import { computeAwards, revealCurses } from "../awards";
import { ECONOMY, GHOST, PISTOL, PLAYER, SHOP, UPGRADE_EFFECT, WAVES, WEAPONS, type WeaponType } from "../config";
import {
  addPlayer,
  buy,
  createWorld,
  emote,
  setInput,
  setReady,
  spawnEnemy,
  startGame,
  step,
  type Bullet,
  type World,
} from "../world";
import { DT, place, playingWorld, run, runUntil } from "./helpers";

function giveWeapon(w: World, id: string, weapon: Exclude<WeaponType, "pistol">) {
  const p = w.players.get(id)!;
  p.weapon = weapon;
  p.ammo = WEAPONS[weapon].ammo;
  return p;
}

/** Bắn đúng một phát theo hướng `aim`. */
function shootOnce(w: World, id: string, aim: number) {
  setInput(w, id, { aim, fire: true });
  step(w, DT);
  setInput(w, id, { fire: false });
}

const hasEvent = (w: World, type: string) => w.events.some((e) => e.type === type);

describe("hộp vũ khí", () => {
  it("đi qua hộp thì nhặt được vũ khí đầy đạn", () => {
    const w = playingWorld(["a"]);
    const p = place(w, "a", 1300, 950);
    w.crates.push({ id: 99, x: 1310, y: 950, weapon: "chicken" });
    step(w, DT);
    expect(p.weapon).toBe("chicken");
    expect(p.ammo).toBe(WEAPONS.chicken.ammo);
    expect(w.crates).toHaveLength(0);
    expect(hasEvent(w, "pickup")).toBe(true);
  });

  it("hộp rơi định kỳ, tối đa 2 hộp, không rơi vào hố hay cột", () => {
    const w = createWorld({ seed: 5 });
    addPlayer(w, "a", "A", { x: 1500, y: 950 });
    run(w, 30);
    expect(w.crates.length).toBe(2);
    for (const c of w.crates) {
      for (const pit of w.map.pits) expect(Math.hypot(c.x - pit.x, c.y - pit.y)).toBeGreaterThan(pit.r);
      for (const pl of w.map.pillars) expect(Math.hypot(c.x - pl.x, c.y - pl.y)).toBeGreaterThan(pl.r);
    }
  });

  it("hết đạn thì quay về súng lục", () => {
    const w = playingWorld(["a"]);
    const p = place(w, "a", 1300, 950);
    giveWeapon(w, "a", "swap");
    setInput(w, "a", { aim: -Math.PI / 2, fire: true });
    runUntil(w, () => p.weapon === "pistol", 5);
    expect(w.stats.a.shots).toBe(WEAPONS.swap.ammo);
    expect(hasEvent(w, "ammoOut")).toBe(true);
  });
});

describe("vũ khí hài", () => {
  it("súng gà: gà chạy tới quái rồi nổ, quái mất 3 máu, tính vào Trùm Nuôi Gà", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 1100, 950);
    const e = spawnEnemy(w, "grunt", 1200, 950); // gần để gà (chạy ngẫu nhiên) chắc chắn tới nơi
    e.hp = 3;
    e.stun = 99; // đứng yên cho dễ trúng
    giveWeapon(w, "a", "chicken");
    shootOnce(w, "a", 0);
    runUntil(w, () => hasEvent(w, "explode"), 4);
    run(w, 0.1);
    expect(w.enemies).toHaveLength(0);
    expect(w.stats.a.chickenKills).toBe(1);
  });

  it("gà nổ văng luôn đồng đội đứng gần (không mất máu)", () => {
    const w = playingWorld(["a", "b"]);
    place(w, "a", 200, 950);
    const b = place(w, "b", 1300, 950);
    const chicken: Bullet = { id: 500, kind: "chicken", team: "player", owner: "a", x: 1260, y: 950, vx: 1, vy: 0, life: 0.001, age: 0, returning: false, hit: [] };
    w.bullets.push(chicken);
    step(w, DT);
    run(w, 0.2);
    expect(b.x).toBeGreaterThan(1320);
    expect(b.hp).toBe(b.hpMax);
    expect(w.stats.a.friendlyHits).toBe(1);
  });

  it("dép tổ ong: đập quái lúc bay ra VÀ lúc bay về, rồi quay về tay người ném", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 300, 950);
    const e = spawnEnemy(w, "grunt", 450, 950);
    e.hp = 99;
    e.stun = 99;
    giveWeapon(w, "a", "slipper");
    shootOnce(w, "a", 0);
    runUntil(w, () => hasEvent(w, "slipperCatch"), 3);
    expect(e.hp).toBe(99 - WEAPONS.slipper.damage * 2);
    expect(w.bullets.filter((b) => b.kind === "slipper")).toHaveLength(0);
  });

  it("dép tổ ong đập trúng bạn đứng trên đường bay", () => {
    const w = playingWorld(["a", "b"]);
    place(w, "a", 300, 950);
    const b = place(w, "b", 420, 950);
    giveWeapon(w, "a", "slipper");
    shootOnce(w, "a", 0);
    run(w, 0.2);
    expect(w.stats.a.friendlyHits).toBeGreaterThanOrEqual(1);
    expect(b.x).toBeGreaterThan(430);
  });

  it("loa phường: quái xung quanh bị choáng và văng ra, đồng đội cũng văng", () => {
    const w = playingWorld(["a", "b"]);
    place(w, "a", 1300, 900);
    const b = place(w, "b", 1300, 820);
    const e = spawnEnemy(w, "grunt", 1200, 900);
    e.hp = 99;
    giveWeapon(w, "a", "speaker");
    shootOnce(w, "a", 0);
    expect(hasEvent(w, "speaker")).toBe(true);
    expect(e.stun).toBeGreaterThan(1.5);
    run(w, 0.3);
    expect(e.x).toBeLessThan(1150);
    expect(b.y).toBeLessThan(800);
    // Quái đang choáng không cắn được ai
    const p = w.players.get("a")!;
    e.x = p.x + 5;
    e.y = p.y;
    run(w, 0.5);
    expect(p.hp).toBe(p.hpMax);
  });

  it("súng nam châm: bắn trúng bạn thì HÚT bạn về phía mình", () => {
    const w = playingWorld(["a", "b"]);
    place(w, "a", 300, 950);
    const b = place(w, "b", 500, 950);
    giveWeapon(w, "a", "magnet");
    shootOnce(w, "a", 0);
    runUntil(w, () => w.stats.a.friendlyHits > 0, 1);
    run(w, 0.2);
    expect(b.x).toBeLessThan(480);
  });

  it("súng hoán đổi: đổi chỗ với người bị bắn trúng", () => {
    const w = playingWorld(["a", "b"]);
    const a = place(w, "a", 300, 950);
    const b = place(w, "b", 600, 950);
    giveWeapon(w, "a", "swap");
    shootOnce(w, "a", 0);
    runUntil(w, () => hasEvent(w, "swap"), 1);
    expect(a.x).toBeGreaterThan(550);
    expect(b.x).toBeLessThan(350);
  });
});

describe("tiền & cửa hàng", () => {
  it("giết quái được tiền chung (sảnh chờ thì không)", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 1100, 950);
    const e = spawnEnemy(w, "grunt", 1250, 950);
    e.hp = 1;
    setInput(w, "a", { aim: 0, fire: true });
    runUntil(w, () => w.enemies.length === 0, 1);
    expect(w.money).toBe(ECONOMY.killReward.grunt);
  });

  it("chỉ mua được khi cửa hàng mở và đủ tiền", () => {
    const w = playingWorld(["a"]);
    expect(buy(w, "a", "speed")).toBe("Không đủ tiền");
    w.money = 100;
    w.waveState = "spawning";
    expect(buy(w, "a", "speed")).toBe("Cửa hàng chỉ mở giữa các đợt");
    w.waveState = "break";
    expect(buy(w, "a", "speed")).toBeNull();
    expect(w.money).toBe(100 - SHOP.speed.cost);
  });

  it("món hàng lạ từ client bị từ chối", () => {
    const w = playingWorld(["a"]);
    w.money = 100;
    expect(buy(w, "a", "constructor" as never)).toBe("Món này không có");
    expect(w.money).toBe(100);
  });

  it("nâng cấp máu, tốc chạy, tốc bắn — có giới hạn cấp", () => {
    const w = playingWorld(["a"]);
    const p = place(w, "a", 1300, 150);
    w.money = 999;
    for (let i = 0; i < 3; i++) expect(buy(w, "a", "hp")).toBeNull();
    expect(buy(w, "a", "hp")).toBe("Đã nâng cấp tối đa");
    expect(p.hpMax).toBe(PLAYER.hpMax + 3);
    expect(p.hp).toBe(PLAYER.hpMax + 3);

    buy(w, "a", "speed");
    setInput(w, "a", { mx: 1 });
    run(w, 0.5);
    expect(p.x - 1300).toBeCloseTo(PLAYER.speed * (1 + UPGRADE_EFFECT.speedPerLevel) * 0.5, 0);

    buy(w, "a", "fireRate");
    setInput(w, "a", { mx: 0, fire: true, aim: -Math.PI / 2 });
    step(w, DT);
    expect(p.fireCd).toBeCloseTo(PISTOL.fireDelay * (1 - UPGRADE_EFFECT.fireRatePerLevel), 5);
  });

  it("bát phở hồi đầy máu", () => {
    const w = playingWorld(["a"]);
    const p = w.players.get("a")!;
    w.money = 10;
    expect(buy(w, "a", "heal")).toBe("Máu đang đầy");
    p.hp = 1;
    expect(buy(w, "a", "heal")).toBeNull();
    expect(p.hp).toBe(p.hpMax);
  });

  it("mua lời nguyền: phải chọn người khác, sự kiện không lộ người mua", () => {
    const w = playingWorld(["a", "b"]);
    w.money = 20;
    expect(buy(w, "a", "reverse")).toBe("Chọn một người bạn để nguyền");
    expect(buy(w, "a", "reverse", "a")).toBe("Chọn một người bạn để nguyền");
    expect(buy(w, "a", "reverse", "b")).toBeNull();
    expect(buy(w, "a", "reverse", "b")).toBe("Người này đã dính lời nguyền đó rồi");
    expect(w.players.get("b")!.curses.reverse).toBe("a");
    const ev = w.events.find((e) => e.type === "cursed");
    expect(ev).toEqual({ type: "cursed", target: "b", curse: "reverse" });
    expect(w.stats.a.cursesBought).toBe(1);
    expect(revealCurses(w)[0]).toMatchObject({ by: "a", target: "b", curse: "reverse" });
    expect(computeAwards(w).find((x) => x.title === "Kẻ Đứng Sau Màn")?.playerId).toBe("a");
  });

  it("bấm Sẵn sàng hết thì vào đợt mới ngay", () => {
    const w = createWorld({ seed: 2 });
    addPlayer(w, "a");
    addPlayer(w, "b");
    startGame(w);
    w.waveTimer = 60;
    setReady(w, "a");
    run(w, 2);
    expect(w.wave).toBe(0); // mới một người sẵn sàng
    setReady(w, "b");
    run(w, 1.1);
    expect(w.wave).toBe(1);
    expect([...w.players.values()].every((p) => !p.ready)).toBe(true);
  });
});

describe("lời nguyền", () => {
  it("đảo ngược phím: bấm phải thì đi sang trái", () => {
    const w = playingWorld(["a", "b"]);
    const b = place(w, "b", 1300, 150);
    w.money = 10;
    buy(w, "a", "reverse", "b");
    setInput(w, "b", { mx: 1 });
    run(w, 0.5);
    expect(b.x).toBeLessThan(1300);
  });

  it("đầu to: đạn bay sượt qua cũng trúng", () => {
    const shootPast = (cursed: boolean) => {
      const w = playingWorld(["a", "b"]);
      place(w, "a", 200, 950);
      place(w, "b", 400, 928); // lệch 22px so với đường đạn
      if (cursed) {
        w.money = 10;
        buy(w, "a", "bigHead", "b");
      }
      shootOnce(w, "a", 0);
      run(w, 0.4);
      return w.stats.a.friendlyHits;
    };
    expect(shootPast(false)).toBe(0);
    expect(shootPast(true)).toBe(1);
  });

  it("xì hơi: mỗi phát bắn thổi văng người đứng sát bên", () => {
    const w = playingWorld(["a", "b"]);
    place(w, "a", 1300, 900);
    const b = place(w, "b", 1300, 950);
    w.money = 10;
    buy(w, "b", "fart", "a");
    shootOnce(w, "a", -Math.PI / 2);
    run(w, 0.2);
    expect(b.y).toBeGreaterThan(960);
    expect(w.events.some((e) => e.type === "shot" && e.fart)).toBe(true);
  });

  it("lời nguyền hết hiệu lực khi qua đợt; qua đợt được thưởng tiền", () => {
    const w = createWorld({ seed: 3 });
    addPlayer(w, "a");
    addPlayer(w, "b");
    startGame(w);
    w.money = 10;
    buy(w, "a", "disguise", "b");
    expect(w.players.get("b")!.curses.disguise).toBe("a");
    runUntil(w, () => {
      for (const e of w.enemies) e.hp = 0;
      for (const p of w.players.values()) p.invuln = 1;
      return w.wave === 1 && w.waveState === "break";
    });
    expect(w.players.get("b")!.curses).toEqual({});
    expect(w.money).toBe(10 - SHOP.disguise.cost + ECONOMY.waveBonusPerPlayer * 2);
  });
});

describe("hồn ma", () => {
  function downedWorld() {
    const w = playingWorld(["a", "b"]);
    const a = w.players.get("a")!;
    place(w, "b", 1400, 950);
    place(w, "a", 450, 500);
    setInput(w, "a", { mx: 1 });
    runUntil(w, () => a.state === "downed", 2);
    setInput(w, "a", { mx: 0 });
    step(w, DT);
    return { w, a };
  }

  it("bị hạ thì thành hồn ma bay tự do", () => {
    const { w, a } = downedWorld();
    expect(a.ghost).not.toBeNull();
    const x0 = a.ghost!.x;
    setInput(w, "a", { mx: -1 });
    run(w, 0.5);
    expect(a.ghost!.x).toBeCloseTo(x0 - GHOST.speed * 0.5, -1);
    expect(a.x).not.toBe(a.ghost!.x); // bia mộ vẫn nằm yên
  });

  it("nhập hồn quái: điều khiển quái, cắn người sống được tính Hồn Ma Báo Oán", () => {
    const { w, a } = downedWorld();
    const b = w.players.get("b")!;
    const e = spawnEnemy(w, "grunt", a.ghost!.x + 20, a.ghost!.y);
    setInput(w, "a", { fire: true });
    step(w, DT);
    setInput(w, "a", { fire: false });
    expect(e.possessedBy).toBe("a");
    expect(hasEvent(w, "possess")).toBe(true);

    // Điều khiển quái đi lên: quái phải đi theo phím của hồn ma chứ không đuổi người
    const y0 = e.y;
    setInput(w, "a", { my: -1 });
    run(w, 0.5);
    expect(e.y).toBeLessThan(y0 - 30);

    // Lái quái lao vào người bạn
    setInput(w, "a", { my: 0 });
    e.x = b.x - 10;
    e.y = b.y;
    run(w, 0.2);
    expect(b.hp).toBeLessThan(b.hpMax);
    expect(w.stats.a.ghostHits).toBe(1);
  });

  it("nhập hồn có hạn giờ và hồi chiêu", () => {
    const { w, a } = downedWorld();
    const e = spawnEnemy(w, "grunt", a.ghost!.x + 20, a.ghost!.y);
    e.hp = 999;
    setInput(w, "a", { fire: true });
    run(w, GHOST.possessTime + 0.2);
    expect(e.possessedBy).toBeNull();
    expect(hasEvent(w, "unpossess")).toBe(true);
    // Đang hồi chiêu: bấm cũng không nhập lại được
    a.ghost!.x = e.x;
    a.ghost!.y = e.y;
    run(w, 0.5);
    expect(e.possessedBy).toBeNull();
  });

  it("được hồi sinh thì thoát hồn, quái trở lại bình thường", () => {
    const { w, a } = downedWorld();
    const e = spawnEnemy(w, "grunt", a.ghost!.x + 20, a.ghost!.y);
    e.hp = 999;
    setInput(w, "a", { fire: true });
    step(w, DT);
    expect(e.possessedBy).toBe("a");
    place(w, "b", a.x - 30, a.y);
    run(w, PLAYER.reviveTime + 0.2);
    expect(a.state).toBe("alive");
    expect(a.ghost).toBeNull();
    expect(e.possessedBy).toBeNull();
  });

  it("nhập hồn quái bắn xa: bấm chuột thì bắn theo hướng ngắm", () => {
    const { w, a } = downedWorld();
    const e = spawnEnemy(w, "shooter", a.ghost!.x + 20, a.ghost!.y);
    e.fireCd = 0;
    setInput(w, "a", { fire: true, aim: Math.PI / 2 });
    run(w, 0.1);
    const shot = w.bullets.find((b) => b.team === "enemy");
    expect(shot).toBeDefined();
    expect(shot!.vy).toBeGreaterThan(0);
    expect(Math.abs(shot!.vx)).toBeLessThan(1);
  });
});

describe("biểu cảm", () => {
  it("gửi biểu cảm có hồi chiêu, số lạ bị bỏ qua", () => {
    const w = playingWorld(["a"]);
    emote(w, "a", 0);
    emote(w, "a", 1); // đang hồi chiêu
    emote(w, "a", 99);
    expect(w.events.filter((e) => e.type === "emote")).toHaveLength(1);
    run(w, 1);
    emote(w, "a", 2);
    expect(w.events.filter((e) => e.type === "emote")).toHaveLength(2);
  });
});

describe("cân bằng", () => {
  it("nghỉ giữa đợt đủ lâu để mua sắm", () => {
    expect(WAVES.breakTime).toBeGreaterThanOrEqual(10);
  });
});
