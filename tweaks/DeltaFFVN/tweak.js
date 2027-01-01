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

  var VERSION = "4.0";
  var TAG = 0x444C5441;                 // "DLTA"
  var ACCENT = [1.0, 0.34, 0.18];       // ember cam đỏ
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
  // Thiết kế "Delta Client": nền than chì gần đen, đường cắt vát (chamfer) đặc trưng lấy từ
  // hình tam giác Δ, nét viền hairline, chữ mono cho số/trạng thái, nhấn ember cam đỏ.
  // Bố cục: header thương hiệu + nút công cụ; rail dọc bên trái (01/02/03) làm tab; nội dung
  // chia 2 cột thẻ vát góc; chân là thanh trạng thái. Có animation vào/ra, stagger thẻ, chuyển
  // tab trượt, công tắc trượt knob, slider nút kim cương.
  var ROW = 40, SLIDER_ROW = 52, CARD_TITLE = 26, CARD_GAP = 10, COL_GAP = 12;
  var HEAD_H = 54, FOOT_H = 30, RAIL_W = 136;
  var MENU = { tab: 0, tabs: ["ESP", "GIAO DIỆN", "HỆ THỐNG"], content: null, tabViews: [], rail: [], foot: null,
               switches: {}, w: 0, h: 0, indicator: null, prevTab: 0, railY: 0 };
  var OPTS = { name: true, hp: true, size: null, opacity: null };

  var C_INK = rgb(0.032, 0.036, 0.05, 0.965);
  var C_SURF = rgb(0.055, 0.064, 0.088, 0.92);
  var C_SURF2 = rgb(1, 1, 1, 0.04);
  var C_LINE = rgb(1, 1, 1, 0.09);
  var C_TXT = rgb(0.95, 0.96, 0.98, 1);
  var C_MUT = rgb(0.55, 0.59, 0.68, 1);
  var C_DIM = rgb(0.37, 0.41, 0.49, 1);
  var C_OK = rgb(0.38, 1.0, 0.58, 1);
  var C_ERR = rgb(1.0, 0.30, 0.26, 1);

  function optSize() {
    if (OPTS.size === null) OPTS.size = clamp(Math.round(numberValue(pref("size"), 52)), 40, 84);
    return OPTS.size;
  }
  function optOpacity() {
    if (OPTS.opacity === null) OPTS.opacity = clamp(numberValue(pref("opacity"), 92), 40, 100);
    return OPTS.opacity;
  }

  function uiFont(name, size, bold) {
    try {
      if (name) { var f = cls("UIFont").fontWithName_size_(name, size); if (f) return f; }
    } catch (e) {}
    return bold ? cls("UIFont").boldSystemFontOfSize_(size) : cls("UIFont").systemFontOfSize_(size);
  }
  function textLabel(text, size, color, fontName, align, bold) {
    var l = null;
    try { l = cls("UILabel").alloc().initWithFrame_([0, 0, 0, 0]); } catch (e) { return null; }
    if (!l) return null;
    try {
      l.setText_(text || "");
      l.setTextColor_(color);
      l.setBackgroundColor_(clearColor());
      l.setFont_(uiFont(fontName, size, !!bold));
      if (align !== undefined && align !== null) l.setTextAlignment_(align);
      l.setNumberOfLines_(1);
    } catch (e2) {}
    return l;
  }

  // Mode: hiệu ứng vẽ hình (không dùng block). Trả về true nếu gắn được.
  function caAnim(view, keyPath, from, to, dur, timing, key) {
    if (!view) return false;
    try {
      var A = cls("CABasicAnimation"), N = cls("NSNumber");
      if (!A || !N) return false;
      var a = A.animationWithKeyPath_(keyPath);
      if (!a) return false;
      if (from !== undefined && from !== null) a.setFromValue_(N.numberWithDouble_(from));
      if (to !== undefined && to !== null) a.setToValue_(N.numberWithDouble_(to));
      a.setDuration_(dur);
      a.setRemovedOnCompletion_(true);
      if (timing) {
        var TF = cls("CAMediaTimingFunction");
        if (TF) { var tf = TF.functionWithName_(timing); if (tf) a.setTimingFunction_(tf); }
      }
      view.layer().addAnimation_forKey_(a, key || ("delta." + keyPath));
      return true;
    } catch (e) { return false; }
  }
  function popAnim(view, peak, dur) {
    if (!view) return;
    try {
      var A = cls("CAKeyframeAnimation"), N = cls("NSNumber");
      if (!A || !N) return;
      var a = A.animationWithKeyPath_("transform.scale");
      if (!a) return;
      var big = peak || 1.03;
      a.setValues_([N.numberWithDouble_(1), N.numberWithDouble_(big), N.numberWithDouble_(1)]);
      a.setKeyTimes_([0, 0.4, 1]);
      a.setDuration_(dur || 0.22);
      a.setRemovedOnCompletion_(true);
      view.layer().addAnimation_forKey_(a, "delta.tap");
    } catch (e) {}
  }
  function fadeSlide(view, dx, dy, dur) {
    if (!view) return;
    caAnim(view, "opacity", 0, 1, dur || 0.24, "easeOut", "delta.fade");
    if (dx) caAnim(view, "transform.translation.x", dx, 0, dur || 0.24, "easeOut", "delta.slidex");
    if (dy) caAnim(view, "transform.translation.y", dy, 0, dur || 0.24, "easeOut", "delta.slidey");
  }

  // Đường cắt vát đặc trưng: cắt 2 góc chéo (trên-phải và dưới-trái).
  function chamferPath(w, h, cutTR, cutBL, radius) {
    try {
      var p = cls("UIBezierPath").bezierPath();
      if (!p) return null;
      var c1 = Math.max(0, Math.min(cutTR, Math.min(w, h) / 2));
      var c2 = Math.max(0, Math.min(cutBL, Math.min(w, h) / 2));
      p.moveToPoint_([0, 0]);
      p.addLineToPoint_([w - c1, 0]);
      if (c1 > 0) p.addLineToPoint_([w, c1]);
      p.addLineToPoint_([w, h - c2]);
      if (c2 > 0) p.addLineToPoint_([w - c2, h]);
      p.addLineToPoint_([0, h]);
      p.closePath();
      return p;
    } catch (e) { return null; }
  }
  // Đặt một tấm nền vát góc phía sau nội dung của view (sublayer index 0).
  function plate(view, w, h, tr, bl, fill, stroke, sw, shadow) {
    if (!view) return null;
    try {
      var p = chamferPath(w, h, tr, bl);
      if (!p) return null;
      var s = cls("CAShapeLayer").layer();
      if (!s) return null;
      s.setFrame_([0, 0, w, h]);
      s.setPath_(p.CGPath());
      s.setFillColor_(fill.CGColor());
      if (stroke) { s.setStrokeColor_(stroke.CGColor()); s.setLineWidth_(sw || 1); }
      if (shadow) {
        var L = view.layer();
        L.setShadowColor_(rgb(0, 0, 0, 1).CGColor());
        L.setShadowOpacity_(0.55);
        L.setShadowRadius_(24);
        L.setShadowOffset_([0, 10]);
        try { L.setShadowPath_(p.CGPath()); } catch (eSP) {}
      }
      view.layer().insertSublayer_atIndex_(s, 0);
      return s;
    } catch (e) { return null; }
  }
  function setOpaquePlate(view, w, h, tr, bl, fill, stroke, sw) {
    // Dự phòng nếu CAShapeLayer không dùng được: nền chữ nhật + viền mảnh.
    try {
      view.setBackgroundColor_(fill);
      view.layer().setBorderWidth_(sw || 1);
      view.layer().setBorderColor_((stroke || fill).CGColor());
      view.layer().setCornerRadius_(10);
    } catch (e) {}
  }

  // Sao chép log chẩn đoán: đưa vào bảng nhớ tạm rồi gọi UIPasteboard.
  function copyLog() {
    var text = "DeltaFFVN " + VERSION + "\n" + LOGBUF.join("\n");
    var ok = false;
    try {
      var pb = cls("UIPasteboard").generalPasteboard();
      if (pb && responds(pb, "setString:")) { pb.setString_(text); ok = true; }
    } catch (e) {}
    if (ok) { setStatus("Đã sao chép " + LOGBUF.length + " dòng log"); return; }
    setStatus("Không sao chép được log");
  }

  // Công tắc: track vát góc, knob vuông bo (không tròn generic), trượt có animation.
  function buildSwitch(on) {
    var track = cls("UIView").alloc().initWithFrame_([0, 0, 44, 24]);
    if (!track) return null;
    track.setUserInteractionEnabled_(false);
    var sw = { track: track, knob: null, on: !!on };
    if (!plate(track, 44, 24, 7, 7, rgb(0.12, 0.145, 0.19, 1), rgb(1, 1, 1, 0.12), 1)) {
      track.setBackgroundColor_(rgb(0.12, 0.145, 0.19, 1));
      track.layer().setCornerRadius_(7);
    }
    var knob = cls("UIView").alloc().initWithFrame_([3, 3, 18, 18]);
    if (!knob) return sw;
    knob.setBackgroundColor_(rgb(0.97, 0.98, 1, 1));
    knob.layer().setCornerRadius_(5);
    try {
      knob.layer().setShadowColor_(rgb(0, 0, 0, 1).CGColor());
      knob.layer().setShadowOpacity_(0.35);
      knob.layer().setShadowRadius_(4);
      knob.layer().setShadowOffset_([0, 1]);
    } catch (eK) {}
    track.addSubview_(knob);
    sw.knob = knob;
    sw.paint = function (v) {
      v = !!v;
      var old = sw.on; sw.on = v;
      try {
        var tx = v ? 20 : 0;
        knob.setTransform_([1, 0, 0, 1, tx, 0]);
        caAnim(knob, "transform.translation.x", old === v ? tx : (v ? 0 : 20), tx, 0.18, "easeOut", "delta.knob");
        if (sw._trackLayer) sw._trackLayer.setFillColor_((v ? rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1) : rgb(0.12, 0.145, 0.19, 1)).CGColor());
        else track.setBackgroundColor_(v ? rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1) : rgb(0.12, 0.145, 0.19, 1));
      } catch (e) {}
      try {
        track.layer().setBorderColor_((v ? rgb(ACCENT[0], ACCENT[1], ACCENT[2], 0.9) : rgb(1, 1, 1, 0.12)).CGColor());
      } catch (e2) {}
    };
    sw._trackLayer = null;
    try {
      var stl = track.layer().sublayers();
      var arr = asList(stl);
      if (arr.length) sw._trackLayer = arr[0];
    } catch (e3) {}
    sw.paint(!!on);
    return sw;
  }

  function sectionHead(parent, x, y, text, w) {
    var tick = cls("UIView").alloc().initWithFrame_([x, y + 3, 3, 10]);
    if (tick) { tick.setBackgroundColor_(rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1)); parent.addSubview_(tick); }
    var t = textLabel(text, 9, C_MUT, "Menlo-Bold", 0);
    if (t) { t.setFrame_([x + 9, y, (w || 200) - 9, 16]); parent.addSubview_(t); }
  }

  function drawSwitchRow(parent, y, w, item) {
    var row = cls("UIView").alloc().initWithFrame_([0, y, w, ROW]);
    if (!row) return ROW;
    row.setUserInteractionEnabled_(true);
    var title = textLabel(item.title, 14, C_TXT, "AvenirNext-Medium", 0);
    if (title) { title.setFrame_([12, 4, w - 66, 19]); row.addSubview_(title); }
    var desc = textLabel(item.desc || "", 11, C_MUT, null, 0);
    if (desc) { desc.setFrame_([12, 22, w - 66, 15]); row.addSubview_(desc); }
    var sw = buildSwitch(!!item.get());
    if (sw) {
      sw.track.setFrame_([w - 56, 8, 44, 24]);
      row.addSubview_(sw.track);
      if (item.key) MENU.switches[item.key] = sw;
    }
    addGesture(row, "tap", tapHandler(function () {
      var v = !item.get();
      item.set(v);
      if (sw) sw.paint(v);
      popAnim(sw ? sw.track : row, 1.06, 0.18);
    }));
    parent.addSubview_(row);
    return ROW;
  }

  function drawSliderRow(parent, y, w, item) {
    var row = cls("UIView").alloc().initWithFrame_([0, y, w, SLIDER_ROW]);
    if (!row) return SLIDER_ROW;
    row.setUserInteractionEnabled_(true);
    var title = textLabel(item.title, 14, C_TXT, "AvenirNext-Medium", 0);
    if (title) { title.setFrame_([12, 4, w - 110, 19]); row.addSubview_(title); }
    var val = textLabel("", 11, rgb(1.0, 0.55, 0.34, 1), "Menlo-Bold", 2);
    if (val) { val.setFrame_([w - 104, 4, 88, 19]); row.addSubview_(val); }
    var tw = w - 26;
    var track = cls("UIView").alloc().initWithFrame_([13, 36, tw, 4]);
    if (!track) return SLIDER_ROW;
    track.setBackgroundColor_(rgb(1, 1, 1, 0.10));
    track.setUserInteractionEnabled_(true);
    track.layer().setCornerRadius_(2);
    var fill = cls("UIView").alloc().initWithFrame_([0, 0, 2, 4]);
    if (fill) { fill.setBackgroundColor_(rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1)); fill.layer().setCornerRadius_(2); track.addSubview_(fill); }
    var knob = cls("UIView").alloc().initWithFrame_([0, -6, 14, 14]);
    if (knob) {
      knob.setBackgroundColor_(rgb(0.97, 0.98, 1, 1));
      knob.layer().setCornerRadius_(3);
      knob.setTransform_([0.7071, 0.7071, -0.7071, 0.7071, 0, 0]);   // hình thoi 45°
      track.addSubview_(knob);
    }
    var lastF = null;
    var paint = function (animate) {
      var v = Number(item.get());
      var f = clamp((v - item.min) / Math.max(1, item.max - item.min), 0, 1);
      var prev = lastF === null ? f : lastF;
      lastF = f;
      if (fill) fill.setFrame_([0, 0, Math.max(2, tw * f), 4]);
      if (knob) {
        var kx = tw * f - 7;
        knob.setTransform_([0.7071, 0.7071, -0.7071, 0.7071, kx, 0]);
        if (animate) caAnim(knob, "transform.translation.x", tw * prev - 7, kx, 0.12, "easeOut", "delta.knobx");
      }
      if (val) val.setText_(item.text(v));
    };
    paint(false);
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
      paint(true);
    });
    row.addSubview_(track);
    parent.addSubview_(row);
    return SLIDER_ROW;
  }

  function drawInfoRow(parent, y, w, item) {
    var row = cls("UIView").alloc().initWithFrame_([0, y, w, ROW]);
    if (!row) return ROW;
    row.setUserInteractionEnabled_(true);
    var title = textLabel(item.title, 13, C_TXT, "AvenirNext-Medium", 0);
    if (title) { title.setFrame_([12, 4, w - 26, 19]); row.addSubview_(title); }
    var desc = textLabel(item.desc || "", 11, C_MUT, null, 0);
    if (desc) { desc.setFrame_([12, 22, w - 26, 15]); row.addSubview_(desc); }
    if (item.action) addGesture(row, "tap", tapHandler(function () { item.action(); popAnim(row, 0.99, 0.16); }));
    parent.addSubview_(row);
    return ROW;
  }

  function drawActionRow(parent, y, w, item) {
    var row = cls("UIView").alloc().initWithFrame_([0, y, w, ROW]);
    if (!row) return ROW;
    row.setUserInteractionEnabled_(true);
    var title = textLabel(item.title, 13, rgb(1.0, 0.56, 0.36, 1), "AvenirNext-DemiBold", 0);
    if (title) { title.setFrame_([12, 4, w - 34, 19]); row.addSubview_(title); }
    var desc = textLabel(item.desc || "", 11, C_MUT, null, 0);
    if (desc) { desc.setFrame_([12, 22, w - 34, 15]); row.addSubview_(desc); }
    var chev = textLabel("›", 20, rgb(1.0, 0.56, 0.36, 1), "Menlo-Bold", 2);
    if (chev) { chev.setFrame_([w - 26, 4, 16, 24]); row.addSubview_(chev); }
    addGesture(row, "tap", tapHandler(function () { if (item.action) item.action(); popAnim(row, 0.99, 0.16); }));
    parent.addSubview_(row);
    return ROW;
  }

  function cardHeight(items) {
    var h = CARD_TITLE + 4;
    for (var i = 0; i < items.length; i++) h += (items[i].kind === "slider" ? SLIDER_ROW : ROW);
    return h + 8;
  }
  function drawCard(parent, x, y, cw, card) {
    var h = cardHeight(card.items);
    var view = cls("UIView").alloc().initWithFrame_([x, y, cw, h]);
    if (!view) return null;
    view.setUserInteractionEnabled_(true);
    if (!plate(view, cw, h, 12, 0, C_SURF, C_LINE, 1)) setOpaquePlate(view, cw, h, 12, 0, C_SURF, C_LINE, 1);
    sectionHead(view, 12, 8, card.title, cw - 24);
    var ry = CARD_TITLE;
    for (var i = 0; i < card.items.length; i++) {
      var it = card.items[i];
      if (it.kind === "slider") ry += drawSliderRow(view, ry, cw, it);
      else if (it.kind === "action") ry += drawActionRow(view, ry, cw, it);
      else if (it.kind === "info") ry += drawInfoRow(view, ry, cw, it);
      else ry += drawSwitchRow(view, ry, cw, it);
    }
    parent.addSubview_(view);
    return view;
  }

  // Nội dung từng tab: mảng thẻ (card).
  function menuItems(tab) {
    if (tab === 0) {
      return [
        { title: "NHẬN DIỆN", items: [
          { kind: "switch", title: "ESP người chơi", key: "esp", desc: "Khung + tên + khoảng cách",
            get: function () { return featureOn("esp"); }, set: function (v) { setFeature("esp", v); } },
          { kind: "switch", title: "Hiện tên", desc: "Tên trên khung",
            get: function () { return !!OPTS.name; }, set: function (v) { OPTS.name = v; } },
          { kind: "switch", title: "Hiện HP", desc: "Thanh máu cạnh khung",
            get: function () { return !!OPTS.hp; }, set: function (v) { OPTS.hp = v; } }
        ] },
        { title: "TRẠNG THÁI", items: [
          { kind: "info", title: ESP.status || "ESP: tắt", desc: "Kênh dữ liệu il2cpp" },
          { kind: "info", title: "Camera " + (ESP.camPick ? "đã bắt" : "chưa bắt"), desc: "allCameras → pixel lớn nhất" }
        ] }
      ];
    }
    if (tab === 1) {
      return [
        { title: "NÚT NỔI", items: [
          { kind: "switch", title: "Bám mép khi thả", key: "snap", desc: "Bám mép trái/phải",
            get: function () { return featureOn("snap"); }, set: function (v) { setFeature("snap", v); } },
          { kind: "switch", title: "Rung khi chạm", key: "haptic", desc: "Rung nhẹ khi bấm",
            get: function () { return featureOn("haptic"); }, set: function (v) { setFeature("haptic", v); } },
          { kind: "switch", title: "Khóa nút Δ", key: "lock", desc: "Không kéo được nút",
            get: function () { return featureOn("lock"); }, set: function (v) { setFeature("lock", v); } }
        ] },
        { title: "KÍCH THƯỚC", items: [
          { kind: "slider", title: "Kích thước nút", min: 40, max: 84, step: 4,
            text: function (v) { return v + " pt"; },
            get: function () { return optSize(); }, set: function (v) { OPTS.size = v; refreshButton(); } },
          { kind: "slider", title: "Độ đậm nút", min: 40, max: 100, step: 5,
            text: function (v) { return v + "%"; },
            get: function () { return optOpacity(); }, set: function (v) { OPTS.opacity = v; refreshButton(); } }
        ] }
      ];
    }
    return [
      { title: "CÔNG CỤ", items: [
        { kind: "action", title: "Sao chép log chẩn đoán", desc: LOGBUF.length + " dòng trong bộ đệm · UIPasteboard", action: function () { copyLog(); } },
        { kind: "switch", title: "Chẩn đoán il2cpp", key: "probe", desc: "Ghi log API + danh sách player",
          get: function () { return featureOn("probe"); }, set: function (v) { setFeature("probe", v); } }
      ] },
      { title: "THIẾT BỊ", items: [
        { kind: "info", title: "Delta Client v" + VERSION, desc: "Free Fire VN · com.garena.ffvn" },
        { kind: "info", title: (device.model || "?") + " · iOS " + (device.system || "?"), desc: st.sw + "×" + st.sh + " pt" },
        { kind: "info", title: toolsOf() ? "il2cpp tools: sẵn sàng" : "il2cpp tools: thiếu", desc: "__jinsb.tools / __memory" }
      ] }
    ];
  }

  // Rail trái: 01/02/03 + nhãn; tab đang chọn có vạch ember và tấm nền vát.
  function paintRail() {
    for (var i = 0; i < MENU.rail.length; i++) {
      var r = MENU.rail[i], on = i === MENU.tab;
      try {
        r.bar.setHidden_(!on);
        r.label.setTextColor_(on ? C_TXT : C_MUT);
        r.num.setTextColor_(on ? rgb(1.0, 0.56, 0.36, 1) : C_DIM);
        r.bg.setHidden_(!on);
      } catch (e) {}
    }
  }

  function selectTab(idx, animate) {
    var old = MENU.tab;
    MENU.tab = idx;
    paintRail();
    try {
      if (MENU.indicator) {
        var ny = 10 + idx * 50;
        var py = 10 + old * 50;
        MENU.indicator.setFrame_([8, ny, 3, 26]);
        caAnim(MENU.indicator, "transform.translation.y", py - ny, 0, 0.22, "easeOut", "delta.tab");
      }
    } catch (e0) {}
    refreshContent(idx >= old ? 22 : -22);
    haptic();
  }

  function buildRail(bar) {
    MENU.rail = [];
    for (var i = 0; i < MENU.tabs.length; i++) {
      (function (idx) {
        var y = 10 + idx * 50;
        var item = cls("UIView").alloc().initWithFrame_([0, y, RAIL_W, 42]);
        if (!item) return;
        item.setUserInteractionEnabled_(true);
        var bg = cls("UIView").alloc().initWithFrame_([8, 0, RAIL_W - 16, 42]);
        if (bg) {
          bg.setBackgroundColor_(rgb(1, 1, 1, 0.045));
          bg.setUserInteractionEnabled_(false);
          bg.layer().setCornerRadius_(6);
          item.addSubview_(bg);
        }
        var num = textLabel("0" + (idx + 1), 9, C_DIM, "Menlo-Regular", 0);
        if (num) { num.setFrame_([18, 5, 30, 14]); item.addSubview_(num); }
        var lab = textLabel(MENU.tabs[idx], 11, C_MUT, "Menlo-Bold", 0);
        if (lab) { lab.setFrame_([18, 19, RAIL_W - 26, 17]); item.addSubview_(lab); }
        var b = cls("UIView").alloc().initWithFrame_([8, 8, 3, 26]);
        if (b) { b.setBackgroundColor_(rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1)); b.setUserInteractionEnabled_(false); item.addSubview_(b); }
        bar.addSubview_(item);
        MENU.rail.push({ item: item, bg: bg, bar: b, num: num, label: lab });
        addGesture(item, "tap", tapHandler(function () {
          if (MENU.tab === idx) return;
          selectTab(idx, true);
        }));
      })(i);
    }
    paintRail();
  }

  function headerButton(parent, x, glyph, fn, w) {
    var b = cls("UIView").alloc().initWithFrame_([x, 12, 30, 30]);
    if (!b) return;
    b.setUserInteractionEnabled_(true);
    if (!plate(b, 30, 30, 7, 7, rgb(1, 1, 1, 0.045), rgb(1, 1, 1, 0.14), 1)) setOpaquePlate(b, 30, 30, 7, 7, rgb(1, 1, 1, 0.045), rgb(1, 1, 1, 0.14), 1);
    var l = textLabel(glyph, 14, rgb(0.9, 0.92, 0.97, 1), "Menlo-Bold", 1);
    if (l) { l.setFrame_([0, 0, 30, 30]); b.addSubview_(l); }
    parent.addSubview_(b);
    addGesture(b, "tap", tapHandler(function () { fn(); popAnim(b, 0.93, 0.16); }));
  }

  function buildPanel() {
    var w = clamp(Math.round(st.sw * 0.74), 520, 700);
    w = Math.min(w, st.sw - 24);
    var h = clamp(Math.round(st.sh * 0.86), 270, 400);
    h = Math.min(h, st.sh - 24);
    MENU.w = w; MENU.h = h;
    MENU.content = null;
    var v = cls("UIView").alloc().initWithFrame_([0, 0, w, h]);
    if (!v) return null;
    v.setTag_(TAG + 2);
    v.setUserInteractionEnabled_(true);
    v.setBackgroundColor_(clearColor());
    v.setClipsToBounds_(false);
    if (!plate(v, w, h, 18, 18, C_INK, rgb(1, 1, 1, 0.10), 1, true)) {
      v.setBackgroundColor_(C_INK);
      v.layer().setBorderWidth_(1);
      v.layer().setBorderColor_(rgb(1, 1, 1, 0.10).CGColor());
      v.layer().setCornerRadius_(16);
    }

    // Header: logo vát + wordmark + phiên bản + nút công cụ.
    var head = cls("UIView").alloc().initWithFrame_([0, 0, w, HEAD_H]);
    if (!head) return null;
    head.setUserInteractionEnabled_(true);
    v.addSubview_(head);

    var logo = cls("UIView").alloc().initWithFrame_([14, 12, 30, 30]);
    if (logo) {
      if (!plate(logo, 30, 30, 9, 9, rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1))) {
        logo.setBackgroundColor_(rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1));
        logo.layer().setCornerRadius_(8);
      }
      var dl = textLabel("Δ", 16, rgb(1, 1, 1, 1), null, 1, true);
      if (dl) { dl.setFrame_([0, 0, 30, 30]); logo.addSubview_(dl); }
      try {
        logo.layer().setShadowColor_(rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1).CGColor());
        logo.layer().setShadowOpacity_(0.55);
        logo.layer().setShadowRadius_(10);
        logo.layer().setShadowOffset_([0, 0]);
      } catch (eL) {}
      head.addSubview_(logo);
    }
    var word = textLabel("DELTA", 17, C_TXT, "HelveticaNeue-CondensedBlack", 0);
    if (word) { word.setFrame_([52, 8, 120, 22]); head.addSubview_(word); }
    var sub = textLabel("C L I E N T   ·   F F V N", 8, rgb(1.0, 0.56, 0.36, 1), "Menlo-Bold", 0);
    if (sub) { sub.setFrame_([53, 29, 180, 12]); head.addSubview_(sub); }

    var verChip = cls("UIView").alloc().initWithFrame_([w - 120, 15, 48, 22]);
    if (verChip) {
      plate(verChip, 46, 22, 5, 5, rgb(1, 1, 1, 0.03), rgb(1, 1, 1, 0.12), 1);
      var vl = textLabel("v" + VERSION, 9, C_MUT, "Menlo-Regular", 1);
      if (vl) { vl.setFrame_([0, 0, 46, 22]); verChip.addSubview_(vl); }
      verChip.setUserInteractionEnabled_(false);
      head.addSubview_(verChip);
    }
    headerButton(head, w - 76, "⧉", function () { copyLog(); });
    headerButton(head, w - 40, "✕", function () { closePanel(); });

    // Nét ngăn header (hairline) + dấu góc trang trí.
    var hl = cls("UIView").alloc().initWithFrame_([0, HEAD_H, w, 1]);
    if (hl) { hl.setBackgroundColor_(rgb(1, 1, 1, 0.085)); head.addSubview_(hl); }
    var diag = cls("UIView").alloc().initWithFrame_([w - 160, HEAD_H - 8, 46, 1]);
    if (diag) {
      diag.setBackgroundColor_(rgb(1, 1, 1, 0.10));
      diag.setTransform_([0.866, 0.5, -0.5, 0.866, 0, 0]);
      head.addSubview_(diag);
    }

    // Rail trái
    var rail = cls("UIView").alloc().initWithFrame_([0, HEAD_H + 1, RAIL_W, h - HEAD_H - FOOT_H - 1]);
    if (rail) {
      rail.setUserInteractionEnabled_(true);
      v.addSubview_(rail);
      buildRail(rail);
      var ind = cls("UIView").alloc().initWithFrame_([8, 10, 3, 26]);
      if (ind) {
        ind.setBackgroundColor_(rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1));
        ind.setUserInteractionEnabled_(false);
        rail.addSubview_(ind);
        MENU.indicator = ind;
        // Vạch tab mới nằm trên rail item? rail item bg nằm đè, đưa indicator lên trên cùng.
        try { rail.bringSubviewToFront_(ind); } catch (eI) {}
      }
      var railLine = cls("UIView").alloc().initWithFrame_([RAIL_W - 1, HEAD_H + 1, 1, h - HEAD_H - FOOT_H - 1]);
      if (railLine) { railLine.setBackgroundColor_(rgb(1, 1, 1, 0.055)); v.addSubview_(railLine); }
    }

    // Footer
    var footLine = cls("UIView").alloc().initWithFrame_([0, h - FOOT_H, w, 1]);
    if (footLine) { footLine.setBackgroundColor_(rgb(1, 1, 1, 0.06)); v.addSubview_(footLine); }
    var dot = cls("UIView").alloc().initWithFrame_([14, h - 19, 7, 7]);
    if (dot) { dot.setBackgroundColor_(C_DIM); dot.layer().setCornerRadius_(3.5); v.addSubview_(dot); }
    var foot = textLabel("", 10, C_MUT, "Menlo-Regular", 0);
    if (foot) { foot.setFrame_([28, h - 26, w - 140, 18]); v.addSubview_(foot); }
    var tag = textLabel("DELTA CLIENT  ·  FFVN", 8, C_DIM, "Menlo-Bold", 2);
    if (tag) { tag.setFrame_([w - 160, h - 24, 146, 16]); v.addSubview_(tag); }
    MENU.foot = foot;
    MENU.dot = dot;
    MENU.paintStatus = function (text) {
      var t = String(text || "");
      var color = C_DIM;
      if (t.indexOf("lỗi") >= 0 || t.indexOf("thiếu") >= 0 || t.indexOf("Không") >= 0) color = C_ERR;
      else if (t.indexOf("tắt") >= 0) color = C_DIM;
      else color = rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1);
      try { if (MENU.dot) MENU.dot.setBackgroundColor_(color); } catch (eD) {}
    };
    var footPane = { view: v, w: w, h: h, x: 0, y: 0, foot: foot, dot: dot };
    return footPane;
  }

  function buildContent(slideDir) {
    var p = st.panel;
    if (!p) return;
    var cw = p.w - RAIL_W - 28;
    var ch = p.h - HEAD_H - FOOT_H - 20;
    var c = cls("UIView").alloc().initWithFrame_([RAIL_W + 14, HEAD_H + 10, cw, ch]);
    if (!c) return;
    c.setBackgroundColor_(clearColor());
    c.setUserInteractionEnabled_(true);
    MENU.switches = {};
    var cards = menuItems(MENU.tab);
    // Chia 2 cột theo chiều cao ước tính (tham lam), mỗi cột xếp dọc.
    var cols = [[], []], hs = [0, 0];
    for (var i = 0; i < cards.length; i++) {
      var ci = hs[0] <= hs[1] ? 0 : 1;
      cols[ci].push(cards[i]);
      hs[ci] += cardHeight(cards[i].items) + CARD_GAP;
    }
    var colW = Math.floor((cw - COL_GAP) / 2);
    var views = [];
    for (var k = 0; k < 2; k++) {
      var y = 0;
      for (var j = 0; j < cols[k].length; j++) {
        var cv = drawCard(c, k * (colW + COL_GAP), y, colW, cols[k][j]);
        if (cv) views.push(cv);
        y += cardHeight(cols[k][j].items) + CARD_GAP;
      }
    }
    p.view.addSubview_(c);
    MENU.content = c;
    // Chuyển tab: nội dung trượt nhẹ + thẻ hiện so le.
    try {
      if (slideDir) caAnim(c, "transform.translation.x", slideDir, 0, 0.22, "easeOut", "delta.content");
      for (var q = 0; q < views.length; q++) {
        (function (view, idx) {
          try { view.setAlpha_(0); } catch (eA) {}
          after(0.03 + idx * 0.045, guard("menu.reveal", function () {
            try { view.setAlpha_(1); } catch (eB) {}
            fadeSlide(view, 0, 8, 0.26);
          }));
        })(views[q], q);
      }
    } catch (eR) {}
    MENU.slideDir = slideDir || 0;
  }

  function refreshContent(slideDir) {
    if (!st.panel) return;
    if (MENU.content) { try { MENU.content.removeFromSuperview(); } catch (e) {} MENU.content = null; }
    buildContent(slideDir);
  }

  function panelIntro() {
    var p = st.panel;
    if (!p) return;
    try {
      // Model giữ giá trị cuối (alpha 1, transform gốc) — animation chỉ là pha vào.
      p.view.setTransform_([1, 0, 0, 1, 0, 0]);
      p.view.setAlpha_(1);
      caAnim(p.view, "opacity", 0, 1, 0.22, "easeOut", "delta.inFade");
      caAnim(p.view, "transform.translation.y", 12, 0, 0.26, "easeOut", "delta.inSlide");
      caAnim(p.view, "transform.scale", 0.96, 1, 0.28, "easeOut", "delta.inScale");
    } catch (e) {}
  }

  function panelOut(done) {
    var p = st.panel;
    if (!p) { if (done) done(); return; }
    try {
      caAnim(p.view, "opacity", 1, 0, 0.14, "easeIn", "delta.outFade");
      caAnim(p.view, "transform.scale", 1, 0.97, 0.14, "easeIn", "delta.outScale");
    } catch (e) {}
    after(0.14, guard("menu.out", function () {
      if (st.open) return;
      try { p.view.setAlpha_(1); } catch (eA) {}
      try { p.view.removeFromSuperview(); } catch (e2) {}
    }));
  }

  // Nút Δ: viên kim cương vát góc, vòng sáng nhấp thở, glyph Δ + nhãn FFVN.
  function buildButton() {
    var size = optSize();
    var alpha = optOpacity() / 100;
    var v = cls("UIView").alloc().initWithFrame_([0, 0, size, size]);
    if (!v) return null;
    v.setTag_(TAG + 1);
    v.setUserInteractionEnabled_(true);
    v.setBackgroundColor_(clearColor());
    var lay = v.layer();
    lay.setShadowColor_(rgb(0, 0, 0, 1).CGColor());
    lay.setShadowOpacity_(0.5);
    lay.setShadowRadius_(10);
    lay.setShadowOffset_([0, 3]);
    lay.setMasksToBounds_(false);
    if (!plate(v, size, size, Math.round(size * 0.28), Math.round(size * 0.28),
               rgb(0.045, 0.05, 0.07, alpha), rgb(ACCENT[0], ACCENT[1], ACCENT[2], 0.95), 2)) {
      v.setBackgroundColor_(rgb(0.045, 0.05, 0.07, alpha));
      v.layer().setCornerRadius_(size / 2);
      v.layer().setBorderWidth_(2);
      v.layer().setBorderColor_(rgb(ACCENT[0], ACCENT[1], ACCENT[2], 0.95).CGColor());
    }

    // Vòng thở quanh nút: tấm vát góc cùng ngôn ngữ Δ, nhấp nhẹ theo nhịp.
    try {
      var halo = cls("CAShapeLayer").layer();
      var hp = chamferPath(size + 12, size + 12, Math.round(size * 0.28) + 4, Math.round(size * 0.28) + 4);
      if (halo && hp) {
        halo.setFrame_([-6, -6, size + 12, size + 12]);
        halo.setPath_(hp.CGPath());
        halo.setFillColor_(clearColor().CGColor());
        halo.setStrokeColor_(rgb(ACCENT[0], ACCENT[1], ACCENT[2], 0.55).CGColor());
        halo.setLineWidth_(1.2);
        v.layer().insertSublayer_atIndex_(halo, 0);
        var A = cls("CABasicAnimation"), N = cls("NSNumber");
        if (A && N) {
          var a1 = A.animationWithKeyPath_("transform.scale");
          a1.setFromValue_(N.numberWithDouble_(1));
          a1.setToValue_(N.numberWithDouble_(1.22));
          a1.setDuration_(2.2);
          a1.setRemovedOnCompletion_(false);
          a1.setRepeatCount_(1e9);
          halo.addAnimation_forKey_(a1, "delta.haloScale");
          var a2 = A.animationWithKeyPath_("opacity");
          a2.setFromValue_(N.numberWithDouble_(0.6));
          a2.setToValue_(N.numberWithDouble_(0));
          a2.setDuration_(2.2);
          a2.setRemovedOnCompletion_(false);
          a2.setRepeatCount_(1e9);
          halo.addAnimation_forKey_(a2, "delta.haloFade");
        }
      }
    } catch (eRing) {}

    var d = textLabel("Δ", Math.round(size * 0.50), rgb(1, 1, 1, 1), null, 1, true);
    if (d) { d.setFrame_([0, Math.round(size * 0.06), size, Math.round(size * 0.54)]); v.addSubview_(d); }
    var sub = textLabel("FFVN", Math.max(7, Math.round(size * 0.17)), rgb(1.0, 0.56, 0.36, 1), "Menlo-Bold", 1);
    if (sub) { sub.setFrame_([0, Math.round(size * 0.60), size, Math.round(size * 0.22)]); v.addSubview_(sub); }

    var b = { view: v, w: size, h: size, x: 0, y: 0, placed: false };
    addGesture(v, "pan", panHandler("btn"));
    addGesture(v, "tap", tapHandler(function () { popAnim(v, 1.10, 0.2); togglePanel(); }));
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
    try { if (MENU.paintStatus) MENU.paintStatus(text); } catch (eS) {}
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
      var framed = installFrameHook();
      ESP.timer = framed ? null : startFrameLoop();
      setStatus("ESP: đang chạy");
      logd("DeltaFFVN: ESP on fGame=" + ESP.fGame + " mList=" + ESP.mList + " mLocal=" + ESP.mLocal +
          " mPos=" + ESP.mPos + " mPosE=" + ESP.mPosE + " mCam=" + ESP.mCamMain + " mFov=" + ESP.mFov +
          " mW2S=" + ESP.mW2S + " mHP=" + ESP.mHP + " frameHook=" + (framed ? "yes" : "no"));
      return true;
    } catch (e) { setStatus("ESP: lỗi " + errText(e)); logd("DeltaFFVN: ESP start: " + errText(e)); return false; }
  }

  function espStop() {
    ESP.on = false;
    setStatus("ESP: tắt");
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

  // Unity (UnityFramework) gọi -[UnityAppController repaintDisplayLink] mỗi khung hình.
  // Hook vào đó để ESP vẽ đúng nhịp khung của game (cùng ma trận camera mà game vừa dùng),
  // thay vì timer rời rạc nên không còn lệch pha / rung khi camera xoay.
  function installFrameHook() {
    if (ESP.frameHooked) return ESP.frameHookOK;
    ESP.frameHooked = true;
    var ok = false;
    try {
      ok = hook("UnityAppController", "repaintDisplayLink", function (self, orig) {
        var r = orig();
        try { if (ESP.on) espTick(); } catch (e) {}
        return r;
      });
    } catch (e) {}
    ESP.frameHookOK = !!ok;
    return ESP.frameHookOK;
  }

  // Vòng vẽ: timer 8 ms (125 Hz). Tick chỉ chiếu lại (rất nhẹ); phần nặng đọc game làm mỗi 33 ms.
  function startFrameLoop() {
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
      var lead = clamp((now - t.t) / 1000 + 0.02, 0, 0.12);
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
      var heavy = !(now - (ESP.lastRead || 0) < 20);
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
    buildContent(0);
    if (MENU.foot) {
      try { MENU.foot.setText_(ESP.status || (featureOn("esp") ? "ESP: đang chạy" : "ESP: tắt")); } catch (eF) {}
      try { if (MENU.paintStatus) MENU.paintStatus(ESP.status || (featureOn("esp") ? "ESP: đang chạy" : "ESP: tắt")); } catch (eF2) {}
    }
    positionPanel();
    panelIntro();
    if (st.btn && attached(st.btn.view)) {
      try { win.bringSubviewToFront_(st.btn.view); } catch (e) {}
    }
  }

  function closePanel() {
    st.open = false;
    panelOut();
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
