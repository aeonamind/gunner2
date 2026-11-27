import { SHOP, type CurseType } from "./config";
import type { Stats, World } from "./world";

export interface Award {
  emoji: string;
  title: string;
  desc: string;
  playerId: string;
  value: number;
}

interface AwardDef {
  emoji: string;
  title: string;
  desc: (v: number) => string;
  stat: keyof Stats;
}

const DEFS: AwardDef[] = [
  { emoji: "🏆", title: "Báo Thủ Của Trận", stat: "friendlyHits", desc: (v) => `Bắn trúng đồng đội ${v} lần` },
  { emoji: "🕳️", title: "Sát Thủ Đồng Đội", stat: "friendlyKills", desc: (v) => `Đẩy ${v} đồng đội xuống hố` },
  { emoji: "🎭", title: "Kẻ Đứng Sau Màn", stat: "cursesBought", desc: (v) => `Bí mật mua ${v} lời nguyền cho bạn bè` },
  { emoji: "👻", title: "Hồn Ma Báo Oán", stat: "ghostHits", desc: (v) => `Làm hồn ma phá người sống ${v} lần` },
  { emoji: "🐔", title: "Trùm Nuôi Gà", stat: "chickenKills", desc: (v) => `${v} con quái chết vì gà` },
  { emoji: "🤡", title: "Tự Hủy", stat: "selfFalls", desc: (v) => `Tự đi xuống hố ${v} lần` },
  { emoji: "🕊️", title: "Liệt Sĩ", stat: "deaths", desc: (v) => `Bị hạ gục ${v} lần` },
  { emoji: "🔫", title: "Trùm Diệt Quái", stat: "kills", desc: (v) => `Hạ ${v} con quái` },
  { emoji: "🎆", title: "Xả Đạn Vô Tội Vạ", stat: "shots", desc: (v) => `Bắn ${v} phát` },
];

/** Danh hiệu cuối trận: ai cao nhất mỗi chỉ số thì nhận (hòa thì người vào phòng trước). */
export function computeAwards(w: World): Award[] {
  const ids = [...w.players.keys()];
  const awards: Award[] = [];
  const champ = w.cup?.champion;
  if (champ && w.players.has(champ)) {
    const pts = w.cup!.points[champ] ?? 0;
    awards.push({ emoji: "👑", title: "Vua Báo Thủ Cup", desc: `Vô địch với ${pts} điểm`, playerId: champ, value: pts });
  }
  for (const def of DEFS) {
    let best: string | null = null;
    let bestV = 0;
    for (const id of ids) {
      const v = w.stats[id]?.[def.stat] ?? 0;
      if (v > bestV) {
        bestV = v;
        best = id;
      }
    }
    if (best) awards.push({ emoji: def.emoji, title: def.title, desc: def.desc(bestV), playerId: best, value: bestV });
  }
  return awards;
}

export interface CurseReveal {
  by: string;
  target: string;
  curse: CurseType;
  text: string;
  wave: number;
}

/** Cuối trận mới lộ: ai đã bí mật nguyền ai. */
export function revealCurses(w: World): CurseReveal[] {
  return w.curseLog.map((c) => ({ ...c, text: `${SHOP[c.curse].emoji} ${SHOP[c.curse].name}` }));
}
