// ChatHeads - bong bóng chat nổi cho mọi app (tweak jinsb, chạy trong SpringBoard).
//
// Mỗi app được bật có một cửa sổ nhỏ đúng bằng viên bong bóng, nằm trên cửa sổ của app
// (windowLevel 1150, dưới alert). Vì cửa sổ chỉ phủ đúng viên bong bóng nên chạm ra ngoài
// không bị chặn: cảm ứng vẫn đi xuống app như thường. Cửa sổ của tweak không quay theo giao
// diện nên toạ độ trong đó luôn là toạ độ dựng đứng của màn hình; viên bong bóng được xoay
// ngược lại để luôn đứng theo giao diện.
//
// Không thể truyền block sang SpringBoard. Cảm ứng dùng gesture recognizer của UIKit: pan và tap
// nhắm vào cửa sổ bong bóng với action "addGestureRecognizer:". Khi có cử chỉ, UIKit gọi
// [cửa sổ addGestureRecognizer:recognizer]; hook -[UIWindow addGestureRecognizer:] bắt lời gọi
// có recognizer của ta, đọc state() và xử lý, còn các lời gọi khác đi tiếp bản gốc.
//
// Chọn action này vì nó an toàn cả khi hook không chạy (tweak tắt): bản gốc nhận đúng một
// UIGestureRecognizer - thêm lại recognizer đã gắn, vô hại. Khi tắt tweak, recognizer được gỡ
// khỏi cửa sổ trong onSwitch(false). Lời gọi addGestureRecognizer: của chính tweak lúc gắn cũng
// đi qua hook; cờ st.attaching cho nó đi thẳng bản gốc. (jinsb chạy hook lồng trên hàng đợi tweak
// qua pump idle poll, nên không có chờ đợi 0,3 s.)
//
// Lưu ý: một lời gọi phương thức không có sẽ đặt "exception" cho JSContext chứ không ném ra
// JS, nên try/catch không bắt được. Mọi API tuỳ chọn đều được kiểm tra respondsToSelector_
// trước khi gọi.

