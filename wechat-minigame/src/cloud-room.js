/**
 * 微信小游戏真实多人联机云开发封装（wx.cloud）
 * 特性：
 * - 支持「同主体环境共享 (new wx.cloud.Cloud)」与「独立云环境 (wx.cloud.init)」双模式
 * - 服务端基于 OPENID 严格隔离每人底牌，客户端绝无换座偷看可能
 * - 双通道实时同步：首屏 getRoom 秒开 + CloudBase watch() 实时推送 + 2.5s 自动轮询保底
 */

const AVATARS = ['🦊', '🐱', '🐶', '🐼', '🐨', '🐯', '🦁', '🐸', '🐵', '🐰', '🐻', '🦄', '🐙', '🐳', '🦉', '🐧'];
const PROFILE_KEY = 'adaxi_mg_profile_v1';

let localConfig = null;
try {
  localConfig = require('../config.local.js');
} catch (e) {
  localConfig = null;
}

let cloudInstance = null;
let cloudInitPromise = null;

function getPlayerProfile() {
  try {
    if (typeof wx !== 'undefined' && wx.getStorageSync) {
      const saved = wx.getStorageSync(PROFILE_KEY);
      if (saved && saved.name) return saved;
    }
  } catch (e) {}
  const avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
  const num = Math.floor(10 + Math.random() * 89);
  const profile = { name: `阿达西${num}`, avatar };
  savePlayerProfile(profile);
  return profile;
}

function savePlayerProfile(profile) {
  const clean = {
    name: String((profile && profile.name) || '玩家').trim().slice(0, 12) || '玩家',
    avatar: (profile && profile.avatar) || AVATARS[0],
  };
  try {
    if (typeof wx !== 'undefined' && wx.setStorageSync) {
      wx.setStorageSync(PROFILE_KEY, clean);
    }
  } catch (e) {}
  return clean;
}

function formatCloudError(err) {
  const msg = (err && (err.errMsg || err.message)) || String(err || '网络请求失败');
  if (msg.indexOf('cloudbase_auth') >= 0) {
    return '云环境尚未部署 cloudbase_auth，请先部署共享鉴权函数';
  }
  if (msg.indexOf('NO_AUTH') >= 0 || msg.indexOf('-501001') >= 0 || msg.indexOf('not authorized') >= 0 || msg.indexOf('permission') >= 0 || msg.indexOf('shared') >= 0 || msg.indexOf('402016') >= 0) {
    return '尚未开通环境共享：请在旧小程序云开发控制台「设置→环境共享」添加本小游戏 AppID';
  }
  if (msg.indexOf('FunctionName parameter could not be found') >= 0) {
    return '云函数 roomAction 尚未部署到当前云环境';
  }
  if (msg.indexOf('collection.get:fail') >= 0 || msg.indexOf('-502005') >= 0) {
    return '云数据库缺少 whoru_rooms 或 whoru_secrets 集合';
  }
  return msg;
}

function isRetryableTimeout(err) {
  const msg = String((err && (err.errMsg || err.message)) || err || '').toLowerCase();
  return (
    msg.indexOf('timeout') >= 0 ||
    msg.indexOf('time_limit_exceeded') >= 0 ||
    msg.indexOf('超时') >= 0 ||
    msg.indexOf('-504002') >= 0 ||
    msg.indexOf('-504003') >= 0 ||
    msg.indexOf('etimedout') >= 0
  );
}

async function ensureCloud() {
  if (cloudInstance) return cloudInstance;
  if (cloudInitPromise) return cloudInitPromise;

  cloudInitPromise = (async () => {
    if (typeof wx === 'undefined' || !wx.cloud) {
      throw new Error('当前微信版本不支持云开发（wx.cloud），请升级微信后重试');
    }
    const cfg = localConfig || {};
    if (cfg.mode === 'shared' && cfg.resourceAppid && cfg.resourceEnv && typeof wx.cloud.Cloud === 'function') {
      const c = new wx.cloud.Cloud({
        resourceAppid: cfg.resourceAppid,
        resourceEnv: cfg.resourceEnv,
      });
      try {
        await c.init();
      } catch (firstErr) {
        if (!isRetryableTimeout(firstErr)) throw firstErr;
        await new Promise((r) => setTimeout(r, 250));
        await c.init();
      }
      cloudInstance = c;
      return c;
    }
    const envId = cfg.cloudEnvId || cfg.resourceEnv || undefined;
    wx.cloud.init(envId ? { env: envId, traceUser: true } : { traceUser: true });
    cloudInstance = wx.cloud;
    return wx.cloud;
  })().catch((err) => {
    cloudInitPromise = null;
    throw new Error(formatCloudError(err));
  });

  return cloudInitPromise;
}

