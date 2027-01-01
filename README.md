# ChatHeads — bong bóng chat nổi cho jinsb

Bong bóng chat (chat head) nổi trên **mọi app** cho **Messages, Zalo, Messenger, Telegram**.
Bong bóng làm **giống chat head Messenger**: vòng tròn trắng có viền màu app, icon app thật ở giữa,
huy hiệu đỏ và bóng đổ mềm. Chạm vào bong bóng để mở một **cửa sổ nổi hiển thị giao diện thật của
app** (giống chat head của Android), kéo được, có nút đóng; giữ và kéo bong bóng để đổi chỗ, thả ra
thì bám mép màn hình. Số tin chưa đọc lấy từ huy hiệu của app trên màn hình chính.

Đây là một **tweak script của [jinsb](https://github.com/34306/jinsb)**: không cần jailbreak, chỉ
cần cài jinsb (iOS 27.0 – 27.2.1, arm64e) rồi thêm source này vào app.

## Có gì trong bong bóng

- 4 bong bóng ứng dụng (bật/tắt từng cái trong cài đặt): Messages, Zalo, Messenger, Telegram.
- Icon app thật (lấy từ SpringBoard); nếu không lấy được thì dùng nền màu app + chữ cái đầu.
- Huy hiệu số tin chưa đọc (lấy từ huy hiệu của icon app — không đọc nội dung tin nhắn).
- Vòng tròn trắng dày có viền màu app như chat head Messenger, bóng đổ mềm; hiệu ứng phóng ra khi
  xuất hiện, phồng lên khi chạm/kéo, huy hiệu nảy khi có tin mới.
- Kéo để di chuyển, thả ra bám mép trái/phải (tắt được), rung nhẹ khi thả.
- Tự ẩn khi khoá máy, tự xoay theo giao diện, đổi kích thước / độ đậm ngay lập tức.
- Bong bóng chỉ chiếm đúng vùng của nó: chạm ra ngoài vẫn đi xuống app bên dưới như bình thường.

## Cửa sổ nổi (chat head kiểu Android)

- Chạm bong bóng → mở **cửa sổ nổi** chứa **scene thật** của app (không phải ảnh chụp, không phải
  bản sao): cuộn, bấm, nhắn tin ngay trong cửa sổ nếu app nhận cảm ứng bình thường.
- **Kéo thanh tiêu đề** để dời cửa sổ; **bấm ✕** để đóng về bong bóng. Cửa sổ không phủ hết màn
  hình nên vẫn chạm được app bên dưới ở phần còn lại.
- **Kéo tay nắm ◢ ở góc dưới-phải** để đổi kích thước cửa sổ; kích thước được nhớ cho từng app
  trong phiên chạy. Nội dung app được thu/phóng đều theo khung, không bị méo.
- **Xoay ngang:** cửa sổ và bong bóng tự đổi bố cục, cửa sổ vẫn nằm gọn trong màn hình; bong bóng
  bám mép theo chiều ngang của giao diện.
- **Bàn phím thật của app:** tweak dùng đúng view scene của SpringBoard (scene handle →
  `newSceneViewController`), đưa scene handle vào danh sách “đang ở trước” của `SBSceneManager`, và
  chặn SpringBoard giành bàn phím cho cửa sổ của tweak. Nhờ vậy chạm ô nhập trong cửa sổ là bàn phím
  hiện, gõ và gửi tin được.
- **Tự né bàn phím:** khi bàn phím hiện, cửa sổ nổi thu nhỏ (nếu cần) và dời lên trên bàn phím; khi
  bàn phím ẩn, cửa sổ trở lại kích thước/chỗ cũ.
- Thẻ cửa sổ nền trắng, đầu thẻ có icon app + tên app và nút ✕ tròn; có hiệu ứng phóng to + mờ dần
  khi mở.
- App chưa chạy (hoặc chạy nền mà **chưa vẽ layer nào**): tweak khởi động app ở nền rồi **đánh thức
  bằng `kill(pid, SIGCONT)`** (qua `__jinsb.tools.C` của jinsb 2.4+), giữ app bằng RBSAssertion và
  ép scene foreground — app vẽ ngay trong nền, cửa sổ nổi hiện ra **mà không mở app toàn màn hình**.
  Nếu jinsb cũ không gọi C được, sau ~4 s tweak mới đưa app ra trước (như bản 1.4), rồi bấm về
  màn hình chính ngay khi có layer. App vẫn được giữ bằng assertion + hook foreground.
- Trong lúc chờ app vẽ, cửa sổ hiện lớp phủ tối có tên app + “đang mở…” + vòng quay, không phải ô đen.
  Nếu sau ~7 giây vẫn trống, tweak tự đánh thức lại (tối đa 2 lần). Sau đó **giữ cửa sổ** và đổi lời
  nhắc thành “không hiện được - chạm để mở app”; chạm vào đó mới mở app toàn màn hình. Tweak **không
  tự** mở app toàn màn hình như bản 1.3.
- Lưu ý: nếu jinsb quá cũ (không gọi được C), tweak mới phải đưa app ra trước; với jinsb 2.4+ app
  được đánh thức bằng SIGCONT trong nền.
- Tắt mục **“Chạm bong bóng thì mở cửa sổ nổi”** để quay lại hành vi cũ: chạm bong bóng mở app
  toàn màn hình.
- Khi app đang mở trong cửa sổ nổi, bong bóng của app đó tạm ẩn; đóng cửa sổ thì bong bóng hiện lại.
- Muốn dùng app khác trong lúc đang mở một cửa sổ: chạm một bong bóng khác (cửa sổ cũ đóng, cửa
  sổ mới mở).

## Cài đặt

Cần: iPhone đã cài **jinsb** bản arm64e (cài IPA trực tiếp, **không** dùng LiveContainer) và
đã bấm **Inject**. Tweak chạy trong SpringBoard.

### Cách 1 (khuyến nghị): đưa source lên web, thêm vào app

1. Build lại source (cần Python 3 có trong macOS; thư mục `docs/` trong repo này đã build sẵn,
   chỉ cần build lại nếu bạn sửa `tweak.js`):

   ```sh
   ./build.sh /đường-dẫn/jinsb
   # tương đương: python3 /đường-dẫn/jinsb/tools/make_source.py . -o docs
   ```

   Kết quả là thư mục `docs/` gồm `repo.json`, `packages/…`, `icons/…`.

   **Nếu bạn đưa code lên GitHub:** bật **Settings → Pages → Source: Deploy from a branch →
   Branch: `main`, folder `/docs` → Save**. Sau ít phút, địa chỉ source để nhập vào jinsb là
   `https://<tài-khoản>.github.io/<tên-repo>/` (hoặc dùng trực tiếp
   `https://<tài-khoản>.github.io/<tên-repo>/repo.json`). File `docs/.nojekyll` đã có sẵn để
   Pages phục vụ đúng các file JSON.

2. Đưa `docs/` lên một web server HTTPS (GitHub Pages, Cloudflare Pages, …) hoặc một server
   trong mạng LAN. Ví dụ thử nhanh trên máy Mac:

   ```sh
   cd docs && python3 -m http.server 8000
   ```

3. Trên iPhone, mở **jinsb → tab Sources → nút +**, nhập địa chỉ đã serve, ví dụ:

   ```
   https://your-name.github.io/chatheads/
   ```

   (hoặc `http://192.168.1.5:8000/` — jinsb cho phép mạng nội bộ; máy Mac và iPhone phải cùng Wi-Fi.)

4. Mở source vừa thêm → **ChatHeads** → **Install**.
5. Vào **tab Tweaks** → bật **ChatHeads**. Nếu bong bóng chưa hiện ngay, mở jinsb bấm **Respring**
   rồi Inject lại (cài script xong jinsb tự chạy tweak nếu đã Inject, nên thường không cần).

### Cách 2: nhúng thẳng vào bản build jinsb (tuỳ chọn)

Muốn tweak nằm sẵn trong app jinsb như các tweak có sẵn (Tab Tweaks có ngay không cần thêm source):

```sh
cp -R ChatHeads/source.json ChatHeads/icon.png jinsb/source/
cp -R ChatHeads/tweaks/ChatHeads jinsb/source/tweaks/
cd jinsb && TEAM=<team id> BID=<bundle id> ./build.sh
```

`build.sh` tự chạy `tools/make_source.py source --inline jinsb/default_source.json` để nhúng lại.
(Nếu chỉ muốn thêm vào app đang có mà không build lại: dùng Cách 1.)

## Sử dụng

| Thao tác | Kết quả |
|---|---|
| Chạm 1 lần vào bong bóng | Mở cửa sổ nổi của app (tắt “cửa sổ nổi” thì mở app toàn màn hình) |
| Giữ rồi kéo bong bóng | Di chuyển bong bóng |
| Thả bong bóng | Bám mép gần nhất (nếu bật “bám mép”), rung nhẹ |
| Kéo thanh tiêu đề cửa sổ nổi | Dời cửa sổ |
| Bấm ✕ trên cửa sổ nổi | Đóng cửa sổ, bong bóng hiện lại |
| Chạm bong bóng của app khác khi đang mở | Đóng cửa sổ cũ, mở cửa sổ của app mới |
| Khoá máy | Bong bóng và cửa sổ nổi ẩn, mở khoá thì hiện lại |

Cửa sổ nổi hiển thị **giao diện app**, không phải một cuộc trò chuyện cụ thể nào được chỉ định
trước: app mở ở màn hình gần nhất của nó (giống khi bạn mở app). Muốn tự thêm app khác, sửa mảng
`APPS` đầu file `tweaks/ChatHeads/tweak.js` (thêm `{ key, name, bundle, symbol, color, side, y, url }`
và một mục `"switch"` cùng `key` trong `package.json`), rồi build lại.

## Cài đặt trong tweak (tab Tweaks → ChatHeads)

| Mục | Ý nghĩa |
|---|---|
| Bật bong bóng Messages / Zalo / Messenger / Telegram | Chọn app có bong bóng. App chưa cài thì không có bong bóng. |
| Hiện số tin chưa đọc | Hiện huy hiệu số; tắt thì ẩn huy hiệu. |
| Thả ra thì bám mép màn hình | Bật: thả là dính vào mép trái/phải (hoặc trên/dưới khi xoay ngang). Tắt: bong bóng nằm chỗ thả. |
| Rung khi thả bong bóng | Phản hồi haptic khi thả. |
| Chạm bong bóng thì mở cửa sổ nổi | Bật (mặc định): chạm bong bóng mở cửa sổ nổi có giao diện app. Tắt: mở app toàn màn hình như cũ. |
| Bề ngang cửa sổ nổi (% màn hình) | 55 – 100 % bề ngang màn hình; chiều cao theo tỉ lệ màn hình và tối đa ~72 % chiều cao. |
| Kích thước bong bóng (pt) | 44 – 72 pt. |
| Độ đậm (%) | 30 – 100 %. |

Cài đặt đổi **ngay**, không cần Inject lại. Tắt tweak trong tab Tweaks thì bong bóng biến mất,
bật lại thì hiện lại; tắt hẳn jinsb/SpringBoard (hoặc jinsb bị hệ điều hành dừng) thì bong bóng
tự ẩn (`whenGone`).

## Giới hạn & điều cần biết

- **Không đọc nội dung tin nhắn.** Tweak chỉ đọc *số* chưa đọc từ huy hiệu icon app. Nếu máy không đọc được huy hiệu (iOS đổi API) thì bong bóng vẫn hoạt động, chỉ không có số.
- **Không phải chat head theo từng hội thoại.** Mỗi app một bong bóng; chạm mở cửa sổ nổi của app (hoặc app toàn màn hình nếu tắt mục đó).
- **Cửa sổ nổi là thử nghiệm trên iOS 27.** Nó đưa scene của app vào một cửa sổ của SpringBoard
  (cùng cơ chế với các tweak như MilkyWay/SplitFloat). Nếu app không chịu vẽ trong cửa sổ (màn đen)
  hoặc cảm ứng trong cửa sổ không ăn, hãy tắt “cửa sổ nổi” trong cài đặt — bong bóng vẫn hoạt động.
- **App đang mở trong cửa sổ nổi vẫn chạy nền** (tweak giữ scene ở foreground và giữ tiến trình
  bằng assertion), nên tốn pin hơn một chút khi cửa sổ đang mở. Đóng cửa sổ là nhả giữ.
- **Không target Messages như tweak theo app.** jinsb không cho inject tweak theo app vào app
  iOS có sẵn, nên đây là tweak SpringBoard. Nhờ vậy nó nổi trên mọi app.
- **Xoay ngang:** cửa sổ tweak vốn không xoay; tweak tự xoay bong bóng và bám mép tương ứng.
- **iPhone Duo (2 màn hình):** cửa sổ chuyển sang cảnh màn hình đang dùng; nếu không hiện, tắt/bật
  lại tweak.
- **Tên gói Zalo** là `vn.com.vng.zingalo`; Messenger `com.facebook.Messenger`; Telegram
  `ph.telegra.Telegraph`; Messages `com.apple.MobileSMS`. Zalo có thể đổi bundle trong tương lai —
  sửa `APPS` nếu cần.
- **Tweak có thể dừng hoạt động nếu jinsb bị tắt/bị hệ điều hành dừng** — đó là bản chất tweak
  không jailbreak. Mở jinsb Inject lại.

## Gỡ rối

- Xem **tab Log** của jinsb, tìm các dòng `[JS com.tweakhay.chatheads]` (ví dụ “ChatHeads 1.7.1 on
  iPhone… floatPref=true…”). Nếu vẫn thấy bản cũ (1.0–1.7) thì máy **đang chạy bản cũ**: cài bản
  mới xong phải **Respring** rồi Inject lại mới nạp script mới (jinsb không tự nạp lại script đang
  chạy khi cài bản cập nhật).
- Chạm bong bóng mà **không thấy cửa sổ nổi nào**: xem Log. Nếu thiếu dòng `ChatHeads: tap …` thì
  bản đang chạy là bản cũ. Nếu có `scene for … = none` và `mgr=none` thì jinsb/SpringBoard không
  cho tìm scene. Nếu có `bringing … to the front to wake it` / `woke, going home=` / `showFloat` /
  `floating window built` mà vẫn không thấy gì, xem tiếp dòng `float layers N main + M external`:
  - `layers=0` và cửa sổ đen: chờ thêm vài giây (lớp phủ “đang mở…” sẽ thay thế), tweak sẽ tự đánh
    thức lại. Nếu vẫn `no scene layer was drawn`, chạm vào ô “không hiện được” để mở app.
  - `woke, going home=false`: SpringBoard không bấm được Home trên bản iOS này; cửa sổ nổi vẫn được
    dựng nhưng app vẫn ở foreground phía sau.
- **Bản 1.7/1.7.1 sửa:** tên app trong đầu thẻ không còn đè lên icon; đường kẻ dưới đầu thẻ không
  còn dài quá khung; khi xoay ngang, cửa sổ nổi tính kích thước theo hướng nội dung thật của app
  (nếu app xoay theo máy thì nội dung lấp đầy cửa sổ; nếu app chỉ dọc thì cửa sổ co lại theo nội
  dung thay vì to mà nội dung bé); nội dung app xoay đúng chiều (1.7.1 sửa chiều xoay bị ngược);
  kéo cửa sổ ra sát mép được, chỉ giữ một phần đầu thẻ trên màn hình.
- **Bản 1.4 bị "chạm bong bóng là mở app":** đó là lỗi xử lý mảng của jinsb 2.4 — script nhận
  `layers` dưới dạng đối tượng bọc (`.length` là hàm) nên tưởng app luôn 0 layer. Từ 1.5 tweak đọc
  đúng mọi collection (NSArray, NSSet, NSOrderedSet) và chỉ đưa app ra trước khi thật sự cần. Log có
  `is drawing in the background` / `sent SIGCONT` / `is drawing after …` thay cho các dòng cũ.
- **Bàn phím không hiện / không gõ được:** xem Log các dòng `keyboard: scene view ready`, `keyboard
  manager = …`, `keyboard: no SBSceneManager / no scene handle / newSceneViewController returned nil`.
  Nếu có `view=sceneVC` trong dòng `floating window built` nghĩa là đã dùng view thật của SpringBoard;
  nếu là `view=container` thì bàn phím sẽ không lên (đang lùi về cách cũ). Khi bàn phím hiện, Log có
  `keyboard up frame=…`; nếu cửa sổ không né, gửi mình dòng `frame=` đó để chỉnh. Thử mở app đó một
  lần toàn màn hình rồi quay lại, hoặc tắt/bật tweak.
- **Cửa sổ nổi bị đen sau khi cập nhật 1.7.1:** 1.6 chuyển sang view scene thật của SpringBoard để có
  bàn phím; nếu view đó không vẽ, Log sẽ có `view=sceneVC` và `float layers N in scene`. Tắt mục
  **“Dùng view thật của SpringBoard để bàn phím hoạt động”** để quay lại container cũ (bàn phím có
  thể không lên), hoặc gửi Log để mình thêm đường lùi.
- **Không kéo được góc / không xoay ngang đúng:** kiểm tra đã cài 1.7.1 và Respring+Inject; gửi Log các
  dòng `geometry … windowFollows=…`, `placed at …` và `keyboard … frame=…` để mình biết máy đang ở
  kiểu cửa sổ quay theo giao diện hay không.
- Bong bóng không hiện: kiểm tra (1) jinsb đã Inject, (2) tweak đã bật ở tab Tweaks, (3) app đó
  có trong máy / đã bật công tắc, (4) respring rồi Inject lại.
- Không chạm được gì khác ngoài bong bóng: tắt tweak trong tab Tweaks; bong bóng chỉ chiếm một
  ô nhỏ nên bình thường không chặn cảm ứng.
- Số chưa đọc sai: đó là số trên huy hiệu icon app, tắt trong Cài đặt của từng app thì số cũng
  mất. Tắt “Hiện số tin chưa đọc” để bỏ hẳn huy hiệu.
- **Không tìm thấy scene của app** (log: `scene for … = none`): tweak thử nhiều đường —
  `externalApplicationSceneHandlesForBundleIdentifiers:`, `allScenes`, scene handle theo
  `sceneIdentityForApplication:`/`existingSceneHandleForSceneIdentity:`,
  `existingSceneHandleForPersistenceIdentifier:`, `FBSceneManager`, KVC các ivar của manager.
  Log có thêm dòng `DIAG mgr=… allScenes[n]=… extHandles[n]=…` và `probe: …` để biết đường nào có
  dữ liệu. Nếu `allScenes[0]` / `extHandles[0]` thì manager không giữ scene của app đó (iOS có thể
  chỉ giữ scene của app đang hiển thị) — khi đó cần mở app một lần rồi thử lại.
- **Cửa sổ nổi đen / trống:** bản 1.4 đổi sang lớp phủ “đang mở…” + tự đánh thức app lại. Xem Log
  tìm `float layers` / `no scene layer was drawn` / `woke`. Thử: mở app đó toàn màn hình một lần
  rồi quay lại tweak; tắt/bật lại tweak; nếu vẫn đen, chạm ô “không hiện được” hoặc tắt “cửa sổ nổi”.
- **Bàn phím không hiện trong cửa sổ nổi:** chạm vào ô nhập trong cửa sổ; nếu không lên, thử tắt/bật
  tweak. Bàn phím nằm ở cửa sổ riêng nên có thể bị app khác che nếu có cửa sổ cấp cao hơn đang mở.
- **Chạm trong cửa sổ nổi không ăn:** tắt “cửa sổ nổi”. Tính năng này dùng API riêng của iOS và cần
  thử nghiệm trên máy thật.
- **Cửa sổ nổi không khởi động được app chưa chạy:** tweak đưa app ra trước để nó vẽ, chờ tối đa
  ~15 giây rồi **giữ cửa sổ với lời nhắc** (không tự mở app toàn màn hình). Mở app đó một lần rồi thử lại.

## Kiểm tra logic (không cần iPhone)

```sh
node tests/mock-jinsb.js
```

Bộ giả lập nhỏ mô phỏng API jinsb (`cls`, `hook`, `pref`, `every`, wrapper) và các lớp UIKit/
SpringBoard tối thiểu; chạy 39 kiểm tra: tạo bong bóng, tap mở cửa sổ nổi/app, đánh thức app 0
layer (đưa ra trước → dựng cửa sổ → về Home), đánh thức bằng SIGCONT, `layers` là NSOrderedSet bọc
(giống jinsb 2.4), lớp phủ chờ, scene vào container host, dùng view scene thật + gắn bàn phím, kéo
góc đổi kích thước, xoay ngang (cả khi cửa sổ quay theo giao diện lẫn không), tắt view thật thì lùi
về container, bàn phím hiện thì cửa sổ né, tên app không đè icon, kéo cửa sổ ra sát mép, kéo + bám
mép, kéo thanh tiêu đề, nút
đóng, khởi động app chờ scene, đổi cài đặt, app chưa cài, khoá/mở máy, huy hiệu, bật/tắt tweak,
hook chuyển tiếp lời gọi lạ, animation. Nó **không** thay thế được việc thử trên máy thật (hành vi
UIKit, vị trí cửa sổ, gesture thật, việc scene có vẽ trong cửa sổ hay không, bàn phím InputUI).

## Cấu trúc

```
ChatHeads/
├── source.json                  # thông tin source (tên, mô tả, icon)
├── icon.png                     # icon source
├── tweaks/ChatHeads/
│   ├── package.json             # id, tên, cài đặt
│   ├── tweak.js                 # code tweak
│   └── icon.png                 # icon tweak
├── docs/                        # (sinh ra khi build) repo.json + packages/ + icons/
│                              #   — đã build sẵn trong thư mục này, có thể đem đi serve ngay
├── tests/mock-jinsb.js          # giả lập API jinsb + test logic
└── README.md
```

## Cách hoạt động (tóm tắt kỹ thuật)

- Chạy trong SpringBoard, tạo cho mỗi app một `UIWindow` nhỏ đúng kích thước bong bóng
  (`windowLevel 1150`), kèm `UIView` bong bóng: vòng tròn trắng có viền màu app, `UIImageView` icon
  app bo tròn, badge đỏ ở góc trên-phải. Vì cửa sổ chỉ phủ đúng bong bóng nên cảm ứng
  ngoài vùng đó vẫn xuống app bình thường (không cần cửa sổ toàn màn hình, không chặn `hitTest`).
- Cảm ứng: gắn `UIPanGestureRecognizer` và `UITapGestureRecognizer` cho cửa sổ, target là chính
  cửa sổ, action là `addGestureRecognizer:`; hook `-[UIWindow addGestureRecognizer:]` bắt lời gọi
  của recognizer để đọc `state()` và xử lý, các lời gọi khác đi tiếp bản gốc. Nhờ vậy không phải
  hook `touches*` của mọi `UIView`. (Không truyền block được từ script jinsb nên dùng gesture với
  target/action; chọn `addGestureRecognizer:` vì bản gốc nhận đúng một recognizer, an toàn cả khi
  hook không chạy. Lời gọi gắn recognizer của chính tweak được nhận biết bằng cờ `attaching` để
  đi thẳng bản gốc.) Khi tắt tweak, recognizer được gỡ khỏi cửa sổ trong `onSwitch(false)`.
- Bong bóng xoay theo `activeInterfaceOrientation`; toạ độ cửa sổ luôn là toạ độ dựng đứng.
- Mỗi app một cửa sổ, **dùng lại** giữa các lần bật/tắt/đổi kích thước; mỗi cửa sổ chỉ gọi
  `whenGone` một lần (jinsb giới hạn 512 lời gọi).
- Mọi API tuỳ chọn (icon, huy hiệu, kích thước màn hình…) đều kiểm tra `respondsToSelector_`
  trước khi gọi vì lời gọi phương thức không có sẽ làm bẩn `exception` của JSContext chứ không
  ném ra JS.
- Đánh thức app chưa vẽ: `launchApplicationWithIdentifier:suspended:YES` (chạy nền), rồi
  `kill(pid, SIGCONT)` qua `__jinsb.tools.C` của engine "resident" (jinsb 2.4+), chờ
  `FBScene.layerManager.layers` khác rỗng, giữ bằng `RBSAssertion` + hook `FBScene updateSettings:`
  foreground. Không có C thì sau ~4 s đưa app ra trước rồi bấm về Home bằng chuỗi
  `homeHardwareButton.buttonActions.performSinglePressUpActions` (cùng chỗ SpringBoard tự gọi khi
  nhấn nút Home; không cần block). Nếu `layers` vẫn 0 quá ~7 s, tweak đánh thức lại tối đa 2 lần.
- **Mảng từ SpringBoard:** jinsb 2.4 chỉ chép NSArray/NSDictionary sang JS; NSSet/NSOrderedSet vẫn
  là đối tượng bọc (`.length` là một hàm, không phải số). Vì `FBSceneLayerManager.layers` trả về
  `NSOrderedSet`, tweak dùng `asList()` để đổi mọi collection (allObjects/array/count+objectAtIndex:)
  sang mảng JS trước khi đếm/duyệt. Đây chính là lỗi làm bản 1.4 luôn tưởng app có 0 layer rồi mở
  app toàn màn hình.
- **Bàn phím trong cửa sổ nổi (1.6+):** theo cách của MilkyWay/MWKeyboard: lấy `SBSceneManager` từ
  window scene, lấy scene handle, tạo `newSceneViewController` và dùng view thật đó (container layer
  thô không đưa được bàn phím InputUI tới đúng chỗ); thêm handle vào
  `_externalApplicationSceneHandles` / `_externalForegroundApplicationSceneHandles` và gọi
  `_addReportedForegroundExternalApplicationSceneHandle:`; gắn extension
  `_UISceneEventDeferringExtension` + `_firstResponderTrackingSelectionPath`; hook
  `SBKeyboardFocusCoordinator shouldAllowInteractionTrackingKeyboardFocusUpdateForWindow:` và
  `SpringBoard _systemShellAllowsInteractionTrackingKeyboardFocusUpdateForWindow:` để cửa sổ của
  tweak không giành mất bàn phím. Nếu không dựng được view thật, tweak lùi về container cũ.
- **Đổi kích thước / xoay ngang:** tweak đọc `UIWindowScene.coordinateSpace.bounds` để biết cửa sổ
  có quay theo giao diện hay không (`windowFollows`). Nếu có, toạ độ cửa sổ đã là toạ độ giao diện:
  không xoay thêm view, chỉ đặt frame theo `interfaceSize()`. Nếu không, toạ độ cửa sổ vẫn dựng đứng:
  view được xoay 90°/180° và `floatWindowFrame()` đổi toạ độ giao diện sang toạ độ cửa sổ. Bong bóng,
  vùng kẹp mép, khoảng cách chống chồng và cửa sổ nổi đều tính theo toạ độ giao diện nên đúng ở cả
  hai kiểu. Log có dòng `geometry WxH orientation=… sceneOrientation=… windowFollows=…` mỗi lần đổi hướng.
- **Né bàn phím:** phát hiện layer bàn phím trong scene (`isKeyboardLayer`) hoặc
  `medusaHostedKeyboardWindowController`; lấy khung bàn phím từ
  `UIKeyboard defaultFrameForInterfaceOrientation:`/cửa sổ bàn phím; thu nhỏ chiều cao và dời cửa sổ
  lên trên, lưu kích thước cũ để trả lại khi bàn phím ẩn.

## Giấy phép

Tweak tự viết cho mục đích cá nhân; dùng kèm jinsb của 34306 (xem giấy phép của jinsb).
