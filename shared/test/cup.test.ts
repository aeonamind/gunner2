import { describe, expect, it } from "vitest";
import { computeAwards } from "../awards";
import { CUP, cupNextCount, cupTotalRounds, type RoundKind, ELIMINATION_ROUNDS } from "../config";
import { onGround, tileIndex } from "../cup";
import { addPlayer, backToLobby, buy, createWorld, removePlayer, setInput, spawnEnemy, startGame, step, type World } from "../world";
import { DT, run, runUntil } from "./helpers";

function cupWorld(n: number, seed = 1) {
  const w = createWorld({ seed });
  for (let i = 0; i < n; i++) addPlayer(w, `p${i}`, `P${i}`);
  startGame(w, "cup");
  return w;
}

/** Ép vòng đầu tiên là loại `kind` (bỏ qua xáo ngẫu nhiên) rồi tua qua phần giới thiệu. */
function cupRound(n: number, kind: RoundKind, seed = 1) {
  for (let s = seed; s < seed + 200; s++) {
    const w = cupWorld(n, s);
    if (w.cup!.kind === kind) {
      run(w, CUP.introTime + DT);
      expect(w.cup!.stage).toBe("play");
      w.events = [];
      return w;
    }
  }
  throw new Error("không tìm được seed");
}

const cup = (w: World) => w.cup!;
const P = (w: World, id: string) => w.players.get(id)!;

describe("lịch loại", () => {
  it("6 người: 6 → 4 → 3 → 2 → chung kết = 4 vòng", () => {
    expect([6, 4, 3].map(cupNextCount)).toEqual([4, 3, 2]);
    expect(cupTotalRounds(6)).toBe(4);
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(cupTotalRounds)).toEqual([1, 1, 2, 3, 4, 4, 5, 5]);
  });

  it("chơi trọn một cup 6 người tới khi có vô địch", () => {
    const w = cupWorld(6, 7);
    const t = runUntil(
      w,
      () => {
        // Chung kết: người thứ nhất đứng giữa đảo, người kia đứng yên ở mép → sẽ rơi khi đảo co
        if (w.cup?.kind === "island") {
          const a = P(w, w.cup.participants[0]);
          setInput(w, a.id, { mx: Math.sign(800 - a.x), my: Math.sign(500 - a.y) });
        }
        return w.phase === "victory";
      },
      900,
    );
    expect(t).toBeLessThan(900);
    const h = cup(w).history;
    expect(h.map((r) => r.ranking.length)).toEqual([6, 4, 3, 2]);
    expect(h.map((r) => r.eliminated.length)).toEqual([2, 1, 1, 1]);
    const first = h.slice(0, 3).map((r) => r.kind);
    expect(new Set(first).size).toBe(3); // không lặp kiểu vòng cho tới khi chơi hết
    for (const k of first) expect(ELIMINATION_ROUNDS).toContain(k);
    expect(h[3].kind).toBe("island");
    const champ = cup(w).champion!;
    expect(champ).toBe(h[3].ranking[0]);
    expect(computeAwards(w)[0]).toMatchObject({ title: "Vua Báo Thủ Cup", playerId: champ });
  });

  it("2 người thì vào thẳng chung kết", () => {
    const w = cupWorld(2);
    expect(cup(w).kind).toBe("island");
    expect(cup(w).totalRounds).toBe(1);
  });
});

describe("giới thiệu vòng", () => {
  it("lúc đọc luật thì đứng yên, không bắn được", () => {
    const w = cupWorld(3);
    const a = P(w, "p0");
    const x0 = a.x;
    setInput(w, "p0", { mx: 1, fire: true });
    run(w, CUP.introTime - 0.5);
    expect(a.x).toBe(x0);
    expect(w.bullets).toHaveLength(0);
    run(w, 1);
    expect(cup(w).stage).toBe("play");
    expect(a.x).toBeGreaterThan(x0);
  });

  it("không có cửa hàng trong cup", () => {
    const w = cupWorld(3);
    w.money = 99;
    expect(buy(w, "p0", "speed")).toBe("Cửa hàng chỉ mở giữa các đợt");
  });
});

