# ChatHeads — bong bóng chat nổi cho jinsb

Bong bóng chat (chat head) nổi trên **mọi app** cho **Messages, Zalo, Messenger, Telegram**.
Chạm vào bong bóng để mở một **cửa sổ nổi hiển thị giao diện thật của app** (giống chat head của
Android), kéo được, có nút đóng; giữ và kéo bong bóng để đổi chỗ, thả ra thì bám mép màn hình.
Số tin chưa đọc lấy từ huy hiệu của app trên màn hình chính.

Đây là một **tweak script của [jinsb](https://github.com/34306/jinsb)**: không cần jailbreak, chỉ
cần cài jinsb (iOS 27.0 – 27.2.1, arm64e) rồi thêm source này vào app.

## Có gì trong bong bóng

- 4 bong bóng ứng dụng (bật/tắt từng cái trong cài đặt): Messages, Zalo, Messenger, Telegram.
- Icon app thật (lấy từ SpringBoard); nếu không lấy được thì dùng biểu tượng SF Symbol, cuối cùng là chữ cái đầu.
- Huy hiệu số tin chưa đọc (lấy từ huy hiệu của icon app — không đọc nội dung tin nhắn).
- Viền sáng mỏng, bóng đổ mềm; hiệu ứng phóng ra khi xuất hiện, phồng lên khi chạm/kéo, huy hiệu nảy khi có tin mới.
- Kéo để di chuyển, thả ra bám mép trái/phải (tắt được), rung nhẹ khi thả.
- Tự ẩn khi khoá máy, tự xoay theo giao diện, đổi kích thước / độ đậm ngay lập tức.
- Bong bóng chỉ chiếm đúng vùng của nó: chạm ra ngoài vẫn đi xuống app bên dưới như bình thường.

## Cửa sổ nổi (chat head kiểu Android)

- Chạm bong bóng → mở **cửa sổ nổi** chứa **scene thật** của app (không phải ảnh chụp, không phải
  bản sao): cuộn, bấm, nhắn tin ngay trong cửa sổ nếu app nhận cảm ứng bình thường.
- **Kéo thanh tiêu đề** để dời cửa sổ; **bấm ✕** để đóng về bong bóng. Cửa sổ không phủ hết màn
  hình nên vẫn chạm được app bên dưới ở phần còn lại.
- Bàn phím của app hiện trong **cửa sổ riêng** (cấp cao hơn), không bị cắt theo khung nhỏ.
- Cửa sổ có hiệu ứng phóng to + mờ dần khi mở.
- Nếu app không vẽ được gì trong cửa sổ nổi (sau ~6 giây không có layer, ví dụ app từ chối vẽ
  khi không ở foreground), tweak tự đóng cửa sổ nổi và mở app toàn màn hình để bạn không bị kẹt.
- App chưa chạy thì tweak khởi động app ở nền, chờ scene xuất hiện rồi mới hiện cửa sổ. Nếu sau
  khoảng 12 giây không có scene, tweak tự mở app toàn màn hình để bạn không bị kẹt.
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

- Xem **tab Log** của jinsb, tìm các dòng `[JS com.tweakhay.chatheads]` (ví dụ “ChatHeads 1.3 on
  iPhone… floatPref=true…”). Nếu vẫn thấy “ChatHeads 1.0/1.1 on” thì máy **đang chạy bản cũ**:
  cài 1.2 xong phải **Respring** rồi Inject lại mới nạp script mới (jinsb không tự nạp lại script
  đang chạy khi cài bản cập nhật).
- Chạm bong bóng mà **không thấy cửa sổ nổi nào**: xem Log. Nếu thiếu dòng `ChatHeads: tap …` thì
  bản đang chạy là 1.0/1.1 (cũ). Nếu có `scene for … = none` và `mgr=none` thì jinsb/SpringBoard
  không cho tìm scene. Nếu có `showFloat` / `floating window built` nhưng vẫn không thấy gì thì
  scene không vẽ (thử log “no scene layer was drawn”); tweak sẽ tự mở app toàn màn hình sau ~6 s.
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
- **Cửa sổ nổi đen / trống:** xem Log tìm các dòng có chữ `floating` hoặc `keep-alive`. Thử: mở
  app đó toàn màn hình một lần rồi quay lại tweak; tắt/bật lại tweak; nếu vẫn đen, tắt “cửa sổ nổi”.
- **Bàn phím không hiện trong cửa sổ nổi:** chạm vào ô nhập trong cửa sổ; nếu không lên, thử tắt/bật
  tweak. Bàn phím nằm ở cửa sổ riêng nên có thể bị app khác che nếu có cửa sổ cấp cao hơn đang mở.
- **Chạm trong cửa sổ nổi không ăn:** tắt “cửa sổ nổi”. Tính năng này dùng API riêng của iOS và cần
  thử nghiệm trên máy thật.
- **Cửa sổ nổi không khởi động được app chưa chạy:** tweak chờ scene ~12 giây rồi mở app toàn màn
  hình. Mở app đó một lần rồi thử lại.

## Kiểm tra logic (không cần iPhone)

```sh
node tests/mock-jinsb.js
```

Bộ giả lập nhỏ mô phỏng API jinsb (`cls`, `hook`, `pref`, `every`, wrapper) và các lớp UIKit/
SpringBoard tối thiểu; chạy 25 kiểm tra: tạo bong bóng, tap mở cửa sổ nổi/app, scene vào container
host, bàn phím ở cửa sổ riêng, kéo + bám mép, kéo thanh tiêu đề, nút đóng, khởi động app chờ scene,
đổi cài đặt, app chưa cài, khoá/mở máy, huy hiệu, bật/tắt tweak, xoay ngang, hook chuyển tiếp lời
gọi lạ, animation. Nó **không** thay thế được việc thử trên máy thật (hành vi UIKit, vị trí cửa
sổ, gesture thật, việc scene có vẽ trong cửa sổ hay không).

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
  (`windowLevel 1150`), kèm `UIView` bong bóng. Vì cửa sổ chỉ phủ đúng bong bóng nên cảm ứng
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

## Giấy phép

Tweak tự viết cho mục đích cá nhân; dùng kèm jinsb của 34306 (xem giấy phép của jinsb).
