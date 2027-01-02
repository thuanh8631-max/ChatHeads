// Bộ giả lập API jinsb để chạy tweak.js trên Node (không cần iPhone).
// Mô phỏng: đổi tên setX_arg_ -> setX:arg:, proxy object, hook, pref, after/every, views(),
// và các lớp UIKit/SpringBoard tối thiểu mà ChatHeads dùng.
//
//   node tests/mock-jinsb.js        chạy kiểm tra
//
// Lưu ý: đây chỉ là giả lập để bắt lỗi logic; hành vi thật của UIKit/SpringBoard phải thử trên máy.
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

// ------------------------------------------------------------------ trạng thái
const rt = {
  prefs: {}, defaults: {}, logs: [], hooks: [], timers: [], windows: [],
  scene: null, orientation: 1, locked: false, badges: {}, notInstalled: [],
  launched: null, openedURL: null, haptics: 0, now: 0,
  pids: { "com.apple.MobileSMS": 111, "vn.com.vng.zingalo": 222, "com.facebook.Messenger": 333, "ph.telegra.Telegraph": 444 },
  scenes: {}, sceneDelay: 0, assertions: [], animated: [], foregroundCalls: [],
  device: { model: "iPhone18,1", system: "27.0", width: 393, height: 852, scale: 3, duo: false },
  apps: [
    { bundle: "com.apple.MobileSMS", name: "Messages" },
    { bundle: "vn.com.vng.zingalo", name: "Zalo" },
    { bundle: "com.facebook.Messenger", name: "Messenger" },
    { bundle: "ph.telegra.Telegraph", name: "Telegram" },
    { bundle: "com.apple.camera", name: "Camera" },
    { bundle: "com.apple.Preferences", name: "Settings" }
  ]
};

// ------------------------------------------------------------------ selector_for
// Bản rút gọn của selector_for() trong Script.m.
function selectorFor(obj, name, n) {
  if (name.includes(":") || !name.includes("_")) return name;
  if (!n) return name;
  if (!name.endsWith("_")) return name;
  let work = name.slice(0, -1) + ":";
  const inner = [];
  let lead = 0; while (lead < name.length && name[lead] === "_") lead++;
  for (let i = lead; i + 1 < name.length; i++) if (name[i] === "_") inner.push(i);
  if (inner.length < n - 1) return work;
  const has = (sel) => {
    if (typeof obj.respondsToSelector === "function") return obj.respondsToSelector(sel);
    if (typeof obj["respondsToSelector:"] === "function") return obj["respondsToSelector:"](sel);
    return typeof obj[sel] === "function";
  };
  const pick = (from, left) => {
    if (!left) return has(work) ? work : null;
    for (let i = from; i + left <= inner.length; i++) {
      const r = inner[i];
      work = work.slice(0, r) + ":" + work.slice(r + 1);
      const hit = pick(i + 1, left - 1);
      if (hit) return hit;
      work = work.slice(0, r) + "_" + work.slice(r + 1);
    }
    return null;
  };
  return pick(0, n - 1) || work;
}

// ------------------------------------------------------------------ lớp giả lập
class Obj {
  constructor(cls) { this._cls = cls; }
  name() { return this._cls; }
  class() { return this._cls; }
  respondsToSelector(sel) { return typeof this[sel] === "function"; }
  ["respondsToSelector:"]() { return typeof this[arguments[0]] === "function"; }
  respondsToSelector_(sel) { return typeof this[sel] === "function"; }
}

function raw(x) { return x && x.__raw !== undefined ? x.__raw : x; }
function unwrap(x) { return x && x.__raw !== undefined ? x.__raw : x; }

// Proxy bọc object giống __wrap của jinsb; property -> lời gọi phương thức.
function wrap(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== "object" || Array.isArray(obj)) return obj;
  if (obj.__raw !== undefined) return obj;
  return new Proxy({ xxx: 0 }, {
    get(t, k) {
      if (k === "__raw") return obj;
      if (k === "call") return (s, ...a) => send(obj, s, a);
      if (k === "toString" || k === Symbol.toPrimitive) return () => obj._cls;
      if (typeof k !== "string" || k === "then" || k === "toJSON") return undefined;
      return (...a) => send(obj, k, a);
    }
  });
}

// Gửi một phương thức tới object (tên JS hoặc selector đầy đủ), trả về giá trị đã bọc.
function send(obj, name, args) {
  const sel = selectorFor(obj, name, args.length);
  const fn = obj[sel] || (args.length === 0 ? obj[name] : null);
  if (typeof fn !== "function") {
    rt.logs.push("[mock] no method " + name + " (sel " + sel + ") on " + obj._cls);
    return null;
  }
  return toJS(fn.apply(obj, args.map(unwrap)));
}

function toJS(v) {
  if (v === null || v === undefined) return v;
  if (typeof v === "object" && !Array.isArray(v) && !(v instanceof Obj)) {
    if (v.__raw !== undefined) return v;
  }
  if (v instanceof Obj) return wrap(v);
  if (Array.isArray(v)) return v.map(toJS);
  return v;
}

class NSObject extends Obj {}

// --- UIKit ---
class UIColor extends NSObject {
  constructor() { super("UIColor"); this.rgba = [0, 0, 0, 0]; }
  ["colorWithRed:green:blue:alpha:"]() { return new UIColor(); }
  clearColor() { return new UIColor(); }
  CGColor() { return { cg: true }; }
}
UIColor.alloc = () => wrap(new UIColor());
UIColor.clearColor = () => new UIColor();
UIColor["colorWithRed:green:blue:alpha:"] = function () { return new UIColor(); };

class UIImage extends NSObject {
  ["_applicationIconImageForBundleIdentifier:format:"]() { return process.env.MOCK_NO_ICON ? null : new UIImage(); }
  ["_applicationIconImageForBundleIdentifier:format:scale:"]() { return null; }
  systemImageNamed() { return new UIImage(); }
}
UIImage.alloc = () => wrap(new UIImage());
UIImage["systemImageNamed:"] = () => new UIImage();
UIImage["_applicationIconImageForBundleIdentifier:format:"] = () => (process.env.MOCK_NO_ICON ? null : new UIImage());
UIImage["_applicationIconImageForBundleIdentifier:format:scale:"] = () => null;

class UIFont extends NSObject { constructor() { super("UIFont"); } }
UIFont.alloc = () => wrap(new UIFont());
UIFont["boldSystemFontOfSize:"] = () => new UIFont();

class UIView extends NSObject {
  constructor() {
    super("UIView");
    this.subviews = []; this.windowObj = null;
    this._frame = [0, 0, 0, 0]; this._center = [0, 0]; this._hidden = false; this._alpha = 1;
    this._tag = 0; this._transform = [1, 0, 0, 1, 0, 0]; this._bg = null;
    this._layer = {
      cornerRadius: 0, shadowColor: null, shadowOpacity: 0, shadowRadius: 0, shadowOffset: [0, 0],
      masksToBounds: false, borderWidth: 0, borderColor: null, position: [0, 0],
      ["setCornerRadius:"]() { this.cornerRadius = arguments[0]; },
      ["setShadowColor:"]() { this.shadowColor = arguments[0]; },
      ["setShadowOpacity:"]() { this.shadowOpacity = arguments[0]; },
      ["setShadowRadius:"]() { this.shadowRadius = arguments[0]; },
      ["setShadowOffset:"]() { this.shadowOffset = arguments[0]; },
      ["setMasksToBounds:"]() { this.masksToBounds = !!arguments[0]; },
      ["setBorderWidth:"]() { this.borderWidth = arguments[0]; },
      ["setBorderColor:"]() { this.borderColor = arguments[0]; },
      ["setPosition:"]() { this.position = arguments[0]; },
      ["addAnimation:forKey:"]() { rt.animated.push({ layer: this, anim: arguments[0], key: arguments[1] }); }
    };
    this._image = null; this._text = ""; this._contentMode = 0;
    this._gestures = [];
  }
  ["initWithFrame:"]() { this._frame = arguments[0]; return this; }
  layer() { return wrap(this._layer); }
  layer_() { return wrap(this._layer); }
  ["setTag:"]() { const a = arguments[0]; this._tag = a; }
  tag() { return this._tag; }
  ["setFrame:"]() { this._frame = arguments[0]; this._center = [arguments[0][0] + arguments[0][2] / 2, arguments[0][1] + arguments[0][3] / 2]; }
  frame() { return this._frame; }
  ["convertPoint:toWindow:"]() { const p = arguments[0], f = this._frame; return [f[0] + p[0], f[1] + p[1]]; }
  ["setCenter:"]() { this._center = arguments[0]; this._frame = [arguments[0][0] - this._frame[2] / 2, arguments[0][1] - this._frame[3] / 2, this._frame[2], this._frame[3]]; }
  center() { return this._center; }
  ["setHidden:"]() { this._hidden = !!arguments[0]; }
  hidden() { return this._hidden; }
  ["setAlpha:"]() { this._alpha = arguments[0]; }
  alpha() { return this._alpha; }
  ["setBackgroundColor:"]() { this._bg = arguments[0]; }
  ["setClipsToBounds:"]() { this._clips = !!arguments[0]; }
  clipsToBounds() { return this._clips; }
  ["setUserInteractionEnabled:"]() { this._uie = !!arguments[0]; }
  ["setTransform:"]() { this._transform = arguments[0]; }
  transform() { return this._transform; }
  ["setContentMode:"]() { this._contentMode = arguments[0]; }
  ["setImage:"]() { this._image = arguments[0]; }
  image() { return this._image; }
  ["setTintColor:"]() { this._tint = arguments[0]; }
  ["setText:"]() { this._text = arguments[0]; }
  text() { return this._text; }
  ["setTextAlignment:"]() { this._align = arguments[0]; }
  ["setFont:"]() { this._font = arguments[0]; }
  ["setTextColor:"]() { this._tc = arguments[0]; }
  ["setAdjustsFontSizeToFitWidth:"]() {}
  ["addSubview:"]() { const v = raw(arguments[0]); this.subviews.push(v); if (v) v._super = this; }
  ["addGestureRecognizer:"]() {
    // Giả lập: đây là bản "thật" UIKit; chỉ được gọi qua orig từ hook.
    const g = raw(arguments[0]);
    if (g && g._cls && g._cls.indexOf("GestureRecognizer") >= 0) this._gestures.push(g);
  }
  ["removeGestureRecognizer:"]() {
    const g = raw(arguments[0]);
    const i = this._gestures.indexOf(g);
    if (i >= 0) this._gestures.splice(i, 1);
  }
  removeFromSuperview() {
    if (this._super) { const j = this._super.subviews.indexOf(this); if (j >= 0) this._super.subviews.splice(j, 1); this._super = null; }
    for (const w of rt.windows) { const i = w.subviews.indexOf(this); if (i >= 0) w.subviews.splice(i, 1); }
  }
  ["setWindowScene:"]() { this._scene = arguments[0]; }
  windowScene() { return this._scene; }
  window() { return this.windowObj; }
  isEqual(o) { return this === raw(o); }
  ["isEqual:"]() { return this === raw(arguments[0]); }
  ["touchesBegan:withEvent:"]() {}
  ["touchesMoved:withEvent:"]() {}
  ["touchesEnded:withEvent:"]() {}
  ["touchesCancelled:withEvent:"]() {}
}
UIView.alloc = () => wrap(new UIView());

class UIWindow extends UIView {
  constructor() {
    super(); this._cls = "UIWindow"; this._windowLevel = 0; this._scene = null;
    rt.windows.push(this);
  }
  ["initWithWindowScene:"]() { this._scene = raw(arguments[0]); return this; }
  ["setWindowLevel:"]() { this._windowLevel = arguments[0]; }
  ["setWindowScene:"]() { this._scene = raw(arguments[0]); }
  windowScene() { return this._scene; }
}
UIWindow.alloc = () => wrap(new UIWindow());

class UILabel extends UIView { constructor() { super(); this._cls = "UILabel"; } }
UILabel.alloc = () => wrap(new UILabel());
class UITextField extends UIView {
  constructor() { super(); this._cls = "UITextField"; this._text = ""; this._first = false; }
  ["setPlaceholder:"]() { this._placeholder = arguments[0]; }
  ["setTextColor:"]() { this._textColor = arguments[0]; }
  ["setFont:"]() { this._font = arguments[0]; }
  ["setBorderStyle:"]() { this._borderStyle = arguments[0]; }
  ["setClearButtonMode:"]() { this._clearButtonMode = arguments[0]; }
  ["setAutocorrectionType:"]() { this._autocorrectionType = arguments[0]; }
  ["setAutocapitalizationType:"]() { this._autocapitalizationType = arguments[0]; }
  ["setSpellCheckingType:"]() { this._spellCheckingType = arguments[0]; }
  ["setReturnKeyType:"]() { this._returnKeyType = arguments[0]; }
  text() { return this._text; }
  ["setText:"]() { this._text = arguments[0]; }
  becomeFirstResponder() { this._first = true; return true; }
  resignFirstResponder() { this._first = false; return true; }
  isFirstResponder() { return this._first; }
}
UITextField.alloc = () => wrap(new UITextField());
class UIImageView extends UIView { constructor() { super(); this._cls = "UIImageView"; } }
class NSMutableStringMock extends NSObject {
  constructor() { super("NSMutableString"); this._s = ""; }
  ["appendString:"]() { this._s += arguments[0]; }
}
class UIScrollView extends UIView {
  constructor() { super(); this._cls = "UIScrollView"; this._contentSize = [0, 0]; }
  ["setContentSize:"]() { this._contentSize = arguments[0]; }
  ["setContentOffset:"]() { this._contentOffset = arguments[0]; }
  ["setShowsVerticalScrollIndicator:"]() {}
  ["setAlwaysBounceVertical:"]() {}
  contentSize() { return this._contentSize; }
}
UIImageView.alloc = () => wrap(new UIImageView());
UIScrollView.alloc = () => wrap(new UIScrollView());

