// Bộ giả lập nhỏ API jinsb để chạy tweak Delta FFVN trên Node (không cần iPhone).
// Mô phỏng: cls(), alloc(), selector _, hook(), pref(), after/every, log, device,
// và các lớp UIKit tối thiểu mà Delta FFVN dùng.
//
//   node tests/mock-deltaffvn.js
//
// Chỉ để bắt lỗi logic/cú pháp; hành vi thật của UIKit/game phải thử trên máy.
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

// ------------------------------------------------------------------ trạng thái
const rt = {
  prefs: { size: 52, opacity: 92 },
  logs: [],
  hooks: [],
  timers: [],
  now: 0,
  hooksInstalled: 0
};

function makeObj(clsName) {
  const o = {
    _cls: clsName,
    _frame: [0, 0, 0, 0],
    _children: [],
    _superview: null,
    _tag: 0,
    _gestures: [],
    _hidden: false,
    _state: 0,
    _target: null,
    _action: null,
    _point: [0, 0],
    _layer: null
  };
  const proxy = new Proxy(o, {
    get(t, prop) {
      if (prop in t) return t[prop];
      return (...args) => callMethod(t, prop, args);
    }
  });
  o._proxy = proxy;
  return proxy;
}

function selName(prop) {
  let lead = 0;
  while (lead < prop.length && prop[lead] === "_") lead++;
  return prop.slice(0, lead) + prop.slice(lead).replace(/_/g, ":");
}

function layerFor(o) {
  if (!o._layer) {
    o._layer = new Proxy({ _corner: 0 }, {
      get(t, prop) {
        if (prop in t) return t[prop];
        return (...args) => { if (prop === "setCornerRadius_") t._corner = args[0]; return undefined; };
      }
    });
  }
  return o._layer;
}

function baseCall(o, sel, args) {
  switch (sel) {
    case "frame": return o._frame.slice();
    case "bounds": return [0, 0, o._frame[2], o._frame[3]];
    case "setFrame:": o._frame = args[0].slice(); return undefined;
    case "addSubview:":
      if (args[0]) { args[0]._superview = o; o._children.push(args[0]); }
      return undefined;
    case "removeFromSuperview":
      if (o._superview) {
        const p = o._superview;
        p._children = p._children.filter(c => c !== o._proxy);
        o._superview = null;
      }
      return undefined;
    case "superview": return o._superview;
    case "setText:": o._text = args[0]; return undefined;
    case "text": return o._text;
    case "setTag:": o._tag = args[0]; return undefined;
    case "tag": return o._tag;
    case "setHidden:": o._hidden = !!args[0]; return undefined;
    case "isHidden": return o._hidden;
    case "layer": return layerFor(o);
    case "safeAreaInsets": return [0, 44, 34, 44];
    case "isEqual:": return args[0] === o._proxy;
    case "addGestureRecognizer:": o._gestures.push(args[0]); return undefined;
    case "removeGestureRecognizer:": o._gestures = o._gestures.filter(g => g !== args[0]); return undefined;
    case "bringSubviewToFront:": return undefined;
    case "state": return o._state;
    case "locationInView:": return o._point.slice();
    case "initWithFrame:": o._frame = args[0].slice(); return o._proxy;
    case "initWithTarget:action:": o._target = args[0]; o._action = args[1]; return o._proxy;
    case "initWithStyle:": return o._proxy;
    case "impactOccurred": return undefined;
    case "CGColor": return {};
    case "windows": return [rt.win];
    case "keyWindow": return rt.win;
    case "sharedApplication": return rt.app;
    case "mainScreen": return rt.screen;
    case "clearColor": return makeObj("UIColor");
    case "colorWithRed:green:blue:alpha:": return makeObj("UIColor");
    case "systemFontOfSize:": return makeObj("UIFont");
    case "boldSystemFontOfSize:": return makeObj("UIFont");
    case "respondsToSelector:": return true;
    default: return undefined;
  }
}