(function () {
  "use strict";

  var APPS = [
    { key: "messages",  name: "Messages",  bundle: "com.apple.MobileSMS",    symbol: "message.fill",   color: [0.20, 0.78, 0.35], side: "R", y: 0.30, url: "sms:" },
    { key: "zalo",      name: "Zalo",      bundle: "vn.com.vng.zingalo",     symbol: "phone.fill",     color: [0.04, 0.52, 0.98], side: "R", y: 0.46, url: "zalo://" },
    { key: "messenger", name: "Messenger", bundle: "com.facebook.Messenger", symbol: "bolt.fill",      color: [0.05, 0.55, 1.00], side: "L", y: 0.34, url: "fb-messenger://" },
    { key: "telegram",  name: "Telegram",  bundle: "ph.telegra.Telegraph",  symbol: "paperplane.fill", color: [0.16, 0.68, 0.90], side: "L", y: 0.50, url: "tg://" }
  ];

  var TAG = 0x43484154;        // "CHAT" - tag của view bong bóng
  var WTAG = 0x43484155;       // tag của cửa sổ tweak (dọn cửa sổ cũ còn sót)
  var WINDOW_LEVEL = 1150;     // dưới alert (~2000), trên cửa sổ app
  var MARGIN_X = 12;           // cách mép trái/phải (pt)
  var MARGIN_TOP = 56;         // chừa thanh trạng thái / Dynamic Island
  var MARGIN_BOTTOM = 34;      // chừa home indicator

  var st = {
    on: true,
    ready: false,
    scene: null,
    synced: false,             // đã dựng bong bóng cho scene hiện tại chưa
    bubbles: {},               // key -> bong bóng
    wins: {},                  // key -> { win } cửa sổ dùng lại giữa các lần bật/tắt
    byTag: {},                 // tag của cửa sổ -> key (tra cứu nhanh trong hook)
    pos: {},                   // key -> [x, y] nhớ chỗ cũ khi đổi kích thước
    drag: null,
    attaching: false,          // đang gắn recognizer: hook để lời gọi đi thẳng bản gốc
    sw: 390,
    sh: 844,
    orientation: 1,
    locked: false,
    haptic: null,
    timer: null,
    ticks: 0
  };
  var logged = {};

  // ---------------- tiện ích ----------------
  function errText(e) { try { return String(e); } catch (x) { return "error"; } }
  function logOnce(key, msg) { if (logged[key]) return; logged[key] = true; log(msg); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function responds(obj, sel) {
    if (!obj) return false;
    try { return !!obj.respondsToSelector_(sel); } catch (e) { return false; }
  }
  // obj.call(selector, arg1, ...) của jinsb nhận từng đối số rời, không phải một mảng.
  // Gọi phương thức tuỳ chọn: kiểm tra respondsToSelector_ trước, vì gọi thiếu phương thức
  // sẽ làm bẩn exception của JSContext (jinsb ghi log lỗi) chứ không ném ra JS.
  function call(obj, sel) {
    if (!obj || !responds(obj, sel)) return undefined;
    try { return obj.call.apply(obj, [sel].concat(Array.prototype.slice.call(arguments, 2))); } catch (e) { return undefined; }
  }
  function rgb(r, g, b, a) {
    return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, a === undefined ? 1 : a);
  }
  function clearColor() { return cls("UIColor").clearColor(); }
  function sharedApp() {
    var A = cls("UIApplication");
    return A ? A.sharedApplication() : null;
  }

  // ---------------- hình học ----------------
  function angleFor(o) { return o === 2 ? Math.PI : o === 3 ? Math.PI / 2 : o === 4 ? -Math.PI / 2 : 0; }
  function transformFor(o) {
    if (o === 1) return [1, 0, 0, 1, 0, 0];
    var a = angleFor(o), c = Math.cos(a), s = Math.sin(a);
    return [c, s, -s, c, 0, 0];
  }
  function bubbleSize() {
    var raw = pref("size");
    var s = (raw === null || raw === undefined || raw === "") ? 56 : Number(raw);
    if (isNaN(s) || s <= 0) s = 56;
    return clamp(Math.round(s), 40, 84);
  }
  function baseOpacity() {
    var raw = pref("opacity");
    var v = (raw === null || raw === undefined || raw === "") ? 100 : Number(raw);
    if (isNaN(v)) v = 100;
    return clamp(v, 20, 100) / 100;
  }
  function marginX() { return MARGIN_X; }
  function marginTop() { return MARGIN_TOP; }
  function marginBottom() { return MARGIN_BOTTOM; }

  function currentScene() {
    try {
      var app = sharedApp();
      var mgr = call(app, "windowSceneManager");
      if (mgr) { var s = call(mgr, "activeDisplayWindowScene"); if (s) return s; }
    } catch (e) {}
    try {
      var app2 = sharedApp();
      var set = call(app2, "connectedScenes");
      if (set && responds(set, "allObjects")) {
        var arr = set.allObjects() || [];
        var any = null;
        for (var i = 0; i < arr.length; i++) {
          var sc = arr[i];
          if (!sc) continue;
          var stt = 0;
          try { stt = Number(sc.activationState()); } catch (e2) {}
          if (stt === 1) return sc;
          if (!any) any = sc;
        }
        return any;
      }
    } catch (e3) {}
    return null;
  }

  function refreshGeometry() {
    try {
      var sc = st.scene;
      var scr = sc ? call(sc, "screen") : null;
      if (scr) {
        var b = scr.bounds();
        if (b && b[2] > 0 && b[3] > 0) { st.sw = b[2]; st.sh = b[3]; }
      }
    } catch (e) {}
    try {
      var app = sharedApp();
      var o = call(app, "activeInterfaceOrientation");
      if (typeof o === "number" && o >= 1 && o <= 4) st.orientation = o;
    } catch (e2) {}
  }

  function isLocked() {
    try {
      var C = cls("SBLockScreenManager");
      if (C) {
        var m = call(C, "sharedInstance");
        if (m) {
          if (responds(m, "isLockScreenShowing")) return !!m.isLockScreenShowing();
          if (responds(m, "isUILocked")) return !!m.isUILocked();
          if (responds(m, "lockScreenIsShowing")) return !!m.lockScreenIsShowing();
        }
      }
    } catch (e) {}
    return false;
  }

  // ---------------- app: cài chưa, icon, số chưa đọc ----------------
  function isInstalled(bundle) {
    try {
      var P = cls("LSApplicationProxy");
      if (!P || !responds(P, "applicationProxyForIdentifier:")) return true;
      return !!P.applicationProxyForIdentifier_(bundle);
    } catch (e) { return true; }
  }

  function iconImage(bundle) {
    try {
      var U = cls("UIImage");
      if (!U) return null;
      if (responds(U, "_applicationIconImageForBundleIdentifier:format:")) {
        var i = U._applicationIconImageForBundleIdentifier_format_(bundle, 2);
        if (i) return i;
      }
      if (responds(U, "_applicationIconImageForBundleIdentifier:format:scale:")) {
        var j = U._applicationIconImageForBundleIdentifier_format_scale_(bundle, 2, 3);
        if (j) return j;
      }
    } catch (e) {}
    return null;
  }

  function symbolImage(name) {
    try {
      var U = cls("UIImage");
      if (U && responds(U, "systemImageNamed:")) return U.systemImageNamed_(name);
    } catch (e) {}
    return null;
  }

  function badgeNum(v) {
    if (v === null || v === undefined) return 0;
    if (typeof v === "number") { var n = Math.floor(v); return n > 0 ? n : 0; }
    if (typeof v === "boolean") return v ? 1 : 0;
    var m = String(v).match(/\d+/);
    return m ? parseInt(m[0], 10) : 0;
  }

  function badgeReader() {
    var r = { icons: null, ac: null };
    try {
      var IC = cls("SBIconController");
      if (IC) {
        var c = call(IC, "sharedInstance");
        if (c && responds(c, "model")) r.icons = c.model();
      }
    } catch (e) {}
    try {
      var AC = cls("SBApplicationController");
      if (AC) r.ac = call(AC, "sharedInstance");
    } catch (e2) {}
    return r;
  }

  function readUnread(bundle, r) {
    if (!r) return 0;
    if (r.icons) {
      var m = r.icons;
      var sels = ["applicationIconForBundleIdentifier:", "expectedIconForDisplayIdentifier:", "applicationIconForDisplayIdentifier:"];
      for (var i = 0; i < sels.length; i++) {
        if (!responds(m, sels[i])) continue;
        var icon = m.call(sels[i], bundle);
        if (!icon) continue;
        var gs = ["badgeValue", "badgeNumberOrString", "badgeNumber"];
        for (var j = 0; j < gs.length; j++) if (responds(icon, gs[j])) return badgeNum(icon.call(gs[j]));
        return 0;
      }
    }
    if (r.ac) {
      var asels = ["applicationWithBundleIdentifier:", "applicationWithDisplayIdentifier:"];
      for (var k = 0; k < asels.length; k++) {
        if (!responds(r.ac, asels[k])) continue;
        var app = r.ac.call(asels[k], bundle);
        if (!app) continue;
        var gs2 = ["badgeNumberOrString", "badgeValue", "badgeNumber"];
        for (var l = 0; l < gs2.length; l++) if (responds(app, gs2[l])) return badgeNum(app.call(gs2[l]));
      }
    }
    return 0;
  }

  // ---------------- cửa sổ ----------------
  function makeWindow(scene, tag) {
    var W = cls("UIWindow");
    if (!W) return null;
    var win = W.alloc().initWithWindowScene_(scene);
    if (!win) return null;
    win.setWindowLevel_(WINDOW_LEVEL);
    win.setBackgroundColor_(clearColor());
    win.setClipsToBounds_(false);
    win.setTag_(tag);
    win.setHidden_(true);
    whenGone(win, "setHidden:", 1);
    return win;
  }

  function windowTagFor(key) {
    for (var i = 0; i < APPS.length; i++) if (APPS[i].key === key) return WTAG + 1 + i;
    return WTAG + 1;
  }

  function ensureScene() {
    var scene = currentScene();
    if (!scene) return false;
    if (st.scene && st.scene.isEqual_(scene)) return true;
    st.scene = scene;
    refreshGeometry();
    // Màn hình khác (iPhone Duo): đưa cửa sổ của các bong bóng sang cảnh mới.
    for (var k in st.bubbles) {
      try { st.bubbles[k].win.setWindowScene_(scene); } catch (e) {}
      placeWindow(st.bubbles[k]);
    }
    return true;
  }

  // Cửa sổ của lần chạy trước còn sót trong SpringBoard: ẩn đi.
  function cleanupOldWindows() {
    try {
      var wins = views("UIWindow") || [];
      for (var i = 0; i < wins.length; i++) {
        var w = wins[i];
        try {
          var mine = false;
          for (var k in st.bubbles) if (st.bubbles[k].win && st.bubbles[k].win.isEqual_(w)) { mine = true; break; }
          if (!mine) for (var k2 in st.wins) if (st.wins[k2].win && st.wins[k2].win.isEqual_(w)) { mine = true; break; }
          if (mine) continue;
          var t = 0; try { t = Number(w.tag()); } catch (e5) {}
          if (t >= WTAG && t <= WTAG + APPS.length) {
            w.setHidden_(true);
            w.setTag_(0);
            try { if (responds(w, "setWindowScene:")) w.setWindowScene_(null); } catch (e) {}
          }
        } catch (e) {}
      }
    } catch (e2) {}
  }

  // ---------------- bong bóng ----------------
  function defaultCenter(def, size) {
    var half = size / 2;
    var x = def.side === "L" ? marginX() + half : st.sw - marginX() - half;
    var y = clamp(st.sh * def.y, marginTop() + half, st.sh - marginBottom() - half);
    return [x, y];
  }

  // Dựng phần nhìn của bong bóng (view + icon + badge). Không tạo cửa sổ và không gắn gesture:
  // cửa sổ được tạo một lần và dùng lại (xem syncBubbles), để không tích luỹ whenGone.
  function buildBubble(def, size, center, win) {
    if (!win) return null;

    var v = cls("UIView").alloc().initWithFrame_([0, 0, size, size]);
    v.setTag_(TAG);
    v.setBackgroundColor_(rgb(def.color[0], def.color[1], def.color[2], 1));
    v.setUserInteractionEnabled_(true);
    var lay = v.layer();
    lay.setCornerRadius_(size / 2);
    lay.setShadowColor_(rgb(0, 0, 0, 1).CGColor());
    lay.setShadowOpacity_(0.3);
    lay.setShadowRadius_(7);
    lay.setShadowOffset_([0, 2]);
    lay.setMasksToBounds_(false);

    var icon = iconImage(def.bundle);
    var inset = icon ? Math.max(3, Math.round(size * 0.07)) : Math.round(size * 0.22);
    var inner = size - inset * 2;
    var frame = [inset, inset, inner, inner];
    var img = cls("UIImageView").alloc().initWithFrame_(frame);
    img.setClipsToBounds_(icon ? true : false);
    img.layer().setCornerRadius_(inner / 2);
    if (icon) {
      img.setImage_(icon);
      img.setContentMode_(2);            // ScaleAspectFill
    } else {
      var sym = symbolImage(def.symbol);
      if (sym) {
        img.setImage_(sym);
        img.setContentMode_(1);          // ScaleAspectFit
        img.setTintColor_(rgb(1, 1, 1, 1));
      } else {
        var lab = cls("UILabel").alloc().initWithFrame_([inset, 0, inner, size]);
        lab.setText_(def.name.charAt(0));
        lab.setTextAlignment_(1);
        lab.setTextColor_(rgb(1, 1, 1, 1));
        try { lab.setFont_(cls("UIFont").boldSystemFontOfSize_(Math.round(inner * 0.5))); } catch (e) {}
        v.addSubview_(lab);
      }
    }
    v.addSubview_(img);

    var bs = Math.max(18, Math.round(size * 0.4));
    var bx = Math.round(size * 0.78 - bs / 2);
    var by = Math.round(size * 0.22 - bs / 2);
    bx = clamp(bx, 0, size - bs);
    by = clamp(by, 0, size - bs);
    var badge = cls("UIView").alloc().initWithFrame_([bx, by, bs, bs]);
    badge.setBackgroundColor_(rgb(1, 0.23, 0.19, 1));
    badge.setHidden_(true);
    var blay = badge.layer();
    blay.setCornerRadius_(bs / 2);
    blay.setBorderWidth_(1.5);
    blay.setBorderColor_(rgb(1, 1, 1, 1).CGColor());
    var lbl = cls("UILabel").alloc().initWithFrame_([0, 0, bs, bs]);
    lbl.setTextAlignment_(1);
    lbl.setTextColor_(rgb(1, 1, 1, 1));
    try { lbl.setFont_(cls("UIFont").boldSystemFontOfSize_(Math.max(10, Math.round(bs * 0.56)))); } catch (e2) {}
    lbl.setAdjustsFontSizeToFitWidth_(true);
    badge.addSubview_(lbl);
    v.addSubview_(badge);

    v.setTransform_(transformFor(st.orientation));
    v.setAlpha_(baseOpacity());
    win.addSubview_(v);
    win.setFrame_([center[0] - size / 2, center[1] - size / 2, size, size]);
    win.setHidden_(!!st.locked);

    return { key: def.key, def: def, size: size, win: win, view: v, img: img,
             badge: badge, label: lbl, center: [center[0], center[1]], count: 0 };
  }

  function placeWindow(b) {
    try { b.win.setFrame_([b.center[0] - b.size / 2, b.center[1] - b.size / 2, b.size, b.size]); } catch (e) {}
  }

  function clampBubble(b, snap) {
    var half = b.size / 2;
    var minX = marginX() + half, maxX = st.sw - marginX() - half;
    var minY = marginTop() + half, maxY = st.sh - marginBottom() - half;
    var x = b.center[0], y = b.center[1];
    if (snap && pref("snap")) {
      if (st.orientation >= 3) {
        // giao diện xoay ngang: mép trái/phải của giao diện là mép trên/dưới của màn hình dựng đứng
        y = y < st.sh / 2 ? minY : maxY;
        x = clamp(x, minX, maxX);
      } else {
        x = x < st.sw / 2 ? minX : maxX;
        y = clamp(y, minY, maxY);
      }
    } else {
      x = clamp(x, minX, maxX);
      y = clamp(y, minY, maxY);
    }
    b.center = [x, y];
    placeWindow(b);
    st.pos[b.key] = [x, y];
  }

  // Hai bong bóng cùng mép (trái/phải) không nên chồng lên nhau khi vừa dựng hoặc vừa thu nhỏ.
  function avoidOverlap() {
    var sides = { L: [], R: [] };
    for (var k in st.bubbles) {
      var b = st.bubbles[k];
      var side = (st.orientation >= 3) ? (b.center[1] < st.sh / 2 ? "T" : "B") : (b.center[0] < st.sw / 2 ? "L" : "R");
      if (st.orientation >= 3) { if (!sides[side]) sides[side] = []; sides[side].push(b); }
      else sides[side].push(b);
    }
    var names = ["L", "R", "T", "B"];
    for (var n = 0; n < names.length; n++) {
      var list = sides[names[n]] || [];
      if (list.length < 2) continue;
      var horiz = names[n] === "L" || names[n] === "R";
      list.sort(function (a, c) { return horiz ? a.center[1] - c.center[1] : a.center[0] - c.center[0]; });
      for (var i = 1; i < list.length; i++) {
        var a = list[i - 1], c = list[i];
        var gap = Math.max(a.size, c.size) + 6;
        var pos = horiz ? c.center[1] : c.center[0];
        var prev = horiz ? a.center[1] : a.center[0];
        if (pos - prev < gap) {
          var np = prev + gap;
          var maxPos = horiz ? st.sh - marginBottom() - c.size / 2 : st.sw - marginX() - c.size / 2;
          if (np > maxPos) np = maxPos;
          if (horiz) c.center[1] = np; else c.center[0] = np;
          placeWindow(c);
          st.pos[c.key] = c.center.slice();
        }
      }
    }
  }

  function applyLook() {
    var alpha = baseOpacity(), locked = st.locked;
    for (var k in st.bubbles) {
      var b = st.bubbles[k];
      var dragging = st.drag && st.drag.key === k;
      try {
        b.view.setAlpha_(dragging ? Math.max(alpha, 0.9) : alpha);
        b.view.setTransform_(transformFor(st.orientation));
        b.badge.setHidden_(!(pref("unread") && b.count > 0 && !locked));
        b.win.setHidden_(!!locked);
      } catch (e) {}
    }
  }

  function refreshBadges() {
    var unreadOn = !!pref("unread");
    var r = unreadOn ? badgeReader() : null;
    for (var k in st.bubbles) {
      var b = st.bubbles[k];
      var n = unreadOn ? readUnread(b.def.bundle, r) : 0;
      b.count = n;
      try {
        if (unreadOn && n > 0) {
          b.label.setText_(n > 99 ? "99+" : String(n));
          b.badge.setHidden_(!!st.locked);
        } else {
          b.badge.setHidden_(true);
        }
      } catch (e) {}
    }
  }

  function syncBubbles() {
    if (!st.scene) return;
    var size = bubbleSize();
    var wanted = {};
    for (var i = 0; i < APPS.length; i++) {
      var def = APPS[i];
      if (!pref(def.key)) continue;
      if (!isInstalled(def.bundle)) {
        logOnce("ni:" + def.key, "ChatHeads: " + def.name + " (" + def.bundle + ") is not installed - no bubble");
        continue;
      }
      wanted[def.key] = def;
    }
    // Bỏ bong bóng không còn cần: chỉ ẩn cửa sổ, giữ lại để dùng cho lần bật sau (không tạo thêm
    // whenGone, mỗi cửa sổ chỉ đăng ký một lần trong turnOn).
    for (var k in st.bubbles) {
      var old = st.bubbles[k];
      st.pos[k] = old.center.slice();
      if (!wanted[k] || old.size !== size) {
        hideBubble(old);
        delete st.bubbles[k];
      }
    }
    var builtNow = false;
    for (var key in wanted) {
      if (st.bubbles[key]) continue;
      var d = wanted[key];
      var center = st.pos[key] ? st.pos[key].slice() : defaultCenter(d, size);
      var win = windowFor(key, d, center);
      if (!win) { logOnce("build:" + key, "ChatHeads: could not create a window for " + d.name); continue; }
      var nb = buildBubble(d, size, center, win);
      if (!nb) { try { win.setHidden_(true); } catch (e) {} continue; }
      nb.win = win;
      nb.size = size;
      st.bubbles[key] = nb;
      clampBubble(nb, false);
      builtNow = true;
    }
    // Chỉ sắp xếp lại khi vừa dựng bong bóng mới (không tự dời bong bóng người dùng đã đặt).
    if (builtNow) avoidOverlap();
    applyLook();
    refreshBadges();
  }

  // Cửa sổ riêng cho từng bong bóng, đúng kích thước bong bóng. Cửa sổ được giữ trong st.wins
  // giữa các lần bật/tắt (mỗi cửa sổ chỉ gọi whenGone một lần) và dùng lại khi đổi kích thước.
  function windowFor(key, def, center) {
    var rec = st.wins[key];
    if (rec && rec.win) {
      try {
        var cur = responds(rec.win, "windowScene") ? rec.win.windowScene() : null;
        if (st.scene && (!cur || !cur.isEqual_(st.scene))) rec.win.setWindowScene_(st.scene);
      } catch (e) {}
      if (!rec.gestures.pan || !rec.gestures.tap) attachGesture(key, rec);
      return rec.win;
    }
    if (!st.scene) return null;
    var tag = windowTagFor(key);
    var win = makeWindow(st.scene, tag);
    if (!win) return null;
    rec = { win: win, gestures: {}, tag: tag };
    st.wins[key] = rec;
    st.byTag[tag] = key;
    attachGesture(key, rec);
    return win;
  }

  // Gắn pan + tap cho cửa sổ bong bóng. Target là chính cửa sổ, action là "addGestureRecognizer:":
  // khi có cử chỉ, UIKit gọi [cửa sổ addGestureRecognizer:recognizer], hook của ta bắt lời gọi đó
  // và đọc recognizer.state().
  var GESTURE_ACTION = "addGestureRecognizer:";
  function attachGesture(key, rec) {
    var win = rec.win;
    st.attaching = true;
    if (!rec.gestures.pan) {
      try {
        var pan = cls("UIPanGestureRecognizer").alloc().initWithTarget_action_(win, GESTURE_ACTION);
        if (pan && responds(win, "addGestureRecognizer:")) {
          rec.gestures.pan = pan;
          win.addGestureRecognizer_(pan);
        }
      } catch (e) {}
    }
    if (!rec.gestures.tap) {
      try {
        var tap = cls("UITapGestureRecognizer").alloc().initWithTarget_action_(win, GESTURE_ACTION);
        if (tap && responds(win, "addGestureRecognizer:")) {
          rec.gestures.tap = tap;
          win.addGestureRecognizer_(tap);
        }
      } catch (e2) {}
    }
    st.attaching = false;
  }

  // Gỡ hết recognizer của tweak (dùng khi tắt tweak). Gọi các phương thức không bị hook nên
  // không có chờ đợi nào.
  function detachGestures() {
    for (var key in st.wins) {
      var rec = st.wins[key];
      if (!rec || !rec.win) continue;
      var gs = rec.gestures;
      if (gs.pan) { try { gs.pan.setEnabled_(false); } catch (e) {} }
      if (gs.tap) { try { gs.tap.setEnabled_(false); } catch (e2) {} }
      if (responds(rec.win, "removeGestureRecognizer:")) {
        if (gs.pan) { try { rec.win.removeGestureRecognizer_(gs.pan); } catch (e3) {} }
        if (gs.tap) { try { rec.win.removeGestureRecognizer_(gs.tap); } catch (e4) {} }
      }
      rec.gestures = {};
    }
  }

  function hideBubble(b) {
    try { b.win.setHidden_(true); } catch (e) {}
    try { b.view.removeFromSuperview(); } catch (e2) {}
  }

  function teardown() {
    detachGestures();
    for (var k in st.bubbles) hideBubble(st.bubbles[k]);
    st.bubbles = {};
    st.drag = null;
  }

  // ---------------- mở app, rung ----------------
  function openApp(b) {
    var app = sharedApp();
    try {
      if (responds(app, "launchApplicationWithIdentifier:suspended:")) {
        app.launchApplicationWithIdentifier_suspended_(b.def.bundle, false);
        return;
      }
    } catch (e) {}
    try {
      if (b.def.url) {
        var url = cls("NSURL").URLWithString_(b.def.url);
        if (url && responds(app, "openURL:options:completionHandler:")) {
          app.openURL_options_completionHandler_(url, {}, null);
        }
      }
    } catch (e2) {}
  }

  function haptic() {
    if (!pref("haptic")) return;
    try {
      var G = cls("UIImpactFeedbackGenerator");
      if (!G) return;
      if (!st.haptic) st.haptic = G.alloc().initWithStyle_(1);   // Medium
      st.haptic.impactOccurred();
    } catch (e) {}
  }

  // ---------------- cảm ứng (gesture recognizer) ----------------
  // Toạ độ tuyệt đối (màn hình dựng đứng) = gốc cửa sổ + toạ độ trong cửa sổ. Cửa sổ di chuyển
  // theo ngón tay nên phép cộng này vẫn đúng dù toạ độ trong cửa sổ thay đổi.
  function gestureAbs(b, g) {
    try {
      var p = g.locationInView_(b.win);
      var f = b.win.frame();
      if (p && f) return [f[0] + p[0], f[1] + p[1]];
    } catch (e) {}
    return null;
  }

  function panEvent(b, g) {
    var state = 0;
    try { state = Number(g.state()); } catch (e) {}
    if (state === 1) {                      // Began
      var p = gestureAbs(b, g);
      if (!p) return;
      st.drag = { key: b.key, startX: p[0], startY: p[1], bx: b.center[0], by: b.center[1], moved: 0 };
      try { b.view.setAlpha_(Math.max(baseOpacity(), 0.9)); } catch (e2) {}
    } else if (state === 2) {               // Changed
      var d = st.drag;
      if (!d || d.key !== b.key) return;
      var q = gestureAbs(b, g);
      if (!q) return;
      var nx = d.bx + (q[0] - d.startX);
      var ny = d.by + (q[1] - d.startY);
      var dx = nx - d.bx, dy = ny - d.by;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > d.moved) d.moved = dist;
      var half = b.size / 2;
      nx = clamp(nx, marginX() + half, st.sw - marginX() - half);
      ny = clamp(ny, marginTop() + half, st.sh - marginBottom() - half);
      b.center = [nx, ny];
      placeWindow(b);
    } else if (state === 3 || state === 4) { // Ended / Cancelled
      var d2 = st.drag;
      if (!d2 || d2.key !== b.key) return;
      st.drag = null;
      try { b.view.setAlpha_(baseOpacity()); } catch (e3) {}
      clampBubble(b, state === 3);
      if (state === 3) haptic();
    }
  }

  function tapEvent(b, g) {
    var state = 0;
    try { state = Number(g.state()); } catch (e) {}
    if (state === 3) {
      // discrete gesture: action gọi lúc Recognized/Ended. Mở app bằng after() để hook trả về
      // ngay, không giữ SpringBoard chờ lệnh mở app.
      after(0.02, function () { try { openApp(b); } catch (e2) {} });
    }
  }

  // ---------------- vòng làm mới ----------------
  function tick() {
    if (!st.on || !st.ready) return;
    try {
      var pW = st.sw, pH = st.sh, pO = st.orientation;
      if (!ensureScene()) return;
      refreshGeometry();
      if (!st.synced && st.scene) { st.synced = true; syncBubbles(); }
      if (pW !== st.sw || pH !== st.sh || pO !== st.orientation) {
        for (var k2 in st.bubbles) {
          var b = st.bubbles[k2];
          try { b.view.setTransform_(transformFor(st.orientation)); } catch (e2) {}
          clampBubble(b, false);
        }
        avoidOverlap();
        applyLook();
      }
      // Khoá máy và huy hiệu đổi chậm hơn: kiểm tra cách quãng để bớt lời gọi sang SpringBoard.
      if ((st.ticks % 2) === 0) {
        var locked = isLocked();
        if (locked !== st.locked) {
          st.locked = locked;
          applyLook();
        }
      }
      if ((st.ticks % 4) === 0) refreshBadges();
      st.ticks++;
    } catch (e3) {
      logOnce("tick", "ChatHeads: tick: " + errText(e3));
    }
  }

  function turnOn() {
    st.on = true;
    st.ready = true;
    st.locked = isLocked();
    cleanupOldWindows();
    st.synced = false;
    if (ensureScene()) {
      st.synced = true;
      syncBubbles();
      applyLook();
    }
    if (!st.timer) st.timer = every(0.6, tick);
  }

  function turnOff() {
    st.on = false;
    teardown();
  }

  // ---------------- hook cảm ứng ----------------
  // UIKit gọi [cửa sổ addGestureRecognizer:recognizer] khi recognizer của ta nhận ra cử chỉ.
  // Nhận ra cửa sổ (qua tag) và recognizer của tweak; các lời gọi khác đi tiếp bản gốc.
  hook("UIWindow", "addGestureRecognizer:", function (self, orig, g) {
    try {
      if (!st.attaching && g) {
        var key = st.byTag[Number(self.tag())];
        if (key) {
          var rec = st.wins[key];
          var isPan = rec && rec.gestures.pan && g.isEqual_(rec.gestures.pan);
          var isTap = rec && rec.gestures.tap && g.isEqual_(rec.gestures.tap);
          if (isPan || isTap) {
            var b = st.on ? st.bubbles[key] : null;
            if (b) {
              if (isPan) panEvent(b, g); else tapEvent(b, g);
            }
            // addGestureRecognizer: trả về void. Với hook void, jinsb gọi bản gốc khi kết quả là
            // falsy (undefined/null/false); trả true để lời gọi "giả" này không được thực thi.
            return true;
          }
        }
      }
    } catch (e) {}
    return orig(g);
  });

  onPrefs(function () {
    if (!st.on || !st.ready) return;
    try {
      if (ensureScene()) { st.synced = true; syncBubbles(); }
      applyLook();
    } catch (e) { logOnce("prefs", "ChatHeads: prefs: " + errText(e)); }
  });

  onSwitch(function (on) {
    try {
      if (on) turnOn(); else turnOff();
    } catch (e) { logOnce("switch", "ChatHeads: switch: " + errText(e)); }
  });

  // ---------------- bắt đầu ----------------
  try {
    log("ChatHeads 1.0 on " + device.model + " (iOS " + device.system + ")");
    turnOn();
  } catch (e) {
    log("ChatHeads: start: " + errText(e));
  }
})();