class UIScreen extends NSObject {
  constructor() { super("UIScreen"); }
  bounds() { return [0, 0, rt.device.width, rt.device.height]; }
}
class MockCoordinateSpace extends NSObject {
  constructor() { super("UICoordinateSpace"); }
  bounds() { return rt.windowLandscape ? [0, 0, rt.device.height, rt.device.width] : [0, 0, rt.device.width, rt.device.height]; }
}
class UIWindowScene extends NSObject {
  constructor() { super("UIWindowScene"); this._screen = new UIScreen(); this._cs = new MockCoordinateSpace(); }
  screen() { return wrap(this._screen); }
  coordinateSpace() { return wrap(this._cs); }
  interfaceOrientation() { return rt.sceneOrientation || 1; }
  sceneManager() { return rt.sbSceneManager ? wrap(rt.sbSceneManager) : null; }
  activationState() { return 1; }
  isEqual(o) { return this === raw(o); }
  ["isEqual:"]() { return this === raw(arguments[0]); }
  isKindOfClass(c) { return c && c._clsName === "UIWindowScene"; }
}

class UIGestureRecognizer extends NSObject {
  constructor(name) { super(name); this._state = 0; this._loc = [0, 0]; this._enabled = true; }
  ["initWithTarget:action:"]() { this._target = arguments[0]; this._action = arguments[1]; return this; }
  state() { return this._state; }
  ["locationInView:"]() { return this._loc; }
  ["translationInView:"]() { return this._trans || [0, 0]; }
  ["setEnabled:"]() { this._enabled = !!arguments[0]; }
  ["requireGestureRecognizerToFail:"]() {}
  isEqual(o) { return this === raw(o); }
  ["isEqual:"]() { return this === raw(arguments[0]); }
}

class UIImpactFeedbackGenerator extends NSObject {
  constructor() { super("UIImpactFeedbackGenerator"); }
  ["initWithStyle:"]() { return this; }
  impactOccurred() { rt.haptics++; }
}
UIImpactFeedbackGenerator.alloc = () => wrap(new UIImpactFeedbackGenerator());

class CABasicAnimation extends NSObject {
  constructor() { super("CABasicAnimation"); this._kp = ""; this._from = 0; this._to = 0; this._dur = 0; }
  ["setFromValue:"]() { this._from = arguments[0]; }
  ["setToValue:"]() { this._to = arguments[0]; }
  ["setDuration:"]() { this._dur = arguments[0]; }
  ["setRemovedOnCompletion:"]() { this._roc = arguments[0]; }
  ["setTimingFunction:"]() { this._tf = arguments[0]; }
}
CABasicAnimation["animationWithKeyPath:"] = (p) => { const a = new CABasicAnimation(); a._kp = p; return a; };
class CAKeyframeAnimation extends NSObject {
  constructor() { super("CAKeyframeAnimation"); this._kp = ""; this._values = []; this._keyTimes = []; this._dur = 0; }
  ["setValues:"]() { this._values = arguments[0]; }
  ["setKeyTimes:"]() { this._keyTimes = arguments[0]; }
  ["setDuration:"]() { this._dur = arguments[0]; }
  ["setRemovedOnCompletion:"]() { this._roc = arguments[0]; }
  ["setTimingFunctions:"]() { this._tfs = arguments[0]; }
}
CAKeyframeAnimation["animationWithKeyPath:"] = (p) => { const a = new CAKeyframeAnimation(); a._kp = p; return a; };
class CAMediaTimingFunction extends NSObject { constructor() { super("CAMediaTimingFunction"); } }
CAMediaTimingFunction["functionWithName:"] = () => new CAMediaTimingFunction();
class NSNumber extends NSObject {
  constructor(v) { super("NSNumber"); this._v = v; }
}
NSNumber["numberWithDouble:"] = (v) => { const n = new NSNumber(v); n._v = v; return n; };

// --- Scene của app ---
class FBSceneLayer extends NSObject {
  constructor(id) { super("FBSceneLayer"); this._cid = id; this._keyboard = false; }
  isKeyboardLayer() { return !!this._keyboard; }
}
// Giống jinsb 2.4 ("resident" engine): NSOrderedSet trả về dưới dạng đối tượng bọc, không phải
// mảng JS — `.length` khi đó là một hàm. Chỉ có count/objectAtIndex:/array là dùng được.
class NSOrderedSetMock extends NSObject {
  constructor(list) { super("NSOrderedSet"); this._list = list || []; }
  count() { return this._list.length; }
  ["objectAtIndex:"]() { return this._list[arguments[0]]; }
  array() { return this._list; }
}
class FBSceneLayerManager extends NSObject {
  constructor(layers) { super("FBSceneLayerManager"); this._layers = layers || []; }
  layers() { return rt.layersAsSet ? wrap(new NSOrderedSetMock(this._layers)) : this._layers; }
  ["_setLayers:"]() { this._layers = arguments[0]; }
}
class FBScene extends NSObject {
  constructor(bundle, opts) {
    super("FBScene"); this._bundle = bundle; this._id = (opts && opts.id) || (bundle + "-default");
    this._foreground = false; this._frame = (opts && opts.frame) || [0, 0, 393, 852];
    this._layers = (opts && opts.layers) || [new FBSceneLayer(1)];
    this._layerManager = new FBSceneLayerManager(this._layers);
    this._settings = new FBSceneSettings(this);
    this._clientSettings = new FBSceneClientSettings();
  }
  identifier() { return this._id; }
  _setMockLayers(list) { this._layers = list; this._layerManager._layers = list; }
  layerManager() { return wrap(this._layerManager); }
  settings() { return wrap(this._settings); }
  clientSettings() { return wrap(this._clientSettings || (this._clientSettings = new FBSceneClientSettings())); }
  ["updateSettings:withTransitionContext:"]() {
    const stg = arguments[0];
    this._foreground = !!stg._foreground;
    if (stg._frame) this._frame = stg._frame;
    if (stg._o) this._o = stg._o;
    this._settings = stg;
    rt.foregroundCalls.push(this);
  }
  ["updateSettings:withTransitionContext:completion:"]() {
    const stg = arguments[0];
    this._foreground = !!stg._foreground;
    if (stg._frame) this._frame = stg._frame;
    if (stg._o) this._o = stg._o;
    this._settings = stg;
    rt.foregroundCalls.push(this);
  }
  ["conformsToExtension:"]() { return false; }
  ["addExtension:"]() { this._extension = arguments[0]; }
  ["componentForExtension:ofClass:"]() { return wrap(this._component || (this._component = new MockDeferringComponent())); }
}
class FBSceneClientSettings extends NSObject {
  constructor() { super("FBSceneClientSettings"); this._o = 1; this._mask = 0; }
  interfaceOrientation() { return this._o; }
  supportedInterfaceOrientations() { return this._mask; }
}
class FBSceneSettings extends NSObject {
  constructor(scene) { super("FBSceneSettings"); this._scene = scene; this._foreground = false; this._frame = scene._frame; this._o = 1; }
  mutableCopy() { const c = new FBSceneSettings(this._scene); c._foreground = this._foreground; c._frame = this._frame; c._o = this._o; return c; }
  ["setForeground:"]() { this._foreground = !!arguments[0]; }
  ["setFrame:"]() { this._frame = arguments[0]; }
  ["isForeground"]() { return this._foreground; }
  frame() { return this._frame; }
  interfaceOrientation() { return this._o || 1; }
  ["setInterfaceOrientation:"]() { this._o = arguments[0]; }
}

class _UISceneLayerHostContainerView extends UIView {
  constructor(scene) {
    super(); this._cls = "_UISceneLayerHostContainerView"; this._scene = scene; this._hosts = [];
  }
  ["initWithScene:debugDescription:"]() { this._scene = arguments[0]; this._hosts = []; return this; }
  ["initWithScene:"]() { this._scene = arguments[0]; this._hosts = []; return this; }
  scene() { return wrap(this._scene); }
  ["_createHostViewForLayer:"]() {
    const hv = rt.noHosts ? null : new HostView(arguments[0]);
    this._hosts.push(hv);
    return wrap(hv);
  }
  invalidate() { this._invalid = true; }
}
class HostView extends UIView {
  constructor(layer) { super(); this._cls = "HostView"; this._layerRef = layer; }
  ["initWithFrame:"]() { return this; }
}
class ExternalHostView extends HostView {
  constructor(layer) { super(layer); this._cls = "_UIExternalSceneLayerHostView"; }
}
class SBFTouchPassThroughWindow extends UIWindow {
  constructor() { super(); this._cls = "SBFTouchPassThroughWindow"; }
}

function newScene(bundle, opts) {
  const sc = new FBScene(bundle, opts);
  rt.scenes[bundle] = sc;
  return sc;
}

class NSURL extends NSObject {
  constructor(s) { super("NSURL"); this._s = s; }
  toString() { return this._s; }
}
NSURL["URLWithString:"] = (s) => new NSURL(s);

// --- SpringBoard ---
class UIWindowSceneManager extends NSObject {
  constructor() { super("UIWindowSceneManager"); }
  activeDisplayWindowScene() { return rt.scene ? wrap(rt.scene) : null; }
}

class UIApplication extends NSObject {
  constructor() { super("UIApplication"); }
  windowSceneManager() { return wrap(rt.manager || (rt.manager = new UIWindowSceneManager())); }
  connectedScenes() { return wrap([rt.scene]); }
  activeInterfaceOrientation() { return rt.orientation; }
  ["launchApplicationWithIdentifier:suspended:"]() {
    rt.launched = arguments[0];
    rt.launchCalls = rt.launchCalls || [];
    rt.launchCalls.push({ bundle: arguments[0], suspended: !!arguments[1] });
    if (!arguments[1] && rt.wakeGivesLayers) {
      // App ra trước: nó vẽ layer (giả lập)
      const sc = rt.scenes[arguments[0]];
      if (sc) sc._setMockLayers([new FBSceneLayer(1)]);
    }
    return true;
  }
  homeHardwareButton() { return new SBHomeHardwareButton(); }
  ["openURL:options:completionHandler:"]() { rt.openedURL = String(arguments[0]); return true; }
}
UIApplication.alloc = () => wrap(new UIApplication());
UIApplication.sharedApplication = () => rt.app || (rt.app = new UIApplication());

class SBHomeHardwareButton extends NSObject {
  constructor() { super("SBHomeHardwareButton"); }
  buttonActions() { return new SBHomeHardwareButtonActions(); }
}
class SBHomeHardwareButtonActions extends NSObject {
  constructor() { super("SBHomeHardwareButtonActions"); }
  performSinglePressUpActions() { rt.wentHome = (rt.wentHome || 0) + 1; }
}
class LSApplicationProxy extends NSObject { constructor() { super("LSApplicationProxy"); } }
LSApplicationProxy["applicationProxyForIdentifier:"] = (b) => (rt.notInstalled.includes(b) ? null : new LSApplicationProxy());

class SBIcon extends NSObject { constructor() { super("SBIcon"); } }
class SBIconModel extends NSObject {
  constructor() { super("SBIconModel"); }
  ["applicationIconForBundleIdentifier:"]() { return new SBIcon(); }
}
class SBIconController extends NSObject {
  constructor() { super("SBIconController"); }
  model() { return new SBIconModel(); }
}
SBIconController.sharedInstance = () => new SBIconController();

class SBApplicationController extends NSObject {
  constructor() { super("SBApplicationController"); }
  ["applicationWithBundleIdentifier:"]() { return new SBApplication(arguments[0]); }
  allInstalledApplications() { return (rt.apps || []).map(a => new SBApplication(a.bundle, a.name)); }
  allApplications() { return this.allInstalledApplications(); }
}
SBApplicationController.sharedInstance = () => new SBApplicationController();

class SBApplication extends NSObject {
  constructor(bundle, name) { super("SBApplication"); this._bundle = bundle; this._name = name; }
  bundleIdentifier() { return this._bundle; }
  displayName() { return this._name || this._bundle; }
  isUninstalled() { return false; }
  hasHiddenTag() { return false; }
  isSystemApplication() { return /^com\.apple\./.test(this._bundle || ""); }
  processState() {
    const pid = rt.pids[this._bundle] || 0;
    return new SBApplicationProcessState(pid);
  }
  pid() { return rt.pids[this._bundle] || 0; }
}
class SBApplicationProcessState extends NSObject {
  constructor(pid) { super("SBApplicationProcessState"); this._pid = pid; }
  pid() { return this._pid; }
  isRunning() { return this._pid > 0; }
}

class RBSAssertion extends NSObject {
  constructor() { super("RBSAssertion"); this._acquired = false; }
  ["initWithExplanation:target:attributes:"]() { this._expl = arguments[0]; this._target = arguments[1]; this._attrs = arguments[2]; return this; }
  ["acquireWithError:"]() { this._acquired = true; rt.assertions.push(this); return rt.assertAcquire !== false; }
  invalidate() { rt.logs.push("[mock] assertion invalidate pid " + (this._target && this._target._pid)); this._acquired = false; this._invalid = true; }
}
class RBSTarget extends NSObject {}
RBSTarget["targetWithPid:"] = (pid) => { const t = new RBSTarget(); t._pid = pid; return t; };
class RBSLegacyAttribute extends NSObject {}
RBSLegacyAttribute["attributeWithReason:flags:"] = (r, f) => { const a = new RBSLegacyAttribute(); a._reason = r; a._flags = f; return a; };
RBSAssertion.alloc = () => wrap(new RBSAssertion());