describe("👑 Chiếm Cái Chiếu", () => {
  it("đứng trên chiếu thì ghi điểm, đông người thì chia nhau", () => {
    const w = cupRound(3, "zone");
    const z = cup(w).zone!;
    Object.assign(P(w, "p0"), { x: z.x - 20, y: z.y });
    Object.assign(P(w, "p1"), { x: z.x + 20, y: z.y });
    Object.assign(P(w, "p2"), { x: 1450, y: 900 });
    run(w, 2);
    expect(cup(w).score.p0).toBeCloseTo(1, 1);
    expect(cup(w).score.p1).toBeCloseTo(1, 1);
    expect(cup(w).score.p2).toBe(0);
  });

  it("rơi hố không bị loại, 2 giây sau mọc lại", () => {
    const w = cupRound(3, "zone");
    const a = P(w, "p0");
    Object.assign(a, { x: 560, y: 500 }); // giữa hố
    step(w, DT);
    expect(a.state).toBe("downed");
    run(w, CUP.zone.respawn + 0.1);
    expect(a.state).toBe("alive");
    expect(cup(w).outOrder).toEqual([]);
  });

  it("hết giờ: điểm thấp nhất bị loại", () => {
    const w = cupRound(3, "zone");
    runUntil(w, () => {
      const z = cup(w).zone;
      if (z) Object.assign(P(w, "p2"), { x: z.x, y: z.y }); // p2 bám chiếu suốt
      return cup(w).stage === "results";
    }, 60);
    const last = cup(w).history[0];
    expect(last.ranking[0]).toBe("p2");
    expect(last.eliminated).toHaveLength(1);
    expect(cup(w).participants).toHaveLength(2);
  });
});

describe("🧟 Thủ Thành", () => {
  it("bị hạ là bị loại, không ai hồi sinh; còn đủ người đi tiếp thì kết thúc", () => {
    const w = cupRound(3, "fort");
    const a = P(w, "p0");
    a.hp = 1;
    const e = spawnEnemy(w, "grunt", a.x + 10, a.y);
    e.contactCd = 0;
    step(w, DT);
    expect(a.state).toBe("downed");
    // đứng cạnh bia mộ cũng không hồi sinh được
    Object.assign(P(w, "p1"), { x: a.x + 30, y: a.y });
    w.enemies = [];
    run(w, 4);
    expect(a.state).toBe("downed");
    expect(cup(w).outOrder).toEqual(["p0"]);
    // 3 người → giữ 2: p0 ra rồi thì vòng kết thúc
    expect(cup(w).stage).toBe("results");
    expect(cup(w).history[0].eliminated).toEqual(["p0"]);
  });

  it("quái mọc ra liên tục", () => {
    const w = cupRound(3, "fort");
    for (const p of w.players.values()) p.invuln = 999;
    run(w, 10);
    expect(w.enemies.length).toBeGreaterThan(3);
  });
});

describe("🧱 Sàn Gạch Bông", () => {
  it("đứng lâu trên gạch thì gạch sập và rơi xuống vực", () => {
    const w = cupRound(3, "tiles");
    const a = P(w, "p0");
    const f = w.map.floor as Extract<typeof w.map.floor, { kind: "tiles" }>;
    const i = tileIndex(f, a.x, a.y);
    run(w, CUP.tiles.hp / CUP.tiles.standDamage - 0.3);
    expect(a.state).toBe("alive");
    expect(cup(w).tiles!.hp[i]).toBeGreaterThan(0);
    runUntil(w, () => a.state === "downed", 2);
    expect(onGround(w, a.x, a.y)).toBe(false);
    expect(cup(w).outOrder).toContain("p0");
  });

  it("đạn bay qua làm nứt gạch, người bắn được tính điểm phá gạch", () => {
    const w = cupRound(3, "tiles");
    const a = P(w, "p0");
    Object.assign(a, { x: 260, y: 140 });
    for (const id of ["p1", "p2"]) Object.assign(P(w, id), { x: 1300, y: 850 });
    setInput(w, "p0", { aim: 0, fire: true });
    step(w, DT);
    setInput(w, "p0", { fire: false });
    run(w, 1);
    const hp = cup(w).tiles!.hp;
    const f = w.map.floor as Extract<typeof w.map.floor, { kind: "tiles" }>;
    const row = Math.floor((140 - f.y0) / f.size);
    // bỏ ô đầu hàng (chỗ người bắn đứng, nứt vì bị giẫm)
    const damaged = hp.slice(row * f.cols + 1, row * f.cols + f.cols).filter((h) => h < CUP.tiles.hp).length;
    expect(damaged).toBeGreaterThanOrEqual(8);
    expect(cup(w).score.p0).toBe(damaged);
  });

  it("bắn liên tục không làm thủng viên gạch mình đang đứng", () => {
    const w = cupRound(3, "tiles");
    const a = P(w, "p0");
    Object.assign(a, { x: 800, y: 500 });
    const f = w.map.floor as Extract<typeof w.map.floor, { kind: "tiles" }>;
    const i = tileIndex(f, a.x, a.y);
    setInput(w, "p0", { aim: 0, fire: true });
    // giữ chân người bắn tại chỗ (bỏ qua lực giật) để chắc chắn đang bắn từ đúng viên gạch đó
    const secs = runUntil(w, () => (Object.assign(a, { x: 800, y: 500, kx: 0, ky: 0 }), w.time > 6), 3);
    // Ô ngay trước mặt (đạn chưa bay đủ xa để làm nứt) phải còn nguyên; ô mình đứng chỉ nứt vì bị giẫm
    expect(cup(w).tiles!.hp[i + 1]).toBe(CUP.tiles.hp);
    expect(cup(w).tiles!.hp[i]).toBeCloseTo(CUP.tiles.hp - secs * CUP.tiles.standDamage, 1);
    expect(a.state).toBe("alive");
  });

  it("đi ra khỏi lưới gạch là rơi", () => {
    const w = cupRound(3, "tiles");
    const a = P(w, "p0");
    Object.assign(a, { x: 190, y: 500 });
    step(w, DT);
    expect(a.state).toBe("downed");
  });
});

