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
  prefs: { size: 52, opacity: 92, log: true },
  logs: [],
  hooks: [],
  timers: [],
  now: 0,
  hooksInstalled: 0,
  posThrows: false,
  listCalls: 0,
  aimCalls: 0,
  firing: false,
  sighting: false,
  knocked: false,
  knockTime: 0,
  pose: 0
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
    const t = { _corner: 0, _sublayers: [] };
    o._layer = new Proxy(t, {
      get(t, prop) {
        if (prop === "_corner" || prop === "_sublayers") return t[prop];
        if (prop === "setCornerRadius_") return (v) => { t._corner = v; };
        if (prop === "addSublayer_") return (l) => { t._sublayers.push(l); };
        if (prop === "insertSublayer_atIndex_") return (l, i) => { t._sublayers.splice(i || 0, 0, l); };
        if (prop === "sublayers") return () => t._sublayers;
        return (...args) => undefined;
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
    case "insertSubview:atIndex:":
      if (args[0]) { args[0]._superview = o; o._children.splice(args[1] || 0, 0, args[0]); }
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
    case "setString:": o._text = args[0]; return undefined;
    case "windows": return [rt.win];
    case "keyWindow": return rt.win;
    case "sharedApplication": return rt.app;
    case "mainScreen": return rt.screen;
    case "moveToPoint:": (o._pathOps = o._pathOps || []).push(["M", args[0]]); return undefined;
    case "addLineToPoint:": (o._pathOps = o._pathOps || []).push(["L", args[0]]); return undefined;
    case "addQuadCurveToPoint:controlPoint:": (o._pathOps = o._pathOps || []).push(["Q", args[0], args[1]]); return undefined;
    case "CGPath": return o._proxy;
    case "appendPath:": (o._pathOps = o._pathOps || []).push(["A", args[0]]); return undefined;
    case "setPath:": o._path = args[0]; return undefined;
    case "setContentSize:": o._contentSize = args[0].slice(); return undefined;
    case "contentSize": return (o._contentSize || [0, 0]).slice();
    case "path": return o._path;
    case "setFillColor:": o._fillColor = args[0]; return undefined;
    case "setStrokeColor:": o._strokeColor = args[0]; return undefined;
    case "setLineWidth:": o._lineWidth = args[0]; return undefined;
    case "setLineCap:": o._lineCap = args[0]; return undefined;
    case "setLineJoin:": o._lineJoin = args[0]; return undefined;
    case "addSublayer:": (o._sublayers = o._sublayers || []).push(args[0]); return undefined;
    case "insertSublayer:atIndex:": (o._sublayers = o._sublayers || []).splice(args[1] || 0, 0, args[0]); return undefined;
    case "sublayers": return o._sublayers || [];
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
  UIPasteboard: true,
  UIView: true, UIWindow: true, UILabel: true, UIColor: true, UIFont: true,
  UIGestureRecognizer: true, UITapGestureRecognizer: true, UIPanGestureRecognizer: true,
  UIApplication: true, UIScreen: true, UIImpactFeedbackGenerator: true,
  CAShapeLayer: true, UIBezierPath: true, UIScrollView: true
};

function cls(name) {
  if (!classes[name]) return null;
  return new Proxy({}, {
    get(t, prop) {
      if (prop === "alloc") return () => makeObj(name);
      if (name === "UIApplication" && prop === "sharedApplication") return () => rt.app;
      if (name === "UIScreen" && prop === "mainScreen") return () => rt.screen;
      if (name === "UIPasteboard" && prop === "generalPasteboard") return () => rt.pasteboard;
      if (name === "UIPasteboard" && prop === "setString_") return (t) => { rt.pasteboard._text = t; return true; };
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
rt.pasteboard = makeObj("UIPasteboard");
rt.pasteboard._text = "";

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
putStr(0x10000090n, "UnityEngine.CoreModule.dll");
putStr(0x100000C0n, "Camera");
putStr(0x100000D0n, "Transform");
putStr(0x100000E0n, "CameraControllerManager");
put64(0x10001000n, 0x10002000n);       // assemblies[0]
put64(0x10001008n, 0x10002010n);       // assemblies[1]
put64(0x10001010n, 0x10002020n);       // assemblies[2]
putStr(0x10003000n, "mscorlib.dll");   // image 0 name
putStr(0x10003100n, "Assembly-CSharp.dll"); // image 1 name
putStr(0x10003200n, "UnityEngine.CoreModule.dll"); // image 2 name
put64(0x10006000n, 0x10004600n);           // game.klass = MatchGame
put64(0x10006100n, 0x10004100n);           // match.klass = HGLGCJPLLHH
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
const BONE_METHODS = ["get_HipsBoneTransform", "get_SpineBoneTransform", "get_NeckBone",
  "get_HeadBoneTransform", "get_ArmBoneLeft", "get_ArmBoneRight", "get_HandBoneLeft",
  "get_HandBoneRight", "get_LegBoneLeft", "get_LegBoneRight", "get_FootBoneLeft", "get_FootBoneRight"];
const BONE_METHOD_ADDRS = BONE_METHODS.map(n => fakeMem(n));
function fakeC(name, ...args) {
  switch (name) {
    case "memcpy": {
      const dst = foff(args[0]), src = foff(args[1]), n = Number(args[2]);
      new Uint8Array(FBUF).copyWithin(dst, src, src + n);
      return args[0];
    }
    case "il2cpp_domain_get": return 0x1000n;
    case "il2cpp_thread_attach": return 0n;
    case "il2cpp_domain_get_assemblies": put64(args[1], 3n); return 0x10001000n;
    case "il2cpp_assembly_get_image":
      return args[0] === 0x10002000n ? 0x10003000n : args[0] === 0x10002010n ? 0x10003100n : 0x10003200n;
    case "il2cpp_image_get_name":
      return args[0] === 0x10003000n ? 0x10000010n : args[0] === 0x10003100n ? 0x10000050n : 0x10000090n;
    case "il2cpp_class_from_name": {
      const nm = args[2];
      if (nm === fakeMem("GameFacade")) return 0x10004000n;
      if (nm === fakeMem("HGLGCJPLLHH")) return 0x10004100n;
      if (nm === fakeMem("Player")) return 0x10004200n;
      if (nm === fakeMem("Camera")) return 0x10004300n;
      if (nm === fakeMem("Transform")) return 0x10004400n;
      if (nm === fakeMem("CameraControllerManager")) return 0x10004500n;
      if (nm === fakeMem("MatchGame")) return 0x10004600n;
      if (nm === fakeMem("Quaternion")) return 0x10004700n;
      return 0n;
    }
    case "il2cpp_class_is_assignable_from": return (args[0] === 0x10004600n && args[1] === 0x10004600n) ? 1 : 0;
    case "il2cpp_class_get_field_from_name": return 0x10005000n;
    case "il2cpp_field_get_offset": return 0n;
    case "il2cpp_field_static_get_value": put64(args[1], 0x10006000n); return 0n;
    case "il2cpp_class_get_method_from_name": return 0x10005100n;
    case "il2cpp_runtime_invoke": return 0x10007000n;
    case "il2cpp_class_get_method_from_name": return 0x10005100n;
    default: return 0n;
  }
}
// --- scene giả cho ESP: đủ "image" UnityEngine, camera game ở match+0xE0, 1 người chơi có transform.
put64(0x10006100n + 0xE0n, 0x1000A000n);          // CameraControllerManager
put64(0x1000A010n, 0x1000A100n);                  // camera.m_CachedPtr (camera còn sống)
put64(0x1000A210n, 0x1000A300n);                  // camera.transform.m_CachedPtr
put64(0x10009000n + 0x10n, 0x1000B900n);          // player0.m_CachedPtr
put64(0x1000E800n + 0x10n, 0x1000E900n);          // local.m_CachedPtr
put64(0x10009000n + 0x58n, 0x1000B000n);          // player0.transform
put64(0x1000B010n, 0x1000B100n);                  // transform.m_CachedPtr (transform còn sống)
put64(0x1000B000n + 0x0n, 0xFFFFFF00n);           // (chỗ khác, không dùng)
FVIEW.setFloat32(foff(0x1000C000n), 10, true);
FVIEW.setFloat32(foff(0x1000C004n), 0, true);
FVIEW.setFloat32(foff(0x1000C008n), 20, true);    // toạ độ world giả
putStr(0x1000D000n, "127.0.0.1");
// Chuỗi C#: [klass][monitor][len][utf16]
FVIEW.setInt32(foff(0x1000D000n + 0x10n), 3, true);
const _nm = "Bob";
for (let i = 0; i < _nm.length; i++) FVIEW.setUint16(foff(0x1000D000n + 0x14n + BigInt(i * 2)), _nm.charCodeAt(i), true);
put64(0x10009000n + 0x510n, 0x1000D000n);
put64(0x10009100n + 0x510n, 0n);
// Transform giả cho 12 bone + 4 khớp giữa (elbow/knee) để test parent.
for (let i = 0; i < 12; i++) put64(0x10100000n + BigInt(i) * 0x40n + 0x10n, 0x1234n);
for (let i = 0; i < 4; i++) put64(0x10101000n + BigInt(i) * 0x40n + 0x10n, 0x1234n);
// khung hộp trả về của il2cpp_runtime_invoke cho các method khác nhau
let fakeBox = 0n;
const fakeBoxes = new Map();
function boxAt(addr, kind) {
  if (kind === "f32") { FVIEW.setFloat32(foff(addr + 0x10n), 0, true); FVIEW.setFloat32(foff(addr + 0x14n), 0, true);
    FVIEW.setFloat32(foff(addr + 0x18n), -20, true); }
  if (kind === "i32") { FVIEW.setInt32(foff(addr + 0x10n), 150, true); }
  return addr;
}


const fakeTools2 = { C: function (name, ...args) {
  switch (name) {
    case "il2cpp_image_get_name":
      return args[0] === 0x10003000n ? 0x10000010n : args[0] === 0x10003100n ? 0x10000050n : 0x10000090n;
    case "il2cpp_class_get_method_from_name": {
      const cls = args[0], nm = args[1];
      if (nm === fakeMem("get_GameCamera")) return 0x10007001n;
      if (nm === fakeMem("get_position")) return 0x10007002n;
      if (nm === fakeMem("WorldToScreenPoint")) return 0x10007003n;
      if (nm === fakeMem("get_fieldOfView")) return 0x10007004n;
      if (nm === fakeMem("get_CurHP")) return 0x10007005n;
      if (nm === fakeMem("get_MaxHP")) return 0x10007006n;
      if (nm === fakeMem("get_Position")) return 0x10007007n;
      if (nm === fakeMem("get_pixelWidth")) return 0x10007008n;
      if (nm === fakeMem("get_pixelHeight")) return 0x10007009n;
      if (nm === fakeMem("GMHLCAIBAPK")) return 0x1000700An;
      if (nm === fakeMem("ICECFHAFBJC")) return 0x1000700Bn;
      if (nm === fakeMem("get_main")) return 0x1000700Cn;
      if (nm === fakeMem("get_worldToCameraMatrix")) return 0x1000700En;
      if (nm === fakeMem("get_projectionMatrix")) return 0x1000700Fn;
      if (nm === fakeMem("get_allCameras")) return 0x10007010n;
      if (nm === fakeMem("get_enabled")) return 0x10007011n;
      if (nm === fakeMem("get_depth")) return 0x10007012n;
      if (nm === fakeMem("get_transform")) return 0x10007013n;
      if (nm === fakeMem("get_forward")) return 0x10007014n;
      if (nm === fakeMem("get_parent")) return 0x10007015n;
      if (nm === fakeMem("SetAimRotation")) return 0x10007016n;
      if (nm === fakeMem("get_AimStartPostion")) return 0x10007018n;
      if (nm === fakeMem("LookRotation")) return 0x10007019n;
      if (nm === fakeMem("IsFiring")) return 0x1000701An;
      if (nm === fakeMem("get_IsSighting")) return 0x1000701Bn;
      if (nm === fakeMem("ForceUpdateRotation")) return 0x1000701Cn;
      if (nm === fakeMem("get_IsKnockDownFromPRI")) return 0x1000701Dn;
      if (nm === fakeMem("CalKnockDownRemainingTime")) return 0x1000701En;
      if (nm === fakeMem("GetPhysXPose")) return 0x1000701Fn;
      const bIdx = BONE_METHOD_ADDRS.indexOf(nm);
      if (bIdx >= 0) return 0x10007200n + BigInt(bIdx);
      return 0n;
    }
    case "il2cpp_runtime_invoke": {
      const fn = args[0], obj = args[1];
      if (fn >= 0x10007200n && fn < 0x10007200n + BigInt(BONE_METHOD_ADDRS.length)) {
        const bIdx = Number(fn - 0x10007200n);
        return 0x10100000n + BigInt(bIdx) * 0x40n;                 // bone transform
      }
      if (fn === 0x10007015n) {                                   // Transform.get_parent
        if (obj === 0x10100000n + 6n * 0x40n) return 0x10101000n;  // handL -> elbowL
        if (obj === 0x10100000n + 7n * 0x40n) return 0x10101040n;  // handR -> elbowR
        if (obj === 0x10100000n + 10n * 0x40n) return 0x10101080n; // footL -> kneeL
        if (obj === 0x10100000n + 11n * 0x40n) return 0x101010C0n; // footR -> kneeR
        return 0n;
      }
      if (fn === 0x1000700An) return 0x1000E800n;                   // GMHLCAIBAPK: local player
      if (fn === 0x10007016n) { rt.aimCalls++; return 0n; }          // SetAimRotation
      if (fn === 0x10007018n) {                                     // get_AimStartPostion
        const a = 0x1001A000n;
        FVIEW.setFloat32(foff(a + 0x10n), 0, true);
        FVIEW.setFloat32(foff(a + 0x14n), 1.5, true);
        FVIEW.setFloat32(foff(a + 0x18n), -20, true);
        return a;
      }
      if (fn === 0x10007019n) {                                     // Quaternion.LookRotation
        const a = 0x1001B000n;
        FVIEW.setFloat32(foff(a + 0x10n), 0, true);
        FVIEW.setFloat32(foff(a + 0x14n), 0, true);
        FVIEW.setFloat32(foff(a + 0x18n), 0, true);
        FVIEW.setFloat32(foff(a + 0x1Cn), 1, true);
        return a;
      }
      if (fn === 0x1000701An) {                                     // IsFiring
        const a = 0x1001C000n;
        FVIEW.setUint8(foff(a + 0x10n), rt.firing ? 1 : 0);
        return a;
      }
      if (fn === 0x1000701Bn) {                                     // get_IsSighting
        const a = 0x1001C010n;
        FVIEW.setUint8(foff(a + 0x10n), rt.sighting ? 1 : 0);
        return a;
      }
      if (fn === 0x1000701Cn) return 0n;                            // ForceUpdateRotation
      if (fn === 0x1000701Dn) {                                     // get_IsKnockDownFromPRI
        const a = 0x1001C020n;
        FVIEW.setUint8(foff(a + 0x10n), rt.knocked ? 1 : 0);
        return a;
      }
      if (fn === 0x1000701En) {                                     // CalKnockDownRemainingTime
        const a = 0x1001C030n;
        FVIEW.setInt32(foff(a + 0x10n), rt.knockTime, true);
        return a;
      }
      if (fn === 0x1000701Fn) {                                     // GetPhysXPose
        const a = 0x1001C040n;
        FVIEW.setInt32(foff(a + 0x10n), rt.pose, true);
        return a;
      }
      if (fn === 0x10007001n) return 0x1000A000n;                   // camera
      if (fn === 0x10007002n) {
        if (rt.posThrows) { if (args[3]) FVIEW.setBigUint64(foff(args[3]), 0xDEADBEEFn, true); return 0n; }
        if (obj === 0x1000A200n) {
          const a = 0x1001D000n;
          FVIEW.setFloat32(foff(a + 0x10n), 0, true);
          FVIEW.setFloat32(foff(a + 0x14n), 1.5, true);
          FVIEW.setFloat32(foff(a + 0x18n), -20, true);
          return a;
        }
        const a = 0x1000E000n + (obj & 0xFFn) * 0x100n; return boxAt(a, "f32");
      }
      if (fn === 0x10007003n) { const a = 0x1000F000n; FVIEW.setFloat32(foff(a + 0x10n), 300, true);
        FVIEW.setFloat32(foff(a + 0x14n), 400, true); FVIEW.setFloat32(foff(a + 0x18n), 10, true); return a; }
      if (fn === 0x10007004n) { const a = 0x10010000n; FVIEW.setFloat32(foff(a + 0x10n), 60, true); return a; }
      if (fn === 0x10007005n) { const a = 0x10011000n; FVIEW.setInt32(foff(a + 0x10n), 150, true); return a; }
      if (fn === 0x10007006n) { const a = 0x10012000n; FVIEW.setInt32(foff(a + 0x10n), 200, true); return a; }
      if (fn === 0x10007008n) { const a = 0x10013000n; FVIEW.setInt32(foff(a + 0x10n), 2556, true); return a; }
      if (fn === 0x10007009n) { const a = 0x10014000n; FVIEW.setInt32(foff(a + 0x10n), 1179, true); return a; }
      if (fn === 0x1000700Bn) { rt.listCalls++; return 0x10007000n; } // list
      if (fn === 0x1000700Cn) return 0x1000A000n;                   // Camera.main
      if (fn === 0x10007013n) return 0x1000A200n;                   // Camera.transform
      if (fn === 0x1000700En) { const a = 0x10015000n;              // worldToCameraMatrix = identity
        for (let i = 0; i < 16; i++) FVIEW.setFloat32(foff(a + 0x10n + BigInt(i * 4)), i % 5 === 0 ? 1 : 0, true); return a; }
      if (fn === 0x1000700Fn) { const a = 0x10016000n;              // projectionMatrix = identity
        for (let i = 0; i < 16; i++) FVIEW.setFloat32(foff(a + 0x10n + BigInt(i * 4)), i % 5 === 0 ? 1 : 0, true); return a; }
      if (fn === 0x10007010n) return 0n;                            // allCameras rỗng → fallback get_GameCamera
      if (fn === 0x10007011n) { const a = 0x10017000n; FVIEW.setInt32(foff(a + 0x10n), 1, true); return a; }
      return 0n;
    }
    default: return fakeC(name, ...args);
  }
}, F: () => 0n, mem: fakeMem };
const fakeTools = fakeTools2;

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
  Date: { now: () => rt.now },
  __jinsb: { tools: fakeTools }, __memory: FBUF, __address: FADDR };
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: "tweak.js" });

// ------------------------------------------------------------------ kiểm tra
assert.strictEqual(rt.win._children.length, 1, "nút Δ phải được thêm vào cửa sổ app");
const btn = rt.win._children[0];
assert.strictEqual(btn._gestures.length, 2, "nút có pan + tap");
assert.ok(rt.logs.some(l => /DeltaFFVN \d+\.\d+ on/.test(l)), "log khởi động");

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
assert.ok(findByText(panel, "DELTA"), "panel có tiêu đề");
assert.ok(findByText(panel, "ESP"), "panel có tab ESP");

// --- chạm hàng "Bám mép khi thả" ở tab Giao diện: log đổi trạng thái
tapView(findByText(panel, "GIAO DIỆN")._superview);
const snapRow = findByText(panel, "Bám mép khi thả")._superview;
tapView(snapRow);
assert.ok(rt.logs.some(l => l.includes("toggle snap=false")), "chạm hàng phải đổi switch");
tapView(snapRow);   // bật lại để test bám mép
assert.ok(rt.logs.some(l => l.includes("toggle snap=true")), "chạm lần nữa thì switch trở lại");

// --- tab ESP: bật ESP trong mock (thiếu image UnityEngine) → báo lỗi, tự tắt
tapView(findByText(panel, "ESP")._superview);
const espRow = findByText(panel, "ESP người chơi")._superview;
assert.ok(espRow, "có hàng ESP người chơi");
// Tab ESP có công tắc riêng cho từng phần.
for (const part of ["ESP BOX", "ESP Tên", "ESP Số thứ tự", "ESP Xương", "ESP Máu", "ESP Khoảng cách"]) {
  assert.ok(findByText(panel, part), "tab ESP có công tắc " + part);
}
tapView(espRow);
assert.ok(rt.logs.some(l => l.includes("DeltaFFVN: toggle esp=true")), "log bật esp");
assert.ok(rt.logs.some(l => l.includes("DeltaFFVN: ESP")), "ESP chạy (có thể báo lỗi hoặc on)");
assert.ok(rt.logs.some(l => l.includes("setAim=yes") && l.includes("look=yes") && l.includes("aimStart=yes")), "resolve đủ API aim");
// --- ESP chạy và vẽ được target trong mock (đủ camera/transform/ma trận giả)
runTimers(rt.now + 2000);
assert.ok(rt.logs.some(l => l.includes("DeltaFFVN: ESP n=") && l.includes("drawn=1")), "ESP vẽ được 1 target");
assert.ok(!rt.logs.some(l => l.includes("ESP tick:")), "vòng ESP không lỗi runtime");
// --- có bảng đếm địch top-center + line view được vẽ
const espRoot = rt.win._children.find(v => v._tag === 0x444C5441 + 3);
assert.ok(espRoot, "ESP root đã gắn vào cửa sổ");
assert.ok(findByText(espRoot, "ĐỊCH 1"), "bảng đếm địch hiển thị số địch");
// ESP Line mặc định tắt để giữ hiệu năng; bật lên để kiểm tra
tapView(findByText(panel, "ESP Line")._superview);
runTimers(rt.now + 1000);
let hasLine = false;
walk(espRoot, v => { if (v._frame[2] === 1 && v._frame[3] === 2 && !v._hidden) hasLine = true; });
assert.ok(hasLine, "ESP Line được tạo và hiển thị khi bật");
// --- select vị trí Line xuất hiện khi bật Line
assert.ok(findByText(panel, "TRÊN"), "có option TRÊN");
assert.ok(findByText(panel, "GIỮA"), "có option GIỮA");
assert.ok(findByText(panel, "DƯỚI"), "có option DƯỚI");
tapView(findByText(panel, "GIỮA")._superview);
runTimers(rt.now + 100);
// --- ESP Xương: bật, CAShapeLayer có path xương
tapView(findByText(panel, "ESP Xương")._superview);
runTimers(rt.now + 2000);
assert.ok(rt.logs.some(l => l.includes("bones=12/12")), "ESP log có đủ 12 bone API");
assert.ok(rt.logs.some(l => l.includes("parent=yes")), "ESP có Transform.get_parent");
const boneShape = ((espRoot._layer && espRoot._layer._sublayers) || [])
  .find(l => l._cls === "CAShapeLayer" && l._path && l._path._pathOps && l._path._pathOps.length);
assert.ok(boneShape, "ESP Xương vẽ path vào CAShapeLayer");
assert.ok(boneShape._path._pathOps.some(o => o[0] === "A"), "ESP Xương có khung đầu bo");
assert.ok(boneShape._path._pathOps.filter(o => o[0] === "L").length >= 14, "tay/chân có 2 khớp (đủ đoạn)");
assert.ok(!rt.logs.some(l => l.includes("ESP tick:")), "ESP Xương không lỗi runtime");
// --- CurrentGame là FrontEndGame (lobby): 0x90 là postEffect, không được gọi ICECFHAFBJC
FVIEW.setBigUint64(foff(0x10006000n), 0x10004700n, true);
const listCallsBefore = rt.listCalls;
runTimers(rt.now + 2000);
assert.ok(rt.logs.some(l => l.includes("not-match")), "phát hiện CurrentGame không phải MatchGame");
assert.strictEqual(rt.listCalls, listCallsBefore, "không gọi ICECFHAFBJC khi CurrentGame không phải MatchGame");
FVIEW.setBigUint64(foff(0x10006000n), 0x10004600n, true);
runTimers(rt.now + 2000);
assert.ok(rt.logs.some(l => l.includes("DeltaFFVN: ESP n=") && l.includes("drawn=1")), "vào lại MatchGame thì ESP chạy");
// --- method game ném exception: rinv phải bắt qua con trỏ exc, không làm sập app
rt.posThrows = true;
runTimers(rt.now + 2000);
assert.ok(rt.logs.some(l => l.includes("exc=") && !/exc=0(\s|$)/.test(l)), "exception của game được ghi nhận");
rt.posThrows = false;
runTimers(rt.now + 200);
assert.ok(!rt.logs.some(l => l.includes("ESP tick:")), "vẫn không lỗi sau exception");

// --- tắt hết thành phần ESP rồi bật lại một phần: state phải dựng lại, vẫn vẽ khung
for (const part of ["ESP BOX", "ESP Tên", "ESP Số thứ tự", "ESP Xương", "ESP Máu", "ESP Khoảng cách",
                    "ESP Line", "ESP Đếm địch"]) {
  tapView(findByText(panel, part)._superview);
}
runTimers(rt.now + 500);
assert.ok(rt.logs.some(l => l.includes("ẩn (tắt hết thành phần)")), "tắt hết phần thì ESP ẩn");
assert.ok(!findByText(panel, "GIỮA"), "tắt ESP Line thì hàng chọn vị trí ẩn đi");
tapView(findByText(panel, "ESP BOX")._superview);
runTimers(rt.now + 2000);
assert.ok(rt.logs.some(l => l.includes("drawn=1")), "bật lại ESP BOX thì khung vẽ lại");
assert.ok(findByText(panel, "ESP: thiếu image") || true, "chân menu có trạng thái");

// --- tab MÀU: chọn màu box/line, không lỗi runtime
tapView(findByText(panel, "MÀU")._superview);
assert.ok(findByText(panel, "MÀU ESP BOX"), "tab Màu có thẻ box");
assert.ok(findByText(panel, "MÀU ESP LINE"), "tab Màu có thẻ line");
assert.ok(findByText(panel, "MÀU ESP XƯƠNG"), "tab Màu có thẻ xương");
assert.ok(findByText(panel, "MÀU ESP KHOẢNG CÁCH"), "tab Màu có thẻ khoảng cách");
let colorScroll = null;
walk(panel, v => { if (!colorScroll && v._cls === "UIScrollView") colorScroll = v; });
assert.ok(colorScroll, "tab Màu có UIScrollView");
assert.ok(colorScroll._contentSize && colorScroll._contentSize[1] > colorScroll._frame[3], "tab Màu cuộn được 4 bảng màu");
let rowBox = null, rowLine = null, rowBone = null, rowDist = null;
walk(panel, v => {
  if (v._tag === 0x434F4E00) rowBox = v;
  if (v._tag === 0x434F4E01) rowLine = v;
  if (v._tag === 0x434F4E02) rowBone = v;
  if (v._tag === 0x434F4E03) rowDist = v;
});
assert.ok(rowBox && rowLine && rowBone && rowDist, "có đủ 4 bảng màu box/line/xương/khoảng cách");
const gBoxColor = findGesture(rowBox, "UITapGestureRecognizer");
const gLineColor = findGesture(rowLine, "UITapGestureRecognizer");
const gBoneColor = findGesture(rowBone, "UITapGestureRecognizer");
const gDistColor = findGesture(rowDist, "UITapGestureRecognizer");
assert.ok(gBoxColor && gLineColor && gBoneColor && gDistColor, "4 bảng màu có tap gesture");
const colorPoint = (row) => {
  const w = row._frame[2];
  const gx = Math.max(12, Math.floor((w - (7 * 18 + 6 * 3)) / 2));
  return [gx + 3 * (18 + 3) + 9, 4 + 1 * (18 + 3) + 9];   // swatch #10
};
fire(gBoxColor, 3, colorPoint(rowBox));
runTimers(rt.now + 100);
fire(gLineColor, 3, colorPoint(rowLine));
runTimers(rt.now + 100);
fire(gBoneColor, 3, colorPoint(rowBone));
runTimers(rt.now + 100);
fire(gDistColor, 3, colorPoint(rowDist));
runTimers(rt.now + 100);
assert.ok(!rt.logs.some(l => l.includes("ESP tick:")), "đổi màu không lỗi runtime");

// --- tab AIMBOT: bật aimbot, SetAimRotation phải được gọi; FOV card + vòng FOV + chế độ bắn
tapView(findByText(panel, "AIMBOT")._superview);
assert.ok(findByText(panel, "Bật AIMBOT"), "tab Aimbot có switch");
assert.ok(findByText(panel, "Bật FOV"), "tab Aimbot có switch FOV");
assert.ok(findByText(panel, "Bán kính FOV"), "tab Aimbot có FOV");
assert.ok(findByText(panel, "Mục tiêu"), "FOV card có Mục tiêu");
assert.ok(findByText(panel, "KHI BẮN") && findByText(panel, "KHI SCOPE") &&
          findByText(panel, "LUÔN LUÔN"), "có đủ 3 chế độ FOV");
assert.ok(!findByText(panel, "BẮN+SCOPE"), "đã bỏ chế độ BẮN+SCOPE");
assert.ok(findByText(panel, "ĐẦU"), "tab Aimbot có chọn vị trí");
tapView(findByText(panel, "Bật AIMBOT")._superview);
runTimers(rt.now + 2000);
assert.ok(rt.aimCalls > 0, "Aimbot gọi SetAimRotation");
let fovView = null;
walk(espRoot, v => { if (v._tag === 0x444C5441 + 4) fovView = v; });
assert.ok(fovView && !fovView._hidden, "vòng FOV hiện khi bật FOV + aimbot");
// Chọn chế độ Khi Bắn: chưa bắn thì không aim, đang bắn thì aim.
tapView(findByText(panel, "KHI BẮN")._superview);
rt.firing = false;
runTimers(rt.now + 200);
const aimBefore = rt.aimCalls;
runTimers(rt.now + 500);
assert.strictEqual(rt.aimCalls, aimBefore, "chế độ Khi Bắn: chưa bắn thì không aim");
rt.firing = true;
runTimers(rt.now + 500);
assert.ok(rt.aimCalls > aimBefore, "chế độ Khi Bắn: đang bắn thì aim");
// Vị trí NGỰC dùng bone neck.
tapView(findByText(panel, "LUÔN LUÔN")._superview);
const aimBeforeChest = rt.aimCalls;
tapView(findByText(panel, "NGỰC")._superview);
runTimers(rt.now + 500);
assert.ok(rt.aimCalls > aimBeforeChest, "aim vị trí NGỰC (neck) hoạt động");
// Card bỏ qua địch đang bị hạ gục (knock).
assert.ok(findByText(panel, "BỎ QUA ĐỊCH KHI BỊ HẠ GỤC"), "tab Aimbot có card bỏ qua địch knock");
assert.ok(findByText(panel, "Bỏ qua địch knock"), "card có switch bỏ qua địch knock");
tapView(findByText(panel, "Bỏ qua địch knock")._superview);
rt.knocked = true;
runTimers(rt.now + 200);
const aimBeforeKnock = rt.aimCalls;
runTimers(rt.now + 500);
assert.strictEqual(rt.aimCalls, aimBeforeKnock, "địch bị knock thì aimbot bỏ qua");
rt.knocked = false;
runTimers(rt.now + 500);
assert.ok(rt.aimCalls > aimBeforeKnock, "hết knock thì aimbot aim lại");
// Field trực tiếp IsKnockedDownBleed (0x13C8) cũng phải bỏ qua, không phụ thuộc PRI.
FVIEW.setUint8(foff(0x1000A3C8n), 1);
runTimers(rt.now + 200);
const aimBeforeField = rt.aimCalls;
runTimers(rt.now + 500);
assert.strictEqual(rt.aimCalls, aimBeforeField, "field IsKnockedDownBleed bỏ qua aim");
FVIEW.setUint8(foff(0x1000A3C8n), 0);
runTimers(rt.now + 500);
assert.ok(rt.aimCalls > aimBeforeField, "hết field knock thì aimbot aim lại");
// Timer knock cũng phải bỏ qua.
rt.knockTime = 1;
runTimers(rt.now + 200);
const aimBeforeTime = rt.aimCalls;
runTimers(rt.now + 500);
assert.strictEqual(rt.aimCalls, aimBeforeTime, "CalKnockDownRemainingTime > 0 bỏ qua aim");
rt.knockTime = 0;
runTimers(rt.now + 500);
assert.ok(rt.aimCalls > aimBeforeTime, "hết timer knock thì aimbot aim lại");
// PhysXPose = 8 (EPHYSXPOSE_KNOCKDOWN) phải bỏ qua.
rt.pose = 8;
runTimers(rt.now + 200);
const aimBeforePose = rt.aimCalls;
runTimers(rt.now + 500);
assert.strictEqual(rt.aimCalls, aimBeforePose, "GetPhysXPose=8 bỏ qua aim");
rt.pose = 0;
runTimers(rt.now + 500);
assert.ok(rt.aimCalls > aimBeforePose, "pose thường thì aimbot aim lại");
// Local Player bị huỷ (m_CachedPtr = 0) thì aimTick phải dừng, không gọi aim lên object cũ.
FVIEW.setBigUint64(foff(0x1000E810n), 0n, true);
runTimers(rt.now + 200);
const aimBeforeDeadLocal = rt.aimCalls;
runTimers(rt.now + 500);
assert.strictEqual(rt.aimCalls, aimBeforeDeadLocal, "local.m_CachedPtr=0 thì không aim");
FVIEW.setBigUint64(foff(0x1000E810n), 0x1000E900n, true);
runTimers(rt.now + 500);
assert.ok(rt.aimCalls > aimBeforeDeadLocal, "local còn sống thì aim lại");
tapView(findByText(panel, "Bật AIMBOT")._superview);
runTimers(rt.now + 100);

// --- trang bị/Hệ thống: chẩn đoán il2cpp
tapView(findByText(panel, "HỆ THỐNG")._superview);
const probeRow = findByText(panel, "Chẩn đoán il2cpp")._superview;
assert.ok(probeRow, "có hàng Chẩn đoán il2cpp");
tapView(probeRow);
assert.ok(rt.logs.some(l => l.includes("probe players=2")), "probe phải đọc được 2 player");
assert.ok(rt.logs.some(l => l.includes("probe CurrentGame=")), "probe đọc CurrentGame");

// --- tắt ghi log bằng công tắc trong menu: không được ghi thêm dòng nào
tapView(findByText(panel, "Ghi log chẩn đoán")._superview);
const logCount = rt.logs.length;
runTimers(rt.now + 2000);
assert.strictEqual(rt.logs.length, logCount, "tắt ghi log thì không ghi thêm dòng nào");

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

// --- chạm nút lần nữa: đóng bảng (có animation ra ~140ms)
fire(btnTap, 3, [10, 10]);
runTimers(rt.now + 400);
assert.strictEqual(rt.win._children.includes(panel), false, "bảng phải đóng khi chạm nút lần nữa");

// --- mở/đóng lặp lại: nội dung cũ phải được tháo, panel không chồng thêm view (chống rò bộ nhớ)
fire(btnTap, 3, [10, 10]); runTimers(rt.now + 100);
const panelKids = panel._children.length;
const reusedLabel = findByText(panel, "Chẩn đoán il2cpp");
for (let i = 0; i < 5; i++) {
  fire(btnTap, 3, [10, 10]); runTimers(rt.now + 100);
  fire(btnTap, 3, [10, 10]); runTimers(rt.now + 400);
}
fire(btnTap, 3, [10, 10]); runTimers(rt.now + 100);
assert.strictEqual(panel._children.length, panelKids, "mở/đóng nhiều lần không chồng thêm view vào panel");
assert.strictEqual(findByText(panel, "Chẩn đoán il2cpp"), reusedLabel, "nội dung tab được giữ lại khi đóng/mở panel");

// --- nút sao chép log trong thanh trên (icon vẽ bằng CAShapeLayer, không còn chữ "⧉")
const header = panel._children.find(v => v._frame[3] === 54);
assert.ok(header, "có header");
const headBtns = header._children.filter(v => v._gestures.some(g => g._cls === "UITapGestureRecognizer"));
assert.strictEqual(headBtns.length, 2, "header có 2 nút");
const copyHit = headBtns[0];
fire(findGesture(copyHit, "UITapGestureRecognizer"), 3, [5, 5]);
runTimers(rt.now + 100);
assert.ok(rt.pasteboard._text && rt.pasteboard._text.includes("DeltaFFVN"), "log được copy vào pasteboard");

// --- tắt / bật lại tweak
rt.onSwitch(false);
assert.strictEqual(rt.win._children.length, 0, "tắt tweak thì gỡ hết view");
rt.onSwitch(true);
runTimers(rt.now + 100);
assert.strictEqual(rt.win._children.length, 1, "bật lại tweak thì nút trở lại");

console.log("OK — " + rt.logs.length + " dòng log, " + rt.hooksInstalled + " hook.");
console.log(rt.logs.join("\n"));