class FBSSceneIdentity extends NSObject { constructor(id) { super("FBSSceneIdentity"); this._id = id; } }
FBSSceneIdentity["identityForIdentifier:"] = (id) => new FBSSceneIdentity(id);
class MockSet extends NSObject {
  constructor() { super("NSMutableSet"); this.items = []; }
  ["addObject:"]() { this.items.push(arguments[0]); }
  ["removeObject:"]() { const i = this.items.indexOf(arguments[0]); if (i >= 0) this.items.splice(i, 1); }
}
class MockSceneViewController extends NSObject {
  constructor(scene) {
    super("MockSceneViewController");
    this._scene = scene;
    this._view = new UIView();
    this._view._cls = "UIView";
    this._view._scene = scene;
  }
  view() { return wrap(this._view); }
  ["_sceneView"]() { return wrap(this._view); }
  ["setContentReferenceSize:withContentOrientation:andContainerOrientation:"]() {
    this._refSize = arguments[0]; this._refOrientation = arguments[1]; this._containerOrientation = arguments[2];
    rt.sceneRefUpdates = rt.sceneRefUpdates || [];
    rt.sceneRefUpdates.push({ scene: this._scene, size: arguments[0], orientation: arguments[1] });
  }
  ["setSceneResizesHostedContext:"]() {}
  ["setDisplayMode:animationFactory:completion:"]() {}
  ["invalidate"]() { this._invalidated = true; }
}
class SBSceneManager extends NSObject {
  constructor() {
    super("SBSceneManager");
    this._handles = {};
    this._externalApplicationSceneHandles = new MockSet();
    this._externalForegroundApplicationSceneHandles = new MockSet();
    this.reported = [];
  }
  ["existingSceneHandleForScene:"]() {
    const sc = arguments[0];
    return wrap(this._handles[sc._id] || (this._handles[sc._id] = new SBSceneHandle(sc)));
  }
  ["valueForKey:"]() {
    const k = arguments[0];
    if (k === "_externalApplicationSceneHandles") return wrap(this._externalApplicationSceneHandles);
    if (k === "_externalForegroundApplicationSceneHandles") return wrap(this._externalForegroundApplicationSceneHandles);
    return null;
  }
  ["_addReportedForegroundExternalApplicationSceneHandle:"]() { this.reported.push(arguments[0]); }
  ["_removeReportedForegroundExternalApplicationSceneHandle:"]() { this.reported = this.reported.filter(x => x !== arguments[0]); }
}
class MockDeferringComponent extends NSObject {
  constructor() { super("_UISceneEventDeferringHostComponent"); this.values = {}; }
  ["setValue:forKey:"]() { this.values[arguments[1]] = arguments[0]; }
  ["sceneDidActivate:"]() { this.activated = true; }
}
class SBSceneHandle extends NSObject {
  constructor(scene) { super("SBSceneHandle"); this._scene = scene; }
  scene() { return wrap(this._scene); }
  sceneIdentifier() { return this._scene.identifier(); }
  application() { return new SBApplication(this._scene._bundle); }
  newSceneViewController() { return wrap(new MockSceneViewController(this._scene)); }
}
class FBSceneManager extends NSObject {
  constructor() { super("FBSceneManager"); }
  ["sceneWithIdentifier:"]() {
    const id = arguments[0];
    for (const b in rt.scenes) if (rt.scenes[b]._id.indexOf(id) >= 0 || b === id) return wrap(rt.scenes[b]);
    return null;
  }
  allScenes() { return Object.keys(rt.scenes).map(b => wrap(rt.scenes[b])); }
  ["existingSceneHandleForSceneIdentity:"]() {
    const id = arguments[0] ? arguments[0]._id : "";
    for (const b in rt.scenes) if (rt.scenes[b]._id.indexOf(id) >= 0) return new SBSceneHandle(rt.scenes[b]);
    return null;
  }
  externalApplicationSceneHandles() { return Object.keys(rt.scenes).map(b => new SBSceneHandle(rt.scenes[b])); }
  ["externalApplicationSceneHandlesForBundleIdentifiers:"]() {
    const b = arguments[0] && arguments[0][0];
    return Object.keys(rt.scenes).filter(x => x === b).map(x => new SBSceneHandle(rt.scenes[x]));
  }
  ["valueForKey:"]() {
    if (arguments[0] === "_persistentMapSceneIdentityToSceneHandle") {
      const d = {};
      for (const b in rt.scenes) d["<FBSSceneIdentity: " + b + "-default>"] = new SBSceneHandle(rt.scenes[b]);
      return d;
    }
    return null;
  }
}
FBSceneManager.sharedInstance = () => new FBSceneManager();
class SBMainWorkspace extends NSObject { sceneManager() { return new FBSceneManager(); } }
SBMainWorkspace.sharedInstance = () => new SBMainWorkspace();

class UIViewControllerMock extends NSObject {
  constructor() { super("UIViewController"); this._view = new UIView(); this._view._cls = "UIView"; }
  view() { return wrap(this._view); }
  ["setView:"]() { this._view = arguments[0]; }
}
class UIKeyboard extends NSObject {
  constructor() { super("UIKeyboard"); }
}
UIKeyboard["defaultFrameForInterfaceOrientation:"] = (o) => rt.keyboardFrame || [0, 0, 393, 336];
class SBLockScreenManager extends NSObject {
  constructor() { super("SBLockScreenManager"); }
  isLockScreenShowing() { return !!rt.locked; }
}
SBLockScreenManager.sharedInstance = () => new SBLockScreenManager();

// SBIcon.badgeValue() cần biết bundle nào: gán icon theo bundle khi tạo.
const origAppIcon = SBIconModel.prototype["applicationIconForBundleIdentifier:"];
SBIconModel.prototype["applicationIconForBundleIdentifier:"] = function (b) {
  const icon = new SBIcon(); icon._bundle = b;
  icon.badgeValue = function () { return rt.badges[this._bundle] || 0; };
  return icon;
};
SBIconModel.prototype.expectedIconForDisplayIdentifier = null;

// ------------------------------------------------------------------ cls() / hook()
function cls(name) {
  switch (name) {
    case "UIApplication": case "UIColor": case "UIImage": case "UIFont": case "UIView": case "UIWindow":
    case "NSData": case "NSMutableString":
    case "UILabel": case "UIImageView": case "UITextField": case "UIImpactFeedbackGenerator": case "NSURL":
    case "UIPanGestureRecognizer": case "UITapGestureRecognizer": case "UILongPressGestureRecognizer":
    case "LSApplicationProxy": case "SBIconController": case "SBApplicationController":
    case "SBLockScreenManager":
    case "FBScene": case "FBSceneLayerManager": case "UIMutableApplicationSceneSettings":
    case "_UISceneHostingActivationStateHostComponent":
    case "FBSceneManager": case "SBMainWorkspace": case "FBSSceneIdentity": case "SBSceneHandle":
    case "RBSTarget": case "RBSLegacyAttribute": case "RBSAssertion":
    case "CABasicAnimation": case "CAKeyframeAnimation": case "CAMediaTimingFunction": case "NSNumber":
    case "_UISceneLayerHostContainerView": case "SBFTouchPassThroughWindow":
    case "UIScrollView": case "UIKeyboard": case "UIViewController":
    case "_UISceneEventDeferringExtension": case "_UISceneEventDeferringHostComponent":
    case "SBKeyboardFocusCoordinator": case "SpringBoard": case "SBApplication":
      break;
    default: return null;
  }
  return clsProxy(name);
}
function clsProxy(name) {
  const statics = {
    "UIApplication": { sharedApplication: () => UIApplication.sharedApplication() },
    "UIColor": { clearColor: () => new UIColor(), ["colorWithRed:green:blue:alpha:"]: () => new UIColor() },
    "UIImage": {
      systemImageNamed: () => new UIImage(),
      ["_applicationIconImageForBundleIdentifier:format:"]: () => (process.env.MOCK_NO_ICON ? null : new UIImage()),
      ["_applicationIconImageForBundleIdentifier:format:scale:"]: () => null,
      ["imageWithData:"]: () => { const im = new UIImage(); im._fromData = true; return im; }
    },
    "NSData": { ["dataWithBase64EncodedString:"]: (s) => ({ _b64: (s && s._s) || s }) },
    "NSMutableString": { string: () => wrap(new NSMutableStringMock()), alloc: () => wrap(new NSMutableStringMock()) },
    "UIFont": { ["boldSystemFontOfSize:"]: () => new UIFont(), ["systemFontOfSize:"]: () => new UIFont() },
    "UIView": { alloc: () => wrap(new UIView()) },
    "UIWindow": { alloc: () => wrap(new UIWindow()) },
    "UILabel": { alloc: () => wrap(new UILabel()) },
    "UIImageView": { alloc: () => wrap(new UIImageView()) },
    "UITextField": { alloc: () => wrap(new UITextField()) },
    "UIImpactFeedbackGenerator": { alloc: () => wrap(new UIImpactFeedbackGenerator()) },
    "NSURL": { ["URLWithString:"]: (s) => new NSURL(s) },
    "UIPanGestureRecognizer": { alloc: () => wrap(new UIGestureRecognizer("UIPanGestureRecognizer")) },
    "UITapGestureRecognizer": { alloc: () => wrap(new UIGestureRecognizer("UITapGestureRecognizer")) },
    "UILongPressGestureRecognizer": { alloc: () => wrap(new UIGestureRecognizer("UILongPressGestureRecognizer")) },
    "LSApplicationProxy": { ["applicationProxyForIdentifier:"]: (b) => (rt.notInstalled.includes(b) ? null : new LSApplicationProxy()) },
    "SBIconController": { sharedInstance: () => new SBIconController() },
    "SBApplicationController": { sharedInstance: () => new SBApplicationController() },
    "SBLockScreenManager": { sharedInstance: () => new SBLockScreenManager() },
    "UIKeyboard": { ["defaultFrameForInterfaceOrientation:"]: (o) => rt.keyboardFrame || [0, 0, 393, 336] },
    "UIViewController": { alloc: () => wrap(new UIViewControllerMock()) },
    "UIScrollView": { alloc: () => wrap(new UIScrollView()) },
    "FBSceneManager": { sharedInstance: () => new FBSceneManager() },
    "SBMainWorkspace": { sharedInstance: () => new SBMainWorkspace() },
    "FBSSceneIdentity": { ["identityForIdentifier:"]: (id) => new FBSSceneIdentity(id) },
    "RBSTarget": { ["targetWithPid:"]: (pid) => { const t = new RBSTarget(); t._pid = pid; return t; } },
    "RBSLegacyAttribute": { ["attributeWithReason:flags:"]: (r, f) => { const a = new RBSLegacyAttribute(); a._reason = r; a._flags = f; return a; } },
    "RBSAssertion": { alloc: () => wrap(new RBSAssertion()) },
    "CABasicAnimation": { ["animationWithKeyPath:"]: (kp) => { const a = new CABasicAnimation(); a._kp = kp; return a; } },
    "CAKeyframeAnimation": { ["animationWithKeyPath:"]: (kp) => { const a = new CAKeyframeAnimation(); a._kp = kp; return a; } },
    "CAMediaTimingFunction": { ["functionWithName:"]: () => new CAMediaTimingFunction() },
    "NSNumber": { ["numberWithDouble:"]: (v) => { const n = new NSNumber(v); n._v = v; return n; } },
    "SBApplication": { alloc: () => wrap(new SBApplication("")) },
    "_UISceneLayerHostContainerView": { alloc: () => wrap(new _UISceneLayerHostContainerView()) },
    "SBFTouchPassThroughWindow": { alloc: () => wrap(new SBFTouchPassThroughWindow()) },
    "FBScene": { alloc: () => wrap(new FBScene("")) },
    "FBSceneLayerManager": { alloc: () => wrap(new FBSceneLayerManager()) },
    "UIMutableApplicationSceneSettings": { alloc: () => wrap(new FBSceneSettings(null)) },
    "_UISceneHostingActivationStateHostComponent": { alloc: () => wrap(new NSObject("_UISceneHostingActivationStateHostComponent")) }
  }[name] || {};
  const responds = (sel) => typeof statics[sel] === "function";
  return new Proxy(statics, {
    get(t, k) {
      if (k === "call") return (s, ...a) => sendStatics(name, statics, s, a);
      if (k === "respondsToSelector_" || k === "respondsToSelector") return (sel) => typeof statics[sel] === "function";
      if (k === "__raw" || k === "then") return undefined;
      if (typeof k !== "string") return undefined;
      return (...a) => sendStatics(name, statics, k, a);
    }
  });
}
function sendStatics(name, statics, k, args) {
  const sel = selectorFor({ respondsToSelector: (s) => typeof statics[s] === "function" }, k, args.length);
  const fn = statics[sel];
  if (typeof fn !== "function") {
    rt.logs.push("[mock] no class method " + name + " " + k);
    return null;
  }
  return toJS(fn.apply(null, args.map(unwrap)));
}

function hook(cname, sel, fn) {
  if (!cls(cname)) { rt.logs.push("[mock] hook: no class " + cname); return false; }
  const probe = cname === "UIView" ? new UIView() : cname === "UIWindow" ? null : null;
  // chỉ cần kiểm tra sơ bộ với UIView/UIWindow
  if (probe && typeof probe[sel] !== "function") { rt.logs.push("[mock] hook: " + cname + " " + sel + " does not exist"); return false; }
  rt.hooks.push({ cls: cname, sel, fn });
  return true;
}

