import type { Room } from "@colyseus/sdk";
import Phaser from "phaser";
import type { WelcomeMsg } from "../../shared/protocol";
import { GameScene } from "./GameScene";
import { createRoom, joinRoom } from "./net";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const nameInput = $<HTMLInputElement>("name");
const codeInput = $<HTMLInputElement>("code");
const errorEl = $("menu-error");

// Nhớ tên lần trước; link mời ?room=ABCD tự điền mã phòng
nameInput.value = localStorage.getItem("gunner2.name") ?? "";
const invited = new URLSearchParams(location.search).get("room");
if (invited) codeInput.value = invited.toUpperCase();

async function enter(join: () => Promise<Room>) {
  errorEl.textContent = "";
  const name = nameInput.value.trim();
  localStorage.setItem("gunner2.name", name);
  for (const b of document.querySelectorAll<HTMLButtonElement>("#menu button")) b.disabled = true;
  try {
    const room = await join();
    // Snapshot đến trong lúc Phaser còn tải ảnh → bỏ qua (scene sẽ đăng ký handler thật khi sẵn sàng)
    room.onMessage("snap", () => {});
    const welcome = await new Promise<WelcomeMsg>((resolve) => room.onMessage("welcome", resolve));
    $("menu").hidden = true;
    history.replaceState(null, "", `?room=${welcome.code}`);
    startGame(room, welcome);
  } catch (err) {
    console.error(err);
    const msg = err instanceof Error ? err.message : String(err);
    errorEl.textContent = /not found|invalid|locked|full/i.test(msg)
      ? "Không tìm thấy phòng hoặc phòng đã đầy."
      : "Không kết nối được server. Bạn đã chạy `npm run dev` chưa?";
  } finally {
    for (const b of document.querySelectorAll<HTMLButtonElement>("#menu button")) b.disabled = false;
  }
}

$("btn-create").onclick = () => enter(() => createRoom(nameInput.value.trim()));
$("btn-join").onclick = () => {
  if (codeInput.value.trim().length < 4) {
    errorEl.textContent = "Nhập mã phòng 4 ký tự.";
    return;
  }
  enter(() => joinRoom(codeInput.value, nameInput.value.trim()));
};
codeInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("btn-join").click();
});

function startGame(room: Room, welcome: WelcomeMsg) {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    backgroundColor: "#101216",
    scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
    antialias: true,
  });
  game.scene.add("game", GameScene, true, { room, map: welcome.map, me: welcome.you, code: welcome.code });
}