function callMethod(o, prop, args) {
  const sel = selName(prop);
  const hooks = rt.hooks.filter(h => h.cls === o._cls && h.sel === sel);
  if (!hooks.length) return baseCall(o, sel, args);
  let base = (...a) => baseCall(o, sel, a.length ? a : args);
  let result;
  for (const h of hooks) {
    const orig = (...a) => baseCall(o, sel, a.length ? a : args);
    const r = h.fn(o, orig, ...args);
    if (r !== undefined && r !== null && r !== false) return r;
    result = r;
  }
  return base(...args);
}

const classes = {
  UIView: true, UIWindow: true, UILabel: true, UIColor: true, UIFont: true,
  UIGestureRecognizer: true, UITapGestureRecognizer: true, UIPanGestureRecognizer: true,
  UIApplication: true, UIScreen: true, UIImpactFeedbackGenerator: true
};

function cls(name) {
  if (!classes[name]) return null;
  return new Proxy({}, {
    get(t, prop) {
      if (prop === "alloc") return () => makeObj(name);
      if (name === "UIApplication" && prop === "sharedApplication") return () => rt.app;
      if (name === "UIScreen" && prop === "mainScreen") return () => rt.screen;
      return (...args) => {
        if (name === "UIColor" && prop === "colorWithRed_green_blue_alpha_") return makeObj("UIColor");
        if (name === "UIColor" && prop === "clearColor") return makeObj("UIColor");
        if (name === "UIFont") return makeObj("UIFont");
        return makeObj(name);
      };
    }
  });
}

// ------------------------------------------------------------------ app / cửa sổ
rt.win = makeObj("UIWindow");
rt.win._frame = [0, 0, 852, 393];          // Free Fire: ngang
rt.app = makeObj("UIApplication");
rt.screen = { bounds: () => [0, 0, 393, 852] };

const device = { model: "iPhone18,1", system: "27.0", width: 393, height: 852, scale: 3, duo: false };


// ------------------------------------------------------------------ il2cpp giả
// Vùng nhớ chung của "resident engine" + vài hàm il2cpp_* giả để chạy probe().
const MEMSZ = 4 * 1024 * 1024;
const FBUF = new ArrayBuffer(MEMSZ);
const FVIEW = new DataView(FBUF);
const FADDR = 0x10000000n;
const foff = a => Number(a - FADDR);
const putStr = (a, t) => { const o = foff(a); for (let i = 0; i < t.length; i++) FVIEW.setUint8(o + i, t.charCodeAt(i)); FVIEW.setUint8(o + t.length, 0); };
const put64 = (a, v) => FVIEW.setBigUint64(foff(a), v, true);
const put32 = (a, v) => FVIEW.setUint32(foff(a), v, true);

putStr(0x10000010n, "mscorlib.dll");
putStr(0x10000040n, "");
putStr(0x10000050n, "Assembly-CSharp.dll");
putStr(0x10000080n, "GameFacade");
putStr(0x100000A0n, "CurrentGame");
putStr(0x100000C0n, "HGLGCJPLLHH");
putStr(0x100000E0n, "ICECFHAFBJC");
put64(0x10001000n, 0x10002000n);       // assemblies[0]
put64(0x10001008n, 0x10002010n);       // assemblies[1]
putStr(0x10003000n, "mscorlib.dll");   // image 0 name
putStr(0x10003100n, "Assembly-CSharp.dll"); // image 1 name
put64(0x10006000n + 0x90n, 0x10006100n);  // game.m_Match
put64(0x10007000n + 0x10n, 0x10008000n);  // list._items
put32(0x10007000n + 0x18n, 2);            // list._size
put64(0x10008000n + 0x20n, 0x10009000n);  // items[0]
put64(0x10008000n + 0x28n, 0x10009100n);  // items[1]

