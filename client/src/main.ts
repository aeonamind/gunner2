import type { Room } from "@colyseus/sdk";
import type { WelcomeMsg } from "../../shared/protocol";
import { isSkin, type Skin } from "../../shared/config";
import { createRoom, joinRoom } from "./net";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const nameInput = $<HTMLInputElement>("name");
const codeInput = $<HTMLInputElement>("code");
const errorEl = $("menu-error");

/** ?3d → vẽ bằng Three.js (cần WebGL2); mặc định 2D. Chọn ngoại hình chỉ có ở bản 3D. */
const use3d = new URLSearchParams(location.search).has("3d") && hasWebGL();
for (const el of document.querySelectorAll<HTMLElement>(".skin-pick")) el.hidden = !use3d;

// Ngoại hình 3D: chọn ở menu (gửi kèm khi vào phòng) hoặc trong sảnh chờ
let skin: Skin = isSkin(localStorage.getItem("gunner2.skin")) ? (localStorage.getItem("gunner2.skin") as Skin) : "gummy";
let currentRoom: Room | null = null;
function setSkin(next: Skin) {
  skin = next;
  localStorage.setItem("gunner2.skin", next);
  for (const b of document.querySelectorAll<HTMLButtonElement>(".skin-pick button")) b.classList.toggle("on", b.dataset.skin === next);
  currentRoom?.send("skin", { skin: next });
}
for (const b of document.querySelectorAll<HTMLButtonElement>(".skin-pick button")) b.onclick = () => isSkin(b.dataset.skin) && setSkin(b.dataset.skin);
setSkin(skin);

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
    history.replaceState(null, "", `?room=${welcome.code}${use3d ? "&3d" : ""}`);
    currentRoom = room;
    await startGame(room, welcome);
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

$("btn-create").onclick = () => enter(() => createRoom(nameInput.value.trim(), skin));
$("btn-join").onclick = () => {
  if (codeInput.value.trim().length < 4) {
    errorEl.textContent = "Nhập mã phòng 4 ký tự.";
    return;
  }
  enter(() => joinRoom(codeInput.value, nameInput.value.trim(), skin));
};
codeInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("btn-join").click();
});

/** Mặc định vẽ 2D (Phaser); thêm ?3d vào link để dùng bản 3D (Three.js). */
async function startGame(room: Room, welcome: WelcomeMsg) {
  if (!use3d) {
    const [{ default: Phaser }, { GameScene }] = await Promise.all([import("phaser"), import("./GameScene")]);
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: "game",
      backgroundColor: "#101216",
      scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
      antialias: true,
    });
    game.scene.add("game", GameScene, true, { room, map: welcome.map, me: welcome.you, code: welcome.code });
    return;
  }
  const { Game3D } = await import("./three/Game3D");
  new Game3D($("game"), room, welcome.you, welcome.code, welcome.map);
}

function hasWebGL() {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}
