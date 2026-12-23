/**
 * 微信小程序本地缓存管理（基于 wx.getStorageSync / wx.setStorageSync）
 */

const { getRecommendedDistribution, PLAYER_AVATARS } = require('./engine');

const KEYS = {
  CONFIG: 'whoru_mp_config_v1',
  USED_PAIRS: 'whoru_mp_used_pairs_v1',
  CUSTOM_PAIRS: 'whoru_mp_custom_pairs_v1',
  RECORDS: 'whoru_mp_records_v1',
  PROFILE: 'whoru_mp_profile_v1',
};

function safeGet(key, fallback) {
  try {
    const val = wx.getStorageSync(key);
    if (val === '' || val === undefined || val === null) return fallback;
    return val;
  } catch (e) {
    return fallback;
  }
}

function safeSet(key, val) {
  try {
    wx.setStorageSync(key, val);
  } catch (e) {
    // 忽略存储异常
  }
}

function getDefaultConfig() {
  const rec = getRecommendedDistribution(6);
  return {
    playerCount: rec.playerCount,
    undercoverCount: rec.undercoverCount,
    blankCount: rec.blankCount,
    selectedCategories: [],
    playerNames: Array.from({ length: 16 }, (_, i) => `${i + 1}号玩家`),
    showRoleOnCard: false,
    revealRoleOnEliminate: true,
    allowWhiteGuess: true,
    avoidBlankFirstSpeaker: true,
    speakSeconds: 45,
  };
}

function loadConfig() {
  const defaults = getDefaultConfig();
  const saved = safeGet(KEYS.CONFIG, null);
  if (!saved || typeof saved !== 'object') return defaults;
  const mergedNames = [...defaults.playerNames];
  if (Array.isArray(saved.playerNames)) {
    saved.playerNames.forEach((n, idx) => {
      if (idx < mergedNames.length && typeof n === 'string' && n.trim()) {
        mergedNames[idx] = n.trim();
      }
    });
  }
  return {
    ...defaults,
    ...saved,
    playerNames: mergedNames,
    selectedCategories: Array.isArray(saved.selectedCategories) ? saved.selectedCategories : [],
  };
}

function saveConfig(config) {
  safeSet(KEYS.CONFIG, config);
}

function loadUsedPairs() {
  const list = safeGet(KEYS.USED_PAIRS, []);
  return Array.isArray(list) ? list : [];
}

function addUsedPair(pairKey) {
  const list = loadUsedPairs();
  if (!list.includes(pairKey)) {
    list.push(pairKey);
    safeSet(KEYS.USED_PAIRS, list);
  }
  return list;
}

function clearUsedPairs() {
  safeSet(KEYS.USED_PAIRS, []);
}

function loadCustomPairs() {
  const list = safeGet(KEYS.CUSTOM_PAIRS, []);
  return Array.isArray(list) ? list : [];
}

function addCustomPair(wordA, wordB) {
  const a = String(wordA || '').trim();
  const b = String(wordB || '').trim();
  if (!a || !b) throw new Error('两个词语都不能为空');
  if (a === b) throw new Error('两个词语不能完全相同');
  const list = loadCustomPairs();
  const dup = list.some(
    (item) => (item.wordA === a && item.wordB === b) || (item.wordA === b && item.wordB === a),
  );
  if (dup) throw new Error('这组词对已经存在啦');
  const next = [{ id: `custom_${Date.now()}`, wordA: a, wordB: b, createdAt: Date.now() }, ...list];
  safeSet(KEYS.CUSTOM_PAIRS, next);
  return next;
}

function removeCustomPair(id) {
  const next = loadCustomPairs().filter((item) => item.id !== id);
  safeSet(KEYS.CUSTOM_PAIRS, next);
  return next;
}

function loadRecords() {
  const list = safeGet(KEYS.RECORDS, []);
  return Array.isArray(list) ? list : [];
}

function saveGameRecord(session) {
  if (!session || session.winner === 'aborted') return loadRecords();
  const list = loadRecords();
  const rec = {
    id: session.id || `rec_${Date.now()}`,
    finishedAt: session.finishedAt || Date.now(),
    mode: session.mode || 'local',
    playerCount: session.players.length,
    rounds: session.round,
    categoryName: session.wordInfo.categoryName,
    categoryIcon: session.wordInfo.categoryIcon,
    civilianWord: session.wordInfo.civilianWord,
    undercoverWord: session.wordInfo.undercoverWord,
    winner: session.winner,
    winTitle: session.winTitle,
  };
  const next = [rec, ...list].slice(0, 30);
  safeSet(KEYS.RECORDS, next);
  return next;
}

function loadProfile() {
  const saved = safeGet(KEYS.PROFILE, null);
  if (saved && saved.name) return saved;
  const idx = Math.floor(Math.random() * PLAYER_AVATARS.length);
  const profile = {
    name: `玩家${Math.floor(100 + Math.random() * 900)}`,
    avatar: PLAYER_AVATARS[idx],
  };
  safeSet(KEYS.PROFILE, profile);
  return profile;
}

function saveProfile(profile) {
  const next = {
    name: String(profile.name || '').trim() || '神秘玩家',
    avatar: profile.avatar || PLAYER_AVATARS[0],
  };
  safeSet(KEYS.PROFILE, next);
  return next;
}

function vibrate(type = 'light') {
  try {
    wx.vibrateShort({ type });
  } catch (e) {
    // 忽略模拟器不支持震动
  }
}

module.exports = {
  getDefaultConfig,
  loadConfig,
  saveConfig,
  loadUsedPairs,
  addUsedPair,
  clearUsedPairs,
  loadCustomPairs,
  addCustomPair,
  removeCustomPair,
  loadRecords,
  saveGameRecord,
  loadProfile,
  saveProfile,
  vibrate,
};
