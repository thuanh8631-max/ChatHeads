// Delta FFVN - menu nổi cho Free Fire VN (tweak jinsb, chạy trong app com.garena.ffvn).
//
// Cách làm: không tạo cửa sổ riêng. Nút Δ và bảng menu là hai UIView thường, thêm thẳng vào
// cửa sổ của chính app, nên chúng nằm trên giao diện game, tự xoay theo app, và chỉ chặn cảm
// ứng đúng trong vùng của chúng: chạm ra ngoài menu vẫn xuống game như bình thường.
//
// Không truyền được block vào app, nên cảm ứng dùng gesture recognizer của UIKit với target là
// cửa sổ app và action "addGestureRecognizer:". Khi có cử chỉ, UIKit gọi
// [cửa sổ addGestureRecognizer:recognizer]; hook -[UIWindow addGestureRecognizer:] bắt lời gọi
// có recognizer của ta, đọc state() rồi xử lý; các lời gọi khác đi tiếp bản gốc. Chọn action
// này vì nó an toàn cả khi hook không chạy: bản gốc nhận đúng một UIGestureRecognizer - thêm
// lại recognizer đã gắn, vô hại.
//
// Ghi chú: gọi phương thức không có sẽ đặt "exception" cho JSContext chứ không ném ra JS, nên
// mọi API tuỳ chọn đều kiểm tra respondsToSelector_ trước khi gọi.

