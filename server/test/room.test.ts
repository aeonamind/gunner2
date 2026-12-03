import { boot, type ColyseusTestServer } from "@colyseus/testing";
import type { Room } from "@colyseus/sdk";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { ROUND_MAP } from "../../shared/cup";
import type { Snapshot, WelcomeMsg } from "../../shared/protocol";
import { app } from "../app";
import type { GameRoom } from "../GameRoom";
import { CODE_ALPHABET, CODE_LENGTH, generateRoomCode, releaseRoomCode } from "../roomCode";

/** Chờ tin nhắn đầu tiên thỏa điều kiện. */
function waitFor<T>(room: Room, type: string, pred: (m: T) => boolean = () => true, ms = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Không nhận được "${type}" thỏa điều kiện`)), ms);
    const off = room.onMessage(type, (m: T) => {
      if (!pred(m)) return;
      clearTimeout(timer);
      off();
      resolve(m);
    });
  });
}

describe("mã phòng", () => {
  it("4 ký tự, không có ký tự dễ nhầm, không trùng nhau", () => {
    const codes = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const c = generateRoomCode();
      expect(c).toHaveLength(CODE_LENGTH);
      expect([...c].every((ch) => CODE_ALPHABET.includes(ch))).toBe(true);
      expect(c).not.toMatch(/[IO01]/);
      codes.add(c);
    }
    expect(codes.size).toBe(300);
    for (const c of codes) releaseRoomCode(c);
  });
});

describe("GameRoom (server thật, client giả lập)", () => {
  let colyseus: ColyseusTestServer;

  beforeAll(async () => {
    colyseus = await boot(app);
  });
  afterAll(async () => {
    await colyseus.shutdown();
  });
  afterEach(async () => {
    await colyseus.cleanup();
  });

  it("tạo phòng → nhận mã phòng; bạn vào bằng mã đó", async () => {
    const host = await colyseus.sdk.create("game", { name: "Tuấn" });
    const welcome = await waitFor<WelcomeMsg>(host, "welcome");
    expect(welcome.code).toMatch(/^[A-Z2-9]{4}$/);
    expect(welcome.you).toBe(host.sessionId);
    expect(welcome.map.pits.length).toBeGreaterThan(0);

    const friend = await colyseus.sdk.joinById(welcome.code, { name: "Bảo" });
    const snap = await waitFor<Snapshot>(friend, "snap", (s) => s.players.length === 2);
    expect(snap.players.map((p) => p.name).sort()).toEqual(["Bảo", "Tuấn"]);
    expect(snap.host).toBe(host.sessionId);
    expect(snap.phase).toBe("lobby");
  });

  it("chỉ chủ phòng bấm Bắt đầu được", async () => {
    const host = await colyseus.sdk.create("game", {});
    const { code } = await waitFor<WelcomeMsg>(host, "welcome");
    const friend = await colyseus.sdk.joinById(code, {});
    const room = colyseus.getRoomById<GameRoom>(code) as unknown as GameRoom;
    await waitFor<Snapshot>(friend, "snap", (s) => s.players.length === 2);

    friend.send("start");
    await waitFor<Snapshot>(host, "snap");
    await waitFor<Snapshot>(host, "snap");
    expect(room.world.phase).toBe("lobby");

    host.send("start");
    const s = await waitFor<Snapshot>(friend, "snap", (x) => x.phase === "playing");
    expect(s.phase).toBe("playing");
  });

  it("input từ client làm nhân vật di chuyển trên server", async () => {
    const host = await colyseus.sdk.create("game", {});
    const first = await waitFor<Snapshot>(host, "snap", (s) => s.players.length === 1);
    const x0 = first.players[0].x;
    host.send("input", { mx: 1, my: 0, aim: 0, fire: false });
    const moved = await waitFor<Snapshot>(host, "snap", (s) => s.players[0].x > x0 + 30);
    expect(moved.players[0].x).toBeGreaterThan(x0 + 30);
  });

  it("chủ phòng thoát → người còn lại thành chủ phòng", async () => {
    const host = await colyseus.sdk.create("game", {});
    const { code } = await waitFor<WelcomeMsg>(host, "welcome");
    const friend = await colyseus.sdk.joinById(code, {});
    await waitFor<Snapshot>(friend, "snap", (s) => s.players.length === 2);
    await host.leave();
    const s = await waitFor<Snapshot>(friend, "snap", (x) => x.players.length === 1);
    expect(s.host).toBe(friend.sessionId);
  });

  it("thua trận → gửi kèm danh hiệu cuối trận", async () => {
    const host = await colyseus.sdk.create("game", {});
    const { code } = await waitFor<WelcomeMsg>(host, "welcome");
    const room = colyseus.getRoomById<GameRoom>(code) as unknown as GameRoom;
    host.send("start");
    await waitFor<Snapshot>(host, "snap", (s) => s.phase === "playing");
    const me = room.world.players.get(host.sessionId)!;
    room.world.stats[host.sessionId].friendlyHits = 3;
    me.state = "downed"; // giả lập bị hạ gục
    const s = await waitFor<Snapshot>(host, "snap", (x) => x.phase === "gameover");
    expect(s.awards?.some((a) => a.title === "Báo Thủ Của Trận")).toBe(true);
  });

  it("mua đồ qua mạng: thiếu tiền thì báo lỗi riêng cho người mua, đủ tiền thì trừ tiền chung", async () => {
    const host = await colyseus.sdk.create("game", {});
    const { code } = await waitFor<WelcomeMsg>(host, "welcome");
    const friend = await colyseus.sdk.joinById(code, {});
    const room = colyseus.getRoomById<GameRoom>(code) as unknown as GameRoom;
    host.send("start");
    await waitFor<Snapshot>(host, "snap", (s) => s.phase === "playing" && s.shopOpen);

    host.send("buy", { item: "reverse", target: friend.sessionId });
    const err = await waitFor<{ error: string }>(host, "buyError");
    expect(err.error).toBe("Không đủ tiền");

    room.world.money = 10;
    host.send("buy", { item: "reverse", target: friend.sessionId });
    const s = await waitFor<Snapshot>(friend, "snap", (x) => x.players.some((p) => p.curses.includes("reverse")));
    expect(s.money).toBe(6);
    // Người bị nguyền không biết ai mua
    const ev = s.events.find((e) => e.type === "cursed");
    expect(ev && "by" in ev).toBe(false);
  });

  it("chủ phòng chọn Báo Thủ Cup: snapshot có thông tin vòng, bản đồ theo vòng", async () => {
    const host = await colyseus.sdk.create("game", {});
    const { code } = await waitFor<WelcomeMsg>(host, "welcome");
    await colyseus.sdk.joinById(code, {});
    await colyseus.sdk.joinById(code, {});
    host.send("start", { mode: "cup" });
    const s = await waitFor<Snapshot>(host, "snap", (x) => x.phase === "playing" && !!x.cup);
    expect(s.mode).toBe("cup");
    expect(s.cup!.total).toBe(2); // 3 người: 1 vòng loại + chung kết
    expect(s.cup!.stage).toBe("intro");
    expect(s.cup!.keep).toBe(2);
    expect(s.map).toBe(ROUND_MAP[s.cup!.kind]);
    expect(s.shopOpen).toBe(false);
  });
});
