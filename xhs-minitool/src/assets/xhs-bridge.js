/**
 * 小红书小工具端能力与兼容基线桥接层（ES2017 / Chrome 61）
 * 严格遵循小红书小工具在线文档契约：
 * - window.xhs.miniTool.getWindowInfo (9.49+ / 9.55+ capsule)
 * - window.xhs.miniTool.vibrateShort / vibrateLong (9.50+)
 * - window.xhs.miniTool.setKeepScreenOn (9.55+)
 * - window.xhs.miniTool.getStorage / setStorage (9.46+，不回退到浏览器存储)
 */
(function (global) {
  'use strict';

  var cachedBuildVersion = null;
  var keepScreenOnActive = false;
  var visibilityHandlers = [];

  function getMiniTool() {
    return global.xhs && global.xhs.miniTool ? global.xhs.miniTool : null;
  }

  function readBuildVersion(launchOptions) {
    var env = launchOptions && launchOptions.miniToolEnv;
    return Number(env && env.buildVersion) || 0;
  }

  function getClientVersion(buildVersion) {
    return Math.floor((Number(buildVersion) || 0) / 1000);
  }

  function isClientVersionAtLeast(buildVersion, minVer) {
    return getClientVersion(buildVersion) >= minVer;
  }

  async function getBuildVersion() {
    if (cachedBuildVersion !== null) {
      return cachedBuildVersion;
    }
    var syncVer = readBuildVersion(global.xhs && global.xhs.launchOptions);
    if (syncVer) {
      cachedBuildVersion = syncVer;
      return syncVer;
    }
    var mt = getMiniTool();
    if (!mt || typeof mt.getLaunchOptions !== 'function') {
      cachedBuildVersion = 0;
      return 0;
    }
    try {
      var opts = await mt.getLaunchOptions();
      cachedBuildVersion = readBuildVersion(opts);
      return cachedBuildVersion;
    } catch (err) {
      cachedBuildVersion = 0;
      return 0;
    }
  }

  /* 行为检测 Flex gap（Chrome 61 不支持 flex gap，仅支持 grid-gap） */
  function detectFlexGap() {
    try {
      var flex = document.createElement('div');
      flex.style.position = 'absolute';
      flex.style.visibility = 'hidden';
      flex.style.display = 'flex';
      flex.style.flexDirection = 'column';
      flex.style.rowGap = '1px';
      flex.appendChild(document.createElement('div'));
      flex.appendChild(document.createElement('div'));
      document.body.appendChild(flex);
      var supported = flex.scrollHeight === 1;
      if (flex.parentNode) {
        flex.parentNode.removeChild(flex);
      }
      if (supported) {
        document.documentElement.classList.add('supports-flex-gap');
      }
    } catch (err) {
      // 保持 margin 基线层
    }
  }

  /* 顶部安全区与悬浮按钮/胶囊精确避让（9.49+ 独立圆形按钮 back/me/share 与 9.55+ capsule） */
  function isVisibleRect(rect) {
    return Boolean(rect && Number(rect.width) > 0 && Number(rect.height) > 0);
  }

  function applyWindowInfoSnapshot(info) {
    if (!info) return false;
    var menuButtons = info.menuButtons || {};
    var capsule = menuButtons.capsule;
    var buttonRects = isVisibleRect(capsule)
      ? [capsule]
      : [menuButtons.back, menuButtons.me, menuButtons.share].filter(isVisibleRect);
    var safeTop = (info.safeArea && Number(info.safeArea.top)) || 0;
    var statusTop = Number(info.statusBarHeight) || 0;
    var contentTop = buttonRects.reduce(function (top, rect) {
      return Math.max(top, Number(rect.bottom) || 0);
    }, Math.max(safeTop, statusTop));

    /* 若容器尚未上报有效按钮矩形，则按安全区 + 46px 兜底，避免悬浮按钮压到卡片 */
    if (buttonRects.length === 0 && contentTop > 0) {
      contentTop += 46;
    }
    if (contentTop > 0) {
      document.documentElement.style.setProperty('--xhs-top-offset', Math.round(contentTop + 10) + 'px');
      document.documentElement.classList.add('has-xhs-top-offset');
      return true;
    }
    return false;
  }

  async function applyWindowAvoidance() {
    var syncWin = global.xhs && global.xhs.launchOptions && global.xhs.launchOptions.miniToolEnv && global.xhs.launchOptions.miniToolEnv.windowInfo;
    if (syncWin) {
      applyWindowInfoSnapshot(syncWin);
    }
    var mt = getMiniTool();
    var buildVer = await getBuildVersion();
    if (!mt || typeof mt.getWindowInfo !== 'function' || !isClientVersionAtLeast(buildVer, 9490)) {
      return;
    }
    try {
      var info = await mt.getWindowInfo();
      applyWindowInfoSnapshot(info);
    } catch (err) {
      // 回退至 CSS 安全区 + 顶部按钮安全留白
    }
  }

  /* 软键盘可视视口高度维护 */
  function setupViewportHeight() {
    function updateHeight() {
      var h = (global.visualViewport && global.visualViewport.height) || global.innerHeight || 0;
      if (h > 0) {
        document.documentElement.style.setProperty('--app-height', Math.round(h) + 'px');
      }
    }
    updateHeight();
    if (global.visualViewport && typeof global.visualViewport.addEventListener === 'function') {
      global.visualViewport.addEventListener('resize', updateHeight);
    } else if (typeof global.addEventListener === 'function') {
      global.addEventListener('resize', updateHeight);
    }
    if (typeof global.addEventListener === 'function') {
      global.addEventListener('resize', function () { applyWindowAvoidance(); });
    }
  }

  /* 触感反馈：优先小红书 9.50+ vibrateShort / vibrateLong */
  async function vibrate(level) {
    var mt = getMiniTool();
    var buildVer = await getBuildVersion();
    if (mt && isClientVersionAtLeast(buildVer, 9500)) {
      try {
        if (level === 'long' && typeof mt.vibrateLong === 'function') {
          await mt.vibrateLong();
          return;
        }
        if (typeof mt.vibrateShort === 'function') {
          var t = level === 'heavy' ? 'heavy' : level === 'light' ? 'light' : 'medium';
          await mt.vibrateShort({ type: t });
          return;
        }
      } catch (err) {
        // 静默降级
      }
    }
    try {
      if (global.navigator && typeof global.navigator.vibrate === 'function') {
        global.navigator.vibrate(level === 'long' ? 80 : level === 'heavy' ? 35 : 15);
      }
    } catch (err) {
      // 忽略不支持振动的设备
    }
  }

  /* 屏幕常亮：仅在局内开启，退出局内或切后台时恢复（9.55+） */
  async function setKeepScreenOn(enabled) {
    var flag = Boolean(enabled);
    if (flag === keepScreenOnActive) return;
    var mt = getMiniTool();
    var buildVer = await getBuildVersion();
    if (!mt || typeof mt.setKeepScreenOn !== 'function' || !isClientVersionAtLeast(buildVer, 9550)) {
      keepScreenOnActive = flag;
      return;
    }
    try {
      await mt.setKeepScreenOn({ keepScreenOn: flag });
      keepScreenOnActive = flag;
    } catch (err) {
      // 旧客户端不阻塞业务
    }
  }

  /* 小工具官方 Storage（9.46+，不回退到浏览器存储） */
  async function getStorageData(key) {
    var mt = getMiniTool();
    var buildVer = await getBuildVersion();
    if (!mt || typeof mt.getStorage !== 'function' || !isClientVersionAtLeast(buildVer, 9460)) {
      return null;
    }
    try {
      var res = await mt.getStorage({ key: String(key) });
      if (!res || res.data == null || res.data === '') return null;
      return JSON.parse(res.data);
    } catch (err) {
      return null;
    }
  }

  async function setStorageData(key, value) {
    var serialized;
    try {
      serialized = JSON.stringify(value);
    } catch (err) {
      return false;
    }
    if (typeof serialized !== 'string') return false;
    var mt = getMiniTool();
    var buildVer = await getBuildVersion();
    if (!mt || typeof mt.setStorage !== 'function' || !isClientVersionAtLeast(buildVer, 9460)) {
      return false;
    }
    try {
      var res = await mt.setStorage({ key: String(key), data: serialized });
      return Boolean(res && res.errMsg === 'setStorage:ok');
    } catch (err) {
      return false;
    }
  }

  function onVisibilityChange(fn) {
    if (typeof fn === 'function') {
      visibilityHandlers.push(fn);
    }
  }

  document.addEventListener('visibilitychange', function () {
    var hidden = Boolean(document.hidden);
    if (hidden) {
      setKeepScreenOn(false);
    }
    for (var i = 0; i < visibilityHandlers.length; i += 1) {
      try {
        visibilityHandlers[i](hidden);
      } catch (err) {
        // 隔离单回调错误
      }
    }
  });

  function init() {
    detectFlexGap();
    setupViewportHeight();
    applyWindowAvoidance();
  }

  global.AdaxiBridge = {
    init: init,
    vibrate: vibrate,
    setKeepScreenOn: setKeepScreenOn,
    getStorageData: getStorageData,
    setStorageData: setStorageData,
    onVisibilityChange: onVisibilityChange
  };
}(window));
