import { describe, expect, it } from "vitest";
import { PLAYER } from "../config";
import { predictStep, reconcile, type PredInput } from "../predict";
import { setInput, step } from "../world";
import { DT, place, playingWorld } from "./helpers";

describe("dự đoán chuyển động phía client", () => {
  it("chạy lại input giống hệt server (kể cả knockback và va cột)", () => {
    const w = playingWorld(["a"]);
    const p = place(w, "a", 330, 300); // sát cột (400, 300)
    p.kx = 300; // vừa bị bắn văng
    const pred = { x: p.x, y: p.y, kx: p.kx, ky: p.ky };
    const inputs = [
      { mx: 1, my: 0 },
      { mx: 1, my: 1 },
      { mx: 0, my: -1 },
      { mx: -1, my: 0 },
    ];
    for (let t = 0; t < 40; t++) {
      const i = inputs[Math.floor(t / 10)];
      setInput(w, "a", i);
      step(w, DT);
      predictStep(w.map, pred, i, PLAYER.speed, false, DT);
    }
    expect(pred.x).toBeCloseTo(p.x, 6);
    expect(pred.y).toBeCloseTo(p.y, 6);
  });

  it("đối chiếu: bỏ input server đã nhận, chạy lại phần còn lại", () => {
    const w = playingWorld(["a"]);
    const p = place(w, "a", 800, 300);
    const pending: PredInput[] = [];
    // client gửi 6 input, server mới xử lý 3 cái đầu
    for (let seq = 1; seq <= 6; seq++) pending.push({ seq, mx: 1, my: 0 });
    for (const i of pending.slice(0, 3)) {
      setInput(w, "a", i);
      step(w, DT);
    }
    expect(p.inputSeq).toBe(3);
    const r = reconcile(w.map, { x: p.x, y: p.y, kx: p.kx, ky: p.ky }, p.inputSeq, pending, PLAYER.speed, false, DT);
    expect(r.pending.map((i) => i.seq)).toEqual([4, 5, 6]);
    expect(r.state.x).toBeCloseTo(800 + PLAYER.speed * DT * 6, 6);
  });

  it("server bỏ qua seq cũ hoặc bậy", () => {
    const w = playingWorld(["a"]);
    setInput(w, "a", { seq: 10 });
    setInput(w, "a", { seq: 4 });
    setInput(w, "a", { seq: Number.NaN });
    setInput(w, "a", { seq: 1e30 });
    expect(w.players.get("a")!.inputSeq).toBe(10);
  });
});
