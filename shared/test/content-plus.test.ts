import { describe, expect, it } from "vitest";
import { BIOMES, CUP, ENEMIES, WEAPONS, biomeForWave, type WeaponType } from "../config";
import { makeSnapshot } from "../protocol";
import { addPlayer, createWorld, currentBiome, frictionMul, setInput, spawnEnemy, startGame, step, type World } from "../world";
import { DT, place, playingWorld, run, runUntil } from "./helpers";

function giveWeapon(w: World, id: string, weapon: Exclude<WeaponType, "pistol">) {
  const p = w.players.get(id)!;
  p.weapon = weapon;
  p.ammo = WEAPONS[weapon].ammo;
  return p;
}

describe("Vũ khí mới", () => {
  it("súng nước: không gây sát thương nhưng tưới quái trượt xuống hố", () => {
    const w = playingWorld(["a"], 3);
    const pit = w.map.pits[0];
    place(w, "a", pit.x - pit.r - 220, pit.y);
    const e = spawnEnemy(w, "grunt", pit.x - pit.r - 120, pit.y);
    e.stun = 99; // đứng yên làm bia
    giveWeapon(w, "a", "water");
    setInput(w, "a", { aim: 0, fire: true });
    run(w, 0.5);
    expect(e.hp).toBe(ENEMIES.grunt.hp); // nước không làm mất máu
    run(w, 2.5);
    expect(w.enemies.includes(e)).toBe(false);
    expect(w.events.some((ev) => ev.type === "enemyDied" && ev.fell)).toBe(true);
    expect(w.stats.a.kills).toBe(1); // vẫn tính công cho người tưới
  });

  it("súng nước bắn trúng đồng đội: chỉ đẩy, không tính là 'bắn bạn'", () => {
    const w = playingWorld(["a", "b"]);
    place(w, "a", 700, 400);
    const b = place(w, "b", 800, 400);
    giveWeapon(w, "a", "water");
    setInput(w, "a", { aim: 0, fire: true });
    run(w, 0.4);
    expect(b.x).toBeGreaterThan(810);
    expect(w.stats.a.friendlyHits).toBe(0);
  });

  it("pháo Tết: nổ ĐÙNG + 4 tiếng TẠCH, quái xung quanh dính đòn", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 700, 200);
    const near = spawnEnemy(w, "grunt", 900, 200);
    const side = spawnEnemy(w, "grunt", 900, 262);
    near.stun = side.stun = 99;
    giveWeapon(w, "a", "cracker");
    setInput(w, "a", { aim: 0, fire: true });
    step(w, DT);
    setInput(w, "a", { fire: false });
    let pops = 0;
    runUntil(w, () => (pops += w.events.filter((e) => e.type === "explode" && e.kind === "cracker").length) > 0, 3);
    expect(pops).toBe(1 + WEAPONS.cracker.pops);
    run(w, 0.1);
    expect(w.enemies.includes(near)).toBe(false); // 2 máu, ăn trọn vụ nổ chính
    expect(side.hp).toBeLessThan(ENEMIES.grunt.hp);
  });

  it("pháo Tết không trúng gì thì lăn chậm lại rồi tự nổ khi hết ngòi", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 400, 150);
    giveWeapon(w, "a", "cracker");
    setInput(w, "a", { aim: 0, fire: true });
    step(w, DT);
    setInput(w, "a", { fire: false });
    const t = runUntil(w, () => w.events.some((e) => e.type === "explode"), 2);
    expect(t).toBeGreaterThan(WEAPONS.cracker.fuse - 0.1);
  });
});

describe("Bối cảnh theo đợt", () => {
  it("đổi bối cảnh theo đợt: cỏ → sa mạc → tuyết → dung nham", () => {
    expect([1, 3, 4, 6, 7, 9, 10].map(biomeForWave)).toEqual(["grass", "grass", "desert", "desert", "snow", "snow", "lava"]);
  });

  it("xứ tuyết trơn: cùng một cú đẩy thì văng xa hơn", () => {
    const slide = (wave: number) => {
      const w = playingWorld(["a"]);
      w.wave = wave;
      const p = place(w, "a", 300, 150);
      p.kx = 400;
      run(w, 1);
      return { dist: p.x - 300, biome: currentBiome(w) };
    };
    const grass = slide(1);
    const snow = slide(7);
    expect(grass.biome).toBe("grass");
    expect(snow.biome).toBe("snow");
    expect(snow.dist).toBeGreaterThan(grass.dist * 1.6);
  });

  it("snapshot gửi kèm bối cảnh + ma sát", () => {
    const w = playingWorld(["a"]);
    w.wave = 8;
    const s = makeSnapshot(w);
    expect(s.biome).toBe("snow");
    expect(s.friction).toBe(BIOMES.snow.friction);
  });
});

describe("Xem trước đợt sau", () => {
  it("lúc nghỉ, cửa hàng thấy đúng quái sẽ ra ở đợt tới", () => {
    const w = createWorld({ seed: 5 });
    addPlayer(w, "a");
    startGame(w);
    step(w, DT);
    const preview = makeSnapshot(w).next!;
    expect(preview.length).toBeGreaterThan(0);
    const total = preview.reduce((s, [, n]) => s + n, 0);
    runUntil(w, () => w.wave === 1, 5);
    expect(w.spawnQueue.length).toBe(total);
    expect(makeSnapshot(w).next).toBeNull(); // đang đánh thì không hiện
  });
});

describe("Báo Thủ Cup: vòng Sân Băng", () => {
  it("mặt băng trơn hơn hẳn và rơi xuống là bị loại", () => {
    const w = createWorld({ seed: 2 });
    for (let i = 0; i < 4; i++) addPlayer(w, `p${i}`);
    startGame(w, "cup");
    w.cup!.upcoming = ["ice"]; // vòng 2 là Sân Băng (4 người → 3 người)
    runUntil(w, () => w.cup!.kind === "ice", 200);
    expect(w.map.id).toBe("rink");
    runUntil(w, () => w.cup!.stage === "play", 10);
    expect(frictionMul(w)).toBe(CUP.ice.friction);
    expect(currentBiome(w)).toBe("snow");

    const [a] = w.cup!.participants;
    const pa = w.players.get(a)!;
    const pit = w.map.pits[0];
    pa.x = pit.x + pit.r + 40;
    pa.y = pit.y;
    pa.kx = -500;
    run(w, 0.5);
    expect(pa.state).toBe("downed");
    expect(w.cup!.outOrder).toContain(a);
  });
});
