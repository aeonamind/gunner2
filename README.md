# Gunner 2: Đồng Đội Báo Thủ

Game bắn súng top-down nhiều người chơi trên trình duyệt. Mọi người hợp tác sống sót qua 10 đợt quái,
nhưng bắn trúng đồng đội thì bạn mình bị **văng xa** (không mất máu)… và trên bản đồ có hố. 😈

**Công nghệ:** TypeScript · [Phaser 4](https://phaser.io) (vẽ hình) · [Colyseus](https://colyseus.io) (server, phòng chơi) · Vitest (test)

## Chạy

```bash
npm install
npm run dev      # server (cổng 2567) + client (cổng 5173)
```

- Mở http://localhost:5173, bấm **Tạo phòng mới**, rồi bấm **Copy link mời** để gửi cho bạn bè.
- Bạn bè cùng Wi-Fi/LAN: vào `http://<IP-máy-bạn>:5173` (Vite in ra dòng `Network:`).
- Muốn chơi thử nhiều người trên một máy: mở thêm một cửa sổ ẩn danh.

**Điều khiển:** WASD/mũi tên để di chuyển · chuột để ngắm · giữ chuột trái để bắn · `Space`/chuột phải để **lăn né** · `1`–`4` biểu cảm 😂😡🙏💀 ·
`B` mở/đóng cửa hàng · `M` tắt/bật âm thanh.

## Chế độ "Sinh tồn Báo Thủ"

- **10 đợt quái**, boss ở đợt 5 và 10. Bạn bị hạ thì đứng cạnh 3 giây để hồi sinh; qua đợt thì ai nằm cũng sống lại.
- **Bắn trúng bạn = bạn văng xa**, đẩy bạn xuống hố thì được tính công (giải *Sát Thủ Đồng Đội*).
- **Hộp vũ khí 🎁** rơi định kỳ, hết đạn thì quay về súng lục:
  🐔 Súng gà (gà chạy lung tung rồi nổ) · 🩴 Dép tổ ong (bay ra rồi quay về, đập trúng cả 2 chiều) ·
  📢 Loa phường (choáng + thổi văng mọi thứ xung quanh) · 🧲 Súng nam châm (hút người/quái về phía mình) ·
  🔀 Súng hoán đổi (đổi chỗ với thứ trúng đạn, kể cả quái đứng mép hố…) ·
  💦 Súng nước (xịt liên tục, không sát thương nhưng đẩy mọi thứ — tưới quái hoặc bạn xuống hố) ·
  🧨 Pháo Tết (lăn chậm dần rồi nổ ĐÙNG + 4 tiếng tạch xung quanh).
- **Bối cảnh đổi theo đợt:** 🌿 đồng cỏ (1–3) · 🏜️ sa mạc (4–6) · ❄️ xứ tuyết (7–9, đất trơn: bị bắn văng xa gấp đôi) ·
  🌋 hang dung nham (đợt 10).
- **Tiền chung 💰** từ giết quái và qua đợt. **Cửa hàng** mở giữa các đợt (12 giây, ai cũng bấm *Sẵn sàng* thì vào luôn),
  có dòng **xem trước đợt sau** (quái gì, bao nhiêu con, có đổi bối cảnh không):
  - Nâng cấp cho mình: +1 máu tối đa, +10% tốc chạy, bắn nhanh hơn, bát phở hồi đầy máu.
  - **Lời nguyền bí mật** cho bạn (kéo dài 1 đợt): đảo ngược phím, đầu to dễ trúng đạn, bắn ra tiếng xì hơi
    (thổi văng người đứng cạnh), giả làm quái. Không ai biết ai mua — cho đến màn hình kết quả.
- **Lăn né 🤸** (hồi 1 giây): đang lăn thì đạn bay xuyên qua, không ai đẩy được bạn, và lăn cũng hủy luôn cú văng đang dính.
  Nhưng lăn trúng hố thì vẫn rơi.
- **Văng áp dụng cho cả quái:** đạn quái bắn trúng quái khác thì con đó cũng văng và mất máu → dụ quái bắn nhau, đẩy nhau xuống hố.
- **Quái** xuất hiện dần theo đợt: 🧟 zombie · 🐝 ong bắn đạn (đợt 2+) · 🟢 slime chết thì tách đôi (3+) ·
  🐸 ếch nháy đỏ rồi phóng hất người (4+, phóng qua hố là tự rơi) · 🐌 ốc trúng đạn thì rụt vỏ, miễn sát thương nhưng trượt như
  đá — bắn vỏ ốc cho húc quái khác hoặc đẩy xuống hố (6+). Boss là zombie đỏ khổng lồ.
- **Hồn ma 👻**: bị hạ thì bay tự do, tới gần quái và bấm chuột để **nhập hồn** 8 giây — lái quái đi cắn bạn bè.
- **Giải thưởng cuối trận**: Báo Thủ Của Trận, Sát Thủ Đồng Đội, Kẻ Đứng Sau Màn, Hồn Ma Báo Oán, Trùm Nuôi Gà, Tự Hủy…

## Chế độ "Báo Thủ Cup" 🏆

Nhiều vòng chơi, mỗi vòng loại khoảng ⅓ số người (ít nhất 1), còn 2 người thì vào **chung kết 1v1**.
Ví dụ 6 người: 6 → 4 → 3 → 2 → 🥊 (4 vòng). Thứ hạng mỗi vòng cho điểm 🏅, vô địch được thêm điểm thưởng.

| Vòng | Luật |
|---|---|
| 👑 Chiếm Cái Chiếu | Đứng trên chiếu để ghi điểm (đông người thì chia nhau), chiếu dời chỗ mỗi 10 giây. Rơi hố thì 2 giây sau mọc lại. |
| 🧟 Thủ Thành | Sống sót trước quái mọc liên tục. Bị hạ là bị loại, không ai hồi sinh. |
| 🧊 Sân Băng | Hồ băng tròn, mặt băng cực trơn (trúng đạn là trượt dài). Rơi xuống hồ hoặc hố băng là bị loại. |
| 🧱 Sàn Gạch Bông | Gạch nứt khi bị giẫm lâu và khi đạn bay qua (đạn phải bay ~90px mới làm nứt). Rơi xuống vực là bị loại. |
| 🥊 Đảo Cuối Cùng | Chung kết 1v1 trên đảo co dần. Hất đối thủ xuống biển, thắng 2 ván là vô địch. |

Người bị loại thành 👻 hồn ma: bay tới gần người đang chơi và bấm chuột để **"Hù!"** thổi văng họ
(vòng Thủ Thành thì nhập hồn quái được). Logic nằm ở `shared/cup.ts`, test ở `shared/test/cup.test.ts`.

## Đồ họa 3D

Thêm `?3d` vào link để vẽ bằng **Three.js** (`client/src/three/`): mọi mô hình (nhân vật, quái, cột kẹo, hố, gạch bông, đảo…) đều tạo bằng code, không cần file asset.
Chọn ngoại hình 🍬 **Kẹo Dẻo** hoặc 🥟 **Bánh Bao** ở menu hoặc trong sảnh chờ (chỉ hiện ở bản 3D). Mặc định là bản 2D (Phaser).

**Chống lag:** client tự dự đoán chuyển động của chính mình (`shared/predict.ts`, dùng đúng công thức của server), bấm phím là chạy ngay;
khi snapshot về thì đối chiếu theo số thứ tự input (`ack`) và kéo lệch về từ từ. Người chơi khác và quái vẫn được làm mượt theo snapshot.

## Đồ họa & âm thanh

Sprite, bản đồ và âm thanh lấy từ Gunner 1 (Unity). Script `tools/build-assets.mjs` cắt phần trong suốt của
ảnh gốc 2048×2048, thu nhỏ, ghép thành spritesheet, đổi màu tóc nhân vật cho 6 người chơi, rồi sinh
`client/src/assets.gen.ts`. Sửa hoặc thêm sprite trong Gunner 1 thì chạy lại:

```bash
npm run assets -- "<đường dẫn tới Gunner-TopDownShooter>/Assets"
```

Nhân vật (6 người chơi, zombie, ong, boss zombie đỏ) và chướng ngại vật (đá, bụi cây, thùng gỗ) được thay bằng sprite
**CC0 của [Kenney](https://www.kenney.nl)**: *Toon Characters 1* và *Platformer Pack Redux* (tải trên OpenGameArt, link trong
`tools/build-kenney.mjs`). Giải nén 2 bộ vào `<thư mục>/toon` và `<thư mục>/redux` rồi chạy (sau `npm run assets` nếu có chạy lại):

```bash
npm run assets:kenney -- "<thư mục>"
```

Kết quả nằm trong `client/public/gfx` và `client/public/sfx` (đã có sẵn, không cần chạy lại nếu không đổi asset).

## Test

```bash
npm test             # chạy toàn bộ test (khoảng 3 giây)
npm run test:watch   # tự chạy lại test mỗi khi lưu file
npm run typecheck    # kiểm tra kiểu TypeScript
```

## Cấu trúc

```
shared/          Lõi game: logic thuần, KHÔNG phụ thuộc Phaser/Colyseus → test được 100%
  config.ts      Toàn bộ con số cân bằng game (máu, tốc độ, lực giật, đợt quái…)
  world.ts       Mô phỏng: di chuyển, bắn, knockback, hố, hồi sinh, quái, boss, đợt quái
  awards.ts      Danh hiệu cuối trận
  protocol.ts    Định dạng tin nhắn client ↔ server
  test/          Test cho lõi game
server/          Colyseus: mỗi phòng chứa một World, chạy step() 30 lần/giây rồi gửi snapshot
client/          Phaser: chỉ vẽ snapshot + gửi input; giao diện HTML (menu, HUD, kết quả)
tools/           build-assets.mjs: chuyển asset Unity của Gunner 1 thành spritesheet cho web
```

**Nguyên tắc:** mọi luật chơi nằm trong `shared/world.ts`. Server là nơi quyết định, client chỉ hiển thị.
Thêm cơ chế mới thì viết test trong `shared/test/` trước, dùng `run(world, giây)` để tua nhanh thời gian.

## Đưa lên mạng

```bash
npm run build    # build client vào dist/
npm start        # server phục vụ luôn trang web và WebSocket trên cùng một cổng (PORT, mặc định 2567)
```

Deploy lên Fly.io, Railway, Render hoặc một VPS có Node 22+.

### Deploy lên k3s (GitOps)

Image được build bởi GitHub Actions (`.github/workflows/ci-cd.yml`), chart Helm nằm ở repo
[aeonamind/gitops](https://github.com/aeonamind/gitops) → `infra/gunner2`, ArgoCD tự đồng bộ.

1. Push lên `main` → CI chạy typecheck + test → build `aeonamind/gunner2:<sha>` → đẩy lên Docker Hub.
2. CI sửa `image.tag` trong `gitops/infra/gunner2/values.yaml` → ArgoCD deploy bản mới.

Secrets cần có trong repo này: `DOCKER_USERNAME`, `DOCKER_PASSWORD`, `GITOPS_TOKEN` (giống sound-bot).

Lưu ý: phòng chơi nằm trong RAM nên chỉ chạy **1 replica**; mỗi lần deploy các trận đang chơi sẽ bị ngắt.