describe("🥊 Đảo Cuối Cùng", () => {
  it("đảo co dần", () => {
    const w = cupRound(2, "island");
    const r0 = cup(w).islandR;
    run(w, CUP.island.shrinkTime / 2);
    expect(cup(w).islandR).toBeLessThan(r0 * 0.8);
  });

  it("hất đối thủ xuống nước: thắng 2 ván là vô địch", () => {
    const w = cupRound(2, "island");
    const winGame = () => {
      Object.assign(P(w, "p1"), { x: 800 + cup(w).islandR + 30, y: 500 }); // p1 "bị hất" ra ngoài đảo
      step(w, DT);
    };
    winGame();
    expect(cup(w).wins.p0).toBe(1);
    expect(w.events.some((e) => e.type === "finalPoint" && e.winner === "p0")).toBe(true);
    // ván 2: cả hai được đặt lại trên đảo
    expect(P(w, "p1").state).toBe("alive");
    run(w, 2.6);
    winGame();
    expect(cup(w).champion).toBe("p0");
    run(w, CUP.resultsTime + 0.1);
    expect(w.phase).toBe("victory");
  });
});

describe("người bị loại", () => {
  it("thành hồn ma, bấm chuột để 'Hù!' thổi văng người đang chơi", () => {
    const w = cupRound(3, "zone");
    const c = cup(w);
    c.participants = ["p0", "p1"]; // giả lập p2 đã bị loại từ vòng trước
    const g = P(w, "p2");
    g.state = "downed";
    g.spectator = true;
    const a = P(w, "p0");
    Object.assign(a, { x: 1300, y: 900, kx: 0, ky: 0 });
    g.ghost = { x: 1260, y: 900, possessing: null, possessTimer: 0 };
    setInput(w, "p2", { fire: true });
    step(w, DT);
    expect(w.events.some((e) => e.type === "boo")).toBe(true);
    run(w, 0.3);
    expect(a.x).toBeGreaterThan(1320);
    expect(w.stats.p2.ghostHits).toBe(1);
  });

  it("vào phòng giữa chừng thì làm khán giả", () => {
    const w = cupWorld(3);
    const late = addPlayer(w, "late", "Late");
    expect(late.spectator).toBe(true);
    expect(late.state).toBe("downed");
    expect(cup(w).participants).not.toContain("late");
  });

  it("chung kết mà đối thủ thoát game thì người còn lại vô địch", () => {
    const w = cupRound(2, "island");
    removePlayer(w, "p1");
    expect(cup(w).champion).toBe("p0");
  });

  it("về sảnh chờ: mọi người chơi lại bình thường trên bản đồ thường", () => {
    const w = cupRound(3, "tiles");
    P(w, "p2").spectator = true;
    w.phase = "victory";
    backToLobby(w);
    expect(w.cup).toBeNull();
    expect(w.map.id).toBe("arena");
    expect([...w.players.values()].every((p) => p.state === "alive" && !p.spectator)).toBe(true);
  });
});
