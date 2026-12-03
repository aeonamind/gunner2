import type { Room } from "@colyseus/sdk";
import { BIOMES, ROUND_INFO, SHOP, WEAPONS, biomeForWave, type CurseType, type ShopItemId } from "../../shared/config";

/** Biểu tượng quái cho dòng "Đợt sau" trong cửa hàng. */
const ENEMY_ICON: Record<string, string> = { grunt: "🧟", shooter: "🐝", slime: "🟢", slimelet: "🔵", frog: "🐸", snail: "🐌", boss: "👹" };
import type { BuyErrorMsg, CupSnap, Snapshot } from "../../shared/protocol";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");

const CURSE_WARNING: Record<CurseType, string> = {
  reverse: "🔄 Bạn bị nguyền: ĐẢO NGƯỢC PHÍM!",
  bigHead: "🎃 Bạn bị nguyền: ĐẦU TO, dễ trúng đạn!",
  fart: "💨 Bạn bị nguyền: bắn ra tiếng xì hơi…",
  disguise: "👺 Bạn bị nguyền: trông giống hệt quái!",
};

const UPGRADE_ITEMS: ShopItemId[] = ["hp", "speed", "fireRate", "heal"];
const CURSE_ITEMS: ShopItemId[] = ["reverse", "bigHead", "fart", "disguise"];

/** Giao diện HTML phủ lên canvas: mã phòng, người chơi, tiền, cửa hàng, thông báo, kết quả. */
export class Hud {
  private lastPlayers = "";
  private lastResults = "";
  private lastShop = "";
  private lastStatus = "";
  private lastRoundResults = "";
  private bannerTimer = 0;
  private shopHidden = false;
  private wasShopOpen = false;

  constructor(
    private room: Room,
    private me: string,
    code: string,
  ) {
    $("hud").hidden = false;
    $("room-code").textContent = `Phòng ${code}`;
    $("btn-start").onclick = () => room.send("start", { mode: "survival" });
    $("btn-cup").onclick = () => room.send("start", { mode: "cup" });
    $("btn-lobby").onclick = () => room.send("lobby");
    $("btn-shop-close").onclick = () => this.toggleShop();
    $("btn-copy").onclick = async () => {
      const url = `${location.origin}${location.pathname}?room=${code}`;
      try {
        await navigator.clipboard.writeText(url);
        this.feed("📋 Đã copy link mời, gửi cho bạn bè đi!");
      } catch {
        prompt("Copy link này gửi bạn bè:", url);
      }
    };
    room.onMessage("buyError", (m: BuyErrorMsg) => this.feed(`🛒 ${m.error}`));
  }

  toggleShop() {
    this.shopHidden = !this.shopHidden;
    this.lastShop = "";
  }

  update(s: Snapshot) {
    const isHost = s.host === this.me;
    const me = s.players.find((p) => p.id === this.me);

    // Thanh trên cùng
    const cup = s.mode === "cup" && s.phase !== "lobby" ? s.cup : null;
    $("money").textContent = s.phase === "lobby" ? "" : `💰 ${s.money}`;
    $("money").hidden = s.phase === "lobby" || s.mode === "cup";
    $("wave").textContent =
      s.phase === "lobby"
        ? "Sảnh chờ"
        : cup
          ? this.cupTopText(s, cup)
          : s.breakLeft > 0
            ? `Đợt ${s.wave + 1} sau ${Math.ceil(s.breakLeft)}s`
            : `Đợt ${s.wave}/10 · còn ${s.enemies.length} quái`;

    // Danh sách người chơi (chỉ vẽ lại khi có thay đổi)
    const playersHtml = s.players
      .map((p) => {
        let status = p.downed ? (p.ghost ? "👻" : "🪦") : "❤️".repeat(Math.max(0, p.hp));
        if (cup) {
          const inCup = cup.participants.includes(p.id);
          status = !inCup ? "👻 bị loại" : p.downed ? "💫 ra" : cup.kind === "fort" ? "❤️".repeat(Math.max(0, p.hp)) : "🏃";
          status += ` · 🏅${cup.points[p.id] ?? 0}`;
          if (cup.kind === "zone" && inCup) status += ` · 👑${Math.floor(cup.score[p.id] ?? 0)}s`;
          if (cup.kind === "tiles" && inCup) status += ` · 🧱${cup.score[p.id] ?? 0}`;
          if (cup.kind === "fort" && inCup) status += ` · 💀${cup.score[p.id] ?? 0}`;
        }
        const host = p.id === s.host ? " 👑" : "";
        const you = p.id === this.me ? " (bạn)" : "";
        const ready = s.shopOpen && p.ready ? " ✅" : "";
        return `<li><span style="color:${hex(p.color)}">●</span> ${esc(p.name)}${host}${you} ${status}${ready}</li>`;
      })
      .join("");
    if (playersHtml !== this.lastPlayers) {
      $("players").innerHTML = playersHtml;
      this.lastPlayers = playersHtml;
    }

    this.updateStatus(s, me);
    this.updateShop(s, me);
    this.updateCupCards(s, cup);

    // Sảnh chờ
    $("lobby-panel").hidden = s.phase !== "lobby";
    $("mode-buttons").hidden = !isHost;
    $("lobby-wait").hidden = isHost;

    this.updateResults(s, isHost);
  }

