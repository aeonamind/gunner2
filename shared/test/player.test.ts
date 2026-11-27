import { describe, expect, it } from "vitest";
import { PISTOL, PLAYER } from "../config";
import { addPlayer, createWorld, removePlayer, setInput, step } from "../world";
import { DT, place, playingWorld, run, runUntil } from "./helpers";

describe("di chuyển", () => {
  it("đi chéo không nhanh hơn đi thẳng", () => {
    const w = playingWorld(["a"]);
    const p = place(w, "a", 1350, 150);
    setInput(w, "a", { mx: 1, my: 1 });
    run(w, 0.5);
    const moved = Math.hypot(p.x - 1350, p.y - 150);
    expect(moved).toBeCloseTo(PLAYER.speed * 0.5, 0);
  });

  it("không đi ra ngoài bản đồ", () => {
    const w = playingWorld(["a"]);
    const p = place(w, "a", 30, 30);
    setInput(w, "a", { mx: -1, my: -1 });
    run(w, 1);
    expect(p.x).toBe(PLAYER.radius);
    expect(p.y).toBe(PLAYER.radius);
  });

  it("làm sạch input bậy từ client", () => {
    const w = playingWorld(["a"]);
    setInput(w, "a", { mx: 99, my: Number.NaN, aim: Infinity });
    const i = w.players.get("a")!.input;
    expect(i.mx).toBe(1);
    expect(i.my).toBe(0);
    expect(i.aim).toBe(0);
  });
});

describe("bắn và lực giật", () => {
  it("bắn ra đạn theo hướng ngắm và bị giật lùi", () => {
    const w = playingWorld(["a"]);
    const p = place(w, "a", 1300, 150);
    setInput(w, "a", { aim: 0, fire: true });
    step(w, DT);
    expect(w.bullets).toHaveLength(1);
    expect(w.bullets[0].vx).toBeGreaterThan(0);
    run(w, 0.1);
    expect(p.x).toBeLessThan(1300); // bị đẩy về bên trái
  });

  it("giữ chuột thì bắn theo nhịp fireDelay", () => {
    const w = playingWorld(["a"]);
    place(w, "a", 1300, 150);
    setInput(w, "a", { aim: Math.PI / 2, fire: true });
    run(w, 1);
    const expected = Math.floor(1 / PISTOL.fireDelay) + 1;
    expect(w.stats.a.shots).toBeGreaterThanOrEqual(expected - 1);
    expect(w.stats.a.shots).toBeLessThanOrEqual(expected);
  });
});

describe("bắn trúng đồng đội", () => {
  it("không mất máu nhưng bị văng ra và được tính điểm Báo Thủ", () => {
    const w = playingWorld(["a", "b"]);
    place(w, "a", 200, 950);
    const b = place(w, "b", 300, 950);
    setInput(w, "a", { aim: 0, fire: true });
    step(w, DT);
    setInput(w, "a", { fire: false });
    runUntil(w, () => w.stats.a.friendlyHits > 0, 1);
    run(w, 0.3);
    expect(b.hp).toBe(b.hpMax);
    expect(b.x).toBeGreaterThan(330);
    expect(w.stats.a.friendlyHits).toBe(1);
    expect(w.events.some((e) => e.type === "friendlyHit" && e.by === "a" && e.target === "b")).toBe(true);
  });

  it("đạn bay nhanh cũng không xuyên qua người (va chạm theo đoạn thẳng)", () => {
    const w = playingWorld(["a", "b"]);
    place(w, "a", 200, 950);
    place(w, "b", 300, 950);
    setInput(w, "a", { aim: 0, fire: true });
    step(w, DT);
    setInput(w, "a", { fire: false });
    step(w, 0.3); // một bước rất dài: đạn đi ~228px trong một bước
    expect(w.stats.a.friendlyHits).toBe(1);
  });
});

