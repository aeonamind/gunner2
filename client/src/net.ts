import { Client, type Room } from "@colyseus/sdk";
import { ROOM_NAME, normalizeRoomCode } from "../../shared/protocol";

/**
 * Địa chỉ server:
 * - Chạy dev (Vite, cổng 5173): server ở cùng máy, cổng 2567 → bạn bè cùng mạng LAN vào bằng IP máy bạn.
 * - Production (server phục vụ luôn trang web): cùng host với trang.
 * - Hoặc đặt VITE_SERVER_URL khi build để trỏ tới server riêng.
 */
function serverUrl(): string {
  const fromEnv = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (fromEnv) return fromEnv;
  const proto = location.protocol === "https:" ? "wss" : "ws";
  if (location.port === "5173") return `${proto}://${location.hostname}:2567`;
  return `${proto}://${location.host}`;
}

const client = new Client(serverUrl());

export function createRoom(name: string, skin: string): Promise<Room> {
  return client.create(ROOM_NAME, { name, skin });
}

export function joinRoom(code: string, name: string, skin: string): Promise<Room> {
  return client.joinById(normalizeRoomCode(code), { name, skin });
}