  /** Góc dưới trái: vũ khí, lời nguyền đang dính, hướng dẫn hồn ma. */
  private updateStatus(s: Snapshot, me: Snapshot["players"][number] | undefined) {
    let html = "";
    if (me && s.phase !== "gameover" && s.phase !== "victory") {
      if (me.downed && me.ghost && s.mode === "cup") {
        const tip = me.ghost[2]
          ? "👻 Đang nhập hồn quái! WASD để lái, chuột để ra chiêu"
          : me.possessReady
            ? `👻 ${me.spectator ? "Bạn đã bị loại" : "Bạn đã ra khỏi vòng"} — bay tới gần người đang chơi rồi bấm chuột để HÙ!${s.cup?.kind === "fort" ? " (hoặc nhập hồn quái)" : ""}`
            : "👻 Hồn ma đang lấy hơi…";
        html += `<div class="ghost">${tip}</div>`;
      } else if (me.downed && me.ghost) {
        const tip = me.ghost[2]
          ? "👻 Đang nhập hồn quái! WASD để lái, chuột để ra chiêu"
          : me.possessReady
            ? "👻 Bạn là hồn ma: bay tới quái và bấm chuột để NHẬP HỒN"
            : "👻 Hồn ma đang hồi sức…";
        html += `<div class="ghost">${tip}</div>`;
      } else if (!me.downed) {
        const w = me.weapon === "pistol" ? "🔫 Súng lục" : `${WEAPONS[me.weapon].emoji} ${WEAPONS[me.weapon].name} ×${me.ammo}`;
        html += `<div>${w}</div>`;
      }
      for (const c of me.curses) html += `<div class="curse">${CURSE_WARNING[c]}</div>`;
    }
    if (html !== this.lastStatus) {
      $("me-status").innerHTML = html;
      this.lastStatus = html;
    }
  }

