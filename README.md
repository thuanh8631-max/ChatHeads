# ChatHeads — bong bóng chat nổi cho jinsb

Bong bóng chat (chat head) nổi trên **mọi app** cho **Messages, Zalo, Messenger, Telegram**.
Chạm để mở app, giữ và kéo để đổi chỗ, thả ra thì bám mép màn hình. Số tin chưa đọc lấy từ
huy hiệu của app trên màn hình chính.

Đây là một **tweak script của [jinsb](https://github.com/34306/jinsb)**: không cần jailbreak, chỉ
cần cài jinsb (iOS 27.0 – 27.2.1, arm64e) rồi thêm source này vào app.

## Có gì trong bong bóng

- 4 bong bóng ứng dụng (bật/tắt từng cái trong cài đặt): Messages, Zalo, Messenger, Telegram.
- Icon app thật (lấy từ SpringBoard); nếu không lấy được thì dùng biểu tượng SF Symbol, cuối cùng là chữ cái đầu.
- Huy hiệu số tin chưa đọc (lấy từ huy hiệu của icon app — không đọc nội dung tin nhắn).
- Kéo để di chuyển, thả ra bám mép trái/phải (tắt được), rung nhẹ khi thả.
- Tự ẩn khi khoá máy, tự xoay theo giao diện, đổi kích thước / độ đậm ngay lập tức.
- Bong bóng chỉ chiếm đúng vùng của nó: chạm ra ngoài vẫn đi xuống app bên dưới như bình thường.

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
| Chạm 1 lần | Mở app đó (bong bóng vẫn ở nguyên trên app) |
| Giữ rồi kéo | Di chuyển bong bóng |
| Thả ra | Bám mép gần nhất (nếu bật “bám mép”), rung nhẹ |
| Khoá máy | Bong bóng ẩn, mở khoá thì hiện lại |

Bong bóng **không** mở đúng cuộc trò chuyện cụ thể, cũng không hiện nội dung / tin mới theo
từng người: nó là phím tắt nổi tới app kèm số chưa đọc. Muốn tự thêm app khác, sửa mảng `APPS`
đầu file `tweaks/ChatHeads/tweak.js` (thêm `{ key, name, bundle, symbol, color, side, y, url }`
và một mục `"switch"` cùng `key` trong `package.json`), rồi build lại.

## Cài đặt trong tweak (tab Tweaks → ChatHeads)

| Mục | Ý nghĩa |
|---|---|
| Bật bong bóng Messages / Zalo / Messenger / Telegram | Chọn app có bong bóng. App chưa cài thì không có bong bóng. |
| Hiện số tin chưa đọc | Hiện huy hiệu số; tắt thì ẩn huy hiệu. |
| Thả ra thì bám mép màn hình | Bật: thả là dính vào mép trái/phải (hoặc trên/dưới khi xoay ngang). Tắt: bong bóng nằm chỗ thả. |
| Rung khi thả bong bóng | Phản hồi haptic khi thả. |
| Kích thước bong bóng (pt) | 44 – 72 pt. |
| Độ đậm (%) | 30 – 100 %. |

Cài đặt đổi **ngay**, không cần Inject lại. Tắt tweak trong tab Tweaks thì bong bóng biến mất,
bật lại thì hiện lại; tắt hẳn jinsb/SpringBoard (hoặc jinsb bị hệ điều hành dừng) thì bong bóng
tự ẩn (`whenGone`).

## Giới hạn & điều cần biết

- **Không đọc nội dung tin nhắn.** Tweak chỉ đọc *số* chưa đọc từ huy hiệu icon app. Nếu máy không đọc được huy hiệu (iOS đổi API) thì bong bóng vẫn hoạt động, chỉ không có số.
- **Không phải chat head theo từng hội thoại.** Mỗi app một bong bóng, chạm là mở app.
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

- Xem **tab Log** của jinsb, tìm các dòng `[JS com.tweakhay.chatheads]` (ví dụ “ChatHeads 1.0 on
  iPhone…”).
- Bong bóng không hiện: kiểm tra (1) jinsb đã Inject, (2) tweak đã bật ở tab Tweaks, (3) app đó
  có trong máy / đã bật công tắc, (4) respring rồi Inject lại.
- Không chạm được gì khác ngoài bong bóng: tắt tweak trong tab Tweaks; bong bóng chỉ chiếm một
  ô nhỏ nên bình thường không chặn cảm ứng.
- Số chưa đọc sai: đó là số trên huy hiệu icon app, tắt trong Cài đặt của từng app thì số cũng
  mất. Tắt “Hiện số tin chưa đọc” để bỏ hẳn huy hiệu.

## Kiểm tra logic (không cần iPhone)

```sh
node tests/mock-jinsb.js
```

Bộ giả lập nhỏ mô phỏng API jinsb (`cls`, `hook`, `pref`, `every`, wrapper) và các lớp UIKit/
SpringBoard tối thiểu; chạy 17 kiểm tra: tạo bong bóng, tap mở app, kéo + bám mép, đổi cài
đặt, app chưa cài, khoá/mở máy, huy hiệu, bật/tắt tweak, xoay ngang, hook chuyển tiếp lời gọi
lạ. Nó **không** thay thế được việc thử trên máy thật (hành vi UIKit, vị trí cửa sổ, gesture
thật).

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