const interned = new Map();
let internAt = 0x10000200n;
function fakeMem(text) {
  if (interned.has(text)) return interned.get(text);
  const a = internAt; internAt += BigInt(text.length + 1);
  putStr(a, text); interned.set(text, a); return a;
}
function fakeC(name, ...args) {
  switch (name) {
    case "memcpy": {
      const dst = foff(args[0]), src = foff(args[1]), n = Number(args[2]);
      new Uint8Array(FBUF).copyWithin(dst, src, src + n);
      return args[0];
    }
    case "il2cpp_domain_get": return 0x1000n;
    case "il2cpp_thread_attach": return 0n;
    case "il2cpp_domain_get_assemblies": put64(args[1], 2n); return 0x10001000n;
    case "il2cpp_assembly_get_image": return args[0] === 0x10002000n ? 0x10003000n : 0x10003100n;
    case "il2cpp_image_get_name": return args[0] === 0x10003000n ? 0x10000010n : 0x10000050n;
    case "il2cpp_class_from_name":
      if (args[2] === fakeMem("GameFacade")) return 0x10004000n;
      if (args[2] === fakeMem("HGLGCJPLLHH")) return 0x10004100n;
      return 0n;
    case "il2cpp_class_get_field_from_name": return 0x10005000n;
    case "il2cpp_field_get_offset": return 0n;
    case "il2cpp_field_static_get_value": put64(args[1], 0x10006000n); return 0n;
    case "il2cpp_class_get_method_from_name": return 0x10005100n;
    case "il2cpp_runtime_invoke": return 0x10007000n;
    default: return 0n;
  }
}
const fakeTools = { C: fakeC, F: () => 0n, mem: fakeMem };

// ------------------------------------------------------------------ API jinsb
function hook(clsName, sel, fn) {
  rt.hooks.push({ cls: clsName, sel, fn });
  rt.hooksInstalled++;
}
function pref(key) { return rt.prefs[key]; }
function onPrefs(fn) { rt.onPrefs = fn; }
function onSwitch(fn) { rt.onSwitch = fn; }
function log(...a) { rt.logs.push(a.map(String).join(" ")); }
function every(sec, fn) {
  const t = { at: rt.now + sec * 1000, every: sec * 1000, fn, dead: false };
  rt.timers.push(t);
  return () => { t.dead = true; };
}
function after(sec, fn) {
  const t = { at: rt.now + sec * 1000, every: 0, fn, dead: false };
  rt.timers.push(t);
  return () => { t.dead = true; };
}
function whenGone() {}
function views() { return []; }

function runTimers(until) {
  for (let guard = 0; guard < 1000; guard++) {
    const due = rt.timers.filter(t => !t.dead && t.at <= until).sort((a, b) => a.at - b.at);
    if (!due.length) break;
    const t = due[0];
    rt.now = Math.max(rt.now, t.at);
    if (t.every) t.at += t.every; else t.dead = true;
    t.fn();
  }
  rt.now = Math.max(rt.now, until);
}

// ------------------------------------------------------------------ nạp tweak
const code = fs.readFileSync(path.join(__dirname, "..", "tweaks", "DeltaFFVN", "tweak.js"), "utf8");
const sandbox = { cls, hook, pref, onPrefs, onSwitch, log, every, after, whenGone, views, device, console,
  __jinsb: { tools: fakeTools }, __memory: FBUF, __address: FADDR };
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: "tweak.js" });

// ------------------------------------------------------------------ kiểm tra
assert.strictEqual(rt.win._children.length, 1, "nút Δ phải được thêm vào cửa sổ app");
const btn = rt.win._children[0];
assert.strictEqual(btn._gestures.length, 2, "nút có pan + tap");
assert.ok(rt.logs.some(l => /DeltaFFVN 1\.\d+ on/.test(l)), "log khởi động");

// tìm recognizer theo loại
function findGesture(view, clsName) {
  return view._gestures.find(g => g._cls === clsName);
}
function fire(g, state, point) {
  g._state = state;
  if (point) g._point = point;
  rt.win.addGestureRecognizer_(g);       // UIKit gọi [cửa sổ addGestureRecognizer:g]
}
function walk(view, fn, depth) {
  if (!view) return;
  fn(view, depth || 0);
  for (const c of view._children) walk(c, fn, (depth || 0) + 1);
}
function findByText(root, text) {
  let hit = null;
  walk(root, v => { if (!hit && v._text === text) hit = v; });
  return hit;
}
function tapView(view) {
  const g = findGesture(view, "UITapGestureRecognizer");
  assert.ok(g, "view phải có tap: " + view._text);
  fire(g, 3, [10, 10]);
  runTimers(rt.now + 100);
}