  private updateShop(s: Snapshot, me: Snapshot["players"][number] | undefined) {
    const shop = $("shop");
    if (s.shopOpen && !this.wasShopOpen) this.shopHidden = false; // mỗi lần nghỉ tự mở lại
    this.wasShopOpen = s.shopOpen;
    shop.hidden = !s.shopOpen || this.shopHidden || !me;
    if (shop.hidden || !me) return;

    const others = s.players.filter((p) => p.id !== this.me);
    const readyCount = s.players.filter((p) => p.ready).length;
    $("shop-info").textContent = `💰 ${s.money} · ${Math.ceil(s.breakLeft)}s`;
    const nextBiome = biomeForWave(s.wave + 1);
    const biomeNote = nextBiome !== s.biome ? ` · sang ${BIOMES[nextBiome].emoji} ${BIOMES[nextBiome].name}` : "";
    $("shop-next").innerHTML = s.next
      ? `<b>Đợt ${s.wave + 1}:</b> ${s.next.map(([t, n]) => `${ENEMY_ICON[t] ?? "👾"}×${n}`).join(" ")}${biomeNote}`
      : "";

    const key = JSON.stringify([s.money, me.upgrades, me.hp, me.hpMax, me.downed, others.map((p) => [p.id, p.name, p.curses]), me.ready, readyCount, s.players.length]);
    if (key === this.lastShop) return;
    this.lastShop = key;

    const select = $<HTMLSelectElement>("curse-target");
    const prev = select.value;
    select.innerHTML = others.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
    if (others.some((p) => p.id === prev)) select.value = prev;
    const target = others.find((p) => p.id === select.value);

    const button = (item: ShopItemId) => {
      const def = SHOP[item];
      let note = `💰 ${def.cost}`;
      let disabled = s.money < def.cost;
      if (def.kind === "upgrade") {
        const lvl = me.upgrades[item as keyof typeof me.upgrades];
        note += ` · cấp ${lvl}/${def.max}`;
        if (lvl >= (def.max ?? Infinity)) disabled = true;
      } else if (def.kind === "heal") {
        if (me.downed || me.hp >= me.hpMax) disabled = true;
      } else if (!target || target.curses.includes(item as CurseType)) {
        disabled = true;
      }
      return `<button data-item="${item}" ${disabled ? "disabled" : ""}><span>${def.emoji} ${esc(def.name)}</span><span class="cost">${note}</span></button>`;
    };
    $("shop-upgrades").innerHTML = UPGRADE_ITEMS.map(button).join("");
    $("shop-curses").innerHTML = others.length ? CURSE_ITEMS.map(button).join("") : `<p class="help">Phải có bạn thì mới nguyền được 😅</p>`;

    for (const b of shop.querySelectorAll<HTMLButtonElement>("button[data-item]")) {
      b.onclick = () => {
        const item = b.dataset.item as ShopItemId;
        const msg = SHOP[item].kind === "curse" ? { item, target: select.value } : { item };
        this.room.send("buy", msg);
      };
    }
    select.onchange = () => {
      this.lastShop = "";
    };

    const ready = $<HTMLButtonElement>("btn-ready");
    ready.textContent = me.ready ? `✅ Đã sẵn sàng (${readyCount}/${s.players.length})` : `Sẵn sàng! (${readyCount}/${s.players.length})`;
    ready.onclick = () => this.room.send("ready", { ready: !me.ready });
  }

  private nameHtml(s: Snapshot, id: string) {
    const p = s.players.find((x) => x.id === id);
    return p ? `<span style="color:${hex(p.color)}">${esc(p.name)}</span>` : "Người đã thoát";
  }

  private cupTopText(s: Snapshot, cup: CupSnap): string {
    const info = ROUND_INFO[cup.kind];
    const t = Math.ceil(cup.timer);
    if (cup.kind === "island") {
      const [a, b] = cup.participants;
      const nm = (id: string) => s.players.find((p) => p.id === id)?.name ?? "?";
      const score = b ? `${nm(a)} ${cup.wins[a] ?? 0} – ${cup.wins[b] ?? 0} ${nm(b)}` : nm(a);
      return `🥊 Chung kết · Ván ${cup.game} · ${score}${cup.stage === "play" ? ` · ${t}s` : ""}`;
    }
    const keep = cup.stage === "results" ? "" : ` · Top ${cup.keep} đi tiếp`;
    return `Vòng ${cup.round}/${cup.total} · ${info.emoji} ${info.name}${cup.stage === "play" ? ` · ${t}s` : ""}${keep}`;
  }

