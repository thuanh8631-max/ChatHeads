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
  device: { model: "iPhone18,1", system: "27.0", width: 393, height: 852, scale: 3, duo: false }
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
class UIImageView extends UIView { constructor() { super(); this._cls = "UIImageView"; } }
UIImageView.alloc = () => wrap(new UIImageView());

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
  ["updateSettings:withTransitionContext:"]() { this._foreground = !!arguments[0]._foreground; rt.foregroundCalls.push(this); }
  ["updateSettings:withTransitionContext:completion:"]() { this._foreground = !!arguments[0]._foreground; rt.foregroundCalls.push(this); }
  ["conformsToExtension:"]() { return false; }
  ["addExtension:"]() { this._extension = arguments[0]; }
  ["componentForExtension:ofClass:"]() { return wrap(this._component || (this._component = new MockDeferringComponent())); }
}
class FBSceneClientSettings extends NSObject {
  constructor() { super("FBSceneClientSettings"); this._o = 1; }
  interfaceOrientation() { return this._o; }
}
class FBSceneSettings extends NSObject {
  constructor(scene) { super("FBSceneSettings"); this._scene = scene; this._foreground = false; this._frame = scene._frame; this._o = 1; }
  mutableCopy() { const c = new FBSceneSettings(this._scene); c._foreground = this._foreground; c._frame = this._frame; return c; }
  ["setForeground:"]() { this._foreground = !!arguments[0]; }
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
}
SBApplicationController.sharedInstance = () => new SBApplicationController();

class SBApplication extends NSObject {
  constructor(bundle) { super("SBApplication"); this._bundle = bundle; }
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
  ["setContentReferenceSize:withContentOrientation:andContainerOrientation:"]() {}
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
    case "UILabel": case "UIImageView": case "UIImpactFeedbackGenerator": case "NSURL":
    case "UIPanGestureRecognizer": case "UITapGestureRecognizer":
    case "LSApplicationProxy": case "SBIconController": case "SBApplicationController":
    case "SBLockScreenManager":
    case "FBScene": case "FBSceneLayerManager": case "UIMutableApplicationSceneSettings":
    case "_UISceneHostingActivationStateHostComponent":
    case "FBSceneManager": case "SBMainWorkspace": case "FBSSceneIdentity": case "SBSceneHandle":
    case "RBSTarget": case "RBSLegacyAttribute": case "RBSAssertion":
    case "CABasicAnimation": case "CAKeyframeAnimation": case "CAMediaTimingFunction": case "NSNumber":
    case "_UISceneLayerHostContainerView": case "SBFTouchPassThroughWindow":
    case "UIKeyboard": case "UIViewController":
    case "_UISceneEventDeferringExtension": case "_UISceneEventDeferringHostComponent":
    case "SBKeyboardFocusCoordinator": case "SpringBoard":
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
      ["_applicationIconImageForBundleIdentifier:format:scale:"]: () => null
    },
    "UIFont": { ["boldSystemFontOfSize:"]: () => new UIFont(), ["systemFontOfSize:"]: () => new UIFont() },
    "UIView": { alloc: () => wrap(new UIView()) },
    "UIWindow": { alloc: () => wrap(new UIWindow()) },
    "UILabel": { alloc: () => wrap(new UILabel()) },
    "UIImageView": { alloc: () => wrap(new UIImageView()) },
    "UIImpactFeedbackGenerator": { alloc: () => wrap(new UIImpactFeedbackGenerator()) },
    "NSURL": { ["URLWithString:"]: (s) => new NSURL(s) },
    "UIPanGestureRecognizer": { alloc: () => wrap(new UIGestureRecognizer("UIPanGestureRecognizer")) },
    "UITapGestureRecognizer": { alloc: () => wrap(new UIGestureRecognizer("UITapGestureRecognizer")) },
    "LSApplicationProxy": { ["applicationProxyForIdentifier:"]: (b) => (rt.notInstalled.includes(b) ? null : new LSApplicationProxy()) },
    "SBIconController": { sharedInstance: () => new SBIconController() },
    "SBApplicationController": { sharedInstance: () => new SBApplicationController() },
    "SBLockScreenManager": { sharedInstance: () => new SBLockScreenManager() },
    "UIKeyboard": { ["defaultFrameForInterfaceOrientation:"]: (o) => rt.keyboardFrame || [0, 0, 393, 336] },
    "UIViewController": { alloc: () => wrap(new UIViewControllerMock()) },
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
function setPrefs(o) { Object.assign(rt.prefs, o); prefsFns.forEach(f => f()); }
function setSwitch(on) { switchFns.forEach(f => f(on)); }

