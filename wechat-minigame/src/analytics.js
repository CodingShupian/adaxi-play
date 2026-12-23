/**
 * 微信小游戏 We分析核心行为埋点封装
 * 仅上报匿名游戏行为，不采集个人敏感信息。
 * 在微信公众平台「We分析 -> 事件管理」登记以下 4 个事件 ID 即可自动生成看板：
 * 1. game_enter   : { game_id }
 * 2. game_start   : { game_id, mode, player_count }
 * 3. game_finish  : { game_id, mode }
 * 4. room_action  : { game_id, action }
 */

const EVENT_LOG = [];

function report(eventId, params) {
  const payload = Object.assign({}, params || {});
  EVENT_LOG.push({ eventId, payload, ts: Date.now() });
  if (EVENT_LOG.length > 200) EVENT_LOG.shift();

  try {
    if (typeof wx !== 'undefined' && typeof wx.reportEvent === 'function') {
      wx.reportEvent(eventId, payload);
    } else if (typeof wx !== 'undefined' && typeof wx.reportAnalytics === 'function') {
      wx.reportAnalytics(eventId, payload);
    }
  } catch (err) {
    // 埋点异常不阻塞游戏
  }
}

function trackEnter(gameId) {
  report('game_enter', { game_id: String(gameId || '') });
}

function trackStart(gameId, mode, playerCount) {
  report('game_start', {
    game_id: String(gameId || ''),
    mode: String(mode || 'local'),
    player_count: Number(playerCount) || 0,
  });
}

function trackFinish(gameId, mode) {
  report('game_finish', {
    game_id: String(gameId || ''),
    mode: String(mode || 'local'),
  });
}

function trackRoom(gameId, action) {
  report('room_action', {
    game_id: String(gameId || ''),
    action: String(action || 'create'),
  });
}

module.exports = {
  report,
  trackEnter,
  trackStart,
  trackFinish,
  trackRoom,
  getEventLog: () => EVENT_LOG.slice(),
};