describe("hố", () => {
  it("đẩy bạn xuống hố → người đẩy nhận Sát Thủ Đồng Đội, nạn nhân thành bia mộ ở mép hố", () => {
    const w = playingWorld(["a", "b"]);
    const pit = w.map.pits[0]; // (560, 500) r=70
    place(w, "a", 380, 500);
    const b = place(w, "b", 470, 500);
    setInput(w, "a", { aim: 0, fire: true });
    step(w, DT);
    setInput(w, "a", { fire: false });
    runUntil(w, () => b.state === "downed", 2);
    expect(w.stats.a.friendlyKills).toBe(1);
    expect(w.stats.b.deaths).toBe(1);
    expect(w.stats.b.selfFalls).toBe(0);
    expect(Math.hypot(b.x - pit.x, b.y - pit.y)).toBeGreaterThan(pit.r);
  });

  it("tự đi xuống hố → Tự Hủy", () => {
    const w = playingWorld(["a", "b"]);
    place(w, "a", 450, 500);
    place(w, "b", 1300, 950);
    setInput(w, "a", { mx: 1 });
    runUntil(w, () => w.players.get("a")!.state === "downed", 2);
    expect(w.stats.a.selfFalls).toBe(1);
  });

  it("bị bạn bắn trúng đã lâu rồi mới tự rơi thì không tính cho bạn", () => {
    const w = playingWorld(["a", "b"]);
    const a = place(w, "a", 300, 950);
    a.lastPushedBy = "b";
    a.lastPushedAt = w.time - PLAYER.pushCreditTime - 1;
    place(w, "a", 450, 500);
    setInput(w, "a", { mx: 1 });
    runUntil(w, () => a.state === "downed", 2);
    expect(w.stats.b.friendlyKills).toBe(0);
    expect(w.stats.a.selfFalls).toBe(1);
  });
});

describe("hồi sinh", () => {
  it("đứng cạnh bia mộ đủ 3 giây thì bạn sống lại, trong lúc đó không bắn được", () => {
    const w = playingWorld(["a", "b"]);
    const b = place(w, "b", 450, 500);
    setInput(w, "b", { mx: 1 });
    runUntil(w, () => b.state === "downed", 2);
    setInput(w, "b", { mx: 0 });

    const a = place(w, "a", b.x - 30, b.y);
    setInput(w, "a", { fire: true, aim: Math.PI });
    const shotsBefore = w.stats.a.shots;
    run(w, PLAYER.reviveTime - 0.3);
    expect(b.state).toBe("downed");
    expect(w.stats.a.shots).toBe(shotsBefore); // bận hồi sinh nên không bắn
    run(w, 0.5);
    expect(b.state).toBe("alive");
    expect(b.hp).toBe(PLAYER.reviveHp);
    expect(a.state).toBe("alive");
  });

  it("đi ra xa thì tiến độ hồi sinh tụt dần", () => {
    const w = playingWorld(["a", "b"]);
    const b = place(w, "b", 450, 500);
    setInput(w, "b", { mx: 1 });
    runUntil(w, () => b.state === "downed", 2);
    place(w, "a", b.x - 30, b.y);
    run(w, 1.5);
    const half = b.revive;
    expect(half).toBeGreaterThan(0.4);
    place(w, "a", 1300, 950);
    run(w, 1);
    expect(b.revive).toBeLessThan(half);
  });
});

describe("phòng chơi", () => {
  it("người vào đầu tiên là chủ phòng; chủ phòng thoát thì chuyển cho người kế tiếp", () => {
    const w = createWorld({ seed: 1 });
    addPlayer(w, "a");
    addPlayer(w, "b");
    expect(w.hostId).toBe("a");
    removePlayer(w, "a");
    expect(w.hostId).toBe("b");
  });

  it("mỗi người một màu, tối đa 6 người", () => {
    const w = createWorld({ seed: 1 });
    for (let i = 0; i < 6; i++) addPlayer(w, `p${i}`);
    const colors = new Set([...w.players.values()].map((p) => p.color));
    expect(colors.size).toBe(6);
    expect(() => addPlayer(w, "p7")).toThrow();
  });

  it("trong sảnh chờ: bị đánh không mất máu, rơi hố thì tự sống lại", () => {
    const w = createWorld({ seed: 1 });
    const a = addPlayer(w, "a", "A", { x: 450, y: 500 });
    setInput(w, "a", { mx: 1 });
    runUntil(w, () => a.state === "downed", 2);
    setInput(w, "a", { mx: 0 });
    run(w, PLAYER.lobbyAutoRevive + 0.1);
    expect(a.state).toBe("alive");
    expect(a.hp).toBe(a.hpMax);
  });
});