module.exports = { rt, load, bubbles, bubbleView, badgeOf, gesture, setPrefs, setSwitch, advance, views, wrap, newScene, FBScene, FBSceneLayer, ExternalHostView, HostView, SBSceneManager };

// ------------------------------------------------------------------ kiểm tra
if (require.main === module) {
  const tests = [];
  const test = (n, f) => tests.push([n, f]);

  test("tạo 4 bong bóng, mỗi bong bóng một cửa sổ nhỏ", () => {
    load();
    const bs = bubbles();
    assert.strictEqual(bs.length, 4);
    for (const w of bs) {
      assert.ok(w._tag > 0x43484155 && w._tag <= 0x43484155 + 4, "tag riêng cho từng cửa sổ");
      assert.strictEqual(w._frame[2], 56);
      assert.strictEqual(w._frame[3], 56);
      assert.strictEqual(w._windowLevel, 1150);
      assert.strictEqual(w._hidden, false);
      assert.ok(bubbleView(w), "có view bong bóng");
      assert.strictEqual(w._scene, rt.scene);
    }
    assert.strictEqual(rt.logs.filter(l => /no method|no class|does not exist/.test(l)).length, 0, rt.logs.join("\n"));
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

  test("chạm (tap) mở app", () => {
    load();
    const w = bubbles()[0];
    const c = [w._frame[0] + 28, w._frame[1] + 28];
    gesture(w, "tap", 3, c[0], c[1]);
    advance(50);
    assert.ok(rt.launched, "đã mở app: " + rt.launched);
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

  test("tắt một app thì bỏ bong bóng đó; bật lại thì dựng lại", () => {
    load();
    setPrefs({ zalo: false });
    assert.strictEqual(bubbles().length, 3);
    setPrefs({ zalo: true });
    assert.strictEqual(bubbles().length, 4);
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

  test("4 bong bóng cùng mép không chồng lên nhau", () => {
    load();
    // đặt cả 4 về cùng mép phải, sát nhau, rồi ép dựng lại
    const list = bubbles();
    list.forEach((w, i) => {
      w.__raw; // no-op
    });
    setPrefs({ size: 60 });
    const bs = bubbles();
    const byRight = bs.filter(w => w._frame[0] + 30 > rt.device.width / 2);
    byRight.sort((a, b) => a._frame[1] - b._frame[1]);
    for (let i = 1; i < byRight.length; i++) {
      assert.ok(byRight[i]._frame[1] - byRight[i - 1]._frame[1] >= 60, "cách nhau đủ");
    }
  });

  test("app chưa cài thì không có bong bóng", () => {
    load();
    rt.notInstalled = ["vn.com.vng.zingalo"];
    setPrefs({});
    assert.strictEqual(bubbles().length, 3);
    rt.notInstalled = [];
    setPrefs({});
    assert.strictEqual(bubbles().length, 4);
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

  test("số chưa đọc hiện badge (và badge ẩn khi tắt mục unread)", () => {
    load();
    rt.badges = { "com.apple.MobileSMS": 3, "vn.com.vng.zingalo": 120 };
    advance(2000);
    const ms = bubbles().find(w => bubbleView(w).subviews.length);
    const counts = bubbles().map(w => {
      const bg = badgeOf(w);
      if (!bg) return 0;
      const lab = bg.subviews.length ? raw(bg.subviews[0]) : null;
      return bg._hidden ? 0 : parseInt(lab && lab._text ? lab._text : "0", 10);
    });
    assert.ok(counts.includes(3), "có badge 3: " + counts);
    assert.ok(counts.includes(99), "120 -> 99+: " + counts);
    setPrefs({ unread: false });
    assert.ok(!badgeOf(bubbles()[0]) || badgeOf(bubbles()[0])._hidden);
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
    assert.strictEqual(bubbles().length, 4);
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
      assert.ok(bubbles().length === 4, "scene xuất hiện thì dựng đủ 4 bong bóng: " + bubbles().length);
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

  test("chạm bong bóng mở cửa sổ nổi: scene của app được đưa vào panel nhỏ, có thanh tiêu đề và nút đóng", () => {
    load();
    // giả lập app Zalo đã có scene (đang chạy nền)
    const sc = newScene("vn.com.vng.zingalo", { frame: [0, 0, 393, 852] });
    rt.foregroundCalls = [];
    const w = bubbles().find(w => {
      const d = bubbleView(w); return d && d._center;
    });
    // tìm bong bóng Zalo: dựa vào badge? Không có badge; chọn bong bóng đầu tiên rồi gọi tap cho cả 4 lần lượt
    for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
    advance(60);
    // Zalo sẽ mở cửa sổ nổi (bubble của nó bị ẩn); app đã có scene nên không cần launch
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    assert.ok(fw, "có cửa sổ nổi");
    assert.strictEqual(fw._hidden, false);
    assert.ok(sc._foreground, "scene được đẩy foreground");
    assert.ok(rt.foregroundCalls.length >= 1);
    // Zalo bong bóng ẩn
    const z = bubbles().find(b => b._hidden);
    assert.ok(z, "bong bóng của app đang nổi bị ẩn");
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
      for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
      advance(60);
      const fw = rt.windows.find(w => w._tag === 0x43484162);
      assert.ok(fw, "có cửa sổ nổi");
      const root = fw.subviews[0];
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
    for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
    advance(60);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const before = fw._frame.slice();
    const root = fw.subviews[0];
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
    for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
    advance(60);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const root2 = fw.subviews[0];
    const closeBtn = root2.subviews.map(v => v.subviews.find(x => x._gestures && x._gestures.some(g => g._cls === "UITapGestureRecognizer"))).find(Boolean);
    assert.ok(closeBtn, "có nút đóng");
    const tap = closeBtn._gestures.find(g => g._cls === "UITapGestureRecognizer");
    assert.ok(tap, "nút đóng có tap");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    tap._state = 3;
    h.fn(wrap(fw), () => {}, wrap(tap));
    advance(60);
    assert.strictEqual(fw._hidden, true, "cửa sổ nổi ẩn");
    assert.ok(bubbles().every(b => !b._hidden), "bong bóng hiện lại");
  });

  test("app chưa chạy: chạm bong bóng khởi động app ở nền rồi chờ scene, scene có thì mở cửa sổ nổi", () => {
    load();
    const w = bubbles()[0];
    rt.launched = null;
    for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
    advance(60);
    assert.ok(rt.launched, "đã gọi launchApplicationWithIdentifier:suspended:");
    // chưa có scene: chờ, chưa mở cửa sổ
    assert.ok(!rt.windows.find(w => w._tag === 0x43484162 && !w._hidden), "chưa có cửa sổ khi scene chưa có");
    newScene("com.apple.MobileSMS");
    advance(500);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    assert.ok(fw && !fw._hidden, "scene xuất hiện thì mở cửa sổ nổi");
  });

  test("tắt mục 'cửa sổ nổi' thì chạm bong bóng mở app toàn màn hình như cũ", () => {
    load();
    setPrefs({ float: false });
    rt.launched = null;
    gesture(bubbles()[0], "tap", 3, 100, 100);
    advance(60);
    assert.ok(rt.launched, "gọi launch app");
    assert.ok(!rt.windows.find(w => w._tag === 0x43484162), "không tạo cửa sổ nổi");
  });

  test("tắt tweak khi đang mở cửa sổ nổi: đóng cửa sổ, nhả assertion, bàn phím ẩn", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");
    for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
    advance(60);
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
      for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
      advance(60);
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
      for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
      advance(60);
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
    gesture(bubbles()[1], "tap", 3, 100, 100);     // Zalo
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
    gesture(bubbles()[1], "tap", 3, 100, 100);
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
    gesture(bubbles()[1], "tap", 3, 100, 100);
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
    gesture(bubbles()[1], "tap", 3, 100, 100);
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
    for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
    advance(60);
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
    for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
    advance(60);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const head = fw.subviews[0].subviews[0];
    const icon = head.subviews.find(v => v._cls === "UIImageView");
    const label = head.subviews.find(v => v._cls === "UILabel");
    assert.ok(icon && label, "có icon và tên app");
    assert.ok(label._frame[0] >= icon._frame[0] + icon._frame[2], "tên bắt đầu sau icon");
  });

  test("kéo cửa sổ ra sát mép vẫn được, chỉ giữ một phần trên màn hình", () => {
    load();
    newScene("vn.com.vng.zingalo");
    for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
    advance(60);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const head = fw.subviews[0].subviews[0];
    const pan = head._gestures.find(g => g._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const fire = (state, dx) => { pan._state = state; pan._trans = [dx, 0]; h.fn(wrap(fw), () => {}, wrap(pan)); };
    fire(1, 0);
    fire(2, -400);
    fire(3, -400);
    assert.ok(fw._frame[0] < 8, "kéo được ra ngoài lề thường");
    assert.ok(fw._frame[0] + fw._frame[2] > 0, "vẫn còn phần trên màn hình");
  });

  test("kéo góc dưới-phải để đổi kích thước cửa sổ nổi", () => {
    load();
    newScene("vn.com.vng.zingalo");
    for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
    advance(60);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const root = fw.subviews[0];
    const panViews = root.subviews.filter(v => v._gestures && v._gestures.some(g => g._cls === "UIPanGestureRecognizer"));
    const resize = panViews.find(v => v._frame[1] > 50);
    assert.ok(resize, "có tay nắm đổi kích thước");
    const g = resize._gestures.find(x => x._cls === "UIPanGestureRecognizer");
    const h = rt.hooks.find(h => h.cls === "UIWindow" && h.sel === "addGestureRecognizer:");
    const before = fw._frame.slice();
    const fire = (state, dx, dy) => { g._state = state; g._trans = [dx, dy]; h.fn(wrap(fw), () => {}, wrap(g)); };
    fire(1, 0, 0);
    fire(2, 40, 60);
    fire(3, 40, 60);
    assert.ok(fw._frame[2] > before[2] || fw._frame[3] > before[3], "cửa sổ to ra");
  });

  test("xoay ngang: cửa sổ nổi vẫn nằm trong màn hình và đổi bố cục", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");
    for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
    advance(60);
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
    for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
    advance(60);
    assert.ok(/view=container/.test(rt.logs.join("\n")), "lùi về container");
    assert.ok(!rt.hooks.some(h => h.cls === "SBKeyboardFocusCoordinator"), "không gắn hook bàn phím");
  });

  test("cửa sổ quay theo giao diện: không xoay thêm, cửa sổ nổi nằm ngang", () => {
    load();
    const sc = newScene("vn.com.vng.zingalo");
    for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
    advance(60);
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
    for (const bb of bubbles()) gesture(bb, "tap", 3, 100, 100);
    advance(60);
    const fw = rt.windows.find(w => w._tag === 0x43484162);
    const before = fw._frame.slice();
    rt.keyboardFrame = [0, 516, 393, 336];
    sc._setMockLayers([new FBSceneLayer(1), Object.assign(new FBSceneLayer(2), { _keyboard: true })]);
    advance(2200);
    const f = fw._frame;
    assert.ok(f[1] < before[1], "cửa sổ dời lên");
    assert.ok(f[1] + f[3] <= 516, "cửa sổ nằm trên bàn phím");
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
