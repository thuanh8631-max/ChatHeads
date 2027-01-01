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

  var VERSION = "1.6";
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
  function logOnce(key, msg) { if (logged[key]) return; logged[key] = true; log(msg); }
  // Lỗi trong callback after/every bị jinsb nuốt, nên tự bắt và ghi lại dưới dạng log của tweak.
  function guard(what, fn) {
    return function () {
      try { return fn.apply(null, arguments); }
      catch (e) { log("DeltaFFVN: " + what + ": " + errText(e)); }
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

  function buildSwitch(on) {
    var track = cls("UIView").alloc().initWithFrame_([0, 0, 44, 26]);
    if (!track) return null;
    track.setBackgroundColor_(on ? rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1) : rgb(0.22, 0.24, 0.29, 1));
    track.layer().setCornerRadius_(13);
    var knob = cls("UIView").alloc().initWithFrame_([on ? 20 : 2, 2, 22, 22]);
    if (!knob) return null;
    knob.setBackgroundColor_(rgb(1, 1, 1, 1));
    knob.layer().setCornerRadius_(11);
    track.addSubview_(knob);
    return { track: track, knob: knob };
  }

  function buildRow(feat, y, w) {
    var row = cls("UIView").alloc().initWithFrame_([0, y, w, ROW_H]);
    if (!row) return null;
    row.setBackgroundColor_(rgb(1, 1, 1, 0.05));
    row.setUserInteractionEnabled_(true);
    row.layer().setCornerRadius_(10);

    var title = makeLabel(feat.title, 14, rgb(0.95, 0.96, 0.98, 1), true, 0);
    if (title) { title.setFrame_([12, 5, w - 72, 20]); row.addSubview_(title); }
    var desc = makeLabel(feat.desc || "", 11, rgb(0.58, 0.62, 0.70, 1), false, 0);
    if (desc) { desc.setFrame_([12, 22, w - 72, 16]); row.addSubview_(desc); }

    var sw = buildSwitch(featureOn(feat.key));
    if (sw) { sw.track.setFrame_([w - 56, 9, 44, 26]); row.addSubview_(sw.track); }

    addGesture(row, "tap", tapHandler(function () { toggleFeature(feat.key); }));
    return { view: row, key: feat.key, track: sw ? sw.track : null, knob: sw ? sw.knob : null };
  }

  function buildButton() {
    var size = clamp(Math.round(numberValue(pref("size"), 52)), 40, 84);
    var alpha = clamp(numberValue(pref("opacity"), 92), 40, 100) / 100;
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

  function buildPanel() {
    var n = FEATURES.length;
    var w = clamp(Math.round(st.sw * 0.55), 260, 340);
    w = Math.min(w, Math.max(240, st.sw - 32));
    var rowsH = n * ROW_H + Math.max(0, n - 1) * ROW_GAP;
    var h = PAD * 2 + HEADER_H + 8 + rowsH + 8 + FOOT_H;

    var v = cls("UIView").alloc().initWithFrame_([0, 0, w, h]);
    if (!v) return null;
    v.setTag_(TAG + 2);
    v.setBackgroundColor_(rgb(0.07, 0.08, 0.11, 0.97));
    v.setUserInteractionEnabled_(true);
    var lay = v.layer();
    lay.setCornerRadius_(18);
    lay.setBorderWidth_(1.5);
    lay.setBorderColor_(rgb(ACCENT[0], ACCENT[1], ACCENT[2], 0.45).CGColor());
    lay.setShadowColor_(rgb(0, 0, 0, 1).CGColor());
    lay.setShadowOpacity_(0.55);
    lay.setShadowRadius_(18);
    lay.setShadowOffset_([0, 6]);
    lay.setMasksToBounds_(false);

    // Đầu bảng: tên + dòng phụ + nút đóng. Kéo đầu bảng để dời cả bảng.
    var header = cls("UIView").alloc().initWithFrame_([PAD, PAD, w - PAD * 2, HEADER_H]);
    if (!header) return null;
    header.setBackgroundColor_(clearColor());
    header.setUserInteractionEnabled_(true);
    v.addSubview_(header);

    var title = makeLabel("Δ DELTA FFVN", 17, rgb(1, 1, 1, 1), true, 0);
    if (title) { title.setFrame_([2, 2, w - PAD * 2 - 46, 22]); header.addSubview_(title); }
    var sub = makeLabel("Menu nổi cho Free Fire VN", 11, rgb(0.60, 0.64, 0.72, 1), false, 0);
    if (sub) { sub.setFrame_([2, 24, w - PAD * 2 - 46, 16]); header.addSubview_(sub); }

    var close = cls("UIView").alloc().initWithFrame_([w - PAD * 2 - 34, 4, 32, 32]);
    if (close) {
      close.setBackgroundColor_(rgb(1, 1, 1, 0.08));
      close.setUserInteractionEnabled_(true);
      close.layer().setCornerRadius_(16);
      var xl = makeLabel("✕", 16, rgb(0.85, 0.87, 0.92, 1), true, 1);
      if (xl) { xl.setFrame_([0, 0, 32, 32]); close.addSubview_(xl); }
      header.addSubview_(close);
      addGesture(close, "tap", tapHandler(function () { closePanel(); }));
    }
    addGesture(header, "pan", panHandler("panel"));

    var rows = [];
    var y = PAD + HEADER_H + 8;
    for (var i = 0; i < n; i++) {
      var r = buildRow(FEATURES[i], y, w - PAD * 2);
      if (r) { v.addSubview_(r.view); rows.push(r); }
      y += ROW_H + ROW_GAP;
    }

    var foot = makeLabel("Tính năng game (ESP, aim…) sẽ được thêm sau.", 11, rgb(0.50, 0.53, 0.60, 1), false, 1);
    if (foot) {
      foot.setFrame_([PAD, PAD + HEADER_H + 8 + rowsH + 8, w - PAD * 2, FOOT_H]);
      v.addSubview_(foot);
    }

    return { view: v, w: w, h: h, x: 0, y: 0, rows: rows, foot: foot };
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
    if (!st.panel) return;
    for (var i = 0; i < st.panel.rows.length; i++) {
      var r = st.panel.rows[i];
      if (!r.track || !r.knob) continue;
      var on = featureOn(r.key);
      try {
        r.track.setBackgroundColor_(on ? rgb(ACCENT[0], ACCENT[1], ACCENT[2], 1) : rgb(0.22, 0.24, 0.29, 1));
        r.knob.setFrame_([on ? 20 : 2, 2, 22, 22]);
      } catch (e) {}
    }
  }
  // Dòng trạng thái ở chân bảng menu: thấy ngay ESP đang dừng ở đâu, không cần xem log.
  function setStatus(text) {
    ESP.status = text;
    if (st.panel && st.panel.foot) { try { st.panel.foot.setText_(text); } catch (e) {} }
  }

  function toggleFeature(key) {
    var d = featureDef(key);
    if (!d) return;
    var on = !featureOn(key);
    st.feat[key] = on;
    log("DeltaFFVN: toggle " + key + "=" + on);
    try { if (typeof d.apply === "function") d.apply(on); } catch (e) { log("DeltaFFVN: " + key + ": " + errText(e)); }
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
      if (!il) { log("DeltaFFVN: probe — không có __jinsb.tools/__memory (cần jinsb 2.4+ resident engine)"); return; }
      var C = il.C, mem = il.t.mem;
      var dom = C("il2cpp_domain_get");
      C("il2cpp_thread_attach", dom);
      log("DeltaFFVN: probe domain=" + dom);
      var arr = C("il2cpp_domain_get_assemblies", dom, il.A(il.scr));
      var count = Number(il.dv.getBigUint64(il.scr, true));
      log("DeltaFFVN: probe assemblies=" + count);
      var image = 0n;
      for (var i = 0; i < count; i++) {
        var asm = rd64(arr + BigInt(i) * 8n);
        var img = C("il2cpp_assembly_get_image", asm);
        var nm = rdCStr(C("il2cpp_image_get_name", img), 80);
        if (i < 4) log("  img " + i + " " + nm);
        if (nm === "Assembly-CSharp.dll") image = img;
      }
      log("DeltaFFVN: probe image=" + image);
      if (!image) return;
      var gf = C("il2cpp_class_from_name", image, mem("COW"), mem("GameFacade"));
      log("DeltaFFVN: probe GameFacade=" + gf);
      if (!gf) return;
      var f = C("il2cpp_class_get_field_from_name", gf, mem("CurrentGame"));
      log("DeltaFFVN: probe field=" + f + " off=" + (f ? C("il2cpp_field_get_offset", f) : "-"));
      if (!f) return;
      C("il2cpp_field_static_get_value", f, il.A(il.scr));
      var game = il.dv.getBigUint64(il.scr, true);
      log("DeltaFFVN: probe CurrentGame=" + game);
      if (!game) return;
      var match = rd64(game + 0x90n);
      log("DeltaFFVN: probe m_Match=" + match);
      if (!match) return;
      var mc = C("il2cpp_class_from_name", image, mem("COW.GamePlay"), mem("HGLGCJPLLHH"));
      log("DeltaFFVN: probe HGLGCJPLLHH=" + mc);
      if (!mc) return;
      var m = C("il2cpp_class_get_method_from_name", mc, mem("ICECFHAFBJC"), 0n);
      log("DeltaFFVN: probe method=" + m);
      if (!m) return;
      var list = C("il2cpp_runtime_invoke", m, match, 0n, 0n);
      log("DeltaFFVN: probe list=" + list);
      if (!list) return;
      var items = rd64(list + 0x10n);
      var size = rd32(list + 0x18n);
      log("DeltaFFVN: probe players=" + size + " items=" + items);
      for (var j = 0; j < Math.min(size, 8); j++) {
        log("  player " + j + " = " + rd64(items + 0x20n + BigInt(j) * 8n));
      }
      if (size > 0) {
        var p0 = rd64(items + 0x20n);
        log("  player0 name=" + rdIlStr(rd64(p0 + 0x510n)));
        var pc = C("il2cpp_class_from_name", image, mem("COW.GamePlay"), mem("Player"));
        var mhp = pc ? C("il2cpp_class_get_method_from_name", pc, mem("get_CurHP"), 0n) : 0n;
        var hb = mhp ? C("il2cpp_runtime_invoke", mhp, p0, 0n, 0n) : 0n;
        log("  player0 hp=" + (hb ? boxI32(hb) : "-"));
        var lp = C("il2cpp_class_get_method_from_name", mc, mem("GMHLCAIBAPK"), 0n);
        var lpb = lp ? C("il2cpp_runtime_invoke", lp, match, 0n, 0n) : 0n;
        log("  local=" + (lpb || 0n));
      }
    } catch (e) { log("DeltaFFVN: probe error " + errText(e)); }
  }


  // ---------------- ESP ----------------
  // Mỗi vòng: GameFacade.CurrentGame (static 0x0) -> MatchGame.m_Match (0x90) -> HGLGCJPLLHH
  // -> ICECFHAFBJC() ra List<Player>; mỗi Player: transform ở 0x58 (Entity.m_CachedTransform),
  // tên ở 0x510 (OriginalNickName), HP qua get_CurHP(). Toạ độ màn hình lấy từ
  // Camera.main.WorldToScreenPoint (gọi bằng il2cpp_runtime_invoke), rồi vẽ khung bằng UIView.
  var ESP = {
    on: false, timer: null, root: null, boxes: [],
    fGame: 0n, mList: 0n, mPos: 0n, mCamMain: 0n, mFov: 0n, mW2S: 0n, mHP: 0n, mLocal: 0n
  };

  // Tìm class theo tên, thử lần lượt các namespace (tên trong dump có thể lệch).
  function findClass(img, namespaces, name) {
    for (var i = 0; i < namespaces.length; i++) {
      var c = IL.C("il2cpp_class_from_name", img, IL.t.mem(namespaces[i]), IL.t.mem(name));
      if (c) return c;
    }
    return 0n;
  }

  function espStart() {
    try {
      var il = initIl();
      if (!il) { setStatus("ESP: không có __jinsb.tools (cần jinsb 2.4+)"); log("DeltaFFVN: ESP — không có __jinsb.tools/__memory (cần jinsb 2.4+)"); return false; }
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
      if (!cs || !core) { setStatus("ESP: thiếu image " + (cs ? "core" : "cs")); log("DeltaFFVN: ESP — thiếu image cs=" + cs + " core=" + core); return false; }
      var gf = findClass(cs, ["COW", ""], "GameFacade");
      var mc = findClass(cs, ["COW.GamePlay", "COW", ""], "HGLGCJPLLHH");
      var pc = findClass(cs, ["COW.GamePlay", "COW", ""], "Player");
      var camc = findClass(core, ["", "UnityEngine"], "Camera");
      var trc = findClass(core, ["", "UnityEngine"], "Transform");
      if (!gf || !mc || !pc || !camc || !trc) {
        var miss = (!gf ? "GameFacade " : "") + (!mc ? "HGLGCJPLLHH " : "") + (!pc ? "Player " : "") +
                   (!camc ? "Camera " : "") + (!trc ? "Transform " : "");
        setStatus("ESP: thiếu class " + miss);
        log("DeltaFFVN: ESP — thiếu class: " + miss + "| gf=" + gf + " mc=" + mc + " pc=" + pc +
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
      if (!ESP.fGame || !ESP.mList || !ESP.mPos || !ESP.mCamMain || !ESP.mW2S) {
        setStatus("ESP: thiếu hàm");
        log("DeltaFFVN: ESP — thiếu hàm game=" + ESP.fGame + " list=" + ESP.mList + " pos=" + ESP.mPos +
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
      ESP.on = true;
      ESP.timer = every(0.15, espTick);
      setStatus("ESP: đang chạy");
      log("DeltaFFVN: ESP on fGame=" + ESP.fGame + " mList=" + ESP.mList + " mLocal=" + ESP.mLocal +
          " mPos=" + ESP.mPos + " mCam=" + ESP.mCamMain + " mFov=" + ESP.mFov +
          " mW2S=" + ESP.mW2S + " mHP=" + ESP.mHP);
      return true;
    } catch (e) { setStatus("ESP: lỗi " + errText(e)); log("DeltaFFVN: ESP start: " + errText(e)); return false; }
  }

  function espStop() {
    ESP.on = false;
    setStatus("ESP: tắt");
    if (ESP.timer) { try { ESP.timer(); } catch (e) {} ESP.timer = null; }
    if (ESP.root) { try { ESP.root.removeFromSuperview(); } catch (e2) {} }
    ESP.root = null;
    ESP.boxes = [];
  }

  function espBox(i) {
    while (ESP.boxes.length <= i) {
      var v = cls("UIView").alloc().initWithFrame_([0, 0, 0, 0]);
      if (!v) return null;
      v.setBackgroundColor_(clearColor());
      v.setUserInteractionEnabled_(false);
      v.setHidden_(true);
      var lay = v.layer();
      lay.setBorderWidth_(1.5);
      lay.setBorderColor_(rgb(1, 0.25, 0.2, 1).CGColor());
      lay.setMasksToBounds_(false);
      var lab = makeLabel("", 11, rgb(1, 1, 1, 1), true, 1);
      if (lab) { lab.setFrame_([0, -16, 0, 14]); v.addSubview_(lab); }
      if (ESP.root) ESP.root.addSubview_(v);
      ESP.boxes.push({ view: v, label: lab });
    }
    return ESP.boxes[i];
  }

  // In tóm tắt 1,5 giây/lần để biết ESP dừng ở đâu (game, match, danh sách, camera, số khung vẽ).
  function espSay(what) {
    var now = Date.now();
    if (now - (ESP.lastLog || 0) < 1500) return;
    ESP.lastLog = now;
    log("DeltaFFVN: ESP " + what);
    setStatus("ESP " + what);
  }

  function espHide(from) {
    for (var i = from; i < ESP.boxes.length; i++) {
      try { ESP.boxes[i].view.setHidden_(true); } catch (e) {}
    }
  }

  function espTick() {
    if (!ESP.on) return;
    try {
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
      C("il2cpp_field_static_get_value", ESP.fGame, il.A(il.scr));
      var game = il.dv.getBigUint64(il.scr, true);
      if (!game) { espHide(0); espSay("game=0"); return; }
      var match = rd64(game + 0x90n);
      if (!match) { espHide(0); espSay("match=0"); return; }
      var list = C("il2cpp_runtime_invoke", ESP.mList, match, 0n, 0n);
      if (!list) { espHide(0); espSay("list=0"); return; }
      var items = rd64(list + 0x10n);
      var n = rd32(list + 0x18n);
      if (!(n > 0)) { espHide(0); espSay("n=0"); return; }
      if (n > 60) n = 60;
      var cam = C("il2cpp_runtime_invoke", ESP.mCamMain, 0n, 0n, 0n);
      if (!cam) { espHide(0); espSay("cam=0 n=" + n); return; }
      var fov = 60;
      if (ESP.mFov) {
        var fb = C("il2cpp_runtime_invoke", ESP.mFov, cam, 0n, 0n);
        if (fb) fov = boxF32(fb) || 60;
      }
      var local = 0n;
      if (ESP.mLocal) { var lb = C("il2cpp_runtime_invoke", ESP.mLocal, match, 0n, 0n); if (lb) local = lb; }
      var scale = Math.max(1, Number(device.scale) || 3);
      var screenH = st.sh * scale;
      var tanHalf = Math.tan(fov * Math.PI / 360);
      if (!(tanHalf > 0.05)) tanHalf = 0.5;
      var drawn = 0;
      for (var i = 0; i < n; i++) {
        var pl = rd64(items + 0x20n + BigInt(i) * 8n);
        if (!pl) continue;
        if (local && pl === local) continue;
        var tr = rd64(pl + 0x58n);
        if (!tr) continue;
        var pb = C("il2cpp_runtime_invoke", ESP.mPos, tr, 0n, 0n);
        if (!pb) continue;
        var wx = boxF32(pb), wy = boxF32(pb, 4), wz = boxF32(pb, 8);
        il.dv.setFloat32(il.scr + 0x100, wx, true);
        il.dv.setFloat32(il.scr + 0x104, wy, true);
        il.dv.setFloat32(il.scr + 0x108, wz, true);
        il.dv.setInt32(il.scr + 0x120, 0, true);
        il.dv.setBigUint64(il.scr + 0x140, il.A(il.scr + 0x100), true);
        il.dv.setBigUint64(il.scr + 0x148, il.A(il.scr + 0x120), true);
        var sb = C("il2cpp_runtime_invoke", ESP.mW2S, cam, il.A(il.scr + 0x140), 0n);
        if (!sb) continue;
        var sx = boxF32(sb), sy = boxF32(sb, 4), sz = boxF32(sb, 8);
        if (!(sz > 0.05)) continue;
        var x = sx / scale;
        var y = st.sh - sy / scale;
        if (x < -80 || x > st.sw + 80 || y < -80 || y > st.sh + 80) continue;
        var hpx = 1.75 * screenH / (2 * tanHalf * sz);
        var hpt = hpx / scale;
        if (!(hpt > 4) || hpt > st.sh) continue;
        var wpt = Math.max(6, hpt * 0.42);
        var hp = 0;
        if (ESP.mHP) {
          var hb = C("il2cpp_runtime_invoke", ESP.mHP, pl, 0n, 0n);
          if (hb) hp = boxI32(hb);
        }
        if (ESP.mHP && hp <= 0) continue;
        var box = espBox(drawn);
        if (!box) break;
        var bx = x - wpt / 2, by = y - hpt;
        box.view.setFrame_([bx, by, wpt, hpt]);
        box.view.setHidden_(false);
        var nm = rdIlStr(rd64(pl + 0x510n));
        if (box.label) {
          box.label.setText_((nm || "?") + (hp > 0 ? " " + hp : ""));
          box.label.setFrame_([-wpt * 0.5, -16, wpt * 2, 14]);
          box.label.setHidden_(false);
        }
        drawn++;
      }
      espHide(drawn);
      espSay("game=" + game + " match=" + match + " n=" + n + " cam=" + cam + " drawn=" + drawn);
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
    log("DeltaFFVN " + VERSION + " on " + (device.model || "?") + " (iOS " + (device.system || "?") + ")" +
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
      var old = st.btn;
      var ox = old ? old.x : 0, oy = old ? old.y : 0;
      var wasPlaced = !!(old && old.placed);
      if (old && old.view) { try { old.view.removeFromSuperview(); } catch (e) {} }
      st.btn = null;
      st.btn = buildButton();
      if (st.btn) {
        st.btn.x = ox; st.btn.y = oy; st.btn.placed = wasPlaced;
        placeButton();
        if (st.win && !attached(st.btn.view)) st.win.addSubview_(st.btn.view);
      }
    } catch (e2) { logOnce("prefs", "DeltaFFVN: prefs: " + errText(e2)); }
  });

  onSwitch(function (on) {
    try { if (on) turnOn(); else turnOff(); } catch (e) { logOnce("switch", "DeltaFFVN: switch: " + errText(e)); }
  });

  // ---------------- bắt đầu ----------------
  try {
    log("DeltaFFVN " + VERSION + " loaded in " + (device.model || "?") + " (iOS " + (device.system || "?") + ")");
    turnOn();
  } catch (e) {
    log("DeltaFFVN: start: " + errText(e));
  }
})();