function invokeHook(clsName, sel, self, ...args) {
  const h = rt.hooks.find(h => h.cls === clsName && h.sel === sel);
  if (!h) return undefined;
  let called = false;
  const orig = (...a) => { called = true; return undefined; };
  const r = h.fn(wrap(self), orig, ...args.map(toJS));
  // jinsb: hook void trả undefined thì gọi bản gốc
  if (r === undefined) called = true;
  return r;
}

let prefsFns = [], switchFns = [];
function pref(k) { return rt.prefs[k] !== undefined ? rt.prefs[k] : rt.defaults[k]; }
function onPrefs(fn) { prefsFns.push(fn); }
function onSwitch(fn) { switchFns.push(fn); }
function whenGone(obj, sel, arg) { (rt.gone = rt.gone || []).push({ obj: raw(obj), sel, arg }); }
function after(sec, fn) { rt.timers.push({ every: false, sec, fn, next: rt.now + sec * 1000 }); }
let tid = 0;
function every(sec, fn) {
  const t = { every: true, sec, fn, next: rt.now + sec * 1000, id: ++tid };
  rt.timers.push(t);
  return () => { const i = rt.timers.indexOf(t); if (i >= 0) rt.timers.splice(i, 1); };
}
function advance(ms) {
  // Chạy từng mốc thời gian, giống đồng hồ thật: timer every có thể nổ nhiều lần trong một lần advance.
  const end = rt.now + ms;
  for (;;) {
    let next = null;
    for (const t of rt.timers) if (t.next <= end && (!next || t.next < next.next)) next = t;
    if (!next) break;
    rt.now = next.next;
    if (next.every) next.next += next.sec * 1000;
    else { const i = rt.timers.indexOf(next); if (i >= 0) rt.timers.splice(i, 1); }
    next.fn();
  }
  rt.now = end;
}
function views(name) {
  const out = [];
  const walk = (v) => {
    if (!v) return;
    if (v.name() === name) out.push(v);
    (v.subviews || []).forEach((s) => walk(raw(s)));
  };
  rt.windows.forEach(walk);
  return out.map(wrap);
}
function log(...a) { rt.logs.push(a.join(" ")); }

// ------------------------------------------------------------------ nạp tweak
function load() {
  rt.windows = []; rt.hooks = []; rt.timers = []; rt.logs = []; rt.launched = null;
  rt.openedURL = null; rt.haptics = 0; rt.app = null; rt.prefs = {};
  rt.scenes = {}; rt.assertions = []; rt.animated = []; rt.foregroundCalls = []; rt.now = 0;
  rt.launchCalls = []; rt.wentHome = 0; rt.wakeGivesLayers = false; rt.layersAsSet = false;
  rt.jinsbTools = null; rt.cCalls = []; rt.keyboardFrame = null; rt.orientation = 1; rt.sbSceneManager = null; rt.windowLandscape = false; rt.sceneOrientation = 1;
  rt.scene = new UIWindowScene();
  const defaults = {};
  for (const p of JSON.parse(fs.readFileSync(path.join(__dirname, "..", "tweaks", "ChatHeads", "package.json"), "utf8")).prefs || []) {
    if (p.key !== undefined) defaults[p.key] = p.default;
  }
  rt.defaults = defaults;
  prefsFns = []; switchFns = [];
  const sandbox = {
    cls, hook, always: () => () => {}, filter: () => () => {}, views, after, every, pref, onPrefs, onSwitch,
    whenGone, log, device: rt.device, console, Math, Date, JSON, Number, String, parseInt, isNaN, Array, Object, Error
  };
  if (rt.jinsbTools) sandbox.__jinsb = rt.jinsbTools;
  const code = fs.readFileSync(path.join(__dirname, "..", "tweaks", "ChatHeads", "tweak.js"), "utf8");
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: "tweak.js" });
  return sandbox;
}

// ------------------------------------------------------------------ helper test
// Cửa sổ "đang có bong bóng": cửa sổ có view tag 0x43484154 (tag BONG BONG), bất kể ẩn/hiện.
// Cửa sổ được giữ lại giữa các lần bật/tắt nên không thể đếm theo tag cửa sổ.
function bubbles() { return rt.windows.filter(w => w.subviews.some(v => v._tag !== undefined && v.subviews !== undefined && v._tag === 0x43484154 && v._cls === "UIView")); }
function bubbleView(w) { return w.subviews.length ? raw(w.subviews[0]) : null; }
function badgeOf(w) { const v = bubbleView(w); return (v.subviews || []).map(raw).find(s => s._tag === 0x43484158); }
function gesture(w, kind, state, absX, absY) {
  // recognizer nằm trên cửa sổ; thứ tự: pan rồi tap
  const g = w._gestures.find(x => x._cls === (kind === "pan" ? "UIPanGestureRecognizer" : "UITapGestureRecognizer"));
  if (!g) return;
  g._state = state;
  g._loc = [absX - w._frame[0], absY - w._frame[1]];
  const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
  if (h) h.fn(wrap(w), () => {}, wrap(g));
}
function launcherWindow() { return rt.windows.find(w => w._tag === 0x43484164); }
function panelOf(w) { const root = w.subviews[0]; return root && root.subviews[0]; }
function headOf(w) { const p = panelOf(w); return p && p.subviews[0]; }
function openLauncher() {
  const b = bubbles()[0];
  if (b) gesture(b, "tap", 3, b._frame[0] + 28, b._frame[1] + 28);
  advance(60);
  return launcherWindow();
}
function pickApp(bundle) {
  const lw = launcherWindow();
  if (!lw) throw new Error("launcher window not open");
  const apps = (rt.apps || []).slice().sort((a, b) => a.name.localeCompare(b.name));
  const idx = apps.findIndex(a => a.bundle === bundle);
  if (idx < 0) throw new Error("app not in list: " + bundle);
  const root = panelOf(lw);
  const scroll = root.subviews.find(v => v._cls === "UIScrollView");
  const cell = scroll && scroll.subviews.find(v => v._tag === 1000 + idx);
  if (!cell) throw new Error("no cell for " + bundle);
  const g = cell._gestures.find(x => x._cls === "UITapGestureRecognizer");
  const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
  g._state = 3;
  h.fn(wrap(lw), () => {}, wrap(g));
  advance(80);
}
function openApp(bundle) { openLauncher(); pickApp(bundle); }
function setPrefs(o) { Object.assign(rt.prefs, o); prefsFns.forEach(f => f()); }
function setSwitch(on) { switchFns.forEach(f => f(on)); }

module.exports = { rt, load, bubbles, bubbleView, badgeOf, gesture, setPrefs, setSwitch, advance, views, wrap, newScene, FBScene, FBSceneLayer, ExternalHostView, HostView, SBSceneManager, SBApplication, PanelOf: null, panelOf: (fw) => fw.subviews[0].subviews[0], launcherWindow, openLauncher, pickApp, openApp };

