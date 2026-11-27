import type { Room } from "@colyseus/sdk";
import { SHOP, WEAPONS, type CurseType, type ShopItemId } from "../../shared/config";
import type { BuyErrorMsg, Snapshot } from "../../shared/protocol";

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
    $("btn-start").onclick = () => room.send("start");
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
    $("money").textContent = s.phase === "lobby" ? "" : `💰 ${s.money}`;
    $("money").hidden = s.phase === "lobby";
    $("wave").textContent =
      s.phase === "lobby"
        ? "Sảnh chờ"
        : s.breakLeft > 0
          ? `Đợt ${s.wave + 1} sau ${Math.ceil(s.breakLeft)}s`
          : `Đợt ${s.wave}/10 · còn ${s.enemies.length} quái`;

    // Danh sách người chơi (chỉ vẽ lại khi có thay đổi)
    const playersHtml = s.players
      .map((p) => {
        const hearts = p.downed ? (p.ghost ? "👻" : "🪦") : "❤️".repeat(Math.max(0, p.hp));
        const host = p.id === s.host ? " 👑" : "";
        const you = p.id === this.me ? " (bạn)" : "";
        const ready = s.shopOpen && p.ready ? " ✅" : "";
        return `<li><span style="color:${hex(p.color)}">●</span> ${esc(p.name)}${host}${you} ${hearts}${ready}</li>`;
      })
      .join("");
    if (playersHtml !== this.lastPlayers) {
      $("players").innerHTML = playersHtml;
      this.lastPlayers = playersHtml;
    }

    this.updateStatus(s, me);
    this.updateShop(s, me);

    // Sảnh chờ
    $("lobby-panel").hidden = s.phase !== "lobby";
    $("btn-start").hidden = !isHost;
    $("lobby-wait").hidden = isHost;

    this.updateResults(s, isHost);
  }

  /** Góc dưới trái: vũ khí, lời nguyền đang dính, hướng dẫn hồn ma. */
  private updateStatus(s: Snapshot, me: Snapshot["players"][number] | undefined) {
    let html = "";
    if (me && s.phase !== "gameover" && s.phase !== "victory") {
      if (me.downed && me.ghost) {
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
    const key = s.phase + awards + reveal;
    if (key !== this.lastResults) {
      $("results-title").textContent = s.phase === "victory" ? "🎉 CHIẾN THẮNG!" : `💀 THUA RỒI · Đợt ${s.wave}`;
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