(function () {
  "use strict";

  var VERSION = "2.9";
  var TAG = 0x444C5441;                 // "DLTA"
  var ACCENT = [1.0, 0.32, 0.16];       // cam đỏ
  var ROW_H = 44;
  var ROW_GAP = 4;
  var PAD = 10;
  var HEADER_H = 44;
  var FOOT_H = 16;

  // Các mục trong menu. Mỗi mục là một switch; `apply(on)` (tuỳ chọn) chạy khi bật/tắt.
  // Muốn thêm tính năng game sau này: thêm một mục vào đây và nối `apply` của nó.
  var FEATURES = [
    { key: "snap",   title: "Bám mép khi thả", desc: "Thả nút thì nút bám mép trái/phải", def: true },
    { key: "haptic", title: "Rung khi chạm",   desc: "Rung nhẹ mỗi lần bấm", def: true },
    { key: "lock",   title: "Khóa nút Δ",      desc: "Không kéo được nút", def: false },
    { key: "esp",    title: "ESP người chơi",  desc: "Vẽ khung, tên và HP quanh người chơi", def: false,
      apply: function (on) {
        if (on) { if (!espStart()) { st.feat.esp = false; updateSwitches(); } }
        else espStop();
      } },
    { key: "probe",  title: "Chẩn đoán il2cpp", desc: "Ghi log API il2cpp, GameFacade và danh sách người chơi", def: false,
      apply: function (on) { if (on) probe(); } }
  ];

  var st = {
    on: false,
    win: null,
    sw: 0, sh: 0,
    btn: null,
    panel: null,
    open: false,
    feat: {},
    drag: null,
    gestures: {},
    attaching: false,
    hapticGen: null,
    timer: null
  };

  var logged = {};

  // ---------------- tiện ích ----------------
  function errText(e) { try { return String(e); } catch (x) { return "error"; } }

  // Bộ đệm log riêng: giữ 200 dòng gần nhất để nút "Sao chép log" trong menu.
  var LOGBUF = [];
  function note(text) {
    try { LOGBUF.push(String(text)); if (LOGBUF.length > 200) LOGBUF.splice(0, LOGBUF.length - 200); } catch (e) {}
  }
  function logd(msg) { note(msg); try { log(msg); } catch (e) {} }
  function logOnce(key, msg) { if (logged[key]) return; logged[key] = true; logd(msg); }
  // Lỗi trong callback after/every bị jinsb nuốt, nên tự bắt và ghi lại dưới dạng log của tweak.
  function guard(what, fn) {
    return function () {
      try { return fn.apply(null, arguments); }
      catch (e) { logd("DeltaFFVN: " + what + ": " + errText(e)); }
    };
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  // lo luôn <= hi (màn hình nhỏ thì mép này chồng mép kia).
  function clampR(v, lo, hi) { if (hi < lo) hi = lo; return clamp(v, lo, hi); }
  function responds(obj, sel) {
    if (!obj) return false;
    try { return !!obj.respondsToSelector_(sel); } catch (e) { return false; }
  }
  // obj.call(selector, arg1, ...) của jinsb nhận từng đối số rời, không phải một mảng.
  function call(obj, sel) {
    if (!obj || !responds(obj, sel)) return undefined;
    try { return obj.call.apply(obj, [sel].concat(Array.prototype.slice.call(arguments, 2))); } catch (e) { return undefined; }
  }
  // NSArray/NSSet/NSOrderedSet có thể về dưới dạng object bọc; đổi thành mảng JS thật.
  function asList(v) {
    if (!v) return [];
    if (Array.isArray(v)) return v;
    try {
      if (responds(v, "allObjects")) { var a = call(v, "allObjects"); if (a && a !== v) return asList(a); }
    } catch (e0) {}
    try {
      if (responds(v, "array")) { var a2 = call(v, "array"); if (a2 && a2 !== v) return asList(a2); }
    } catch (e1) {}
    try {
      if (responds(v, "count") && responds(v, "objectAtIndex:")) {
        var n = Number(call(v, "count")) || 0, out = [];
        for (var i = 0; i < n; i++) out.push(call(v, "objectAtIndex:", i));
        return out;
      }
    } catch (e2) {}
    return [];
  }
  function rgb(r, g, b, a) {
    return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, a === undefined ? 1 : a);
  }
  function clearColor() { return cls("UIColor").clearColor(); }
  function sharedApp() {
    var A = cls("UIApplication");
    return A ? A.sharedApplication() : null;
  }
  function numberValue(v, fallback) {
    if (v === null || v === undefined || v === "") return fallback;
    var n = Number(v);
    return isNaN(n) ? fallback : n;
  }
  function attached(view) {
    try { return !!(view && responds(view, "superview") && view.superview()); } catch (e) { return false; }
  }

  // ---------------- cửa sổ của app ----------------
  // Cửa sổ lớn nhất của app (cửa sổ game), ưu tiên keyWindow.
  function mainWindow() {
    var app = sharedApp();
    if (!app) return null;
    var ws = [];
    try { ws = asList(app.windows()); } catch (e) { ws = []; }
    var key = null;
    try { if (responds(app, "keyWindow")) key = app.keyWindow(); } catch (eK) { key = null; }
    var best = null, bestArea = 0;
    for (var i = 0; i < ws.length; i++) {
      var w = ws[i];
      if (!w) continue;
      var b = null;
      try { b = w.bounds(); } catch (e1) { b = null; }
      if (!b || b[2] <= 0 || b[3] <= 0) continue;
      if (key && responds(w, "isEqual:") && w.isEqual_(key)) return w;
      var area = b[2] * b[3];
      if (area > bestArea) { bestArea = area; best = w; }
    }
    return best;
  }

  function windowBounds() {
    var w = st.win || mainWindow();
    if (w) {
      try { var b = w.bounds(); if (b && b[2] > 0 && b[3] > 0) return [Math.round(b[2]), Math.round(b[3])]; } catch (e) {}
    }
    return [Math.round(numberValue(device.width, 393)), Math.round(numberValue(device.height, 852))];
  }

  // Lề an toàn: né tai thỏ / home indicator. UIEdgeInsets là [top, left, bottom, right].
  function margins() {
    var ins = [0, 0, 0, 0];
    var w = st.win || mainWindow();
    if (w && responds(w, "safeAreaInsets")) {
      try { var i = w.safeAreaInsets(); if (i && i.length >= 4) ins = i; } catch (e) {}
    }
    return {
      l: Number(ins[1] || 0) + 12,
      t: Number(ins[0] || 0) + 12,
      r: Number(ins[3] || 0) + 12,
      b: Number(ins[2] || 0) + 12
    };
  }

  // ---------------- dựng phần nhìn ----------------
  function makeLabel(text, size, color, bold, align) {
    var l = null;
    try { l = cls("UILabel").alloc().initWithFrame_([0, 0, 0, 0]); } catch (e) { return null; }
    if (!l) return null;
    try {
      l.setText_(text);
      l.setTextColor_(color);
      l.setBackgroundColor_(clearColor());
      l.setFont_(bold ? cls("UIFont").boldSystemFontOfSize_(size) : cls("UIFont").systemFontOfSize_(size));
      if (align !== undefined && align !== null) l.setTextAlignment_(align);
    } catch (e2) {}
    return l;
  }

  // ---------------- giao diện menu ----------------
  // Menu kiểu mod menu: thanh trên (logo + tên + đóng), thanh tab, các thẻ (card) chứa hàng
  // công tắc / thanh trượt / dòng chữ, chân menu là dòng trạng thái.
  var ROW = 38, SLIDER_ROW = 50, CARD_TITLE = 22, CARD_GAP = 8, COL_GAP = 10;
  var MENU = { tab: 0, tabs: ["ESP", "Giao diện", "Thông tin"], content: null, tabViews: [], foot: null, w: 0, h: 0 };
  var OPTS = { name: true, hp: true, size: null, opacity: null };

  function optSize() {
    if (OPTS.size === null) OPTS.size = clamp(Math.round(numberValue(pref("size"), 52)), 40, 84);
    return OPTS.size;
  }
  function optOpacity() {
    if (OPTS.opacity === null) OPTS.opacity = clamp(numberValue(pref("opacity"), 92), 40, 100);
    return OPTS.opacity;
  }

  // Sao chép log chẩn đoán: đưa vào bảng nhớ tạm rồi gọi UIPasteboard.
  function copyLog() {
    var text = "DeltaFFVN " + VERSION + "\n" + LOGBUF.join("\n");
    try {
      var pb = cls("UIPasteboard").generalPasteboard();
      if (pb && responds(pb, "setString:")) { pb.setString_(text); setStatus("Đã sao chép log (" + LOGBUF.length + " dòng)"); return; }
    } catch (e) {}
    try {
      var pb2 = cls("UIPasteboard").generalPasteboard();
      if (pb2 && responds(pb2, "setString:") && pb2.setString_(text)) {
        setStatus("Đã sao chép log (" + LOGBUF.length + " dòng)"); return;
      }
    } catch (e2) {}
    setStatus("Không sao chép được log");
  }

  function buildSwitch(on) {
    var track = cls("UIView").alloc().initWithFrame_([0, 0, 44, 26]);
    if (!track) return null;
    track.setBackgroundColor_(rgb(0.22, 0.24, 0.29, 1));
    track.layer().setCornerRadius_(13);
    var knob = cls("UIView").alloc().initWithFrame_([2, 2, 22, 22]);
    if (!knob) return null;
    knob.setBackgroundColor_(rgb(1, 1, 1, 1));
    knob.layer().setCornerRadius_(11);
    track.addSubview_(knob);
    var sw = { track: track, knob: knob };
    sw.paint = function (v) {
      try {
        track.setBackgroundColor_(v ? rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1) : rgb(0.22, 0.24, 0.29, 1));
        knob.setFrame_([v ? 20 : 2, 2, 22, 22]);
      } catch (e) {}
    };
    sw.paint(!!on);
    return sw;
  }

  function drawSwitchRow(parent, y, w, item) {
    var row = cls("UIView").alloc().initWithFrame_([0, y, w, ROW]);
    if (!row) return ROW;
    row.setUserInteractionEnabled_(true);
    var title = makeLabel(item.title, 14, rgb(0.95, 0.96, 0.98, 1), false, 0);
    if (title) { title.setFrame_([12, 3, w - 70, 18]); row.addSubview_(title); }
    var desc = makeLabel(item.desc || "", 11, rgb(0.55, 0.58, 0.65, 1), false, 0);
    if (desc) { desc.setFrame_([12, 21, w - 70, 14]); row.addSubview_(desc); }
    var sw = buildSwitch(!!item.get());
    if (sw) { sw.track.setFrame_([w - 56, 7, 44, 26]); row.addSubview_(sw.track); }
    if (item.key && sw) MENU.switches[item.key] = sw;
    addGesture(row, "tap", tapHandler(function () {
      var v = !item.get();
      item.set(v);
      if (sw) sw.paint(v);
    }));
    parent.addSubview_(row);
    return ROW;
  }

  function drawSliderRow(parent, y, w, item) {
    var row = cls("UIView").alloc().initWithFrame_([0, y, w, SLIDER_ROW]);
    if (!row) return SLIDER_ROW;
    row.setUserInteractionEnabled_(true);
    var title = makeLabel(item.title, 14, rgb(0.95, 0.96, 0.98, 1), false, 0);
    if (title) { title.setFrame_([12, 3, w - 100, 18]); row.addSubview_(title); }
    var val = makeLabel("", 12, rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1), true, 2);
    if (val) { val.setFrame_([w - 100, 3, 88, 18]); row.addSubview_(val); }
    var tw = w - 24;
    var track = cls("UIView").alloc().initWithFrame_([12, 32, tw, 4]);
    if (!track) return SLIDER_ROW;
    track.setBackgroundColor_(rgb(1, 1, 1, 0.14));
    track.setUserInteractionEnabled_(true);
    track.layer().setCornerRadius_(2);
    var fill = cls("UIView").alloc().initWithFrame_([0, 0, 2, 4]);
    if (fill) { fill.setBackgroundColor_(rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1)); fill.layer().setCornerRadius_(2); track.addSubview_(fill); }
    var knob = cls("UIView").alloc().initWithFrame_([0, -5, 14, 14]);
    if (knob) { knob.setBackgroundColor_(rgb(1, 1, 1, 1)); knob.layer().setCornerRadius_(7); track.addSubview_(knob); }
    var paint = function () {
      var v = Number(item.get());
      var f = clamp((v - item.min) / Math.max(1, item.max - item.min), 0, 1);
      if (fill) fill.setFrame_([0, 0, Math.max(2, tw * f), 4]);
      if (knob) knob.setFrame_([clamp(tw * f - 7, -2, tw - 12), -5, 14, 14]);
      if (val) val.setText_(item.text(v));
    };
    paint();
    addGesture(track, "pan", function (win, g) {
      var s = 0;
      try { s = Number(g.state()); } catch (e) {}
      if (s !== 1 && s !== 2) return;
      var pt = null;
      try { pt = g.locationInView_(track); } catch (e2) { pt = null; }
      if (!pt) return;
      var f = clamp(Number(pt[0]) / Math.max(1, tw), 0, 1);
      var step = item.step || 1;
      var v = clamp(Math.round((item.min + (item.max - item.min) * f) / step) * step, item.min, item.max);
      item.set(v);
      paint();
    });
    row.addSubview_(track);
    parent.addSubview_(row);
    return SLIDER_ROW;
  }

  function drawTextRow(parent, y, w, item) {
    var row = cls("UIView").alloc().initWithFrame_([0, y, w, ROW]);
    if (!row) return ROW;
    row.setUserInteractionEnabled_(true);
    var title = makeLabel(item.title, 14, rgb(0.95, 0.96, 0.98, 1), false, 0);
    if (title) { title.setFrame_([12, 3, w - 24, 18]); row.addSubview_(title); }
    var desc = makeLabel(item.desc || "", 11, rgb(0.55, 0.58, 0.65, 1), false, 0);
    if (desc) { desc.setFrame_([12, 21, w - 24, 14]); row.addSubview_(desc); }
    if (item.action) addGesture(row, "tap", tapHandler(function () { item.action(); }));
    parent.addSubview_(row);
    return ROW;
  }

  function drawCard(parent, x, y, cw, title, items) {
    var h = CARD_TITLE + 6;
    for (var i = 0; i < items.length; i++) h += (items[i].kind === "slider" ? SLIDER_ROW : ROW);
    var card = cls("UIView").alloc().initWithFrame_([x, y, cw, h]);
    if (!card) return y + h + CARD_GAP;
    card.setBackgroundColor_(rgb(1, 1, 1, 0.045));
    card.setUserInteractionEnabled_(true);
    card.layer().setCornerRadius_(12);
    var t = makeLabel(title, 11, rgb(0.55, 0.58, 0.65, 1), true, 0);
    if (t) { t.setFrame_([12, 7, cw - 24, 14]); card.addSubview_(t); }
    var ry = CARD_TITLE;
    for (var j = 0; j < items.length; j++) {
      var it = items[j];
      if (it.kind === "slider") ry += drawSliderRow(card, ry, cw, it);
      else if (it.kind === "info") ry += drawTextRow(card, ry, cw, it);
      else ry += drawSwitchRow(card, ry, cw, it);
    }
    parent.addSubview_(card);
    return y + h + CARD_GAP;
  }

  // Nội dung từng tab: mảng cột, mỗi cột là mảng thẻ (card). Bố cục 2 cột như mod menu.
  function menuItems(tab) {
    if (tab === 0) {
      return [
        [ { title: "ESP", items: [
            { kind: "switch", title: "ESP người chơi", key: "esp", desc: "Khung + tên + HP",
              get: function () { return featureOn("esp"); }, set: function (v) { setFeature("esp", v); } },
            { kind: "switch", title: "Hiện tên", desc: "Tên trên khung",
              get: function () { return !!OPTS.name; }, set: function (v) { OPTS.name = v; } },
            { kind: "switch", title: "Hiện HP", desc: "HP cạnh tên",
              get: function () { return !!OPTS.hp; }, set: function (v) { OPTS.hp = v; } }
          ] } ],
        [ { title: "Chẩn đoán", items: [
            { kind: "switch", title: "Chẩn đoán il2cpp", key: "probe", desc: "Ghi log API + player",
              get: function () { return featureOn("probe"); }, set: function (v) { setFeature("probe", v); } }
          ] } ]
      ];
    }
    if (tab === 1) {
      return [
        [ { title: "Nút Δ", items: [
            { kind: "switch", title: "Bám mép khi thả", key: "snap", desc: "Bám mép trái/phải",
              get: function () { return featureOn("snap"); }, set: function (v) { setFeature("snap", v); } },
            { kind: "switch", title: "Rung khi chạm", key: "haptic", desc: "Rung nhẹ khi bấm",
              get: function () { return featureOn("haptic"); }, set: function (v) { setFeature("haptic", v); } },
            { kind: "switch", title: "Khóa nút Δ", key: "lock", desc: "Không kéo được nút",
              get: function () { return featureOn("lock"); }, set: function (v) { setFeature("lock", v); } }
          ] } ],
        [ { title: "Kích thước", items: [
            { kind: "slider", title: "Kích thước nút", min: 40, max: 84, step: 4,
              text: function (v) { return v + " pt"; },
              get: function () { return optSize(); }, set: function (v) { OPTS.size = v; refreshButton(); } },
            { kind: "slider", title: "Độ đậm nút", min: 40, max: 100, step: 5,
              text: function (v) { return v + "%"; },
              get: function () { return optOpacity(); }, set: function (v) { OPTS.opacity = v; refreshButton(); } }
          ] } ]
      ];
    }
    return [
      [ { title: "Delta FFVN", items: [
          { kind: "info", title: "Phiên bản " + VERSION, desc: "Menu nổi cho Free Fire VN" },
          { kind: "info", title: "jinsb tools: " + (toolsOf() ? "có" : "không"), desc: "__jinsb.tools / __memory" },
          { kind: "info", title: "Thiết bị " + (device.model || "?"), desc: "iOS " + (device.system || "?") + " · " + st.sw + "x" + st.sh },
          { kind: "info", title: ESP.status || "ESP: tắt", desc: "Trạng thái ESP" }
        ] } ]
    ];
  }

  function updateTabPaint() {
    for (var i = 0; i < MENU.tabViews.length; i++) {
      var t = MENU.tabViews[i];
      var on = i === MENU.tab;
      try {
        t.bg.setBackgroundColor_(on ? rgb(1, 1, 1, 0.10) : rgb(1, 1, 1, 0));
        t.label.setTextColor_(on ? rgb(1, 1, 1, 1) : rgb(0.55, 0.58, 0.65, 1));
      } catch (e) {}
    }
  }

  function cardHeight(items) {
    var h = CARD_TITLE + 6;
    for (var i = 0; i < items.length; i++) h += (items[i].kind === "slider" ? SLIDER_ROW : ROW);
    return h;
  }

  function buildContent() {
    var p = st.panel;
    if (!p) return;
    var cw = p.w - 20;
    var ch = p.h - 86 - 34;
    var c = cls("UIView").alloc().initWithFrame_([10, 86, cw, ch]);
    if (!c) return;
    c.setBackgroundColor_(clearColor());
    c.setUserInteractionEnabled_(true);
    MENU.switches = {};
    var cols = menuItems(MENU.tab);
    var wide = cols.length > 1 && cw >= 420;
    if (!wide) {                                  // một cột: gom hết thẻ lại
      var all = [];
      for (var i = 0; i < cols.length; i++) for (var j = 0; j < cols[i].length; j++) all.push(cols[i][j]);
      cols = [all];
    }
    var colW = wide ? Math.floor((cw - COL_GAP * (cols.length - 1)) / cols.length) : cw;
    for (var ci = 0; ci < cols.length; ci++) {
      var x = ci * (colW + COL_GAP);
      var y = 0;
      for (var k = 0; k < cols[ci].length; k++) {
        var card = cols[ci][k];
        y = drawCard(c, x, y, colW, card.title, card.items) - CARD_GAP;
      }
    }
    p.view.addSubview_(c);
    MENU.content = c;
    updateTabPaint();
  }

  function refreshContent() {
    if (!st.panel) return;
    if (MENU.content) { try { MENU.content.removeFromSuperview(); } catch (e) {} MENU.content = null; }
    buildContent();
  }

  function buildPanel() {
    var w = clamp(Math.round(st.sw * 0.62), 480, 640);
    w = Math.min(w, st.sw - 24);
    var h = clamp(Math.round(st.sh * 0.78), 240, 380);
    h = Math.min(h, st.sh - 24);
    MENU.w = w; MENU.h = h;
    MENU.content = null;
    var v = cls("UIView").alloc().initWithFrame_([0, 0, w, h]);
    if (!v) return null;
    v.setTag_(TAG + 2);
    v.setBackgroundColor_(rgb(0.045, 0.05, 0.065, 0.94));
    v.setUserInteractionEnabled_(true);
    var lay = v.layer();
    lay.setCornerRadius_(16);
    lay.setBorderWidth_(1);
    lay.setBorderColor_(rgb(1, 1, 1, 0.08).CGColor());
    lay.setShadowColor_(rgb(0, 0, 0, 1).CGColor());
    lay.setShadowOpacity_(0.55);
    lay.setShadowRadius_(20);
    lay.setShadowOffset_([0, 8]);
    lay.setMasksToBounds_(false);

    // Thanh trên: logo, tên, nút đóng. Kéo thanh này để dời menu.
    var header = cls("UIView").alloc().initWithFrame_([0, 0, w, 46]);
    if (!header) return null;
    header.setBackgroundColor_(clearColor());
    header.setUserInteractionEnabled_(true);
    v.addSubview_(header);

    var logo = cls("UIView").alloc().initWithFrame_([14, 10, 26, 26]);
    if (logo) {
      logo.setBackgroundColor_(rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1));
      logo.layer().setCornerRadius_(8);
      var dl = makeLabel("Δ", 16, rgb(1, 1, 1, 1), true, 1);
      if (dl) { dl.setFrame_([0, 0, 26, 26]); logo.addSubview_(dl); }
      header.addSubview_(logo);
    }
    var title = makeLabel("DELTA FFVN", 15, rgb(1, 1, 1, 1), true, 0);
    if (title) { title.setFrame_([48, 8, 200, 18]); header.addSubview_(title); }
    var ver = makeLabel("v" + VERSION, 10, rgb(0.55, 0.58, 0.65, 1), false, 0);
    if (ver) { ver.setFrame_([48, 26, 140, 12]); header.addSubview_(ver); }

    var copy = cls("UIView").alloc().initWithFrame_([w - 78, 8, 30, 30]);
    if (copy) {
      copy.setBackgroundColor_(rgb(1, 1, 1, 0.08));
      copy.setUserInteractionEnabled_(true);
      copy.layer().setCornerRadius_(15);
      var cl = makeLabel("⧉", 14, rgb(0.9, 0.9, 0.95, 1), true, 1);
      if (cl) { cl.setFrame_([0, 0, 30, 30]); copy.addSubview_(cl); }
      header.addSubview_(copy);
      addGesture(copy, "tap", tapHandler(function () { copyLog(); }));
    }

    var close = cls("UIView").alloc().initWithFrame_([w - 42, 8, 30, 30]);
    if (close) {
      close.setBackgroundColor_(rgb(1, 1, 1, 0.08));
      close.setUserInteractionEnabled_(true);
      close.layer().setCornerRadius_(15);
      var xl = makeLabel("✕", 14, rgb(0.9, 0.9, 0.95, 1), true, 1);
      if (xl) { xl.setFrame_([0, 0, 30, 30]); close.addSubview_(xl); }
      header.addSubview_(close);
      addGesture(close, "tap", tapHandler(function () { closePanel(); }));
    }
    addGesture(header, "pan", panHandler("panel"));

    // Thanh tab
    var tabBar = cls("UIView").alloc().initWithFrame_([0, 46, w, 34]);
    if (tabBar) {
      tabBar.setBackgroundColor_(clearColor());
      tabBar.setUserInteractionEnabled_(true);
      v.addSubview_(tabBar);
      MENU.tabViews = [];
      var tw = 92;
      for (var i = 0; i < MENU.tabs.length; i++) {
        (function (idx) {
          var pill = cls("UIView").alloc().initWithFrame_([12 + idx * (tw + 6), 4, tw, 26]);
          if (!pill) return;
          pill.setBackgroundColor_(rgb(1, 1, 1, 0));
          pill.setUserInteractionEnabled_(true);
          pill.layer().setCornerRadius_(9);
          var lab = makeLabel(MENU.tabs[idx], 13, rgb(0.55, 0.58, 0.65, 1), false, 1);
          if (lab) { lab.setFrame_([0, 0, tw, 26]); pill.addSubview_(lab); }
          tabBar.addSubview_(pill);
          MENU.tabViews.push({ bg: pill, label: lab });
          addGesture(pill, "tap", tapHandler(function () {
            if (MENU.tab === idx) return;
            MENU.tab = idx;
            refreshContent();
          }));
        })(i);
      }
    }

    // Chân menu: trạng thái
    var foot = makeLabel("", 11, rgb(0.55, 0.58, 0.65, 1), false, 0);
    if (foot) { foot.setFrame_([14, h - 26, w - 28, 16]); v.addSubview_(foot); }

    MENU.foot = foot;
    return { view: v, w: w, h: h, x: 0, y: 0, foot: foot };
  }


  // Nút Δ nổi trên game.
  function buildButton() {
    var size = optSize();
    var alpha = optOpacity() / 100;
    var v = cls("UIView").alloc().initWithFrame_([0, 0, size, size]);
    if (!v) return null;
    v.setTag_(TAG + 1);
    v.setBackgroundColor_(rgb(0.06, 0.07, 0.10, alpha));
    v.setUserInteractionEnabled_(true);
    var lay = v.layer();
    lay.setCornerRadius_(size / 2);
    lay.setBorderWidth_(2);
    lay.setBorderColor_(rgb(ACCENT[0], ACCENT[1], ACCENT[2], 0.95).CGColor());
    lay.setShadowColor_(rgb(0, 0, 0, 1).CGColor());
    lay.setShadowOpacity_(0.45);
    lay.setShadowRadius_(10);
    lay.setShadowOffset_([0, 3]);
    lay.setMasksToBounds_(false);

    var d = makeLabel("Δ", Math.round(size * 0.52), rgb(1, 1, 1, 1), true, 1);
    if (d) { d.setFrame_([0, Math.round(size * 0.05), size, Math.round(size * 0.56)]); v.addSubview_(d); }
    var sub = makeLabel("FFVN", Math.max(8, Math.round(size * 0.19)), rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1), true, 1);
    if (sub) { sub.setFrame_([0, Math.round(size * 0.60), size, Math.round(size * 0.24)]); v.addSubview_(sub); }

    var b = { view: v, w: size, h: size, x: 0, y: 0, placed: false };
    addGesture(v, "pan", panHandler("btn"));
    addGesture(v, "tap", tapHandler(function () { togglePanel(); }));
    return b;
  }

  function refreshButton() {
    if (!st.on) return;
    var old = st.btn;
    var ox = old ? old.x : 0, oy = old ? old.y : 0, wasPlaced = !!(old && old.placed);
    if (old && old.view) { try { old.view.removeFromSuperview(); } catch (e) {} }
    st.btn = null;
    st.btn = buildButton();
    if (!st.btn) return;
    st.btn.x = ox; st.btn.y = oy; st.btn.placed = wasPlaced;
    placeButton();
    if (st.win && !attached(st.btn.view)) st.win.addSubview_(st.btn.view);
  }

  // ---------------- tính năng ----------------
  function featureDef(key) {
    for (var i = 0; i < FEATURES.length; i++) if (FEATURES[i].key === key) return FEATURES[i];
    return null;
  }
  function featureOn(key) {
    if (st.feat[key] === undefined) {
      var d = featureDef(key);
      st.feat[key] = d ? !!d.def : false;
    }
    return !!st.feat[key];
  }
  function updateSwitches() {
    if (!MENU.switches) return;
    for (var k in MENU.switches) {
      var sw = MENU.switches[k];
      if (sw && sw.paint) sw.paint(featureOn(k));
    }
  }
  // Đặt một tính năng (dùng cho các hàng switch trong menu).
  function setFeature(key, on) {
    var d = featureDef(key);
    if (!d) return;
    on = !!on;
    if (featureOn(key) === on) return;
    st.feat[key] = on;
    logd("DeltaFFVN: toggle " + key + "=" + on);
    try { if (typeof d.apply === "function") d.apply(on); } catch (e) { logd("DeltaFFVN: " + key + ": " + errText(e)); }
    if (on) haptic();
    updateSwitches();
  }
  // Dòng trạng thái ở chân bảng menu: thấy ngay ESP đang dừng ở đâu, không cần xem log.
  function setStatus(text) {
    ESP.status = text;
    if (MENU.foot) { try { MENU.foot.setText_(text); } catch (e) {} }
  }

  function toggleFeature(key) {
    var d = featureDef(key);
    if (!d) return;
    var on = !featureOn(key);
    st.feat[key] = on;
    logd("DeltaFFVN: toggle " + key + "=" + on);
    try { if (typeof d.apply === "function") d.apply(on); } catch (e) { logd("DeltaFFVN: " + key + ": " + errText(e)); }
    updateSwitches();
    haptic();
  }
  function haptic() {
    if (!featureOn("haptic")) return;
    try {
      var G = cls("UIImpactFeedbackGenerator");
      if (!G) return;
      if (!st.hapticGen) st.hapticGen = G.alloc().initWithStyle_(1);   // Medium
      if (st.hapticGen) st.hapticGen.impactOccurred();
    } catch (e) {}
  }

  // ---------------- il2cpp (nền cho ESP) ----------------
  // Free Fire VN là Unity IL2CPP: logic game nằm trong C#, không có selector Objective-C để hook.
  // jinsb 2.4+ ("resident") cho script gọi C qua __jinsb.tools (C/F/mem) và có vùng nhớ chung
  // __memory + địa chỉ của nó __address. Nhờ vậy đọc/ghi bộ nhớ game bằng memcpy vào một ô nháp
  // ở cuối __memory, rồi gọi API il2cpp (dlsym các hàm il2cpp_* mà UnityFramework xuất ra).
  var IL = null;

  function toolsOf() {
    try { if (typeof __jinsb !== "undefined" && __jinsb && __jinsb.tools) return __jinsb.tools; } catch (e) {}
    return null;
  }

  function initIl() {
    if (IL) return IL;
    var t = toolsOf();
    if (!t || typeof t.C !== "function") return null;
    var mem = null, base = null;
    try { mem = __memory; base = __address; } catch (e) {}
    if (!mem || base === undefined) return null;
    var size = mem.byteLength - 0x4000;            // trang cuối là sổ ghi lời gọi của jinsb
    // __address của jinsb là một số (double), không phải BigInt: đổi một lần rồi cộng bằng BigInt.
    var B = (typeof base === "bigint") ? base : BigInt(Math.round(Number(base)));
    IL = {
      t: t, C: t.C, dv: new DataView(mem), u8: new Uint8Array(mem),
      base: B, scr: size - 0x8000,                 // 32 KB nháp ở cuối vùng nhớ
      A: function (off) { return B + BigInt(off); }
    };
    return IL;
  }

  // Đọc bộ nhớ game: memcpy vào ô nháp rồi đọc bằng DataView (mọi số là BigInt).
  function rd64(p) { IL.C("memcpy", IL.A(IL.scr), p, 8n); return IL.dv.getBigUint64(IL.scr, true); }
  function rd32(p) { IL.C("memcpy", IL.A(IL.scr), p, 4n); return IL.dv.getUint32(IL.scr, true); }
  function rdF32(p) { IL.C("memcpy", IL.A(IL.scr), p, 4n); return IL.dv.getFloat32(IL.scr, true); }
  function rdCStr(p, max) {
    if (!p) return "";
    var n = max || 64;
    IL.C("memcpy", IL.A(IL.scr), p, BigInt(n));
    var s = "", u = IL.u8;
    for (var i = 0; i < n; i++) { var b = u[IL.scr + i]; if (!b) break; s += String.fromCharCode(b); }
    return s;
  }


  // Giá trị trả về của il2cpp_runtime_invoke là một object đã đóng hộp: dữ liệu nằm ở +0x10.
  function boxF32(p, o) {
    if (!p) return 0;
    IL.C("memcpy", IL.A(IL.scr), p + 0x10n + BigInt(o || 0), 4n);
    return IL.dv.getFloat32(IL.scr, true);
  }
  function boxI32(p) {
    if (!p) return 0;
    IL.C("memcpy", IL.A(IL.scr), p + 0x10n, 4n);
    return IL.dv.getInt32(IL.scr, true);
  }
  // Chuỗi C# (System.String): [klass][monitor][length int32][UTF-16]
  function rdIlStr(p) {
    if (!p) return "";
    var n = rd32(p + 0x10n);
    if (!(n > 0) || n > 80) return "";
    IL.C("memcpy", IL.A(IL.scr), p + 0x14n, BigInt(n * 2));
    var s = "";
    for (var i = 0; i < n; i++) s += String.fromCharCode(IL.dv.getUint16(IL.scr + i * 2, true));
    return s;
  }

  // Thăm dò: in ra log những gì cần cho ESP (có API il2cpp không, GameFacade, danh sách player).
  function probe() {
    try {
      var il = initIl();
      if (!il) { logd("DeltaFFVN: probe — không có __jinsb.tools/__memory (cần jinsb 2.4+ resident engine)"); return; }
      var C = il.C, mem = il.t.mem;
      var dom = C("il2cpp_domain_get");
      C("il2cpp_thread_attach", dom);
      logd("DeltaFFVN: probe domain=" + dom);
      var arr = C("il2cpp_domain_get_assemblies", dom, il.A(il.scr));
      var count = Number(il.dv.getBigUint64(il.scr, true));
      logd("DeltaFFVN: probe assemblies=" + count);
      var image = 0n;
      for (var i = 0; i < count; i++) {
        var asm = rd64(arr + BigInt(i) * 8n);
        var img = C("il2cpp_assembly_get_image", asm);
        var nm = rdCStr(C("il2cpp_image_get_name", img), 80);
        if (i < 4) logd("  img " + i + " " + nm);
        if (nm === "Assembly-CSharp.dll") image = img;
      }
      logd("DeltaFFVN: probe image=" + image);
      if (!image) return;
      var gf = C("il2cpp_class_from_name", image, mem("COW"), mem("GameFacade"));
      logd("DeltaFFVN: probe GameFacade=" + gf);
      if (!gf) return;
      var f = C("il2cpp_class_get_field_from_name", gf, mem("CurrentGame"));
      logd("DeltaFFVN: probe field=" + f + " off=" + (f ? C("il2cpp_field_get_offset", f) : "-"));
      if (!f) return;
      C("il2cpp_field_static_get_value", f, il.A(il.scr));
      var game = il.dv.getBigUint64(il.scr, true);
      logd("DeltaFFVN: probe CurrentGame=" + game);
      if (!game) return;
      var match = rd64(game + 0x90n);
      logd("DeltaFFVN: probe m_Match=" + match);
      if (!match) return;
      var mc = C("il2cpp_class_from_name", image, mem("COW.GamePlay"), mem("HGLGCJPLLHH"));
      logd("DeltaFFVN: probe HGLGCJPLLHH=" + mc);
      if (!mc) return;
      var m = C("il2cpp_class_get_method_from_name", mc, mem("ICECFHAFBJC"), 0n);
      logd("DeltaFFVN: probe method=" + m);
      if (!m) return;
      var list = C("il2cpp_runtime_invoke", m, match, 0n, 0n);
      logd("DeltaFFVN: probe list=" + list);
      if (!list) return;
      var items = rd64(list + 0x10n);
      var size = rd32(list + 0x18n);
      logd("DeltaFFVN: probe players=" + size + " items=" + items);
      for (var j = 0; j < Math.min(size, 8); j++) {
        logd("  player " + j + " = " + rd64(items + 0x20n + BigInt(j) * 8n));
      }
      if (size > 0) {
        var p0 = rd64(items + 0x20n);
        logd("  player0 name=" + rdIlStr(rd64(p0 + 0x510n)));
        var pc = C("il2cpp_class_from_name", image, mem("COW.GamePlay"), mem("Player"));
        var mhp = pc ? C("il2cpp_class_get_method_from_name", pc, mem("get_CurHP"), 0n) : 0n;
        var hb = mhp ? C("il2cpp_runtime_invoke", mhp, p0, 0n, 0n) : 0n;
        logd("  player0 hp=" + (hb ? boxI32(hb) : "-"));
        var lp = C("il2cpp_class_get_method_from_name", mc, mem("GMHLCAIBAPK"), 0n);
        var lpb = lp ? C("il2cpp_runtime_invoke", lp, match, 0n, 0n) : 0n;
        logd("  local=" + (lpb || 0n));
      }
    } catch (e) { logd("DeltaFFVN: probe error " + errText(e)); }
  }


  // ---------------- ESP ----------------
  // Mỗi vòng: GameFacade.CurrentGame (static 0x0) -> MatchGame.m_Match (0x90) -> HGLGCJPLLHH
  // -> ICECFHAFBJC() ra List<Player>; mỗi Player: transform ở 0x58 (Entity.m_CachedTransform),
  // tên ở 0x510 (OriginalNickName), HP qua get_CurHP(). Toạ độ màn hình lấy từ
  // Camera.main.WorldToScreenPoint (gọi bằng il2cpp_runtime_invoke), rồi vẽ khung bằng UIView.
  var ESP = {
    on: false, timer: null, root: null, boxes: [],
    fGame: 0n, mList: 0n, mPos: 0n, mPosE: 0n, mCamMain: 0n, mFov: 0n, mW2S: 0n, mHP: 0n, mMaxHP: 0n, mLocal: 0n,
    mGameCam: 0n, mPixW: 0n, mPixH: 0n,
    mAllCams: 0n, mEnabled: 0n, mDepth: 0n, mTr: 0n, mFwd: 0n, mW2CM: 0n, mProj: 0n, camInfo: ""
  };

  // Tìm class theo tên, thử lần lượt các namespace (tên trong dump có thể lệch).
  function findClass(img, namespaces, name) {
    for (var i = 0; i < namespaces.length; i++) {
      var c = IL.C("il2cpp_class_from_name", img, IL.t.mem(namespaces[i]), IL.t.mem(name));
      if (c) return c;
    }
    return 0n;
  }

  // Ma trận 4x4 (Unity, cột-trước): 16 float liên tiếp.
  function matOf(p) {
    var m = [];
    if (!p) return m;
    IL.C("memcpy", IL.A(IL.scr), p + 0x10n, 64n);
    for (var i = 0; i < 16; i++) m.push(IL.dv.getFloat32(IL.scr + i * 4, true));
    return m;
  }
  // [x', y', z', w'] = m * [x, y, z, w]  (m: 16 float theo bộ nhớ, hàng/cột như Unity).
  function mv4(m, x, y, z, w) {
    return [
      m[0] * x + m[4] * y + m[8] * z + m[12] * w,
      m[1] * x + m[5] * y + m[9] * z + m[13] * w,
      m[2] * x + m[6] * y + m[10] * z + m[14] * w,
      m[3] * x + m[7] * y + m[11] * z + m[15] * w
    ];
  }
  function boxF32At(p, o) {
    if (!p) return 0;
    IL.C("memcpy", IL.A(IL.scr), p + 0x10n + BigInt(o || 0), 4n);
    return IL.dv.getFloat32(IL.scr, true);
  }
  // Tất cả camera đang có (Camera.allCameras), tối đa 16.
  function allCameras() {
    if (!ESP.mAllCams) return [];
    var arr = IL.C("il2cpp_runtime_invoke", ESP.mAllCams, 0n, 0n, 0n);
    if (!arr) return [];
    var n = rd32(arr + 0x18n);
    if (!(n > 0)) return [];
    if (n > 16) n = 16;
    var out = [];
    for (var i = 0; i < n; i++) {
      var c = rd64(arr + 0x20n + BigInt(i) * 8n);
      if (c) out.push(c);
    }
    return out;
  }
  function camArea(c) {
    var w = 0, h = 0;
    if (ESP.mPixW) { var pw = IL.C("il2cpp_runtime_invoke", ESP.mPixW, c, 0n, 0n); if (pw) w = boxI32(pw); }
    if (ESP.mPixH) { var ph = IL.C("il2cpp_runtime_invoke", ESP.mPixH, c, 0n, 0n); if (ph) h = boxI32(ph); }
    return [w, h];
  }
  // Chọn camera đang bật có diện tích pixel lớn nhất (camera chính của trận).
  function pickCamera() {
    var list = allCameras();
    var best = 0n, bestA = -1, info = [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var en = 1;
      if (ESP.mEnabled) { var eb = IL.C("il2cpp_runtime_invoke", ESP.mEnabled, c, 0n, 0n); if (eb) en = boxI32(eb) ? 1 : 0; }
      var wh = camArea(c);
      var a = wh[0] * wh[1];
      info.push("c" + i + ":" + wh[0] + "x" + wh[1] + (en ? "" : "(off)"));
      if (en && a > bestA) { bestA = a; best = c; }
    }
    ESP.camInfo = info.join(" ");
    if (!best && list.length) best = list[0];
    return best;
  }

  function espStart() {
    try {
      var il = initIl();
      if (!il) { setStatus("ESP: không có __jinsb.tools (cần jinsb 2.4+)"); logd("DeltaFFVN: ESP — không có __jinsb.tools/__memory (cần jinsb 2.4+)"); return false; }
      var C = il.C, mem = il.t.mem;
      var dom = C("il2cpp_domain_get");
      C("il2cpp_thread_attach", dom);
      var arr = C("il2cpp_domain_get_assemblies", dom, il.A(il.scr));
      var count = Number(il.dv.getBigUint64(il.scr, true));
      var cs = 0n, core = 0n;
      for (var i = 0; i < count; i++) {
        var asm = rd64(arr + BigInt(i) * 8n);
        var img = C("il2cpp_assembly_get_image", asm);
        var nm = rdCStr(C("il2cpp_image_get_name", img), 80);
        if (nm === "Assembly-CSharp.dll") cs = img;
        else if (nm === "UnityEngine.CoreModule.dll") core = img;
      }
      if (!cs || !core) { setStatus("ESP: thiếu image " + (cs ? "core" : "cs")); logd("DeltaFFVN: ESP — thiếu image cs=" + cs + " core=" + core); return false; }
      var gf = findClass(cs, ["COW", ""], "GameFacade");
      var mc = findClass(cs, ["COW.GamePlay", "COW", ""], "HGLGCJPLLHH");
      var pc = findClass(cs, ["COW.GamePlay", "COW", ""], "Player");
      var camc = findClass(core, ["", "UnityEngine"], "Camera");
      var trc = findClass(core, ["", "UnityEngine"], "Transform");
      var ccmc = findClass(cs, ["COW.GamePlay", "COW", ""], "CameraControllerManager");
      if (!gf || !mc || !pc || !camc || !trc) {
        var miss = (!gf ? "GameFacade " : "") + (!mc ? "HGLGCJPLLHH " : "") + (!pc ? "Player " : "") +
                   (!camc ? "Camera " : "") + (!trc ? "Transform " : "");
        setStatus("ESP: thiếu class " + miss);
        logd("DeltaFFVN: ESP — thiếu class: " + miss + "| gf=" + gf + " mc=" + mc + " pc=" + pc +
            " cam=" + camc + " tr=" + trc + " cs=" + cs + " core=" + core);
        return false;
      }
      ESP.fGame = C("il2cpp_class_get_field_from_name", gf, mem("CurrentGame"));
      ESP.mList = C("il2cpp_class_get_method_from_name", mc, mem("ICECFHAFBJC"), 0n);
      ESP.mLocal = C("il2cpp_class_get_method_from_name", mc, mem("GMHLCAIBAPK"), 0n);
      ESP.mPos = C("il2cpp_class_get_method_from_name", trc, mem("get_position"), 0n);
      ESP.mCamMain = C("il2cpp_class_get_method_from_name", camc, mem("get_main"), 0n);
      ESP.mFov = C("il2cpp_class_get_method_from_name", camc, mem("get_fieldOfView"), 0n);
      ESP.mW2S = C("il2cpp_class_get_method_from_name", camc, mem("WorldToScreenPoint"), 2n);
      ESP.mHP = C("il2cpp_class_get_method_from_name", pc, mem("get_CurHP"), 0n);
      ESP.mPosE = C("il2cpp_class_get_method_from_name", pc, mem("get_Position"), 0n);
      ESP.mMaxHP = C("il2cpp_class_get_method_from_name", pc, mem("get_MaxHP"), 0n);
      if (ccmc) ESP.mGameCam = C("il2cpp_class_get_method_from_name", ccmc, mem("get_GameCamera"), 0n);
      ESP.mPixW = C("il2cpp_class_get_method_from_name", camc, mem("get_pixelWidth"), 0n);
      ESP.mPixH = C("il2cpp_class_get_method_from_name", camc, mem("get_pixelHeight"), 0n);
      ESP.mAllCams = C("il2cpp_class_get_method_from_name", camc, mem("get_allCameras"), 0n);
      ESP.mEnabled = C("il2cpp_class_get_method_from_name", camc, mem("get_enabled"), 0n);
      ESP.mDepth = C("il2cpp_class_get_method_from_name", camc, mem("get_depth"), 0n);
      ESP.mTr = C("il2cpp_class_get_method_from_name", camc, mem("get_transform"), 0n);
      ESP.mFwd = C("il2cpp_class_get_method_from_name", trc, mem("get_forward"), 0n);
      ESP.mW2CM = C("il2cpp_class_get_method_from_name", camc, mem("get_worldToCameraMatrix"), 0n);
      ESP.mProj = C("il2cpp_class_get_method_from_name", camc, mem("get_projectionMatrix"), 0n);
      if (!ESP.fGame || !ESP.mList || !ESP.mPos || !ESP.mCamMain || !ESP.mW2S) {
        setStatus("ESP: thiếu hàm");
        logd("DeltaFFVN: ESP — thiếu hàm game=" + ESP.fGame + " list=" + ESP.mList + " pos=" + ESP.mPos +
            " cam=" + ESP.mCamMain + " w2s=" + ESP.mW2S);
        return false;
      }
      ESP.root = cls("UIView").alloc().initWithFrame_([0, 0, st.sw, st.sh]);
      if (!ESP.root) return false;
      ESP.root.setBackgroundColor_(clearColor());
      ESP.root.setUserInteractionEnabled_(false);
      ESP.root.setTag_(TAG + 3);
      ESP.boxes = [];
      ESP.lastLog = 0;
      ESP.targets = [];
      ESP.tickN = 0;
      ESP.names = {};
      ESP.maxhps = {};
      ESP.camPick = 0n;
      ESP.camAt = 0;
      ESP.on = true;
      ESP.timer = startFrameLoop();
      setStatus("ESP: đang chạy");
      logd("DeltaFFVN: ESP on fGame=" + ESP.fGame + " mList=" + ESP.mList + " mLocal=" + ESP.mLocal +
          " mPos=" + ESP.mPos + " mPosE=" + ESP.mPosE + " mCam=" + ESP.mCamMain + " mFov=" + ESP.mFov +
          " mW2S=" + ESP.mW2S + " mHP=" + ESP.mHP);
      return true;
    } catch (e) { setStatus("ESP: lỗi " + errText(e)); logd("DeltaFFVN: ESP start: " + errText(e)); return false; }
  }

  function espStop() {
    ESP.on = false;
    setStatus("ESP: tắt");
    try { if (ESP.link) ESP.link.invalidate(); } catch (eL) {}
    ESP.link = null;
    if (ESP.timer) { try { ESP.timer(); } catch (e) {} ESP.timer = null; }
    if (ESP.root) { try { ESP.root.removeFromSuperview(); } catch (e2) {} }
    ESP.root = null;
    ESP.boxes = [];
    ESP.targets = [];
  }

  // Một khung ESP: viền đỏ, thanh máu bên trái, tên + khoảng cách phía trên.
  // Mỗi phần tử là một UIView con của khung; khung đặt tại [x, y, w, h] (gốc trên-trái).
  function buildBox() {
    var box = cls("UIView").alloc().initWithFrame_([0, 0, 0, 0]);
    if (!box) return null;
    box.setBackgroundColor_(clearColor());
    box.setUserInteractionEnabled_(false);
    box.setHidden_(true);
    var lay = box.layer();
    lay.setBorderWidth_(1.2);
    lay.setBorderColor_(rgb(1, 0.24, 0.22, 0.95).CGColor());
    lay.setMasksToBounds_(false);
    try {
      lay.setShadowColor_(rgb(0, 0, 0, 1).CGColor());
      lay.setShadowOpacity_(0.55);
      lay.setShadowRadius_(2);
      lay.setShadowOffset_([0, 0]);
    } catch (eS) {}

    // Thanh máu bên trái: nền tối, phần máu màu xanh lá -> đỏ khi thấp.
    var hbg = cls("UIView").alloc().initWithFrame_([-7, 0, 3, 0]);
    if (hbg) {
      hbg.setBackgroundColor_(rgb(0, 0, 0, 0.65));
      hbg.setUserInteractionEnabled_(false);
      hbg.layer().setCornerRadius_(1.5);
      box.addSubview_(hbg);
    }
    var hfill = cls("UIView").alloc().initWithFrame_([-7, 0, 3, 0]);
    if (hfill) {
      hfill.setBackgroundColor_(rgb(0.35, 1.0, 0.45, 0.95));
      hfill.setUserInteractionEnabled_(false);
      hfill.layer().setCornerRadius_(1.5);
      box.addSubview_(hfill);
    }

    // Tên phía trên, căn giữa, có bóng đổ cho dễ đọc trên nền sáng.
    var name = makeLabel("", 11, rgb(1, 1, 1, 1), true, 1);
    if (name) {
      name.setFrame_([0, -16, 0, 14]);
      try {
        name.setShadowColor_(rgb(0, 0, 0, 1));
        name.setShadowOffset_([0, 1]);
      } catch (eL) {}
      box.addSubview_(name);
    }
    // Khoảng cách, góc trên-phải, nhỏ và xám.
    var dist = makeLabel("", 10, rgb(1, 1, 1, 0.85), false, 2);
    if (dist) {
      dist.setFrame_([0, -16, 0, 13]);
      try {
        dist.setShadowColor_(rgb(0, 0, 0, 1));
        dist.setShadowOffset_([0, 1]);
      } catch (eD) {}
      box.addSubview_(dist);
    }
    if (ESP.root) ESP.root.addSubview_(box);
    return { view: box, name: name, dist: dist, hbg: hbg, hfill: hfill };
  }

  function espBox(i) {
    while (ESP.boxes.length <= i) {
      var b = buildBox();
      if (!b) return null;
      ESP.boxes.push(b);
    }
    return ESP.boxes[i];
  }

  // In tóm tắt 1,5 giây/lần để biết ESP dừng ở đâu (game, match, danh sách, camera, số khung vẽ).
  function espSay(what) {
    var now = Date.now();
    if (now - (ESP.lastLog || 0) < 1500) return;
    ESP.lastLog = now;
    logd("DeltaFFVN: ESP " + what);
    setStatus("ESP " + what);
  }

  function espHide(from) {
    for (var i = from; i < ESP.boxes.length; i++) {
      try { ESP.boxes[i].view.setHidden_(true); } catch (e) {}
    }
  }

  // Vòng vẽ theo nhịp màn hình: dùng CADisplayLink (chạy đúng tần số quét của máy) nếu gọi
  // được; không thì every(0.008). Mỗi khung: đọc ma trận camera mới rồi chiếu lại điểm thế giới.
  var FRAME_ACTION = "setNeedsDisplay";
  function displayLinkTarget() {
    // Target của CADisplayLink phải là một object; mượn cửa sổ app (nó có setNeedsDisplay).
    var win = st.win || mainWindow();
    return win;
  }
  function startFrameLoop() {
    try {
      var DL = cls("CADisplayLink");
      var win = displayLinkTarget();
      if (DL && win && responds(DL, "displayLinkWithTarget:selector:")) {
        var link = DL.displayLinkWithTarget_selector_(win, FRAME_ACTION);
        if (link && responds(link, "addToRunLoop:forMode:")) {
          link.addToRunLoop_forMode_(cls("NSRunLoop").mainRunLoop(), "NSRunLoopCommonModes");
          ESP.link = link;
          return function () { try { link.invalidate(); } catch (e) {} };
        }
      }
    } catch (e) {}
    return every(0.008, espTick);
  }

  // Đọc 1 Vector3 đã đóng hộp (il2cpp_runtime_invoke trả object, dữ liệu ở +0x10) trong 1 lần memcpy.
  function boxVec3(p) {
    if (!p) return [0, 0, 0];
    IL.C("memcpy", IL.A(IL.scr), p + 0x10n, 12n);
    return [IL.dv.getFloat32(IL.scr, true), IL.dv.getFloat32(IL.scr + 4, true), IL.dv.getFloat32(IL.scr + 8, true)];
  }

  // Cache theo đối tượng player: tên, HP tối đa (không đổi).
  function playerName(pl) {
    var k = String(pl);
    if (ESP.names[k] === undefined) ESP.names[k] = rdIlStr(rd64(pl + 0x510n)) || "";
    return ESP.names[k];
  }
  function playerMaxHP(pl) {
    var k = String(pl);
    if (ESP.maxhps[k] === undefined) {
      var v = 0;
      if (ESP.mMaxHP) {
        var mb = IL.C("il2cpp_runtime_invoke", ESP.mMaxHP, pl, 0n, 0n);
        if (mb) v = boxI32(mb);
      }
      ESP.maxhps[k] = v > 0 ? v : 200;
    }
    return ESP.maxhps[k];
  }

  // Chiếu 1 điểm thế giới bằng 2 ma trận Unity (V: world->camera, P: projection).
  // out = [px, py, pw, depth]; trả về true nếu điểm nằm trước camera.
  function projectPoint(V, P, x, y, z, out) {
    var cx = V[0] * x + V[4] * y + V[8] * z + V[12];
    var cy = V[1] * x + V[5] * y + V[9] * z + V[13];
    var cz = V[2] * x + V[6] * y + V[10] * z + V[14];
    var depth = -cz;
    var px = P[0] * cx + P[4] * cy + P[8] * cz + P[12];
    var py = P[1] * cx + P[5] * cy + P[9] * cz + P[13];
    var pw = P[3] * cx + P[7] * cy + P[11] * cz + P[15];
    out[0] = px; out[1] = py; out[2] = pw; out[3] = depth;
    return depth > 0.05 && pw > 0.0001;
  }

  // Đọc danh sách người chơi: world pos (nội suy được), HP, tên. Không đọc ma trận camera đây.
  function readTargets(now) {
    var il = IL, C = il.C;
    C("il2cpp_field_static_get_value", ESP.fGame, il.A(il.scr));
    var game = il.dv.getBigUint64(il.scr, true);
    if (!game) return "game=0";
    var match = rd64(game + 0x90n);
    if (!match) return "match=0";
    var list = C("il2cpp_runtime_invoke", ESP.mList, match, 0n, 0n);
    if (!list) return "list=0";
    var items = rd64(list + 0x10n);
    var n = rd32(list + 0x18n);
    if (!(n > 0)) return "n=0";
    if (n > 60) n = 60;

    // Camera: dò lại tối đa 2 lần/giây (allCameras + diện tích pixel khá tốn).
    var cam = ESP.camPick;
    if (!cam || now - (ESP.camAt || 0) > 500) {
      cam = pickCamera();
      ESP.camPick = cam; ESP.camAt = now;
    }
    if (!cam && ESP.mGameCam) {
      var ccm = rd64(game + 0xE0n);
      if (ccm) {
        var gc = C("il2cpp_runtime_invoke", ESP.mGameCam, ccm, 0n, 0n);
        if (gc) { cam = gc; ESP.camPick = gc; }
      }
    }
    if (!cam) cam = C("il2cpp_runtime_invoke", ESP.mCamMain, 0n, 0n, 0n);
    if (!cam) return "cam=0 n=" + n;

    var local = 0n;
    if (ESP.mLocal) { var lb = C("il2cpp_runtime_invoke", ESP.mLocal, match, 0n, 0n); if (lb) local = lb; }

    // Projection đổi rất ít: đọc ở đây, dùng cho cả 2 khung.
    if (ESP.mProj) {
      try {
        var prb = C("il2cpp_runtime_invoke", ESP.mProj, cam, 0n, 0n);
        var pp = matOf(prb);
        if (pp.length === 16) ESP.P = pp;
      } catch (eP) {}
    }
    var old = {};
    var prev = ESP.targets || [];
    for (var q = 0; q < prev.length; q++) old[prev[q].pl] = prev[q];
    var next = [];
    var cNoTr = 0, cNoPos = 0, cHp = 0;
    var firstW = "";
    for (var i = 0; i < n; i++) {
      var pl = rd64(items + 0x20n + BigInt(i) * 8n);
      if (!pl) continue;
      if (local && pl === local) continue;
      var tr = rd64(pl + 0x58n);
      if (!tr) { cNoTr++; continue; }
      var pb = C("il2cpp_runtime_invoke", ESP.mPos, tr, 0n, 0n);
      if (!pb) {
        if (ESP.mPosE) pb = C("il2cpp_runtime_invoke", ESP.mPosE, pl, 0n, 0n);
        if (!pb) { cNoPos++; continue; }
      }
      var wp = boxVec3(pb);
      var wx = wp[0], wy = wp[1], wz = wp[2];
      if (!firstW) firstW = wx.toFixed(1) + "," + wy.toFixed(1) + "," + wz.toFixed(1);
      var hp = 0, hpOk = false;
      if (ESP.mHP) {
        var hb = C("il2cpp_runtime_invoke", ESP.mHP, pl, 0n, 0n);
        if (hb) { hp = boxI32(hb); hpOk = true; }
      }
      if (hpOk && hp <= 0) { cHp++; continue; }
      var pk = String(pl);
      var prevT = old[pk];
      var vx = 0, vy = 0, vz = 0;
      if (prevT) {
        var dt = Math.max(0.008, (now - prevT.t) / 1000);
        if (dt < 0.25) {
          vx = clamp((wx - prevT.wx) / dt, -3000, 3000);
          vy = clamp((wy - prevT.wy) / dt, -3000, 3000);
          vz = clamp((wz - prevT.wz) / dt, -3000, 3000);
          vx = prevT.vx * 0.5 + vx * 0.5;
          vy = prevT.vy * 0.5 + vy * 0.5;
          vz = prevT.vz * 0.5 + vz * 0.5;
        }
      }
      next.push({ pl: pk, wx: wx, wy: wy, wz: wz, vx: vx, vy: vy, vz: vz, t: now,
                  hp: hp, hpOk: hpOk, maxhp: playerMaxHP(pl), name: playerName(pl) });
    }
    ESP.targets = next;
    ESP.camForTick = cam;
    return "n=" + n + " valid=" + next.length + " noTr=" + cNoTr + " noPos=" + cNoPos + " hp=" + cHp +
           " w=" + (firstW || "-") + " cam=" + cam;
  }

  // Vẽ khung: chiếu lại world pos mỗi khung bằng ma trận camera MỚI (vừa đọc trong espTick).
  // Nhờ vậy khi camera xoay, khung bám sát điểm thế giới theo từng khung thay vì nội suy màn hình.
  function drawTargets(now, V, P, haveMat) {
    var tg = ESP.targets || [];
    var outA = [0, 0, 0, 0], outB = [0, 0, 0, 0];
    var drawn = 0;
    var hs = st.sh, ws = st.sw;
    for (var i = 0; i < tg.length; i++) {
      var t = tg[i];
      if (!t) continue;
      // Dự đoán vị trí thế giới hiện tại (bù trễ 1-2 khung).
      var lead = clamp((now - t.t) / 1000 + 0.016, 0, 0.1);
      var wx = t.wx + t.vx * lead, wy = t.wy + t.vy * lead, wz = t.wz + t.vz * lead;
      if (!haveMat) continue;
      if (!projectPoint(V, P, wx, wy, wz, outA)) continue;
      var nx = outA[0] / outA[2], ny = outA[1] / outA[2];
      var sx = (nx * 0.5 + 0.5) * ws;
      var sy = hs - (ny * 0.5 + 0.5) * hs;
      if (sx < -80 || sx > ws + 80 || sy < -80 || sy > hs + 80) continue;
      if (!projectPoint(V, P, wx, wy + 1.75, wz, outB)) continue;
      var nhy = outB[1] / outB[2];
      var syTop = hs - (nhy * 0.5 + 0.5) * hs;
      var hpt = Math.abs(sy - syTop);
      if (!(hpt > 4) || hpt > hs) continue;
      var wpt = Math.max(6, hpt * 0.42);
      var box = espBox(drawn);
      if (!box) break;
      box.view.setFrame_([sx - wpt / 2, sy - hpt, wpt, hpt]);
      box.view.setHidden_(false);
      if (box.name) {
        if (box.lastName !== t.name) { box.lastName = t.name; box.name.setText_(t.name || "?"); }
        box.name.setFrame_([-wpt * 0.5, -16, wpt * 2, 14]);
        box.name.setHidden_(false);
      }
      if (box.dist) {
        var depth = outA[3];
        var dtxt = depth < 100 ? depth.toFixed(0) + "m" : "";
        if (box.lastDist !== dtxt) { box.lastDist = dtxt; box.dist.setText_(dtxt); }
        box.dist.setFrame_([wpt * 0.5 - 40, -16, wpt * 0.5 + 40, 13]);
      }
      var frac = t.hp > 0 ? clamp(t.hp / t.maxhp, 0.04, 1) : 0;
      if (box.hbg) box.hbg.setFrame_([-7, 0, 3, hpt]);
      if (box.hfill) {
        box.hfill.setFrame_([-7, hpt * (1 - frac), 3, Math.max(1, hpt * frac)]);
        var band = frac > 0.5 ? 0 : frac > 0.25 ? 1 : 2;
        if (box.lastBand !== band) {
          box.lastBand = band;
          try {
            box.hfill.setBackgroundColor_(band === 0 ? rgb(0.35, 1.0, 0.45, 0.95)
                                          : band === 1 ? rgb(1.0, 0.85, 0.25, 0.95)
                                          : rgb(1.0, 0.28, 0.24, 0.95));
          } catch (eF) {}
        }
      }
      drawn++;
    }
    espHide(drawn);
    return drawn;
  }

  // 60 Hz: mỗi khung đọc lại worldToCameraMatrix (1 lời gọi) rồi tự chiếu lại mọi người chơi.
  // Danh sách người chơi + toạ độ thế giới đọc 30 Hz (mỗi 2 khung); projection cache 30 Hz.
  function espTick() {
    if (!ESP.on) return;
    try {
      var now = Date.now();
      var il = IL;
      if (!il) return;
      var C = il.C;
      var win = st.win || mainWindow();
      if (win && ESP.root) {
        if (!attached(ESP.root)) win.addSubview_(ESP.root);
        try { ESP.root.setFrame_([0, 0, st.sw, st.sh]); } catch (e0) {}
        if (st.btn && attached(st.btn.view)) { try { win.bringSubviewToFront_(st.btn.view); } catch (eB) {} }
        if (st.open && st.panel && attached(st.panel.view)) { try { win.bringSubviewToFront_(st.panel.view); } catch (eP) {} }
      }
      ESP.tickN = (ESP.tickN || 0) + 1;
      // Đọc lại danh sách/HP/toạ độ thế giới mỗi ~33 ms (30 Hz); chiếu vẫn chạy mỗi khung.
      var heavy = !(now - (ESP.lastRead || 0) < 30);
      if (heavy) { ESP.lastRead = now; }
      var msg = null;
      if (heavy) msg = readTargets(now);

      // Ma trận camera MỚI mỗi khung → khung bám theo khi camera xoay.
      var V = ESP.V || [];
      var cam = ESP.camForTick || ESP.camPick;
      if (cam && ESP.mW2CM) {
        try {
          var vb = C("il2cpp_runtime_invoke", ESP.mW2CM, cam, 0n, 0n);
          var vv = matOf(vb);
          if (vv.length === 16) { V = vv; ESP.V = vv; }
        } catch (eM) {}
      }
      var P = ESP.P || [];
      var haveMat = V.length === 16 && P.length === 16;
      var drawn = drawTargets(now, V, P, haveMat);
      if (heavy && msg) espSay(msg + " mat=" + (haveMat ? "yes" : "no") + " drawn=" + drawn);
    } catch (e) { logOnce("esp", "DeltaFFVN: ESP tick: " + errText(e)); }
  }



  // CADisplayLink gọi [window setNeedsDisplay] mỗi khung; hook để vẽ ESP đúng nhịp màn hình
  // (không phụ thuộc timer JS 8-16ms vốn bị lệch pha với nhịp game).
  hook("UIWindow", "setNeedsDisplay", function (self, orig) {
    var r = orig();
    try {
      if (ESP.on && ESP.link && self && (st.win ? self.isEqual_(st.win) : false)) espTick();
    } catch (e) {}
    return r;
  });

  // ---------------- vị trí ----------------
  function placeButton() {
    var b = st.btn;
    if (!b) return;
    var m = margins();
    if (!b.placed) {
      b.x = m.l;
      b.y = Math.round(st.sh * 0.45) - Math.round(b.h / 2);
      b.placed = true;
    }
    b.x = clampR(b.x, m.l, st.sw - m.r - b.w);
    b.y = clampR(b.y, m.t, st.sh - m.b - b.h);
    b.view.setFrame_([b.x, b.y, b.w, b.h]);
  }

  function snapButton() {
    var b = st.btn;
    if (!b) return;
    var m = margins();
    var cx = b.x + b.w / 2;
    var nx = cx < st.sw / 2 ? m.l : st.sw - m.r - b.w;
    b.x = clampR(nx, m.l, st.sw - m.r - b.w);
    b.y = clampR(b.y, m.t, st.sh - m.b - b.h);
    b.view.setFrame_([b.x, b.y, b.w, b.h]);
  }

  function positionPanel() {
    var p = st.panel;
    if (!p) return;
    var m = margins();
    var x, y;
    if (st.btn) {
      var b = st.btn;
      var onRight = (b.x + b.w / 2) > st.sw / 2;
      x = onRight ? (b.x - p.w - 8) : (b.x + b.w + 8);
      y = b.y + b.h / 2 - p.h / 2;
    } else {
      x = st.sw - m.r - p.w;
      y = (st.sh - p.h) / 2;
    }
    p.x = clampR(x, m.l, st.sw - m.r - p.w);
    p.y = clampR(y, m.t, st.sh - m.b - p.h);
    p.view.setFrame_([p.x, p.y, p.w, p.h]);
  }

  // ---------------- mở / đóng ----------------
  function openPanel() {
    if (st.open) return;
    var win = st.win || mainWindow();
    if (!win) return;
    st.win = win;
    if (!st.panel) st.panel = buildPanel();
    if (!st.panel) return;
    st.open = true;
    win.addSubview_(st.panel.view);
    buildContent();
    if (MENU.foot) {
      try { MENU.foot.setText_(ESP.status || (featureOn("esp") ? "ESP: đang chạy" : "ESP: tắt")); } catch (eF) {}
    }
    positionPanel();
    if (st.btn && attached(st.btn.view)) {
      try { win.bringSubviewToFront_(st.btn.view); } catch (e) {}
    }
  }

  function closePanel() {
    st.open = false;
    if (st.panel && st.panel.view) {
      try { st.panel.view.removeFromSuperview(); } catch (e) {}
    }
  }

  function togglePanel() { if (st.open) closePanel(); else openPanel(); }

  // ---------------- cảm ứng ----------------
  // Mọi recognizer của ta có target là cửa sổ app, action "addGestureRecognizer:". Khi có cử
  // chỉ, UIKit gọi [cửa sổ addGestureRecognizer:recognizer] và hook bên dưới bắt lời gọi đó.
  var gid = 0;
  function addGesture(view, kind, handler) {
    if (!view) return null;
    var win = st.win || mainWindow();
    if (!win) return null;
    var G = cls(kind === "pan" ? "UIPanGestureRecognizer" : "UITapGestureRecognizer");
    if (!G) return null;
    var g = null;
    try { g = G.alloc().initWithTarget_action_(win, "addGestureRecognizer:"); } catch (e) { g = null; }
    if (!g) return null;
    var id = "g" + (++gid);
    st.gestures[id] = { g: g, h: handler };
    st.attaching = true;
    try { if (responds(view, "addGestureRecognizer:")) view.addGestureRecognizer_(g); } catch (e2) {}
    st.attaching = false;
    return id;
  }

  function gesturePoint(g) {
    try {
      var win = st.win || mainWindow();
      if (!win) return null;
      var p = g.locationInView_(win);
      if (!p) return null;
      return [Number(p[0]), Number(p[1])];
    } catch (e) { return null; }
  }

  function tapHandler(fn) {
    return function (win, g) {
      var s = 0;
      try { s = Number(g.state()); } catch (e) {}
      if (s === 3) after(0.02, guard("tap", fn));
    };
  }

  function panHandler(kind) {
    return function (win, g) {
      var s = 0;
      try { s = Number(g.state()); } catch (e) {}
      var t = kind === "btn" ? st.btn : st.panel;
      if (!t) return;

      if (s === 1) {                                   // Began
        if (kind === "btn" && featureOn("lock")) return;
        var p = gesturePoint(g);
        if (!p) return;
        st.drag = { kind: kind, sx: p[0], sy: p[1], ox: t.x, oy: t.y };
        return;
      }
      if (s === 2) {                                   // Changed
        var d = st.drag;
        if (!d || d.kind !== kind) return;
        if (kind === "btn" && featureOn("lock")) { st.drag = null; return; }
        var q = gesturePoint(g);
        if (!q) return;
        var m = margins();
        var nx = clampR(d.ox + (q[0] - d.sx), m.l, st.sw - m.r - t.w);
        var ny = clampR(d.oy + (q[1] - d.sy), m.t, st.sh - m.b - t.h);
        t.x = nx; t.y = ny;
        t.view.setFrame_([nx, ny, t.w, t.h]);
        return;
      }
      if (s === 3 || s === 4) {                        // Ended / Cancelled
        var d2 = st.drag;
        if (!d2 || d2.kind !== kind) return;
        st.drag = null;
        if (kind === "btn" && s === 3 && featureOn("snap")) snapButton();
        if (s === 3) haptic();
      }
    };
  }

  // UIKit gọi [cửa sổ addGestureRecognizer:recognizer] khi recognizer của ta nhận ra cử chỉ.
  // Nhận ra recognizer của tweak; các lời gọi khác đi tiếp bản gốc.
  hook("UIWindow", "addGestureRecognizer:", function (self, orig, g) {
    try {
      if (!st.attaching && st.on && g) {
        for (var id in st.gestures) {
          var rec = st.gestures[id];
          if (rec && rec.g && responds(g, "isEqual:") && g.isEqual_(rec.g)) {
            rec.h(self, g);
            // addGestureRecognizer: trả về void. Với hook void, jinsb gọi bản gốc khi kết quả
            // là falsy; trả true để lời gọi "giả" này không được thực thi.
            return true;
          }
        }
      }
    } catch (e) { logOnce("gesture", "DeltaFFVN: gesture: " + errText(e)); }
    return orig(g);
  });

  // ---------------- vòng làm mới ----------------
  function relayout() {
    if (st.panel) { closePanel(); st.panel = null; }
    placeButton();
  }

  function tick() {
    if (!st.on) return;
    try {
      var win = mainWindow();
      if (!win) return;
      var changed = !st.win || !st.win.isEqual_(win);
      if (changed) {
        if (st.btn && st.btn.view) { try { st.btn.view.removeFromSuperview(); } catch (eA) {} }
        if (st.panel && st.panel.view) { try { st.panel.view.removeFromSuperview(); } catch (eB) {} }
        st.win = win;
      }
      var b = win.bounds();
      if (b && (Math.round(b[2]) !== st.sw || Math.round(b[3]) !== st.sh)) {
        st.sw = Math.round(b[2]);
        st.sh = Math.round(b[3]);
        relayout();
      }
      if (st.btn && !attached(st.btn.view)) win.addSubview_(st.btn.view);
      if (st.open && st.panel && !attached(st.panel.view)) { win.addSubview_(st.panel.view); positionPanel(); }
      if (st.open && st.btn && attached(st.btn.view)) {
        try { win.bringSubviewToFront_(st.btn.view); } catch (e2) {}
      }
    } catch (e) { logOnce("tick", "DeltaFFVN: tick: " + errText(e)); }
  }

  // ---------------- bật / tắt ----------------
  function turnOn() {
    if (st.on) return;
    st.on = true;
    st.feat = {};
    st.open = false;
    st.panel = null;
    st.btn = null;
    st.drag = null;
    var win = mainWindow();
    st.win = win;
    var b = windowBounds();
    st.sw = b[0];
    st.sh = b[1];
    if (win) {
      st.btn = buildButton();
      placeButton();
      if (st.btn && !attached(st.btn.view)) win.addSubview_(st.btn.view);
    }
    if (!st.timer) st.timer = every(0.5, tick);
    logd("DeltaFFVN " + VERSION + " on " + (device.model || "?") + " (iOS " + (device.system || "?") + ")" +
        " window=" + (win ? "yes" : "none") + " bounds=" + st.sw + "x" + st.sh +
        " tools=" + (toolsOf() ? "yes" : "no"));
  }

  function turnOff() {
    st.on = false;
    try { espStop(); } catch (eS) {}
    closePanel();
    if (st.btn && st.btn.view) { try { st.btn.view.removeFromSuperview(); } catch (e) {} }
    st.btn = null;
    st.panel = null;
    st.drag = null;
    if (st.timer) { try { st.timer(); } catch (e2) {} st.timer = null; }
  }

  onPrefs(function () {
    if (!st.on) return;
    try {
      OPTS.size = null; OPTS.opacity = null;
      refreshButton();
      if (st.panel) {
        var w = MENU.w, h = MENU.h;
        if (MENU.content) { try { MENU.content.removeFromSuperview(); } catch (eC) {} MENU.content = null; }
        if (st.panel.view) { try { st.panel.view.removeFromSuperview(); } catch (eP) {} }
        st.panel = null;
        st.panel = buildPanel();
        if (st.panel) { st.panel.x = 0; st.panel.y = 0; }
        if (st.open && st.panel && st.win) {
          st.win.addSubview_(st.panel.view);
          buildContent();
          positionPanel();
        }
      }
    } catch (e2) { logOnce("prefs", "DeltaFFVN: prefs: " + errText(e2)); }
  });

  onSwitch(function (on) {
    try { if (on) turnOn(); else turnOff(); } catch (e) { logOnce("switch", "DeltaFFVN: switch: " + errText(e)); }
  });

  // ---------------- bắt đầu ----------------
  try {
    logd("DeltaFFVN " + VERSION + " loaded in " + (device.model || "?") + " (iOS " + (device.system || "?") + ")");
    turnOn();
  } catch (e) {
    logd("DeltaFFVN: start: " + errText(e));
  }
})();