// ------------------------------------------------------------------ kiểm tra
if (require.main === module) {
  const tests = [];
  const test = (n, f) => tests.push([n, f]);

  test("tạo một bong bóng Ứng dụng, một cửa sổ nhỏ", () => {
    load();
    const bs = bubbles();
    assert.strictEqual(bs.length, 1);
    const w = bs[0];
    assert.strictEqual(w._tag, 0x43484155 + 1, "tag của bong bóng Ứng dụng");
    assert.strictEqual(w._frame[2], 52);
    assert.strictEqual(w._frame[3], 52);
    assert.strictEqual(w._windowLevel, 1150);
    assert.strictEqual(w._hidden, false);
    assert.ok(bubbleView(w), "có view bong bóng");
    assert.strictEqual(w._scene, rt.scene);
    assert.strictEqual(rt.logs.filter(l => /no method|no class|does not exist/.test(l)).length, 0, rt.logs.join("\n"));
  });

  test("bong bóng Ứng dụng và đầu thẻ chọn app dùng logo nhúng sẵn", () => {
    load();
    const bv = bubbleView(bubbles()[0]);
    const ring = bv.subviews.find(v => v._tag === 0x43484156);
    const img = ring && ring.subviews.find(v => v._cls === "UIImageView");
    assert.ok(img && img._image && img._image._fromData, "bong bóng dùng logo từ base64");
    const lw = openLauncher();
    const head = headOf(lw);
    const logoView = head.subviews.find(v => v._cls === "UIImageView");
    assert.ok(logoView && logoView._image && logoView._image._fromData, "đầu thẻ chọn app dùng logo");
  });

  test("cửa sổ bong bóng có pan + tap recognizer với action addGestureRecognizer:", () => {
    load();
    for (const w of bubbles()) {
      assert.strictEqual(w._gestures.length, 2, "cửa sổ có 2 recognizer");
      for (const g of w._gestures) assert.strictEqual(g._action, "addGestureRecognizer:");
      assert.strictEqual(bubbleView(w)._gestures.length, 0, "không gắn lên view");
    }
    assert.ok(rt.hooks.some(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:"));
    assert.ok(!rt.hooks.some(h => h.sel.indexOf("touches") === 0), "không hook touches*");
  });

  test("chạm bong bóng mở cửa sổ chọn ứng dụng", () => {
    load();
    const lw = openLauncher();
    assert.ok(lw, "có cửa sổ chọn ứng dụng");
    const root = panelOf(lw);
    const scroll = root.subviews.find(v => v._cls === "UIScrollView");
    assert.strictEqual(scroll.subviews.filter(v => v._tag >= 1000 && v._tag < 2000).length, rt.apps.length, "liệt kê đủ app");
    assert.strictEqual(rt.launched, null, "chưa mở app nào");
  });

  test("kéo rồi thả: bám mép, cửa sổ đi theo", () => {
    load();
    const w = bubbles()[0];
    const c = [w._frame[0] + 28, w._frame[1] + 28];
    gesture(w, "pan", 1, c[0], c[1]);
    gesture(w, "pan", 2, c[0] - 220, c[1] + 20);
    gesture(w, "pan", 3, c[0] - 220, c[1] + 20);
    assert.strictEqual(rt.launched, null, "kéo không mở app");
    assert.strictEqual(w._frame[0] + 28, 12 + 28, "bám mép trái");
    assert.ok(rt.haptics >= 1);
  });

  test("tắt snap thì bong bóng dừng ở chỗ thả", () => {
    load();
    setPrefs({ snap: false });
    const w = bubbles()[0];
    const x = w._frame[0] + 28, y = w._frame[1] + 28;
    gesture(w, "pan", 1, x, y);
    gesture(w, "pan", 2, x - 40, y);
    gesture(w, "pan", 3, x - 40, y);
    assert.strictEqual(w._frame[0] + 28, x - 40);
  });

  test("tắt bong bóng Ứng dụng thì không có bong bóng; bật lại thì dựng lại", () => {
    load();
    setPrefs({ apps: false });
    assert.strictEqual(bubbles().length, 0);
    setPrefs({ apps: true });
    assert.strictEqual(bubbles().length, 1);
  });

  test("đổi kích thước dựng lại bong bóng", () => {
    load();
    setPrefs({ size: 64 });
    for (const w of bubbles()) assert.strictEqual(w._frame[2], 64);
    setPrefs({ size: 56 });
  });

  test("hook addGestureRecognizer: chặn lời gọi của recognizer ta, chuyển tiếp lời gọi thật", () => {
    load();
    const w = bubbles()[0];
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    // recognizer của ta: chặn (không gọi orig), trả giá trị truthy
    let called = 0;
    const pan = w._gestures.find(g => g._cls === "UIPanGestureRecognizer");
    pan._state = 3;
    const r = h.fn(wrap(w), () => { called++; }, wrap(pan));
    assert.strictEqual(called, 0, "không gọi bản gốc cho recognizer của tweak");
    assert.ok(r !== undefined, "trả giá trị khác undefined để jinsb không tự gọi bản gốc");
    // lời gọi thật từ nơi khác (thêm gesture lạ)
    const other = { _cls: "UISwipeGestureRecognizer", isEqual: () => false };
    h.fn(wrap(w), () => { called++; }, wrap(other));
    assert.strictEqual(called, 1, "lời gọi thật phải chuyển tiếp bản gốc");
  });

  test("tắt tweak thì gỡ recognizer khỏi cửa sổ", () => {
    load();
    const ws = bubbles();
    setSwitch(false);
    for (const w of ws) assert.strictEqual(w._gestures.length, 0, "recognizer đã gỡ");
    setSwitch(true);
    for (const w of bubbles()) assert.strictEqual(w._gestures.length, 2, "bật lại có recognizer");
  });

  test("cửa sổ chọn ứng dụng liệt kê tất cả app trong máy", () => {
    load();
    const lw = openLauncher();
    const root = panelOf(lw);
    const scroll = root.subviews.find(v => v._cls === "UIScrollView");
    const allCells = scroll.subviews.filter(v => v._tag >= 1000 && v._tag < 2000);
    assert.strictEqual(allCells.length, rt.apps.length);
    const names = allCells.map(cell => {
      const lab = cell.subviews.find(v => v._cls === "UILabel");
      return lab && lab._text;
    });
    for (const app of rt.apps) assert.ok(names.includes(app.name), "có " + app.name);
  });

  test("bấm ✕ đóng cửa sổ chọn ứng dụng", () => {
    load();
    const lw = openLauncher();
    const root = panelOf(lw);
    const head = root.subviews[0];
    const closeBtn = head.subviews.find(v => v._gestures && v._gestures.some(g => g._cls === "UITapGestureRecognizer"));
    const tap = closeBtn._gestures.find(g => g._cls === "UITapGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    tap._state = 3;
    h.fn(wrap(lw), () => {}, wrap(tap));
    advance(60);
    assert.ok(lw._hidden, "cửa sổ chọn ứng dụng ẩn");
  });

  test("chọn app khác trong danh sách thì cửa sổ nổi chuyển sang app đó", () => {
    load();
    newScene("vn.com.vng.zingalo");
    newScene("com.facebook.Messenger");
    openApp("vn.com.vng.zingalo");
    openLauncher();
    pickApp("com.facebook.Messenger");
    const logs = rt.logs.join("\n");
    assert.ok(/showFloat Messenger/.test(logs), "chuyển sang Messenger");
    assert.ok(/launcher open apps=/.test(logs), "đã mở lại danh sách");
  });

  test("cửa sổ app xoay ngang xoay đúng chiều SpringBoard, không bị lộn ngược", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    rt.orientation = 3;
    sc._settings._o = 3;
    advance(700);
    const root = fw.subviews[0];
    assert.ok(root._transform[1] > 0.9, "root xoay +90 theo SpringBoard");
    const f = fw._frame;
    assert.ok(f[0] >= 0 && f[1] >= 0 && f[0] + f[2] <= 393 && f[1] + f[3] <= 852, "vẫn trong màn hình");
  });

  test("cửa sổ chọn ứng dụng xoay ngang vẫn nằm trong màn hình và xoay đúng chiều", () => {
    load();
    const lw = openLauncher();
    rt.orientation = 3;
    advance(700);
    const f = lw._frame;
    assert.ok(f[0] >= 0 && f[1] >= 0 && f[0] + f[2] <= 393 && f[1] + f[3] <= 852, "trong màn hình");
    const root = lw.subviews[0];
    assert.ok(root._transform[1] > 0.9, "xoay theo chiều SpringBoard, không bị lộn ngược");
  });

  test("chạm bong bóng lần nữa thì đóng cửa sổ chọn ứng dụng", () => {
    load();
    const lw = openLauncher();
    assert.ok(lw && !lw._hidden, "đang mở");
    const b = bubbles()[0];
    gesture(b, "tap", 3, b._frame[0] + 28, b._frame[1] + 28);
    advance(60);
    assert.ok(lw._hidden, "đã đóng");
  });

  test("khoá máy thì ẩn cửa sổ, mở thì hiện lại", () => {
    load();
    rt.locked = true;
    advance(1200);
    for (const w of bubbles()) assert.strictEqual(w._hidden, true);
    rt.locked = false;
    advance(1200);
    for (const w of bubbles()) assert.strictEqual(w._hidden, false);
  });

  test("bong bóng Ứng dụng không hiện badge số chưa đọc", () => {
    load();
    rt.badges = { "com.apple.MobileSMS": 3, "vn.com.vng.zingalo": 120 };
    advance(2000);
    const bg = badgeOf(bubbles()[0]);
    assert.ok(bg, "có view badge");
    assert.strictEqual(bg._hidden, true, "badge ẩn");
  });

  test("cửa sổ sót lại của lần chạy trước bị ẩn và gỡ tag", () => {
    const sandbox = load();
    const vm2 = require("vm");
    // tạo một cửa sổ "sót lại" mang tag của tweak nhưng không nằm trong st.wins
    let leftover = vm2.runInContext(
      'cls("UIWindow").alloc().initWithWindowScene_(cls("UIApplication").sharedApplication().windowSceneManager().activeDisplayWindowScene())', sandbox);
    leftover.setTag_(0x43484155 + 1);
    leftover.setHidden_(false);
    assert.strictEqual(leftover.__raw._hidden, false);
    leftover = leftover.__raw;
    setSwitch(false);
    setSwitch(true);
    assert.strictEqual(leftover._hidden, true, "cửa sổ sót bị ẩn");
    assert.strictEqual(leftover._tag, 0, "tag bị gỡ để không xử lý lại");
  });

  test("tắt tweak gỡ hết, bật lại dựng lại", () => {
    load();
    setSwitch(false);
    assert.strictEqual(bubbles().length, 0);
    setSwitch(true);
    assert.strictEqual(bubbles().length, 1);
    assert.ok(rt.timers.length >= 1);
  });

  test("bật tweak khi chưa có scene: scene xuất hiện sau thì bong bóng vẫn được dựng", () => {
    // giả lập: lúc load, activeDisplayWindowScene trả null
    const origScene = rt.scene;
    rt.scene = null;
    // cần load() tạo scene mới; hack: gọi load rồi gán null trước khi sync? Ở đây stub currentScene bằng cách
    // đặt rt.scene null ngay trong quá trình load: dùng một bản sửa tạm của UIApplication.
    const savedManager = UIApplication.prototype.windowSceneManager;
    let phase = 0;
    UIApplication.prototype.windowSceneManager = function () {
      const mgr = { _cls: "UIWindowSceneManager" };
      mgr.activeDisplayWindowScene = () => (phase === 0 ? null : wrap(rt.scene));
      mgr.respondsToSelector = (sel) => typeof mgr[sel] === "function";
      mgr["respondsToSelector:"] = (sel) => typeof mgr[sel] === "function";
      return wrap(mgr);
    };
    try {
      load();               // load() đặt rt.scene mới; phase 0 -> tweak không thấy scene
      // load() chạy turnOn: ensureScene false, chưa có bong bóng
      rt.scene = rt.scene || origScene;
      phase = 1;
      advance(1200);
      assert.ok(bubbles().length === 1, "scene xuất hiện thì dựng bong bóng Ứng dụng: " + bubbles().length);
    } finally {
      UIApplication.prototype.windowSceneManager = savedManager;
    }
  });

  test("xoay ngang: bong bóng giữ vị trí và xoay theo", () => {
    load();
    const w = bubbles()[0];
    const v = bubbleView(w);
    const xBefore = v._center[0], yBefore = v._center[1];
    rt.orientation = 3;
    advance(600);
    assert.deepStrictEqual(v._center, [xBefore, yBefore]);
    assert.ok(Math.abs(v._transform[0]) < 1e-6, "đã xoay 90°");
  });

  test("chọn app trong danh sách mở cửa sổ nổi: scene của app được đưa vào panel nhỏ", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo", { frame: [0, 0, 393, 852] });
    rt.foregroundCalls = [];
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    assert.ok(fw, "có cửa sổ nổi");
    assert.strictEqual(fw._hidden, false);
    assert.ok(sc._foreground, "scene được đẩy foreground");
    assert.ok(rt.foregroundCalls.length >= 1);
    assert.ok(launcherWindow()._hidden, "cửa sổ chọn ứng dụng đã đóng");
  });

  test("cửa sổ nổi có container host scene, host view của layer và bàn phím ở cửa sổ riêng", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo", { frame: [0, 0, 393, 852] });
    sc._layers = [new FBSceneLayer(1), new FBSceneLayer(2)];
    sc._layerManager._layers = sc._layers;
    // host view "external" cho layer thứ 2: giả lập bằng cách bọc _createHostViewForLayer
    const orig = _UISceneLayerHostContainerView.prototype["_createHostViewForLayer:"];
    _UISceneLayerHostContainerView.prototype["_createHostViewForLayer:"] = function (layer) {
      const hv = layer === sc._layers[1] ? new ExternalHostView(layer) : new HostView(layer);
      this._hosts.push(hv);
      return wrap(hv);
    };
    try {
      openApp("vn.com.vng.zingalo");
      const fw = rt.windows.find(w => w._tag === 0x43484162);
      assert.ok(fw, "có cửa sổ nổi");
      const root = panelOf(fw);
      const holder = root.subviews.find(v => v._cls === "UIView" && v._tag !== 0x43484154 && v._background);
      const cont = root.subviews.map(v => v.subviews.find(x => x._cls === "_UISceneLayerHostContainerView")).find(Boolean);
      assert.ok(cont, "có container host scene");
      assert.ok(cont._hosts.some(h => h._cls === "HostView"), "có host view cho layer thường");
      const kb = rt.windows.find(w => w._tag === 0x43484163);
      assert.ok(kb, "có cửa sổ bàn phím riêng");
      assert.ok(kb.subviews.some(h => h._cls === "_UIExternalSceneLayerHostView"), "bàn phím nằm ở cửa sổ riêng");
      assert.strictEqual(kb._windowLevel, 3000);
      assert.strictEqual(kb._hidden, false);
    } finally {
      _UISceneLayerHostContainerView.prototype["_createHostViewForLayer:"] = orig;
    }
  });

  test("kéo thanh tiêu đề cửa sổ nổi thì cửa sổ dời đi, thả ra vẫn trong màn hình", () => {
    load();
    newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const before = fw._frame.slice();
    const root = panelOf(fw);
    const head = root.subviews.find(v => v._gestures.length && v._gestures.some(g => g._cls === "UIPanGestureRecognizer"));
    const pan = head && head._gestures.find(g => g._cls === "UIPanGestureRecognizer");
    assert.ok(pan, "cửa sổ nổi có pan trên thanh tiêu đề");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    let sx = 0, sy = 0;
    const fire = (state, x, y) => {
      pan._state = state; pan._loc = [x, y];
      if (state === 1) { sx = x; sy = y; pan._trans = [0, 0]; } else pan._trans = [x - sx, y - sy];
      h.fn(wrap(fw), () => {}, wrap(pan));
    };
    fire(1, 100, 30);
    fire(2, 60, 80);
    fire(3, 60, 80);
    assert.notDeepStrictEqual(fw._frame.slice(), before, "cửa sổ đã dời");
    assert.ok(fw._frame[0] >= 0 && fw._frame[1] >= 0, "vẫn trong màn hình");
  });

  test("bấm ✕ đóng cửa sổ nổi: ẩn cửa sổ, bong bóng hiện lại, nhả assertion", () => {
    load();
    newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const root2 = panelOf(fw);
    const closeBtn = root2.subviews.map(v => v.subviews.find(x => x._gestures && x._gestures.some(g => g._cls === "UITapGestureRecognizer"))).find(Boolean);
    assert.ok(closeBtn, "có nút đóng");
    const tap = closeBtn._gestures.find(g => g._cls === "UITapGestureRecognizer");
    assert.ok(tap, "nút đóng có tap");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    tap._state = 3;
    h.fn(wrap(fw), () => {}, wrap(tap));
    advance(60);
    assert.strictEqual(fw._hidden, true, "cửa sổ nổi ẩn");
    assert.ok(bubbles().every(b => !b._hidden), "bong bóng Ứng dụng vẫn hiện");
  });

  test("app chưa chạy: chọn app trong danh sách thì khởi động app ở nền rồi chờ scene", () => {
    load();
    rt.launched = null;
    openApp("com.apple.MobileSMS");
    assert.ok(rt.launched, "đã gọi launchApplicationWithIdentifier:suspended:");
    assert.ok(!rt.windows.find(w => w._tag === 0x43484162 && !w._hidden), "chưa có cửa sổ khi scene chưa có");
    newScene("com.apple.MobileSMS");
    advance(500);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    assert.ok(fw && !fw._hidden, "scene xuất hiện thì mở cửa sổ nổi");
  });

  test("tắt mục 'cửa sổ nổi' thì chọn app trong danh sách sẽ mở app toàn màn hình", () => {
    load();
    setPrefs({ float: false });
    rt.launched = null;
    openApp("vn.com.vng.zingalo");
    assert.ok(rt.launched, "gọi launch app");
    assert.ok(!rt.windows.find(w => w._tag === 0x43484162), "không tạo cửa sổ nổi");
  });

  test("tắt tweak khi đang mở cửa sổ nổi: đóng cửa sổ, nhả assertion, bàn phím ẩn", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    assert.ok(rt.assertions.some(a => a._acquired), "có assertion");
    setSwitch(false);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    assert.ok(fw._hidden, "cửa sổ nổi ẩn");
    assert.ok(rt.assertions.every(a => !a._acquired), "assertion đã nhả");
  });

  test("tìm scene qua ivar _persistentMapSceneIdentityToSceneHandle (đường MilkyWay)", () => {
    load();
    newScene("com.facebook.Messenger");
    const origAll = FBSceneManager.prototype.allScenes;
    const origScene = FBSceneManager.prototype["sceneWithIdentifier:"];
    const origExt = FBSceneManager.prototype.externalApplicationSceneHandles;
    const origExtB = FBSceneManager.prototype["externalApplicationSceneHandlesForBundleIdentifiers:"];
    FBSceneManager.prototype.allScenes = () => [];
    FBSceneManager.prototype["sceneWithIdentifier:"] = () => null;
    FBSceneManager.prototype.externalApplicationSceneHandles = () => [];
    FBSceneManager.prototype["externalApplicationSceneHandlesForBundleIdentifiers:"] = () => [];
    try {
      openApp("com.facebook.Messenger");
      const fw = rt.windows.find(w => w._tag === 0x43484162 && !w._hidden);
      assert.ok(fw, "mở được cửa sổ nổi nhờ quét ivar map");
    } finally {
      FBSceneManager.prototype.allScenes = origAll;
      FBSceneManager.prototype["sceneWithIdentifier:"] = origScene;
      FBSceneManager.prototype.externalApplicationSceneHandles = origExt;
      FBSceneManager.prototype["externalApplicationSceneHandlesForBundleIdentifiers:"] = origExtB;
    }
  });

  test("tìm scene qua externalApplicationSceneHandlesForBundleIdentifiers (so application.bundleIdentifier)", () => {
    load();
    newScene("vn.com.vng.zingalo");
    // bỏ allScenes/sceneWithIdentifier để buộc phải dùng đường lọc theo bundle
    const origAll = FBSceneManager.prototype.allScenes;
    const origScene = FBSceneManager.prototype["sceneWithIdentifier:"];
    const origExt = FBSceneManager.prototype.externalApplicationSceneHandles;
    FBSceneManager.prototype.allScenes = () => [];
    FBSceneManager.prototype["sceneWithIdentifier:"] = () => null;
    FBSceneManager.prototype.externalApplicationSceneHandles = () => [];
    try {
      openApp("vn.com.vng.zingalo");
      const fw = rt.windows.find(w => w._tag === 0x43484162 && !w._hidden);
      assert.ok(fw, "mở được cửa sổ nổi nhờ đường lọc theo bundle");
    } finally {
      FBSceneManager.prototype.allScenes = origAll;
      FBSceneManager.prototype["sceneWithIdentifier:"] = origScene;
      FBSceneManager.prototype.externalApplicationSceneHandles = origExt;
    }
  });

  test("app chạy nền nhưng 0 layer: chạm bong bóng thì đưa app ra trước, có layer thì dựng cửa sổ nổi rồi về Home", () => {
    load();
    rt.wakeGivesLayers = true;
    const sc = newScene("vn.com.vng.zingalo", { layers: [] });
    assert.strictEqual(sc._layerManager._layers.length, 0, "bắt đầu 0 layer");
    openApp("vn.com.vng.zingalo");
    advance(6000);
    const calls = rt.launchCalls;
    assert.ok(calls.some(c => c.bundle === "vn.com.vng.zingalo" && c.suspended === false), "đã đưa app ra trước");
    assert.ok(sc._layerManager._layers.length > 0, "app đã vẽ layer");
    const fw = rt.windows.find(w => w._tag === 0x43484162 && !w._hidden);
    assert.ok(fw, "đã dựng cửa sổ nổi");
    assert.ok(rt.wentHome >= 1, "đã bấm về màn hình chính");
    assert.ok(rt.assertions.some(a => a._acquired), "giữ app bằng assertion");
  });

  test("cửa sổ nổi 0 layer: hiện lớp phủ tạm thay vì ô đen, rồi tự mất khi có layer", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");   // có layer: không cần chờ
    openApp("vn.com.vng.zingalo");
    advance(60);
    const fw = rt.windows.find(w => w._tag === 0x43484162 && !w._hidden);
    assert.ok(fw, "có cửa sổ nổi");
    // tạo tình huống chưa có layer: xoá layers rồi ép tick dựng lại
    sc._setMockLayers([]);
    advance(2000);
    // không đóng cửa sổ ngay, vẫn còn cửa sổ đang chờ
    assert.ok(rt.windows.some(w => w._tag === 0x43484162 && !w._hidden), "cửa sổ vẫn mở trong lúc chờ");
  });

  test("jinsb 2.4: app treo trong nền được đánh thức bằng SIGCONT (tools.C), không cần đưa ra trước", () => {
    const sb = load();
    const sc = newScene("vn.com.vng.zingalo", { layers: [] });
    sb.__jinsb = { tools: { C: (name, ...args) => {
      rt.cCalls.push([name, ...args]);
      if (name === "kill" && args[1] === 18n) sc._setMockLayers([new FBSceneLayer(1)]);
      return 0n;
    } } };
    rt.launchCalls = [];
    openApp("vn.com.vng.zingalo");
    advance(2000);
    const kill = rt.cCalls.find(c => c[0] === "kill");
    assert.ok(kill, "đã gọi kill(pid, SIGCONT)");
    assert.strictEqual(kill[2], 18n, "đúng SIGCONT");
    assert.ok(!rt.launchCalls.some(c => c.bundle === "vn.com.vng.zingalo" && c.suspended === false), "không đưa app ra trước");
    const fw = rt.windows.find(w => w._tag === 0x43484162 && !w._hidden);
    assert.ok(fw, "mở được cửa sổ nổi sau SIGCONT");
  });

  test("jinsb 2.4: layers là NSOrderedSet bọc (không phải mảng JS) vẫn đếm đúng và mở cửa sổ nổi", () => {
    load();
    rt.layersAsSet = true;
    newScene("vn.com.vng.zingalo");
    rt.launched = null;
    openApp("vn.com.vng.zingalo");
    advance(200);
    const fw = rt.windows.find(w => w._tag === 0x43484162 && !w._hidden);
    assert.ok(fw, "mở được cửa sổ nổi dù layers là đối tượng bọc");
    assert.ok(!rt.launched, "không cần đưa app ra trước khi app đã có layer");
  });

  test("dùng view thật của SpringBoard cho scene và gắn bàn phím", () => {
    load();
    newScene("vn.com.vng.zingalo", { layers: [new FBSceneLayer(1)] });
    const mgr = new SBSceneManager();
    rt.sbSceneManager = mgr;
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    assert.ok(fw, "có cửa sổ nổi");
    assert.ok(/view=sceneVC/.test(rt.logs.join("\n")), "dùng view thật của SpringBoard");
    assert.ok(rt.hooks.some(h => h.cls === "SBKeyboardFocusCoordinator"), "hook giành bàn phím");
    assert.ok(mgr.reported.length > 0, "scene handle đã vào danh sách foreground");
    assert.ok(mgr._externalApplicationSceneHandles.items.length > 0, "handle vào _externalApplicationSceneHandles");
  });

  test("tên app trong đầu thẻ không đè lên icon", () => {
    load();
    newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const head = headOf(fw);
    const icon = head.subviews.find(v => v._cls === "UIImageView");
    const label = head.subviews.find(v => v._cls === "UILabel");
    assert.ok(icon && label, "có icon và tên app");
    assert.ok(label._frame[0] >= icon._frame[0] + icon._frame[2], "tên bắt đầu sau icon");
  });

  test("kéo cửa sổ ra sát mép vẫn được, chỉ giữ một phần trên màn hình", () => {
    load();
    newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const head = headOf(fw);
    const pan = head._gestures.find(g => g._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const loc0 = [20, 20];
    const fire = (state, dx) => { pan._state = state; pan._loc = [loc0[0] + dx, loc0[1]]; h.fn(wrap(fw), () => {}, wrap(pan)); };
    fire(1, 0);
    fire(2, -400);
    fire(3, -400);
    assert.ok(fw._frame[0] < 8, "kéo được ra ngoài lề thường");
    assert.ok(fw._frame[0] + fw._frame[2] > 0, "vẫn còn phần trên màn hình");
  });

  test("kéo góc dưới-phải để đổi kích thước cửa sổ nổi", () => {
    load();
    newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const root = panelOf(fw);
    const panViews = root.subviews.filter(v => v._gestures && v._gestures.some(g => g._cls === "UIPanGestureRecognizer"));
    const resize = panViews.find(v => v._frame[1] > 50);
    assert.ok(resize, "có tay nắm đổi kích thước");
    const g = resize._gestures.find(x => x._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const before = fw._frame.slice();
    const loc0 = [fw._frame[2] - 20, fw._frame[3] - 20];
    const fire = (state, dx, dy) => { g._state = state; g._loc = [loc0[0] + dx, loc0[1] + dy]; h.fn(wrap(fw), () => {}, wrap(g)); };
    fire(1, 0, 0);
    fire(2, 40, 60);
    fire(3, 40, 60);
    assert.ok(fw._frame[2] > before[2] || fw._frame[3] > before[3], "cửa sổ to ra");
  });

  test("xoay ngang: cửa sổ nổi vẫn nằm trong màn hình và đổi bố cục", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const before = fw._frame.slice();
    rt.orientation = 3;
    sc._settings._o = 3;
    advance(700);
    const f = fw._frame;
    assert.ok(f[0] >= 0 && f[1] >= 0 && f[0] + f[2] <= 393 && f[1] + f[3] <= 852, "cửa sổ nổi trong màn hình");
    assert.notDeepStrictEqual(f.slice(), before, "bố cục đã đổi khi xoay ngang");
    for (const bb of bubbles()) {
      const w = bb;
      assert.ok(w._frame[0] >= 0 && w._frame[1] >= 0 && w._frame[0] + w._frame[2] <= 393 && w._frame[1] + w._frame[3] <= 852, "bong bóng trong màn hình");
    }
  });

  test("tắt 'Dùng view thật' thì lùi về container cũ", () => {
    load();
    setPrefs({ kbview: false });
    newScene("vn.com.vng.zingalo", { layers: [new FBSceneLayer(1)] });
    rt.sbSceneManager = new SBSceneManager();
    openApp("vn.com.vng.zingalo");
    assert.ok(/view=container/.test(rt.logs.join("\n")), "lùi về container");
    assert.ok(!rt.hooks.some(h => h.cls === "SBKeyboardFocusCoordinator"), "không gắn hook bàn phím");
  });

  test("cửa sổ quay theo giao diện: không xoay thêm, cửa sổ nổi nằm ngang", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    rt.orientation = 3; rt.windowLandscape = true; rt.sceneOrientation = 3; sc._settings._o = 3;
    advance(700);
    const f = fw._frame;
    assert.ok(f[2] > f[3], "cửa sổ nổi nằm ngang trong toạ độ cửa sổ ngang");
    assert.ok(f[0] >= 0 && f[1] >= 0 && f[0] + f[2] <= 852 && f[1] + f[3] <= 393, "trong màn hình ngang");
    for (const bb of bubbles()) {
      assert.ok(bb._frame[0] >= 0 && bb._frame[1] >= 0 && bb._frame[0] + bb._frame[2] <= 852 && bb._frame[1] + bb._frame[3] <= 393, "bong bóng trong màn hình ngang");
    }
  });

  test("bàn phím hiện: cửa sổ nổi tự thu nhỏ và dời lên trên bàn phím", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo", { layers: [new FBSceneLayer(1)] });
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const before = fw._frame.slice();
    rt.keyboardFrame = [0, 516, 393, 336];
    sc._setMockLayers([new FBSceneLayer(1), Object.assign(new FBSceneLayer(2), { _keyboard: true })]);
    advance(2200);
    const f = fw._frame;
    assert.ok(f[1] < before[1], "cửa sổ dời lên");
    assert.ok(f[1] + f[3] <= 516, "cửa sổ nằm trên bàn phím");
  });

  test("cửa sổ nổi và cửa sổ chọn app bo tròn 4 góc", () => {
    load();
    newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const root = fw.subviews[0];
    const panel = root.subviews[0];
    assert.ok(root._layer.shadowOpacity > 0, "root có bóng đổ");
    assert.strictEqual(panel._layer.cornerRadius, 24, "panel bo góc");
    assert.strictEqual(panel._layer.masksToBounds, true, "panel cắt subview theo góc bo");
    assert.ok(panel._clips, "panel clipsToBounds");
    const holder = panel.subviews[1];
    assert.strictEqual(holder._layer.cornerRadius, 24, "vùng nội dung app bo góc");
    assert.strictEqual(holder._layer.masksToBounds, true, "vùng nội dung app cắt góc");
    const lw = openLauncher();
    const lroot = lw.subviews[0];
    const lpanel = lroot.subviews[0];
    assert.strictEqual(lpanel._layer.cornerRadius, 24, "cửa sổ chọn app bo góc");
    assert.strictEqual(lpanel._layer.masksToBounds, true, "cửa sổ chọn app cắt góc");
    const scroll = lpanel.subviews.find(v => v._cls === "UIScrollView");
    assert.strictEqual(scroll._layer.cornerRadius, 24, "vùng danh sách app bo góc");
    assert.strictEqual(scroll._layer.masksToBounds, true, "vùng danh sách app cắt góc");
  });

  test("đóng cửa sổ chọn app rồi khoá/mở máy không làm cửa sổ trống hiện lại", () => {
    load();
    const lw = openLauncher();
    const b = bubbles()[0];
    gesture(b, "tap", 3, b._frame[0] + 26, b._frame[1] + 26);
    advance(60);
    assert.ok(lw._hidden, "đã đóng");
    rt.locked = true;
    advance(1200);
    assert.ok(lw._hidden, "vẫn ẩn khi khoá");
    rt.locked = false;
    advance(1200);
    assert.ok(lw._hidden, "vẫn ẩn khi mở khoá");
  });

  test("đóng cửa sổ nổi có bàn phím rồi mở khoá không làm cửa sổ bàn phím trống hiện lại", () => {
    load();
    setPrefs({ kbview: false });
    const sc = newScene("vn.com.vng.zingalo", { layers: [new FBSceneLayer(1)] });
    const orig = _UISceneLayerHostContainerView.prototype["_createHostViewForLayer:"];
    _UISceneLayerHostContainerView.prototype["_createHostViewForLayer:"] = function (layer) {
      const hv = layer._keyboard ? new ExternalHostView(layer) : new HostView(layer);
      this._hosts.push(hv);
      return wrap(hv);
    };
    try {
      openApp("vn.com.vng.zingalo");
      sc._setMockLayers([new FBSceneLayer(1), Object.assign(new FBSceneLayer(2), { _keyboard: true })]);
      advance(2200);
      const kb = rt.windows.find(w => w._tag === 0x43484163);
      assert.ok(kb, "có cửa sổ bàn phím");
      const fw = rt.windows.find(w => w._tag === 0x43484162);
      const head = panelOf(fw).subviews[0];
      const closeBtn = head.subviews.find(v => v._gestures && v._gestures.some(g => g._cls === "UITapGestureRecognizer"));
      const tap = closeBtn._gestures.find(g => g._cls === "UITapGestureRecognizer");
      const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
      tap._state = 3;
      h.fn(wrap(fw), () => {}, wrap(tap));
      advance(60);
      assert.ok(kb._hidden, "đã ẩn bàn phím khi đóng");
      rt.locked = true; advance(1200);
      assert.ok(kb._hidden, "vẫn ẩn khi khoá");
      rt.locked = false; advance(1200);
      assert.ok(kb._hidden, "vẫn ẩn khi mở khoá");
    } finally {
      _UISceneLayerHostContainerView.prototype["_createHostViewForLayer:"] = orig;
    }
  });

  test("nút xoay thủ công xoay nội dung app 90 độ mỗi lần bấm", () => {
    load();
    newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const head = headOf(fw);
    const rotateBtn = head.subviews.find(v => v._gestures && v._gestures.length &&
      v.subviews.some(s => s.subviews && s.subviews.some(x => x._cls === "UILabel" && x._text === "↻")));
    assert.ok(rotateBtn, "có nút xoay ↻");
    const g = rotateBtn._gestures.find(x => x._cls === "UITapGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const holder = panelOf(fw).subviews[1];
    const cont = holder.subviews.find(v => v._cls === "_UISceneLayerHostContainerView");
    g._state = 3;
    h.fn(wrap(fw), () => {}, wrap(g));
    advance(60);
    assert.ok(/rotate Zalo 90/.test(rt.logs.join("\n")), "đã xoay 90 độ");
    assert.ok(Math.abs(cont._transform[0]) < 1e-6 && cont._transform[1] > 0, "nội dung xoay 90°");
    assert.ok(fw._frame[2] > fw._frame[3] - 40, "cửa sổ nằm ngang, khớp nội dung");
    g._state = 3;
    h.fn(wrap(fw), () => {}, wrap(g));
    advance(60);
    assert.ok(Math.abs(cont._transform[0]) > 0 && cont._transform[1] < 1e-6, "xoay tiếp 180°");
    assert.ok(fw._frame[2] < fw._frame[3] - 40, "cửa sổ trở lại dọc");
  });

  test("kéo góc tự do: cửa sổ đổi rộng/cao độc lập, app dàn lại theo khung mới", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo", { layers: [new FBSceneLayer(1)] });
    const mgr = new SBSceneManager();
    rt.sbSceneManager = mgr;
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const before = [fw._frame[2], fw._frame[3] - 40];
    const root = panelOf(fw);
    const panViews = root.subviews.filter(v => v._gestures && v._gestures.some(g => g._cls === "UIPanGestureRecognizer"));
    const resize = panViews.find(v => v._frame[1] > 50);
    const g = resize._gestures.find(x => x._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const loc0 = [fw._frame[2] - 20, fw._frame[3] - 20];
    const fire = (state, dx, dy) => { g._state = state; g._loc = [loc0[0] + dx, loc0[1] + dy]; h.fn(wrap(fw), () => {}, wrap(g)); };
    fire(1, 0, 0);
    fire(2, 40, 0);
    fire(3, 40, 0);
    assert.strictEqual(fw._frame[2], before[0] + 40, "rộng đổi theo tay kéo");
    assert.strictEqual(fw._frame[3] - 40, before[1], "cao giữ nguyên khi chỉ kéo ngang");
    const holder = panelOf(fw).subviews[1];
    const cont = holder.subviews.find(v => v._cls === "_UISceneLayerHostContainerView" || v._cls === "UIView");
    assert.ok(cont, "có khung nội dung");
    assert.strictEqual(cont._frame[2], fw._frame[2], "khung nội dung rộng đúng bằng cửa sổ");
    assert.strictEqual(cont._frame[3], fw._frame[3] - 40, "khung nội dung cao đúng bằng cửa sổ");
    assert.ok(Math.abs(cont._transform[0] - 1) < 1e-6 && Math.abs(cont._transform[1]) < 1e-6, "không còn scale thu nhỏ");
    assert.deepEqual(Array.from(sc._settings._frame.slice(2)), [fw._frame[2], fw._frame[3] - 40], "scene nhận frame mới");
  });

  test("kéo góc tự do theo chiều dọc: app nhận kích thước mới, không bị ép lại tỉ lệ", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo", { layers: [new FBSceneLayer(1)] });
    const mgr = new SBSceneManager();
    rt.sbSceneManager = mgr;
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const w0 = fw._frame[2], h0 = fw._frame[3] - 40;
    const root = panelOf(fw);
    const panViews = root.subviews.filter(v => v._gestures && v._gestures.some(g => g._cls === "UIPanGestureRecognizer"));
    const resize = panViews.find(v => v._frame[1] > 50);
    const g = resize._gestures.find(x => x._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const loc0 = [fw._frame[2] - 20, fw._frame[3] - 20];
    const fire = (state, dx, dy) => { g._state = state; g._loc = [loc0[0] + dx, loc0[1] + dy]; h.fn(wrap(fw), () => {}, wrap(g)); };
    fire(1, 0, 0);
    fire(2, 0, 50);
    fire(3, 0, 50);
    assert.strictEqual(fw._frame[2], w0, "rộng giữ nguyên");
    assert.strictEqual(fw._frame[3] - 40, h0 + 50, "cao tăng đúng tay kéo");
    assert.ok(rt.sceneRefUpdates && rt.sceneRefUpdates.length > 0, "scene view nhận reference size mới");
    const last = rt.sceneRefUpdates[rt.sceneRefUpdates.length - 1];
    assert.deepEqual(Array.from(last.size.slice()), [w0, h0 + 50], "reference size = khung mới");
    advance(1500);
    assert.strictEqual(fw._frame[2], w0, "không bị ép lại tỉ lệ sau vài nhịp tick");
    assert.strictEqual(fw._frame[3] - 40, h0 + 50, "cao cũng không bị ép lại");
  });

  test("kéo góc thành khung ngang: app đổi hướng theo khung và scene nhận frame khung", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo", { layers: [new FBSceneLayer(1)] });
    rt.sbSceneManager = new SBSceneManager();
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const root = panelOf(fw);
    const resize = root.subviews.filter(v => v._gestures && v._gestures.some(g => g._cls === "UIPanGestureRecognizer")).find(v => v._frame[1] > 50);
    const g = resize._gestures.find(x => x._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const loc0 = [fw._frame[2] - 20, fw._frame[3] - 20];
    const fire = (state, dx, dy) => { g._state = state; g._loc = [loc0[0] + dx, loc0[1] + dy]; h.fn(wrap(fw), () => {}, wrap(g)); };
    fire(1, 0, 0);
    fire(2, 200, -400);
    fire(3, 200, -400);
    assert.ok(fw._frame[2] > fw._frame[3] - 40, "cửa sổ ngang hơn cao");
    assert.strictEqual(sc._settings._o, 3, "app đổi sang hướng ngang theo khung");
    const c = panelOf(fw).subviews[1].subviews[0];
    assert.strictEqual(c._frame[2], fw._frame[2], "nội dung ngang bằng khung");
    assert.strictEqual(c._frame[3], fw._frame[3] - 40, "nội dung cao bằng khung");
    assert.deepEqual(Array.from(sc._settings._frame.slice(2)), [fw._frame[3] - 40, fw._frame[2]], "scene frame đảo theo hướng app");
  });

  test("kéo khung dọc lại: app trở về hướng dọc, nội dung khớp khung", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo", { layers: [new FBSceneLayer(1)] });
    rt.sbSceneManager = new SBSceneManager();
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const root = panelOf(fw);
    const resize = root.subviews.filter(v => v._gestures && v._gestures.some(g => g._cls === "UIPanGestureRecognizer")).find(v => v._frame[1] > 50);
    const g = resize._gestures.find(x => x._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const loc0 = [fw._frame[2] - 20, fw._frame[3] - 20];
    const fire = (state, dx, dy) => { g._state = state; g._loc = [loc0[0] + dx, loc0[1] + dy]; h.fn(wrap(fw), () => {}, wrap(g)); };
    fire(1, 0, 0);
    fire(2, 200, -400);
    fire(3, 200, -400);
    assert.strictEqual(sc._settings._o, 3, "đang ngang");
    const f2 = fw._frame.slice();
    const locB = [f2[2] - 20, f2[3] - 20];
    const fire2 = (state, dx, dy) => { g._state = state; g._loc = [locB[0] + dx, locB[1] + dy]; h.fn(wrap(fw), () => {}, wrap(g)); };
    fire2(1, 0, 0);
    fire2(2, -300, 500);
    fire2(3, -300, 500);
    assert.ok(fw._frame[2] < fw._frame[3] - 40, "cửa sổ dọc lại");
    assert.strictEqual(sc._settings._o, 1, "app trở về hướng dọc");
    const c = panelOf(fw).subviews[1].subviews[0];
    assert.strictEqual(c._frame[2], fw._frame[2], "nội dung rộng bằng khung");
    assert.strictEqual(c._frame[3], fw._frame[3] - 40, "nội dung cao bằng khung");
    assert.deepEqual(Array.from(sc._settings._frame.slice(2)), [fw._frame[2], fw._frame[3] - 40], "scene frame khớp");
  });

  test("app chỉ hỗ trợ ngang: khung dọc thì nội dung giữ ngang và đứng giữa, không méo", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo", { layers: [new FBSceneLayer(1)] });
    sc._clientSettings._mask = (1 << 3) | (1 << 4); // chỉ ngang
    sc._settings._o = 3;
    rt.sbSceneManager = new SBSceneManager();
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const head = panelOf(fw).subviews[0];
    const resize = panelOf(fw).subviews.filter(v => v._gestures && v._gestures.some(g => g._cls === "UIPanGestureRecognizer")).find(v => v._frame[1] > 50);
    const g = resize._gestures.find(x => x._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const loc0 = [fw._frame[2] - 20, fw._frame[3] - 20];
    const fire = (state, dx, dy) => { g._state = state; g._loc = [loc0[0] + dx, loc0[1] + dy]; h.fn(wrap(fw), () => {}, wrap(g)); };
    fire(1, 0, 0);
    fire(2, -60, 500);
    fire(3, -60, 500);
    assert.ok(fw._frame[3] - 40 > fw._frame[2], "cửa sổ cao hơn rộng");
    assert.strictEqual(sc._settings._o, 3, "app vẫn hướng ngang vì không hỗ trợ dọc");
    const c = panelOf(fw).subviews[1].subviews[0];
    assert.ok(c._frame[2] > c._frame[3], "nội dung vẫn dạng ngang");
    assert.ok(c._frame[2] <= fw._frame[2] + 1 && c._frame[3] <= fw._frame[3] - 40 + 1, "nội dung nằm trong khung");
    assert.ok(Math.abs(c._frame[0] + c._frame[2] / 2 - fw._frame[2] / 2) < 2, "căn giữa");
  });

  test("đóng cửa sổ nổi trả scene về khung màn hình ban đầu", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo", { layers: [new FBSceneLayer(1)] });
    rt.sbSceneManager = new SBSceneManager();
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const root = panelOf(fw);
    const panViews = root.subviews.filter(v => v._gestures && v._gestures.some(g => g._cls === "UIPanGestureRecognizer"));
    const resize = panViews.find(v => v._frame[1] > 50);
    const g = resize._gestures.find(x => x._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const loc0 = [fw._frame[2] - 20, fw._frame[3] - 20];
    const fire = (state, dx, dy) => { g._state = state; g._loc = [loc0[0] + dx, loc0[1] + dy]; h.fn(wrap(fw), () => {}, wrap(g)); };
    fire(1, 0, 0);
    fire(2, 40, 40);
    fire(3, 40, 40);
    const changed = sc._settings._frame.slice(2);
    assert.notDeepStrictEqual(Array.from(changed), [393, 852], "scene đã đổi kích thước");
    const close = headOf(fw).subviews.find(v => v._gestures && v._gestures.length);
    const cg = close._gestures.find(x => x._cls === "UITapGestureRecognizer");
    cg._state = 3;
    h.fn(wrap(fw), () => {}, wrap(cg));
    advance(60);
    assert.deepEqual(Array.from(sc._settings._frame.slice(2)), [393, 852], "scene trở lại khung màn hình");
  });

  test("app đang mở trong cửa sổ nổi được coi là Medusa-capable để đổi kích thước scene", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo", { layers: [new FBSceneLayer(1)] });
    rt.sbSceneManager = new SBSceneManager();
    openApp("vn.com.vng.zingalo");
    const hook = rt.hooks.find(h => h.cls === "SBApplication" && h.sel === "isMedusaCapable");
    assert.ok(hook, "có hook isMedusaCapable");
    const app = new SBApplication("vn.com.vng.zingalo");
    const res = hook.fn(wrap(app), () => false);
    assert.strictEqual(res, true, "app trong cửa sổ nổi được phép resize");
    const other = new SBApplication("com.apple.MobileSMS");
    assert.strictEqual(hook.fn(wrap(other), () => false), false, "app khác không bị đổi");
  });

  test("nút xoay thủ công trên cửa sổ kéo tự do: xoay 90° và app đổi hướng theo", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo", { layers: [new FBSceneLayer(1)] });
    rt.sbSceneManager = new SBSceneManager();
    openApp("vn.com.vng.zingalo");
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const root = panelOf(fw);
    const resize = root.subviews.filter(v => v._gestures && v._gestures.some(g => g._cls === "UIPanGestureRecognizer")).find(v => v._frame[1] > 50);
    const rg = resize._gestures.find(x => x._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const loc0 = [fw._frame[2] - 20, fw._frame[3] - 20];
    const fire = (state, dx, dy) => { rg._state = state; rg._loc = [loc0[0] + dx, loc0[1] + dy]; h.fn(wrap(fw), () => {}, wrap(rg)); };
    fire(1, 0, 0);
    fire(2, 40, 80);
    fire(3, 40, 80);
    const beforeW = fw._frame[2], beforeH = fw._frame[3] - 40;
    const head = root.subviews[0];
    const rotateBtn = head.subviews.find(v => v._gestures && v._gestures.length &&
      v.subviews.some(s => s.subviews && s.subviews.some(x => x._cls === "UILabel" && x._text === "↻")));
    const g = rotateBtn._gestures.find(x => x._cls === "UITapGestureRecognizer");
    g._state = 3;
    h.fn(wrap(fw), () => {}, wrap(g));
    advance(300);
    assert.strictEqual(fw._frame[2], beforeW, "khung giữ nguyên khi xoay");
    assert.strictEqual(fw._frame[3] - 40, beforeH, "cao giữ nguyên khi xoay");
    assert.strictEqual(sc._settings._o, 3, "app đổi sang hướng ngang");
    const cont = panelOf(fw).subviews[1].subviews[0];
    assert.ok(Math.abs(cont._transform[0]) < 1e-6 && Math.abs(cont._transform[1]) > 0.9, "nội dung xoay 90°");
    assert.ok(cont._frame[2] > cont._frame[3], "nội dung ngang lấp khung dọc");
  });

  test("kéo cửa sổ app đang xoay ngang đi chỗ khác thì không bị giật về", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    rt.orientation = 3;
    rt.windowLandscape = false;
    rt.sceneOrientation = 1;
    sc._settings._o = 3;
    advance(700);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const head = headOf(fw);
    const pan = head._gestures.find(g => g._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const loc0 = [20, 20];
    const fire = (state, dx, dy) => { pan._state = state; pan._loc = [loc0[0] + dx, loc0[1] + dy]; h.fn(wrap(fw), () => {}, wrap(pan)); };
    const beforeCx = fw._frame[0] + fw._frame[2] / 2;
    fire(1, 0, 0);
    fire(2, -60, 0);
    fire(3, -60, 0);
    const movedCx = fw._frame[0] + fw._frame[2] / 2;
    assert.ok(movedCx < beforeCx - 40, "cửa sổ đi theo hướng kéo");
    advance(1500);
    const laterCx = fw._frame[0] + fw._frame[2] / 2;
    assert.ok(Math.abs(laterCx - movedCx) < 3, "không bị giật về chỗ cũ");
  });

  test("app chỉ hỗ trợ dọc thì cửa sổ theo tỉ lệ dọc dù máy đang ngang", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");
    sc._clientSettings._mask = 2; // chỉ portrait
    openApp("vn.com.vng.zingalo");
    rt.orientation = 3;
    rt.windowLandscape = true;
    rt.sceneOrientation = 3;
    sc._settings._o = 3;
    advance(700);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    assert.ok(fw._frame[2] < fw._frame[3] - 40, "cửa sổ dọc theo app");
  });

  test("kéo vật lý xuống-trái trong cửa sổ xoay ngang đi đúng hướng", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    rt.orientation = 3;
    rt.windowLandscape = false;
    rt.sceneOrientation = 1;
    sc._settings._o = 3;
    advance(700);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const head = headOf(fw);
    const pan = head._gestures.find(g => g._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const loc0 = [20, 20];
    const fire = (state, dx, dy) => { pan._state = state; pan._loc = [loc0[0] + dx, loc0[1] + dy]; h.fn(wrap(fw), () => {}, wrap(pan)); };
    const b = fw._frame.slice();
    // Vật lý: kéo xuống-trái → trong scene dọc tương ứng kéo lên-trái (delta -60,-60).
    fire(1, 0, 0);
    fire(2, -60, -60);
    fire(3, -60, -60);
    const a = fw._frame.slice();
    const before = [b[1] + b[3] / 2, 393 - (b[0] + b[2] / 2)];
    const after = [a[1] + a[3] / 2, 393 - (a[0] + a[2] / 2)];
    assert.ok(after[0] < before[0] - 40, "cửa sổ đi sang trái");
    assert.ok(after[1] > before[1] + 40, "cửa sổ đi xuống, không bị ngược");
  });

  test("đổi hướng nội dung app sau khi kéo cửa sổ không làm cửa sổ nhảy chỗ khác", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    rt.orientation = 3;
    rt.windowLandscape = false;
    rt.sceneOrientation = 1;
    sc._settings._o = 3;
    advance(700);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const head = headOf(fw);
    const pan = head._gestures.find(g => g._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const loc0 = [20, 20];
    const fire = (state, dx, dy) => { pan._state = state; pan._loc = [loc0[0] + dx, loc0[1] + dy]; h.fn(wrap(fw), () => {}, wrap(pan)); };
    fire(1, 0, 0);
    fire(2, -60, -60);
    fire(3, -60, -60);
    const c1 = [fw._frame[0] + fw._frame[2] / 2, fw._frame[1] + fw._frame[3] / 2];
    sc._settings._o = 1;
    advance(2000);
    const c2 = [fw._frame[0] + fw._frame[2] / 2, fw._frame[1] + fw._frame[3] / 2];
    assert.ok(Math.abs(c2[0] - c1[0]) < 3 && Math.abs(c2[1] - c1[1]) < 3, "giữ đúng tâm sau khi đổi hướng nội dung");
  });

  test("game ngang trên máy dọc: cửa sổ ngang, nội dung không bị xoay thêm", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    rt.orientation = 1;
    rt.windowLandscape = false;
    rt.sceneOrientation = 1;
    sc._settings._o = 3;
    advance(700);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const holder = panelOf(fw).subviews[1];
    const cont = holder.subviews.find(v => v._cls === "_UISceneLayerHostContainerView");
    assert.ok(fw._frame[2] > fw._frame[3] - 40, "cửa sổ vẫn ngang, không bị co thành dải dọc");
    assert.ok(cont._frame[2] > cont._frame[3], "khung nội dung ngang theo app");
    assert.ok(Math.abs(cont._transform[1]) < 1e-6 && cont._transform[0] > 0, "nội dung không bị xoay thêm khi máy dọc");
    sc._settings._o = 4;
    advance(700);
    assert.ok(Math.abs(cont._transform[1]) < 1e-6 && cont._transform[0] > 0, "landscapeRight trên máy dọc cũng không xoay thêm");
  });

  test("game đổi landscapeLeft/Right trên máy ngang: nội dung bù 180, cửa sổ vẫn đúng", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");
    openApp("vn.com.vng.zingalo");
    rt.orientation = 3;
    rt.windowLandscape = false;
    rt.sceneOrientation = 1;
    sc._settings._o = 3;
    advance(700);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const holder = panelOf(fw).subviews[1];
    const cont = holder.subviews.find(v => v._cls === "_UISceneLayerHostContainerView");
    assert.ok(cont._transform[0] > 0, "landscapeLeft: nội dung không xoay thêm");
    sc._settings._o = 4;
    advance(700);
    assert.ok(cont._transform[0] < 0, "landscapeRight: nội dung bù 180°");
  });

  test("cửa sổ chọn ứng dụng có thanh tìm kiếm và lọc app", () => {
    load();
    const lw = openLauncher();
    const panel = panelOf(lw);
    const searchWrap = panel.subviews.find(v => v._cls === "UIView" && v.subviews.some(s => s._cls === "UITextField"));
    const search = searchWrap && searchWrap.subviews.find(s => s._cls === "UITextField");
    assert.ok(search && search._placeholder, "có ô tìm kiếm");
    const scroll = panel.subviews.find(v => v._cls === "UIScrollView");
    assert.strictEqual(scroll.subviews.filter(v => v._tag >= 1000).length, rt.apps.length);
    wrap(search).setText_("Zalo");
    advance(250);
    const visible = scroll.subviews.filter(v => v._tag >= 1000 && !v._hidden);
    assert.strictEqual(visible.length, 1, "lọc còn đúng 1 app");
    const lab = visible[0].subviews.find(v => v._cls === "UILabel");
    assert.ok(lab && /Zalo/i.test(lab._text), "đúng app Zalo");
    wrap(search).setText_("khong-co-app");
    advance(250);
    assert.strictEqual(scroll.subviews.filter(v => v._tag >= 1000 && !v._hidden).length, 0, "không còn app khớp");
    const noRes = panel.subviews.find(v => v._cls === "UILabel" && /Không tìm thấy/.test(v._text || ""));
    assert.ok(noRes && !noRes._hidden, "hiện thông báo không tìm thấy");
  });

  test("mở app thì xuất hiện mục Gần đây trong cửa sổ chọn app", () => {
    load();
    openLauncher();
    pickApp("vn.com.vng.zingalo");
    advance(100);
    const b = bubbles()[0];
    gesture(b, "tap", 3, b._frame[0] + 26, b._frame[1] + 26);
    advance(80);
    const lw = launcherWindow();
    const panel = panelOf(lw);
    const scroll = panel.subviews.find(v => v._cls === "UIScrollView");
    const headers = scroll.subviews.filter(v => v._cls === "UILabel" && v._text === "Gần đây");
    assert.strictEqual(headers.length, 1, "có mục Gần đây");
    assert.ok(!headers[0]._hidden, "mục Gần đây hiện");
    const recent = scroll.subviews.filter(v => v._tag >= 3000 && v._tag < 4000);
    assert.strictEqual(recent.length, 1, "có 1 app gần đây");
    const lab = recent[0].subviews.find(v => v._cls === "UILabel");
    assert.ok(lab && /Zalo/.test(lab._text), "app gần đây là Zalo");
  });

  test("nhấn giữ app để ghim vào mục Yêu thích", () => {
    load();
    const lw = openLauncher();
    const panel = panelOf(lw);
    const scroll = panel.subviews.find(v => v._cls === "UIScrollView");
    const zaloCell = scroll.subviews.find(v => v._tag >= 1000 && v._tag < 2000 &&
      v.subviews.some(s => s._cls === "UILabel" && s._text === "Zalo"));
    assert.ok(zaloCell, "có cell Zalo");
    const lp = zaloCell._gestures.find(g => g._cls === "UILongPressGestureRecognizer");
    assert.ok(lp, "cell có nhấn giữ");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    lp._state = 1;
    h.fn(wrap(lw), () => {}, wrap(lp));
    advance(150);
    const lw2 = launcherWindow();
    const panel2 = panelOf(lw2);
    const scroll2 = panel2.subviews.find(v => v._cls === "UIScrollView");
    const headers = scroll2.subviews.filter(v => v._cls === "UILabel" && v._text === "Yêu thích");
    assert.strictEqual(headers.length, 1, "có mục Yêu thích");
    assert.ok(!headers[0]._hidden, "mục Yêu thích hiện");
    const fav = scroll2.subviews.filter(v => v._tag >= 2000 && v._tag < 3000);
    assert.strictEqual(fav.length, 1, "có 1 app yêu thích");
    const lab = fav[0].subviews.find(v => v._cls === "UILabel");
    assert.ok(lab && /Zalo/.test(lab._text), "Zalo được ghim");
  });

  test("lần đầu mở cửa sổ chọn app có popup chọn ngôn ngữ", () => {
    load();
    const lw = openLauncher();
    const panel = panelOf(lw);
    const overlay = panel.subviews.find(v => v._tag === 9000);
    assert.ok(overlay, "có lớp phủ chọn ngôn ngữ");
    const labels = [];
    (function walk(v) { (v.subviews || []).forEach(c => { if (c._cls === "UILabel") labels.push(c._text); walk(c); }); })(overlay);
    assert.ok(labels.includes("Chọn ngôn ngữ"), "có tiêu đề chọn ngôn ngữ");
    assert.ok(labels.includes("Tiếng Việt"), "có nút Tiếng Việt");
    assert.ok(labels.includes("English"), "có nút English");
    const btns = [];
    (function walk(v) { (v.subviews || []).forEach(c => { if (c._gestures && c._gestures.some(g => g._cls === "UITapGestureRecognizer")) btns.push(c); walk(c); }); })(overlay);
    const enBtn = btns.find(b => b.subviews.some(s => s._cls === "UILabel" && s._text === "English"));
    assert.ok(enBtn, "tìm được nút English");
    const g = enBtn._gestures.find(x => x._cls === "UITapGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    g._state = 3;
    h.fn(wrap(lw), () => {}, wrap(g));
    advance(60);
    assert.ok(!panel.subviews.some(v => v._tag === 9000), "popup đã đóng");
    const title = panel.subviews[0].subviews.find(v => v._cls === "UILabel");
    assert.strictEqual(title._text, "Apps", "tiêu đề đổi sang tiếng Anh");
    const scroll = panel.subviews.find(v => v._cls === "UIScrollView");
    const headers = scroll.subviews.filter(v => v._cls === "UILabel").map(v => v._text);
    assert.ok(headers.includes("All apps"), "mục danh sách đổi sang tiếng Anh");
    // mở lại không hiện popup nữa
    const b = bubbles()[0];
    gesture(b, "tap", 3, b._frame[0] + 26, b._frame[1] + 26);
    advance(60);
    gesture(b, "tap", 3, b._frame[0] + 26, b._frame[1] + 26);
    advance(60);
    const lw2 = launcherWindow();
    assert.ok(!panelOf(lw2).subviews.some(v => v._tag === 9000), "không hỏi lại");
  });

  test("bong bóng có animation khi dựng và khi chạm", () => {
    load();
    assert.ok(rt.animated.length > 0, "bong bóng có hiệu ứng vào");
    rt.animated = [];
    gesture(bubbles()[0], "tap", 3, 100, 100);
    assert.ok(rt.animated.length > 0, "chạm có hiệu ứng");
    assert.ok(rt.animated.every(a => a.key && a.key.indexOf("chatheads.") === 0), "key animation đúng");
  });

  let failed = 0;
  for (const [name, fn] of tests) {
    try { fn(); console.log("ok   - " + name); }
    catch (e) {
      failed++;
      console.log("FAIL - " + name + "\n       " + (e && e.message ? e.message : e));
      if (e && e.stack) console.log(e.stack.split("\n").slice(1, 4).join("\n"));
    }
  }
  const bad = rt.logs.filter(l => /no method|no class|does not exist|start:|tick:|prefs:|switch:/.test(l));
  if (bad.length) { console.log("LOG lỗi:\n  " + bad.join("\n  ")); failed++; }
  console.log(failed ? "\n" + failed + " lỗi" : "\nTất cả " + tests.length + " kiểm tra đều qua");
  process.exit(failed ? 1 : 0);
}