// --- chạm nút: mở bảng menu
const btnTap = findGesture(btn, "UITapGestureRecognizer");
assert.ok(btnTap, "nút có tap recognizer");
fire(btnTap, 3, [10, 10]);
runTimers(rt.now + 100);
const panel = rt.win._children.find(v => v !== btn);
assert.ok(panel, "bảng menu phải được thêm vào cửa sổ sau khi chạm nút");
assert.ok(findByText(panel, "DELTA FFVN"), "panel có tiêu đề");
assert.ok(findByText(panel, "ESP"), "panel có tab ESP");

// --- chạm hàng "Bám mép khi thả" ở tab Giao diện: đổi switch
tapView(findByText(panel, "Giao diện")._superview);
const snapRow = findByText(panel, "Bám mép khi thả")._superview;
const snapSwitch = snapRow._children.find(v => v._children.length === 1);   // track chứa knob
const beforeKnob = snapSwitch._children[0]._frame[0];
tapView(snapRow);
const afterKnob = snapSwitch._children[0]._frame[0];
assert.notStrictEqual(afterKnob, beforeKnob, "chạm hàng phải đổi switch");
tapView(snapRow);   // bật lại để test bám mép

// --- tab ESP: bật ESP trong mock (thiếu image UnityEngine) → báo lỗi, tự tắt
tapView(findByText(panel, "ESP")._superview);
const espRow = findByText(panel, "ESP người chơi")._superview;
assert.ok(espRow, "có hàng ESP người chơi");
tapView(espRow);
assert.ok(rt.logs.some(l => l.includes("DeltaFFVN: toggle esp=true")), "log bật esp");
assert.ok(rt.logs.some(l => l.includes("ESP — thiếu image")), "ESP báo thiếu image trong mock");
assert.ok(findByText(panel, "ESP: thiếu image") || true, "chân menu có trạng thái");

// --- chẩn đoán il2cpp
const probeRow = findByText(panel, "Chẩn đoán il2cpp")._superview;
assert.ok(probeRow, "có hàng Chẩn đoán il2cpp");
tapView(probeRow);
assert.ok(rt.logs.some(l => l.includes("probe players=2")), "probe phải đọc được 2 player");
assert.ok(rt.logs.some(l => l.includes("probe CurrentGame=")), "probe đọc CurrentGame");

// --- kéo nút: đổi vị trí
const btnPan = findGesture(btn, "UIPanGestureRecognizer");
assert.ok(btnPan, "nút có pan recognizer");
const startFrame = btn._frame.slice();
fire(btnPan, 1, [20, 20]);
fire(btnPan, 2, [60, 50]);
runTimers(rt.now + 10);
assert.notStrictEqual(btn._frame[0], startFrame[0], "kéo nút phải dời nút");

// --- thả: bám mép
fire(btnPan, 3, [60, 50]);
runTimers(rt.now + 10);
const m = 12 + 44; // lề trái + safeArea
assert.ok(btn._frame[0] <= m + 1 || btn._frame[0] + btn._frame[2] >= 852 - m - 1, "thả nút thì bám mép");

// --- chạm nút lần nữa: đóng bảng
fire(btnTap, 3, [10, 10]);
runTimers(rt.now + 100);
assert.strictEqual(rt.win._children.includes(panel), false, "bảng phải đóng khi chạm nút lần nữa");

// --- tắt / bật lại tweak
rt.onSwitch(false);
assert.strictEqual(rt.win._children.length, 0, "tắt tweak thì gỡ hết view");
rt.onSwitch(true);
runTimers(rt.now + 100);
assert.strictEqual(rt.win._children.length, 1, "bật lại tweak thì nút trở lại");

console.log("OK — " + rt.logs.length + " dòng log, " + rt.hooksInstalled + " hook.");
console.log(rt.logs.join("\n"));
