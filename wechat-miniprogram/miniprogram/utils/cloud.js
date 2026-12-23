/**
 * 微信云开发（CloudBase）联机调用与双通道房间实时同步封装
 *
 * 双通道同步机制：
 * 1. 首屏立即通过 getRoom 云函数拉取（叠加 pendingRoom 0ms 秒开），绝不卡在「正在连接」；
 * 2. 同时开启 CloudBase watch() 实时推送；
 * 3. 若 watch() 报错或当前云环境不支持实时推送，自动降级为 2.5s 轻量轮询保底，且支持操作后立即刷新。
 */

function getCloudEnvId() {
  const app = getApp();
  return (app && app.globalData && app.globalData.cloudEnvId) || '';
}

function isCloudAvailable() {
  const app = getApp();
  return Boolean(app && app.globalData && app.globalData.cloudReady && wx.cloud);
}

/**
 * 调用权威联机云函数 roomAction
 */
async function callRoomAction(action, payload = {}) {
  if (!isCloudAvailable()) {
    throw new Error('微信云开发未初始化，请检查 app.js 中的 cloudEnvId');
  }

  const envId = getCloudEnvId();
  const callOpts = {
    name: 'roomAction',
    data: {
      action,
      ...payload,
    },
  };
  if (envId) {
    callOpts.config = { env: envId };
  }

  try {
    const res = await wx.cloud.callFunction(callOpts);
    const result = res && res.result ? res.result : null;
    if (!result) {
      throw new Error('云函数无返回结果，请检查 roomAction 云端日志');
    }
    if (!result.ok) {
      const err = new Error(result.error || '操作失败');
      if (result.code) err.code = result.code;
      if (result.roomId) err.roomId = result.roomId;
      if (result.roomCode) err.roomCode = result.roomCode;
      throw err;
    }
    return result;
  } catch (err) {
    if (err && err.code) throw err;
    const msg = (err && (err.errMsg || err.message)) || String(err);
    if (msg.includes('FunctionName parameter could not be found')) {
      throw new Error('云函数 roomAction 未在当前云环境中找到，请检查环境 ID');
    }
    if (msg.includes('collection.get:fail') || msg.includes('-502005')) {
      throw new Error('请确认云开发数据库已创建 whoru_rooms 和 whoru_secrets 两个集合');
    }
    throw new Error(msg);
  }
}

/**
 * 实时监听指定房间文档变更（CloudBase Database Watch）
 */
function watchRoom(roomId, { onChange, onError }) {
  if (!isCloudAvailable()) {
    if (typeof onError === 'function') onError(new Error('云开发未初始化'));
    return null;
  }

  try {
    const envId = getCloudEnvId();
    const db = envId ? wx.cloud.database({ env: envId }) : wx.cloud.database();
    const watcher = db
      .collection('whoru_rooms')
      .doc(roomId)
      .watch({
        onChange(snapshot) {
          const docs = snapshot && snapshot.docs ? snapshot.docs : [];
          if (docs.length > 0 && typeof onChange === 'function') {
            onChange(docs[0]);
          }
        },
        onError(err) {
          if (typeof onError === 'function') onError(err);
        },
      });
    return watcher;
  } catch (err) {
    if (typeof onError === 'function') onError(err);
    return null;
  }
}

/**
 * 双通道房间同步控制器（watch + getRoom 首屏拉取 + 自动保底轮询）
 */
function createRoomSync(roomId, { onChange, onError, pollMs = 2500 } = {}) {
  let stopped = false;
  let paused = false;
  let watcher = null;
  let timer = null;
  let inFlight = false;
  let lastWatchAt = 0;
  let lastFingerprint = '';

  const emitIfChanged = (doc) => {
    if (stopped || !doc) return;
    const fp = `${doc.updatedAt || 0}_${doc.status || ''}_${doc.phase || ''}_${(doc.players || []).length}_${doc.round || doc.day || doc.questIndex || 0}_${doc.nightStepIdx || 0}_${doc.currentSpeakerIndex || 0}`;
    if (fp === lastFingerprint) return;
    lastFingerprint = fp;
    if (typeof onChange === 'function') onChange(doc);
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
      if (typeof onError === 'function') onError(err);
      return null;
    } finally {
      inFlight = false;
    }
  };

  // 1. 立即通过云函数拉取一次，确保秒开不卡白屏
  refreshNow();

  // 2. 开启实时 watch 推送（若失败则静默交由轮询保底）
  watcher = watchRoom(roomId, {
    onChange(doc) {
      lastWatchAt = Date.now();
      emitIfChanged(doc);
    },
    onError() {
      lastWatchAt = 0;
    },
  });

  // 3. 保底轮询：仅当 watch 未活跃推送时触发
  timer = setInterval(() => {
    if (stopped || paused) return;
    if (lastWatchAt && Date.now() - lastWatchAt < 5000) return;
    refreshNow();
  }, pollMs);

  return {
    refreshNow,
    pause() {
      paused = true;
    },
    resume() {
      paused = false;
      refreshNow();
    },
    stop() {
      stopped = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (watcher && typeof watcher.close === 'function') {
        try {
          watcher.close();
        } catch (e) {
          // ignore
        }
        watcher = null;
      }
    },
  };
}

/**
 * 缓存刚创建/加入的房间文档，供目标房间页 0ms 秒开
 */
function stashPendingRoom(room, openId) {
  const app = getApp();
  if (app && app.globalData && room) {
    app.globalData.pendingRoom = { room, openId: openId || '', ts: Date.now() };
  }
}

function consumePendingRoom(roomId) {
  const app = getApp();
  const stash = app && app.globalData && app.globalData.pendingRoom;
  if (!stash || !stash.room) return null;
  if (roomId && stash.room._id !== roomId) return null;
  app.globalData.pendingRoom = null;
  return stash;
}

module.exports = {
  isCloudAvailable,
  callRoomAction,
  watchRoom,
  createRoomSync,
  stashPendingRoom,
  consumePendingRoom,
};