  /** Thẻ giới thiệu vòng (luật + đếm ngược) và bảng kết quả sau mỗi vòng. */
  private updateCupCards(s: Snapshot, cup: CupSnap | null) {
    const intro = !!cup && s.phase === "playing" && cup.stage === "intro";
    $("round-card").hidden = !intro;
    if (intro) {
      const info = ROUND_INFO[cup.kind];
      const final = cup.kind === "island";
      $("round-emoji").textContent = info.emoji;
      $("round-sub").textContent = final ? `CHUNG KẾT · VÁN ${cup.game}` : `VÒNG ${cup.round}/${cup.total} · TOP ${cup.keep} ĐI TIẾP`;
      $("round-name").textContent = info.name;
      $("round-rules").textContent = info.rules;
      $("round-count").textContent = String(Math.max(1, Math.ceil(cup.timer)));
    }

    const results = !!cup && s.phase === "playing" && cup.stage === "results" && !!cup.last;
    $("round-results").hidden = !results;
    if (!results || !cup.last) return;
    const last = cup.last;
    const key = `rr${last.roundNo}`;
    if (this.lastRoundResults === key) return;
    this.lastRoundResults = key;
    const info = ROUND_INFO[last.kind];
    $("rr-title").textContent = cup.champion ? `👑 VÔ ĐỊCH!` : `${info.emoji} Kết quả: ${info.name}`;
    $("rr-list").innerHTML = last.ranking
      .map((id, i) => {
        const out = last.eliminated.includes(id);
        const tag = cup.champion === id ? " 👑" : out ? " ❌ bị loại" : " ✅";
        return `<li class="${out ? "out" : ""}"><span class="rank">${i + 1}</span>${this.nameHtml(s, id)}${tag}<span class="pts">🏅 ${cup.points[id] ?? 0}</span></li>`;
      })
      .join("");
    const left = cup.participants.length;
    $("rr-next").textContent = cup.champion
      ? `${s.players.find((p) => p.id === cup.champion)?.name ?? "?"} là Vua Báo Thủ!`
      : left === 2
        ? "🥊 Tiếp theo: CHUNG KẾT 1v1!"
        : `${left} người vào vòng sau`;
  }

  private updateResults(s: Snapshot, isHost: boolean) {
    const ended = s.phase === "gameover" || s.phase === "victory";
    $("results").hidden = !ended;
    if (!ended) {
      this.lastResults = "";
      return;
    }
    const nameOf = (id: string) => {
      const p = s.players.find((x) => x.id === id);
      return p ? `<span style="color:${hex(p.color)}">${esc(p.name)}</span>` : "Người đã thoát";
    };
    const awards = (s.awards ?? [])
      .map((a) => `<li><span class="emoji">${a.emoji}</span><span class="who">${esc(a.title)}: ${nameOf(a.playerId)}</span><span class="desc">${esc(a.desc)}</span></li>`)
      .join("");
    const reveal = (s.reveal ?? []).map((r) => `<li>Đợt ${r.wave}: ${nameOf(r.by)} → ${nameOf(r.target)} · ${esc(r.text)}</li>`).join("");
    const cup = s.mode === "cup" ? s.cup : null;
    const standings = cup
      ? Object.entries(cup.points)
          .filter(([id]) => s.players.some((p) => p.id === id))
          .sort((a, b) => b[1] - a[1])
          .map(([id, pts], i) => `<li><span class="rank">${i + 1}</span>${nameOf(id)}${id === cup.champion ? " 👑" : ""}<span class="pts">🏅 ${pts}</span></li>`)
          .join("")
      : "";
    const key = s.phase + awards + reveal + standings;
    if (key !== this.lastResults) {
      const champ = cup?.champion ? s.players.find((p) => p.id === cup.champion)?.name : undefined;
      $("results-title").textContent = cup
        ? champ
          ? `👑 ${champ} vô địch Báo Thủ Cup!`
          : "🏆 Báo Thủ Cup kết thúc"
        : s.phase === "victory"
          ? "🎉 CHIẾN THẮNG!"
          : `💀 THUA RỒI · Đợt ${s.wave}`;
      $("standings").innerHTML = standings;
      $("standings").hidden = !standings;
      $("awards").innerHTML = awards || "<li>Trận này ai cũng hiền lành… lạ thật.</li>";
      $("reveal").innerHTML = reveal;
      $("reveal-box").hidden = !reveal;
      this.lastResults = key;
    }
    $("btn-lobby").hidden = !isHost;
    $("results-wait").hidden = isHost;
  }

  feed(text: string) {
    const li = document.createElement("li");
    li.textContent = text;
    const list = $("feed");
    list.prepend(li);
    while (list.children.length > 6) list.lastElementChild!.remove();
    setTimeout(() => (li.style.opacity = "0"), 5000);
    setTimeout(() => li.remove(), 5700);
  }

  banner(text: string) {
    const b = $("banner");
    b.textContent = text;
    b.classList.add("show");
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => b.classList.remove("show"), 1800);
  }
}
