# ChatHeads — bong bóng chat nổi cho jinsb

Một **bong bóng Ứng dụng** nổi trên **mọi app**. Chạm vào bong bóng để mở một **cửa sổ nổi liệt kê
tất cả app trong máy** (icon + tên, cuộn được); chọn app nào thì app đó mở trong một **cửa sổ nổi
hiển thị giao diện thật của app** (giống chat head của Android), kéo được, có nút đóng. Giữ và kéo
bong bóng để đổi chỗ, thả ra thì bám mép màn hình. Bong bóng làm **giống chat head Messenger**: vòng
tròn trắng, **logo Δ Delta Store** ở giữa, bóng đổ mềm.

Đây là một **tweak script của [jinsb](https://github.com/34306/jinsb)**: không cần jailbreak, chỉ
cần cài jinsb (iOS 27.0 – 27.2.1, arm64e) rồi thêm source này vào app.

**Tác giả:** Trần Hữu Long.

> Repo này có **hai tweak jinsb** trong cùng một source: **ChatHeads** (bong bóng chat nổi cho mọi
> app) và **Delta FFVN** (menu nổi cho Free Fire VN — xem mục
> [Delta FFVN](#delta-ffvn--menu-nổi-cho-free-fire-vn) bên dưới).

## Có gì trong bong bóng

- **Một bong bóng Ứng dụng duy nhất** (bật/tắt trong cài đặt), dùng **logo Δ Delta Store**.
- Logo được cắt nền trong suốt, thu nhỏ và **nhúng base64** trong tweak (không cần file ngoài); dùng cho
  bong bóng và đầu thẻ chọn app. Ảnh gốc tham khảo: `reference/chatheads-logo.png`.
- Trong cửa sổ chọn app, mỗi app có **icon thật** (lấy từ SpringBoard) và tên app; nếu không lấy được
  icon thì dùng icon mặc định.
- Bong bóng Ứng dụng **không có badge**; số tin chưa đọc vẫn nằm trên icon app ngoài màn hình chính.
- Vòng tròn trắng dày như chat head Messenger, bóng đổ mềm; hiệu ứng phóng ra khi xuất hiện, phồng
  lên khi chạm/kéo.
- Kéo để di chuyển, thả ra bám mép trái/phải (tắt được), rung nhẹ khi thả.
- Tự ẩn khi khoá máy, tự xoay theo giao diện, đổi kích thước / độ đậm ngay lập tức.
- Bong bóng chỉ chiếm đúng vùng của nó: chạm ra ngoài vẫn đi xuống app bên dưới như bình thường.

## Cửa sổ nổi (chat head kiểu Android)

- Chạm bong bóng Ứng dụng → mở **cửa sổ nổi liệt kê tất cả app trong máy** (icon + tên, cuộn được).
  Chọn app nào thì mở **cửa sổ nổi chứa scene thật** của app đó (không phải ảnh chụp, không phải bản
  sao): cuộn, bấm, nhắn tin ngay trong cửa sổ nếu app nhận cảm ứng bình thường.
- Cửa sổ chọn app có **thanh tìm kiếm**: gõ tên app (không phân biệt hoa/thường, có dấu hay không
  dấu) để lọc ngay danh sách; nếu không khớp sẽ hiện “Không tìm thấy ứng dụng”.
- **Mục “Yêu thích” / “Gần đây”** ở đầu danh sách app:
  - nhấn giữ một app để ghim/bỏ ghim vào **Yêu thích**;
  - app mở gần đây tự vào mục **Gần đây**;
  - bên dưới vẫn có **Tất cả ứng dụng**; khi đang tìm kiếm thì các mục được ẩn và chỉ lọc trong danh sách đầy đủ.
- Cửa sổ chọn app cũng kéo được (kéo đầu thẻ), kéo góc ◢ để đổi kích thước, bấm ✕ hoặc chạm bong bóng
  lần nữa để đóng.
- **Kéo thanh tiêu đề** để dời cửa sổ; **bấm ✕** để đóng về bong bóng. Cửa sổ không phủ hết màn
  hình nên vẫn chạm được app bên dưới ở phần còn lại.
- **Nút ↻ kế bên ✕** xoay nội dung app thủ công 90° mỗi lần bấm (0° → 90° → 180° → 270° → 0°);
  đầu thẻ và các nút vẫn đứng yên.
- **Cửa sổ tự khớp tỉ lệ nội dung app**: khi xoay nội dung, khi app đổi hướng hoặc khi kéo góc,
  kích thước cửa sổ luôn theo đúng tỉ lệ nội dung, không còn khoảng trắng thừa ở trên/dưới.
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

## Delta FFVN — menu nổi cho Free Fire VN

Tweak thứ hai trong cùng repo, chạy **trong app Free Fire VN** (`com.garena.ffvn`), không phải
SpringBoard.

- **Nút Δ nổi** trên game: kéo để dời, thả thì bám mép trái/phải, chạm để mở/đóng panel. Nút có
  tấm vát góc, halo vát thở theo nhịp, chữ Δ + `FFVN`.
- **Giao diện Delta Client**: nền than chì gần đen, ngôn ngữ **cắt vát** lấy từ hình tam giác Δ
  (góc trên-phải và dưới-trái của panel, thẻ, nút, công tắc đều vát), viền hairline, chữ mono cho
  nhãn/trạng thái, nhấn ember cam đỏ.
  - Header: logo Δ vát phát sáng + wordmark `DELTA` / `CLIENT · FFVN`, chip phiên bản, nút icon
    nét `copy` (sao chép log) và `close` (đóng), kéo header để dời panel.
  - **Rail dọc bên trái** (01 ESP · 02 AIMBOT · 03 GIAO DIỆN · 04 MÀU · 05 HỆ THỐNG) làm tab, vạch ember trượt theo tab.
  - Nội dung **2 cột thẻ** (card vát góc, tiêu đề có gạch ember), hàng switch vát với knob vuông bo,
    hàng thanh trượt với nút kim cương, hàng hành động (Sao chép log) và hàng thông tin.
  - Animation: panel mở bằng fade + trượt + scale nhẹ, đóng nhanh hơn; thẻ hiện so le khi đổi tab;
    rail trượt vạch; công tắc đổi màu + knob trượt; chạm có pop nhẹ.
  - Chân panel: chấm trạng thái (ember/đỏ/xám) + dòng trạng thái ESP, tag `DELTA CLIENT · FFVN`.
- **Font Tektur nhúng** (SIL OFL): Medium/Regular, subset ASCII + Latin + đầy đủ dấu tiếng Việt + Δ
  (~19 KB mỗi bản, base64 trong script). Nạp qua `CTFontManagerCreateFontDescriptorFromData`
  (`malloc` → `CFDataCreate` → descriptor → `UIFont fontWithDescriptor:size:`), không cần cài font
  vào máy. Không nạp được thì tự lùi về font hệ thống.
- **ESP người chơi**: đọc `GameFacade.CurrentGame` (static) → `MatchGame.m_Match` (0x90) →
  `HGLGCJPLLHH.ICECFHAFBJC()` ra `List<Player>`; mỗi `Player` lấy transform (0x58), tên
  (`OriginalNickName` 0x510), HP (`get_CurHP`), chiếu bằng `Camera.allCameras` +
  `worldToCameraMatrix`/`projectionMatrix` (gọi qua `il2cpp_runtime_invoke`) rồi vẽ khung + thanh
  máu + bảng tên + khoảng cách bằng `UIView` (chạm xuyên qua, không chặn game). Vẽ theo nhịp khung
  Unity qua hook `UnityAppController.repaintDisplayLink` (timer 8 ms chỉ là dự phòng khi hook lỗi).
  Đọc lại danh sách + toạ độ mọi player mỗi ~30 ms, HP ~100 ms, camera ~500 ms (cách đọc trực tiếp
  như 4.4). Cần jinsb 2.4+ vì phải có `__jinsb.tools` (C/F/mem) và `__memory`/`__address`.
  - Tab ESP có công tắc riêng cho từng phần: `ESP BOX`, `ESP Tên`, `ESP Số thứ tự`, `ESP Xương`,
    `ESP Máu`, `ESP Khoảng cách`, `ESP Line`, `ESP Đếm địch`. Tab **AIMBOT** có card bật/tắt,
    chọn ĐẦU/NGỰC/BỤNG và card **BẬT FOV** (bán kính + 3 chế độ kích hoạt). Tab **MÀU** có 4 thẻ chọn màu:
    **BOX / LINE / XƯƠNG / KHOẢNG CÁCH** (63 màu mỗi bảng), áp dụng ngay khi chọn; 4 bảng xếp
    2×2 nên tab MÀU dùng `UIScrollView`, vuốt dọc để xem bảng xương và khoảng cách.
  - Bảng tên là hình chữ nhật nền đen trong suốt đặt trên khung: ô số thứ tự nền xanh ở đầu
    (1, 2, 3…), tên người chơi chữ trắng căn giữa; khoảng cách (`m`) nằm dưới khung.
  - Thanh máu bên trái; khung viền đỏ; mọi phần đều ẩn/hiện độc lập theo công tắc.
  - **Tối ưu nóng máy (4.4):** tắt hết các phần ESP thì vòng vẽ thoát ngay, không gọi il2cpp; UIKit
    chỉ bị gọi khi hidden/frame/text thực sự đổi (cache `putView`, `setText_` không còn chạy mỗi
    khung); bỏ bóng đổ CALayer của khung (shadow offscreen GPU); HP đọc chậm hơn để giảm object hộp
    mà `il2cpp_runtime_invoke` cấp phát trên heap game (giảm GC/lag). Khi bật ghi log, log ESP mỗi
    1,5 s có thêm `tick=…hz cost=…ms max=…ms exc=…` để đo chi phí thật trên máy. Menu: dọn gesture + nội dung cũ khi
    mở/đổi tab (trước đây mỗi lần mở/thao tác giữ lại view và closure trong bộ nhớ).
  - **4.6 (theo yêu cầu):** ESP quay lại cách đọc trực tiếp như 4.4 — mỗi lần đọc (~30 ms) lấy lại
    danh sách và gọi `get_position` cho tất cả player, vẽ mỗi khung; bỏ scheduler chia ngân sách,
    bỏ state cache theo player, bỏ `autoresizingMask`/prebuild và bỏ tự hạ 30/20 Hz của 4.5.
  - **Chống crash theo crash log .ips (iOS 27.2.1):** hai vụ crash đều là `EXC_BREAKPOINT` tại
    `CFEqual` ← `CA::Layer::setter` ← `-[CALayer setShadowColor:]` / `-[CAShapeLayer setStrokeColor:]`,
    gọi từ JS (timer của TouchML/jinsb). Nguyên nhân: `UIColor.CGColor()` trả CGColorRef do UIColor
    sở hữu; UIColor tạo tạm bằng `rgb(...)` bị JS GC thì CGColor treo, QuartzCore so sánh CFEqual
    với con trỏ hỏng → trap. 4.6 cache lại **tất cả UIColor** trong `COLOR_CACHE` (và cache
    `clearColor`) để CGColor sống suốt phiên; chỉnh màu không còn tạo UIColor tạm.
  - **Giữ phần chống crash của 4.5:** mọi `il2cpp_runtime_invoke` truyền con trỏ
    `Il2CppException**` riêng (ô `IL.exc`) → game ném NullReferenceException không còn abort app,
    chỉ trả 0 và đếm `exc=`; kiểm tra `m_CachedPtr` (0x10) của Transform/Camera trước khi gọi;
    game/match/list/camera mất thì xoá `ESP.targets` để không vẽ khung cũ; đổi trận thì bỏ cache
    tên/HP theo con trỏ player.
  - **4.7:** thêm `ESP Line` (**mặc định tắt** để giữ hiệu năng như 4.6, bật trong tab ESP) và
    `ESP Đếm địch` (bảng `ĐỊCH N` ở giữa mép trên, N = số target còn sống ESP nhận diện, chưa lọc
    đồng đội; mặc định bật).
    Sửa crash `EXC_BAD_ACCESS` trong UnityFramework: `GameFacade.CurrentGame` có thể là
    `FrontEndGame`/`HotupdaterGame`, lúc đó offset 0x90 là field khác (`FrontEndGame.postEffect`),
    không phải `MatchGame.m_Match`; ESP đọc field đó làm con trỏ match rồi gọi `ICECFHAFBJC` trên
    object sai. 4.7 kiểm tra class runtime của CurrentGame bằng `il2cpp_class_is_assignable_from`
    (so với `MatchGame`). Ở lobby ESP không đọc m_Match, chỉ ẩn.
  - **4.8:** bỏ phần so khớp **exact class** của object ở `m_Match` với `HGLGCJPLLHH` — training dùng
    object/subclass khác nên bị false negative, log `match-cls` và ESP mất hẳn. Giờ chỉ kiểm tra
    `CurrentGame` có phải `MatchGame` (điều kiện đủ để offset 0x90 là `m_Match`); `m_Match` null
    hoặc game không phải MatchGame thì ẩn, còn lại gọi `ICECFHAFBJC` bình thường.
  - **4.9:** `ESP Line` có thêm hàng chọn **Vị trí** hiện ra khi bật Line: `TRÊN` (gốc top giữa
    màn hình → top ESP box), `GIỮA` (center → giữa box), `DƯỚI` (bottom → đáy box); mặc định
    `TRÊN`. Bỏ gốc theo local player cũ; mỗi target vẫn chỉ 1 `setTransform`. Card nội dung tự
    dựng lại khi bật/tắt Line để hàng chọn ẩn/hiện; chiều cao panel tăng nhẹ (0,90×màn hình) để
    card 4 switch + hàng chọn vẫn vừa trên màn nhỏ.
  - **4.10:** thêm tab **MÀU** (rail 03) gồm 2 thẻ **MÀU ESP BOX** và **MÀU ESP LINE**; bấm là đổi
    ngay màu viền box/đường line cho mọi khung đang vẽ (không cần bật lại ESP), chấm giữa swatch
    đánh dấu màu đang chọn. Mặc định box Đỏ, line Cam; palette nằm trong `ESP_COLORS`. Icon rail
    của tab Màu là icon palette vẽ bằng `CAShapeLayer`.
  - **4.11:** tab MÀU mở rộng lên **63 màu (7×9)** mỗi bên; lưới vẽ bằng `CALayer` (không tạo 63
    UIView + 63 gesture mỗi bảng), cả bảng dùng **1 tap gesture** rồi tính swatch theo toạ độ. Bỏ
    **shadow lớn của panel** (chỉ giữ viền hairline) để giảm tải GPU khi mở menu. Màu vẫn mặc định
    đỏ/cam; 3 ô cuối là trắng/xám/đen.
  - **4.12:** mở/đóng menu nhiều lần không còn dựng lại toàn bộ nội dung tab. `openPanel` giữ lại
    `MENU.content` nếu đúng tab (`contentTab`); chỉ xoá/dựng lại khi đổi tab, khi switch đổi bố cục
    (ví dụ ESP Line bật/tắt) hoặc khi panel bị build lại. Trước đây mỗi lần mở là xoá + tạo lại
    hàng trăm UIView/CAShapeLayer/gesture nên mở/đóng nhiều lần làm tụt FPS; nay chỉ remove/add
    panel view + animation vào/ra. Khi mở lại vẫn cập nhật lại switch `key=` và dòng trạng thái ESP
    ở tab HỆ THỐNG (Camera...).
  - **4.13:** thêm **ESP Xương** (mặc định tắt, tab ESP): đọc 12 bone của Player
    (`get_HipsBoneTransform`, `get_SpineBoneTransform`, `get_NeckBone`, `get_HeadBoneTransform`,
    arm/hand/leg/foot left/right), nối thành skeleton. Cả bộ xương gom vào **1 `UIBezierPath` + 1
    `CAShapeLayer`** toàn màn hình (không tạo view/gesture cho từng xương); màu xương ban đầu
    dùng chung màu ESP Box (4.17 tách bảng màu riêng). Mỗi lần đọc nặng (30 Hz) tốn thêm 24 lời gọi il2cpp/player nên mặc định tắt,
    bật khi cần. Hàng `ESP Xương` dùng hàng switch thấp 36 pt để card 5 switch vẫn vừa màn 375 pt.
  - **4.14:** đổi hình ESP Xương sang kiểu người que như hình mẫu: đầu là khung bo tròn, cổ nối
    xuống thanh vai, thanh vai nối `armL-armR`, cột sống đi qua `spine/hips` tới giữa hông, thanh
    hông nối `legL-legR`, tay/chân xuất phát từ hai đầu thanh. Bỏ các đường chéo
    `spine→arm` / `hips→leg` cũ. Đầu ưu tiên `get_HeadBoneTransform`, fallback `GetHeadTF`, nếu
    thiếu cả hai thì dựng theo `neck`/thanh vai; đường cổ dừng ở đáy khung đầu nên không xuyên qua
    đầu. Kích thước đầu co theo bề rộng thanh vai.
  - **4.15:** tay/chân mỗi bên thành 2 đoạn: `vai→elbow→hand` và `hông→knee→foot`. Elbow/knee lấy
    từ `Transform.parent` của hand/foot. Nếu `ArmBone/LegBone` chính là đoạn dưới (parent của
    hand/foot trùng với arm/leg) thì đẩy arm/leg làm khớp giữa, lấy parent của nó làm vai/hông.
    Không lấy được parent thì fallback nối thẳng như cũ. Mảng bones của target tăng từ 12 lên 16
    điểm; log ESP có thêm `parent=yes/no`.
  - **4.16:** sửa đầu xương phình to khi địch ở xa: bỏ mức tối thiểu 7 px, kích thước đầu co
    theo bề rộng thanh vai / chiều dài thân, tối thiểu 2 px và cap theo `0.55 × thân`; thiếu số
    liệu thì dùng khoảng cách head-neck. Đồng thời ESP Xương được chiếu lại **mỗi khung** bằng
    ma trận camera hiện tại + velocity lead (giống ESP BOX), thay vì chỉ cập nhật ở nhịp đọc target
    30 Hz, để hết rung/trễ khi xoay camera.
  - **4.17:** thêm 2 bảng màu **MÀU ESP XƯƠNG** và **MÀU ESP KHOẢNG CÁCH** vào tab MÀU. Tab MÀU
    có 4 bảng 63 màu, xếp 2×2 trong `UIScrollView` (vuốt dọc để xem 2 bảng dưới). Màu xương tách
    riêng khỏi màu box (mặc định đỏ); màu khoảng cách mặc định trắng (index 60), đổi text màu ngay
    cho các khung đang vẽ. Bảng màu xương/khoảng cách dùng cùng `ESP_COLORS`.
  - **4.18:** thêm tab **AIMBOT** (rail 04). Bật/tắt aimbot, chọn vị trí `ĐẦU / NGỰC / BỤNG`,
    bán kính FOV tính theo pixel. Bật AIMBOT sẽ tự bật engine ESP nếu đang tắt; tắt ESP master sẽ
    tự tắt AIMBOT. Mỗi khung chọn target gần tâm ngắm nhất trong FOV, tính hướng từ
    `get_AimStartPostion` của local tới bone đã chọn, rồi gọi `Player.SetAimRotation` với quaternion
    từ `Quaternion.LookRotation` (có fallback quaternion thủ công). Chưa lọc đồng đội, chưa có
    trigger bắn hay làm mượt; FOV là bán kính pixel quanh tâm màn hình. Log ESP có thêm
    `setAim=`, `look=`, `aimStart=`, `fire=`, `scope=`, `forceRot=` để chẩn đoán API.
  - **4.19:** sửa aimbot lệch vị trí bone: cộng **velocity lead** của target giống ESP box/skeleton,
    đọc lại `get_AimStartPostion` mỗi khung, gọi thêm `ForceUpdateRotation` sau `SetAimRotation`.
    Card **AIMBOT** giờ chỉ còn bật/tắt + vị trí; thêm card **BẬT FOV** riêng gồm công tắc Bật FOV,
    bán kính pixel và 4 chế độ `KHI BẮN / KHI SCOPE / LUÔN LUÔN / BẮN+SCOPE`. Chế độ đọc
    `IsFiring()` và `get_IsSighting()` của local player mỗi khung. Khi AIMBOT + Bật FOV đang bật,
    vẽ vòng FOV màu trắng quanh tâm màn hình; tắt FOV thì aimbot bỏ giới hạn bán kính và vòng FOV
    ẩn. Mặc định FOV bật, chế độ `LUÔN LUÔN`.
  - **4.20:** aimbot đổi gốc ngắm sang **vị trí Camera.transform** thay vì
    `get_AimStartPostion` — camera lệch vai so với người nên hướng từ AimStart gây lệch ngang
    sang phải. Vẫn cộng velocity lead của target và gọi `ForceUpdateRotation`; nếu không lấy được
    camera mới fallback AimStart.
  - **4.21:** aimbot vị trí **NGỰC** lấy bone `neck` thay cho `spine` (spine cũ hơi thấp);
    nếu `neck` null mới fallback `spine`. `ĐẦU` vẫn head, `BỤNG` vẫn hips.
  - **4.22:** thêm card **BỎ QUA ĐỊCH KHI BỊ HẠ GỤC** trong tab AIMBOT (mặc định tắt). Khi bật,
    đọc `get_IsKnockDownFromPRI()` cho từng target; trả true thì bỏ target khỏi danh sách aim
    (`aimW = null`) nên camera không xoay ghim vào địch đang knock; ESP vẫn vẽ bình thường. Nếu
    method không có/không đọc được thì fallback đọc field `IsKnockedDownBleed` (offset 0x13C8).
    Log ESP có thêm `knock=yes/no`.
  - **4.23:** sửa nhận diện địch knock cho card Bỏ Qua Địch Khi Bị Hạ Gục: `get_IsKnockDownFromPRI`
    có thể trả false với player khác. Giờ kiểm tra thêm trực tiếp các field trên Player:
    `IsKnockedDownBleed` (`0x13C8`), `IsKnockDownBleedingFromGS` (`0x13C9`), `IsFrozenKnockDown`
    (`0xE8`), và `CalKnockDownRemainingTime() > 0`; có một trong các điều kiện đó là bỏ aim.
    Log ESP thêm `knockTime=yes/no`.
  - **4.25:** nhận diện knock bằng `GetPhysXPose() == 8` (`EPHYSXPOSE_KNOCKDOWN`) — pose hiện tại
    của Player; đây là tín hiệu chính. Vẫn giữ các field `IsKnockedDownBleed`/`IsFrozenKnockDown`,
    `get_IsKnockDownFromPRI` và `CalKnockDownRemainingTime` làm dự phòng. Nếu `GetPhysXPose` không
    đọc được thì mới fallback heuristic `HP > 0 && HP < 200`; không dùng HP khi pose đọc được để
    tránh bỏ qua địch thường đang bị bắn dưới 200 máu. Log ESP thêm `pose=yes/no`.
  - **4.26:** sửa crash khi chế độ `KHI BẮN` của FOV gọi `Player.IsFiring()`. Method này gọi tiếp
    `GetWeaponOnHand()` rồi vào `AACOHFNEAJJ.MGOBLEFPFMI()`; khi weapon/state chưa hợp lệ (vào trận,
    đổi vũ khí, chết/knock...) sẽ dereference con trỏ xấu `0xffffffff001acb04` → SIGSEGV ở main
    thread. Đổi sang đọc `get_IsFiringFromPRI()` (state từ PRI, không đụng weapon). `KHI SCOPE` vẫn
    dùng `get_IsSighting()`. Không còn gọi `IsFiring()` ở bất kỳ đâu.
  - **4.27:** `get_IsFiringFromPRI` trả false nên `KHI BẮN` không chạy; quay lại `IsFiring()` nhưng
    chỉ gọi ở nhịp đọc target 33 Hz sau khi đã xác nhận đang trong trận và `local` mới, kèm grace
    1 giây sau khi đổi match / 500 ms sau khi local đổi, kiểm tra `m_CachedPtr` và HP local. Khi
    rời trận (`not-match`/game=0/match=0) xoá `ESP.local`, `localFire/localSight`, `match`; mỗi
    khung `aimTick` kiểm tra lại `GameFacade.CurrentGame` + match + local còn sống trước khi
    `SetAimRotation`. Nguyên nhân crash cũ: `IsFiring()` bị gọi 60 Hz trên local/weapon của trận
    cũ vì `readTargets` không xoá `ESP.local` khi rời trận và `aimTick` không kiểm tra match; vào
    trận mới local/weapon chưa khởi tạo xong cũng bị gọi. Log vẫn có `fire=yes/no`.
  - **4.28:** sửa lỗi `ESP: không có __jinsb.tools`: script 4.27 dài 197.523 byte, vượt giới hạn
    `LARGEST = 0x30000` (196.608 byte) của resident engine jinsb 2.4 (`Resident.m`). Khi vượt,
    jinsb không dùng resident engine mà chạy bằng engine Script.m cũ, engine này không có
    `__jinsb.tools/__memory` nên ESP báo thiếu tools dù jinsb vẫn là 2.4+. Đã bỏ các dòng comment
    để script còn 178.485 byte, chừa ~18 KB dưới giới hạn; package docs build ra cũng phải dưới
    196.608 byte. Cần cập nhật package 4.28 và inject lại.
  - **4.29:** đổi thứ tự tab, đưa **AIMBOT** lên kế bên **ESP**: `01 ESP · 02 AIMBOT · 03 GIAO DIỆN ·
    04 MÀU · 05 HỆ THỐNG`. Cập nhật icon rail (02 crosshair, 03 sliders, 04 palette), index
    UIScrollView của tab MÀU (sang tab 04) và giữ nguyên nội dung các tab.
  - **4.24:** bỏ chế độ `BẮN+SCOPE` trong card BẬT FOV; còn 3 chế độ `KHI BẮN / KHI SCOPE /
    LUÔN LUÔN`. Chế độ `KHI BẮN` chỉ đọc `IsFiring`, `KHI SCOPE` chỉ đọc `get_IsSighting`.
  - **Tắt ghi log mặc định:** `logd` không ghi gì khi `LOG_ON=false` nên không có dòng log nào,
    không lưu bộ đệm (nút "Sao chép log" chỉ còn phần tiêu đề). Bật lại bằng công tắc **"Ghi log
    chẩn đoán"** trong tab HỆ THỐNG, hoặc bật switch `log` trong cấu hình jinsb.
- **Chẩn đoán il2cpp**: bật để ghi log API, `CurrentGame`, `m_Match`, danh sách người chơi; nút copy
  trong header lấy 200 dòng gần nhất từ bộ đệm log.

**Cài đặt:** mở jinsb → tab **Apps** → chọn **Free Fire VN** → **Inject**. Tweak chạy đến khi app
đóng; mở lại game thì Inject lại.

**Giới hạn:** tweak không tạo cửa sổ riêng nên chỉ hoạt động khi app có cửa sổ đang hiện; nếu game
dựng lại cửa sổ, tweak tự gắn lại trong vòng 0,5 giây.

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
trước: app mở ở màn hình gần nhất của nó (giống khi bạn mở app). Danh sách app tự lấy từ máy
(`SBApplicationController`), nên không cần sửa `APPS` khi cài thêm app; chỉ cần mở lại cửa sổ chọn
ứng dụng.

## Cài đặt trong tweak (tab Tweaks → ChatHeads)

| Mục | Ý nghĩa |
|---|---|
| Hiện bong bóng Ứng dụng | Bật/tắt bong bóng Ứng dụng duy nhất. |
| Thả ra thì bám mép màn hình | Bật: thả là dính vào mép trái/phải (hoặc trên/dưới khi xoay ngang). Tắt: bong bóng nằm chỗ thả. |
| Rung khi thả bong bóng | Phản hồi haptic khi thả. |
| Chọn app thì mở cửa sổ nổi | Bật (mặc định): chọn app trong danh sách mở cửa sổ nổi. Tắt: chọn app thì mở app toàn màn hình. |
| Dùng view thật của SpringBoard để bàn phím hoạt động | Bật (mặc định): bàn phím app hoạt động trong cửa sổ nổi. Tắt: lùi về container cũ (bàn phím có thể không lên). |
| Bề ngang cửa sổ nổi (% màn hình) | 55 – 100 % bề ngang màn hình; chiều cao theo tỉ lệ màn hình và tối đa ~72 % chiều cao. |
| Kích thước bong bóng (pt) | 44 – 72 pt; mặc định 52 pt. |
| Độ đậm (%) | 30 – 100 %; mặc định 65 %. |

Cài đặt đổi **ngay**, không cần Inject lại. Tắt tweak trong tab Tweaks thì bong bóng biến mất,
bật lại thì hiện lại; tắt hẳn jinsb/SpringBoard (hoặc jinsb bị hệ điều hành dừng) thì bong bóng
tự ẩn (`whenGone`).

## Giới hạn & điều cần biết

- **Không đọc nội dung tin nhắn.** Bong bóng Ứng dụng không hiển thị badge; tweak không đọc nội dung tin nhắn.
- **Không phải chat head theo từng hội thoại.** Chỉ có một bong bóng Ứng dụng; chọn app trong danh sách để mở cửa sổ nổi của app đó (hoặc app toàn màn hình nếu tắt mục “cửa sổ nổi”).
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
- **Danh sách app** lấy từ `SBApplicationController.allInstalledApplications`/`allApplications`;
  app ẩn (`hasHiddenTag`) hoặc đã gỡ được bỏ qua. Nếu danh sách thiếu app nào, gửi Log dòng
  `launcher open apps=…`.
- **Tweak có thể dừng hoạt động nếu jinsb bị tắt/bị hệ điều hành dừng** — đó là bản chất tweak
  không jailbreak. Mở jinsb Inject lại.

## Gỡ rối

- Xem **tab Log** của jinsb, tìm các dòng `[JS com.tweakhay.chatheads]` (ví dụ “ChatHeads 1.8.19 on
  iPhone… floatPref=true…”). Nếu vẫn thấy bản cũ (1.0–1.8.18) thì máy **đang chạy bản cũ**: cài bản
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
- **Bản 1.8/1.8.1/1.8.2/1.8.3/1.8.4/1.8.5/1.8.6/1.8.7/1.8.8/1.8.9/1.8.10/1.8.11/1.8.12/1.8.13/1.8.14/1.8.15/1.8.16/1.8.17/1.8.18/1.8.19:** chỉ còn **một bong bóng Ứng dụng**, dùng logo Δ Delta Store (nhúng base64,
  giải mã theo từng khúc để qua giới hạn truyền chuỗi của jinsb). 1.8.2 sửa cửa sổ chọn ứng dụng bị
  lộn ngược khi xoay ngang; 1.8.3 bo tròn cả 4 góc cửa sổ nổi/cửa sổ chọn app và đổi tác giả thành
  Trần Hữu Long; 1.8.4 đổi mặc định bong bóng 52 pt, độ đậm 65% và sửa lỗi cửa sổ trống chặn cảm
  ứng sau khi đóng cửa sổ rồi khoá/mở máy; 1.8.5 bo thêm layer vùng nội dung app/scroll để chắc chắn
  nội dung cũng bị cắt theo 4 góc; 1.8.6 sửa cửa sổ app bị lộn ngược khi xoay ngang; 1.8.7 thêm
  nút ↻ cạnh ✕ để xoay nội dung app thủ công 90° mỗi lần bấm; 1.8.8 tự khớp tỉ lệ cửa sổ theo nội
  dung app (không còn khoảng trắng thừa khi kéo/xoay); 1.8.9 làm mượt kéo góc ◢ (dùng vị trí chạm
  tuyệt đối và hệ số phóng đều hai trục, không cho auto-fit chen vào lúc đang kéo); 1.8.10 sửa lỗi
  kéo cửa sổ bị giật về vị trí cũ ở một số app (dùng vị trí chạm tuyệt đối, giữ tâm khi tự đổi kích
  thước); 1.8.11 dùng `convertPoint:toWindow:` để kéo đúng hướng cả khi máy ngang, và tôn trọng
  `supportedInterfaceOrientations` của app để cửa sổ khớp tỉ lệ nội dung; 1.8.12 giữ đúng tâm màn
  hình khi app đổi hướng nội dung hoặc khi xoay máy, không còn nhảy về chỗ cũ sau khi kéo; 1.8.13
  co giãn cửa sổ đã kéo theo đúng tỉ lệ khi xoay máy và cho phép cửa sổ sát mép thay vì bị ép về giữa;
  1.8.14 tự bù góc nội dung khi game ngang chạy trên máy dọc (Zing Speed, Free Fire...), kể cả khi
  game đổi landscapeLeft/Right; 1.8.15 tách đúng hai trường hợp: máy dọc + game ngang thì cửa sổ vẫn
  ngang và chỉ xoay phần nội dung, còn máy ngang + scene dọc mới xoay root; nội dung bù 180° khi game
  đổi landscapeLeft/Right; 1.8.16 dùng cùng kích thước gốc theo hướng thiết bị cho cả cửa sổ và
  khung nội dung, nên game ngang trên máy dọc không còn bị xoay thành dải dọc; 1.8.17 bỏ xoay ±90
  nội dung khi máy dọc (chỉ giữ bù 180° khi game đổi landscapeLeft/Right trên máy ngang), nên game
  ngang không còn bị nghiêng; 1.8.18 thêm thanh tìm kiếm trong cửa sổ chọn ứng dụng; 1.8.19 thêm mục
  Gần đây/Yêu thích (nhấn giữ app để ghim). Chạm bong bóng mở cửa sổ nổi liệt kê tất cả app
  trong máy (icon + tên, cuộn được); chọn app nào thì mở cửa sổ nổi của app đó. Cửa sổ chọn app cũng
  kéo được, kéo góc ◢ để đổi kích thước, bấm ✕ hoặc chạm bong bóng lần nữa để đóng.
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
- **Logo Δ không hiện (vẫn thấy icon lưới):** logo nhúng base64 được giải mã theo từng khúc để qua
  giới hạn truyền chuỗi của jinsb. Xem Log các dòng `ChatHeads: logo: no NSData / base64 decode
  failed / no imageWithData: / imageWithData returned nil / logo error`. Nếu có các dòng đó, gửi mình
  Log để chỉnh tiếp.
- **Cửa sổ chọn ứng dụng bị lộn ngược khi xoay ngang:** 1.8.2 dùng đúng chiều xoay của SpringBoard
  cho cửa sổ chọn app (cửa sổ app vẫn dùng chiều của scene). Nếu còn lệch, gửi Log `geometry …`.
- **Đóng cửa sổ rồi ra màn hình chính mà có vùng không chạm được:** 1.8.4 sửa lỗi cửa sổ chọn app
  (và cửa sổ bàn phím) bị hiện lại dạng rỗng khi khoá/mở máy. Nếu còn gặp, gửi Log các dòng
  `geometry …` và mô tả vùng không chạm được.
- **Cửa sổ nổi bị đen sau khi cập nhật 1.8.19:** 1.6 chuyển sang view scene thật của SpringBoard để có
  bàn phím; nếu view đó không vẽ, Log sẽ có `view=sceneVC` và `float layers N in scene`. Tắt mục
  **“Dùng view thật của SpringBoard để bàn phím hoạt động”** để quay lại container cũ (bàn phím có
  thể không lên), hoặc gửi Log để mình thêm đường lùi.
- **Không kéo được góc / không xoay ngang đúng:** kiểm tra đã cài 1.8.19 và Respring+Inject; gửi Log các
  dòng `geometry … windowFollows=…`, `placed at …` và `keyboard … frame=…` để mình biết máy đang ở
  kiểu cửa sổ quay theo giao diện hay không.
- Bong bóng không hiện: kiểm tra (1) jinsb đã Inject, (2) tweak đã bật ở tab Tweaks, (3) app đó
  có trong máy / đã bật công tắc, (4) respring rồi Inject lại.
- Không chạm được gì khác ngoài bong bóng: tắt tweak trong tab Tweaks; bong bóng chỉ chiếm một
  ô nhỏ nên bình thường không chặn cảm ứng.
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
node tests/mock-jinsb.js       # ChatHeads
node tests/mock-deltaffvn.js   # Delta FFVN
```

Bộ giả lập nhỏ mô phỏng API jinsb (`cls`, `hook`, `pref`, `every`, wrapper) và các lớp UIKit/
SpringBoard tối thiểu; chạy 58 kiểm tra: tạo bong bóng, tap mở cửa sổ nổi/app, đánh thức app 0
layer (đưa ra trước → dựng cửa sổ → về Home), đánh thức bằng SIGCONT, `layers` là NSOrderedSet bọc
(giống jinsb 2.4), lớp phủ chờ, scene vào container host, dùng view scene thật + gắn bàn phím, kéo
góc đổi kích thước, xoay ngang (cả khi cửa sổ quay theo giao diện lẫn không), tắt view thật thì lùi
về container, bàn phím hiện thì cửa sổ né, tên app không đè icon, kéo cửa sổ ra sát mép, chọn app
trong danh sách mở cửa sổ nổi, chuyển sang app khác, bấm ✕ đóng cửa sổ chọn ứng dụng, cửa sổ chọn
ứng dụng xoay ngang, cửa sổ app xoay đúng chiều, nút xoay thủ công, cửa sổ tự khớp tỉ lệ nội dung,
kéo góc giữ tỉ lệ, kéo cửa sổ xoay ngang không bị giật về, kéo vật lý xuống-trái đúng hướng, đổi hướng
nội dung sau khi kéo không nhảy chỗ, game ngang trên máy dọc tự xoay đúng và giữ cửa sổ ngang, game
đổi landscapeLeft/Right bù 180, thanh tìm kiếm lọc app, mục Gần đây/Yêu thích và ghim app, app chỉ
hỗ trợ dọc, logo nhúng sẵn, bo tròn 4 góc, đóng cửa sổ rồi khoá/mở không hiện lại
cửa sổ trống, kéo + bám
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
├── tweaks/DeltaFFVN/            # tweak 2: menu nổi cho Free Fire VN (app com.garena.ffvn)
│   ├── package.json
│   ├── tweak.js
│   └── icon.png
├── docs/                        # (sinh ra khi build) repo.json + packages/ + icons/
│                              #   — đã build sẵn trong thư mục này, có thể đem đi serve ngay
├── tests/mock-jinsb.js          # giả lập API jinsb + test logic ChatHeads
├── tests/mock-deltaffvn.js      # test logic Delta FFVN
└── README.md
```

## Cách hoạt động (tóm tắt kỹ thuật)

- Chạy trong SpringBoard, tạo **một** `UIWindow` nhỏ đúng kích thước bong bóng (`windowLevel 1150`),
  kèm `UIView` bong bóng: vòng tròn trắng, `UIImageView` logo Δ (base64 nhúng sẵn). Vì cửa sổ chỉ phủ đúng
  bong bóng nên cảm ứng ngoài vùng đó vẫn xuống app bình thường (không cần cửa sổ toàn màn hình,
  không chặn `hitTest`).
- Cảm ứng: gắn `UIPanGestureRecognizer` và `UITapGestureRecognizer` cho cửa sổ, target là chính
  cửa sổ, action là `addGestureRecognizer:`; hook `-[UIWindow addGestureRecognizer:]` bắt lời gọi
  của recognizer để đọc `state()` và xử lý, các lời gọi khác đi tiếp bản gốc. Nhờ vậy không phải
  hook `touches*` của mọi `UIView`. (Không truyền block được từ script jinsb nên dùng gesture với
  target/action; chọn `addGestureRecognizer:` vì bản gốc nhận đúng một recognizer, an toàn cả khi
  hook không chạy. Lời gọi gắn recognizer của chính tweak được nhận biết bằng cờ `attaching` để
  đi thẳng bản gốc.) Khi tắt tweak, recognizer được gỡ khỏi cửa sổ trong `onSwitch(false)`.
- Bong bóng, cửa sổ chọn app và cửa sổ nổi đều dùng lại giữa các lần mở/đóng; mỗi cửa sổ chỉ gọi
  `whenGone` một lần (jinsb giới hạn 512 lời gọi).
- **Chọn ứng dụng:** chạm bong bóng → `installedApps()` lấy danh sách từ
  `SBApplicationController.allInstalledApplications` (lùi về `allApplications`, rồi
  `LSApplicationWorkspace` nếu cần), bỏ app ẩn/đã gỡ, sắp theo tên; dựng `UIScrollView` + các ô
  `UIView` (icon + tên). Mỗi ô có `UITapGestureRecognizer` target là cửa sổ, action
  `addGestureRecognizer:` — hook `UIWindow addGestureRecognizer:` nhận ra và mở cửa sổ nổi của app
  được chọn. Cửa sổ chọn app cũng kéo được, kéo góc ◢ để đổi kích thước, bấm ✕ để đóng.
- Mọi API tuỳ chọn (icon, kích thước màn hình, danh sách app…) đều kiểm tra `respondsToSelector_`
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
- **Bo tròn 4 góc:** mỗi cửa sổ nổi có hai lớp: lớp ngoài giữ bóng đổ (`masksToBounds = NO`) và
  lớp trong bo góc 24 pt + `masksToBounds = YES` để cắt cả đầu thẻ, nội dung và tay nắm theo góc bo.
- **Né bàn phím:** phát hiện layer bàn phím trong scene (`isKeyboardLayer`) hoặc
  `medusaHostedKeyboardWindowController`; lấy khung bàn phím từ
  `UIKeyboard defaultFrameForInterfaceOrientation:`/cửa sổ bàn phím; thu nhỏ chiều cao và dời cửa sổ
  lên trên, lưu kích thước cũ để trả lại khi bàn phím ẩn.

## Giấy phép

Tweak tự viết cho mục đích cá nhân; dùng kèm jinsb của 34306 (xem giấy phép của jinsb).
