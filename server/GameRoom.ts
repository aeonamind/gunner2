import { Room, type Client } from "colyseus";
import { computeAwards, revealCurses, type Award, type CurseReveal } from "../shared/awards";
import { MAX_PLAYERS, TICK_RATE, isSkin } from "../shared/config";
import { makeSnapshot, type BuyErrorMsg, type BuyMsg, type WelcomeMsg } from "../shared/protocol";
import {
  addPlayer,
  backToLobby,
  buy,
  createWorld,
  emote,
  roll,
  removePlayer,
  setInput,
  setReady,
  startGame,
  step,
  type PlayerInput,
  type World,
} from "../shared/world";
import { generateRoomCode, releaseRoomCode } from "./roomCode";

export interface CreateOptions {
  seed?: number;
}

export interface JoinOptions {
  name?: string;
  skin?: string;
}

/**
 * Mỗi phòng = một World. Server là nơi quyết định mọi thứ:
 * client chỉ gửi input, server mô phỏng rồi gửi ảnh chụp trạng thái (snapshot) cho mọi người.
 */
export class GameRoom extends Room {
  maxClients = MAX_PLAYERS;
  world!: World;
  private end: { awards: Award[]; reveal: CurseReveal[] } | undefined;

  onCreate(options: CreateOptions = {}) {
    this.roomId = generateRoomCode();
    this.world = createWorld({ seed: options.seed });

    this.onMessage("input", (client: Client, msg: Partial<PlayerInput>) => {
      if (msg && typeof msg === "object") setInput(this.world, client.sessionId, msg);
    });

    this.onMessage("start", (client: Client, msg?: { mode?: unknown }) => {
      if (client.sessionId !== this.world.hostId || this.world.phase !== "lobby") return;
      this.end = undefined;
      startGame(this.world, msg?.mode === "cup" ? "cup" : "survival");
    });

    this.onMessage("lobby", (client: Client) => {
      const w = this.world;
      if (client.sessionId !== w.hostId || (w.phase !== "gameover" && w.phase !== "victory")) return;
      this.end = undefined;
      backToLobby(w);
    });

    this.onMessage("buy", (client: Client, msg: BuyMsg) => {
      if (!msg || typeof msg.item !== "string") return;
      const error = buy(this.world, client.sessionId, msg.item, typeof msg.target === "string" ? msg.target : undefined);
      if (error) client.send("buyError", { error } satisfies BuyErrorMsg);
    });

    this.onMessage("ready", (client: Client, msg: { ready?: boolean }) => {
      setReady(this.world, client.sessionId, msg?.ready !== false);
    });

    this.onMessage("skin", (client: Client, msg: { skin?: unknown }) => {
      const p = this.world.players.get(client.sessionId);
      if (p && isSkin(msg?.skin)) p.skin = msg.skin;
    });

    this.onMessage("roll", (client: Client) => roll(this.world, client.sessionId));
    this.onMessage("emote", (client: Client, msg: { emote?: number }) => {
      if (typeof msg?.emote === "number") emote(this.world, client.sessionId, msg.emote);
    });

    this.setSimulationInterval(() => this.tick(), 1000 / TICK_RATE);
  }

  /** Một nhịp game. Tách riêng để test có thể gọi trực tiếp. */
  tick() {
    const w = this.world;
    step(w, 1 / TICK_RATE);
    if ((w.phase === "gameover" || w.phase === "victory") && !this.end) {
      this.end = { awards: computeAwards(w), reveal: revealCurses(w) };
    }
    this.broadcast("snap", makeSnapshot(w, this.end));
    w.events = [];
  }

  onJoin(client: Client, options: JoinOptions = {}) {
    const name = typeof options.name === "string" ? options.name.trim() : "";
    const p = addPlayer(this.world, client.sessionId, name || `Gunner ${this.world.players.size + 1}`);
    if (isSkin(options.skin)) p.skin = options.skin;
    const welcome: WelcomeMsg = { code: this.roomId, you: client.sessionId, map: this.world.map };
    client.send("welcome", welcome);
  }

  onLeave(client: Client) {
    removePlayer(this.world, client.sessionId);
  }

  onDispose() {
    releaseRoomCode(this.roomId);
  }
}