async function callRoomAction(action, payload) {
  const invokeOnce = async () => {
    const c = await ensureCloud();
    const cfg = localConfig || {};
    const opts = {
      name: 'roomAction',
      data: Object.assign({ action }, payload || {}),
    };
    if (cfg.mode !== 'shared' && cfg.cloudEnvId) {
      opts.config = { env: cfg.cloudEnvId };
    }
    const res = await c.callFunction(opts);
    const result = res && res.result ? res.result : null;
    if (!result) throw new Error('云函数无返回结果');
    if (!result.ok) {
      const err = new Error(result.error || '操作失败');
      if (result.code) err.code = result.code;
      if (result.roomId) err.roomId = result.roomId;
      if (result.roomCode) err.roomCode = result.roomCode;
      throw err;
    }
    return result;
  };

  try {
    return await invokeOnce();
  } catch (err) {
    if (err && err.code) throw err;
    // 云函数首次冷启动超时自动静默重试一次，避免用户第一次点击报超时
    if (isRetryableTimeout(err)) {
      try {
        await new Promise((r) => setTimeout(r, 250));
        return await invokeOnce();
      } catch (retryErr) {
        if (retryErr && retryErr.code) throw retryErr;
        throw new Error(formatCloudError(retryErr));
      }
    }
    throw new Error(formatCloudError(err));
  }
}

let warmedUp = false;
function warmupCloud() {
  if (warmedUp) return;
  warmedUp = true;
  // 静默预热 cloudbase_auth 与 roomAction 容器，消除首次建房冷启动等待
  ensureCloud()
    .then(() => callRoomAction('whoami', {}))
    .catch(() => {
      warmedUp = false;
    });
}

function createRoomSync(roomId, handlers) {
  const opts = handlers || {};
  const pollMs = opts.pollMs || 2000;
  let stopped = false;
  let watcher = null;
  let timer = null;
  let inFlight = false;
  let lastWatchAt = 0;
  let lastFingerprint = '';

  const emitIfChanged = (doc) => {
    if (stopped || !doc) return;
    const playersSig = (doc.players || []).map((p) => `${p.seat}:${p.name}:${p.alive}:${p.hasViewed}:${p.hasVoted}`).join(',');
    const fp = `${doc.updatedAt || 0}|${doc.status || ''}|${doc.phase || ''}|${doc.round || doc.day || doc.questIndex || 0}|${doc.nightStepIdx || 0}|${doc.currentSpeakerIndex || 0}|${playersSig}`;
    if (fp === lastFingerprint) return;
    lastFingerprint = fp;
    if (typeof opts.onChange === 'function') opts.onChange(doc);
  };

  const refreshNow = async () => {
    if (stopped || inFlight || !roomId) return null;
    inFlight = true;
    try {
      const res = await callRoomAction('getRoom', { roomId });
      if (res && res.room) {
        emitIfChanged(res.room);
        return res.room;
      }
      return null;
    } catch (err) {
      if (typeof opts.onError === 'function') opts.onError(err);
      return null;
    } finally {
      inFlight = false;
    }
  };

  // 1. 首屏立即拉取
  refreshNow();

  // 2. 开启实时 watch（若环境共享安全规则未放开客户端读，会自动静默降级到 2.5s getRoom 轮询，保证 100% 可用）
  ensureCloud().then((c) => {
    if (stopped || !c || typeof c.database !== 'function') return;
    try {
      const cfg = localConfig || {};
      const db = cfg.mode !== 'shared' && cfg.cloudEnvId ? c.database({ env: cfg.cloudEnvId }) : c.database();
      watcher = db.collection('whoru_rooms').doc(roomId).watch({
        onChange(snapshot) {
          lastWatchAt = Date.now();
          const docs = snapshot && snapshot.docs ? snapshot.docs : [];
          if (docs.length > 0) emitIfChanged(docs[0]);
        },
        onError() {
          lastWatchAt = 0;
        },
      });
    } catch (e) {
      lastWatchAt = 0;
    }
  }).catch(() => {});

  // 3. 自动保底轮询
  timer = setInterval(() => {
    if (stopped) return;
    if (lastWatchAt && Date.now() - lastWatchAt < 5000) return;
    refreshNow();
  }, pollMs);

  return {
    refreshNow,
    stop() {
      stopped = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (watcher && typeof watcher.close === 'function') {
        try { watcher.close(); } catch (e) {}
        watcher = null;
      }
    },
  };
}

module.exports = {
  AVATARS,
  getPlayerProfile,
  savePlayerProfile,
  ensureCloud,
  warmupCloud,
  callRoomAction,
  createRoomSync,
};
