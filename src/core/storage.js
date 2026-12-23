/**
 * 本地持久化管理（localStorage 安全封装）
 * 保存玩家配置、昵称列表、已用词记录、自定义词对和历史战绩。
 */

import { getRecommendedDistribution } from './engine.js';

const STORAGE_KEYS = {
  CONFIG: 'whoru_config_v1',
  USED_PAIRS: 'whoru_used_pairs_v1',
  CUSTOM_PAIRS: 'whoru_custom_pairs_v1',
  RECORDS: 'whoru_records_v1',
  SOUND: 'whoru_sound_v1',
};

const memoryFallback = Object.create(null);

function safeGet(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return key in memoryFallback ? memoryFallback[key] : fallback;
    return JSON.parse(raw);
  } catch {
    return key in memoryFallback ? memoryFallback[key] : fallback;
  }
}

function safeSet(key, value) {
  memoryFallback[key] = value;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 沙盒 iframe 或隐身模式下自动退回到内存存储
  }
}

export function getDefaultConfig() {
  const rec = getRecommendedDistribution(6);
  return {
    playerCount: rec.playerCount,
    undercoverCount: rec.undercoverCount,
    blankCount: rec.blankCount,
    selectedCategories: [], // 空数组表示全部分类随机抽取
    playerNames: Array.from({ length: 16 }, (_, i) => `${i + 1}号玩家`),
    showRoleOnCard: false, // 默认经典暗牌模式（仅白板显示身份，平民与卧底仅见词）
    revealRoleOnEliminate: true, // 出局时公布其身份
    allowWhiteGuess: true, // 白板出局时允许猜词翻盘
    avoidBlankFirstSpeaker: true, // 尽量避免白板第一位发言
    speakSeconds: 45, // 每人发言参考倒计时（0 表示不限时）
  };
}

export function loadConfig() {
  const defaults = getDefaultConfig();
  const saved = safeGet(STORAGE_KEYS.CONFIG, null);
  if (!saved || typeof saved !== 'object') return defaults;

  const mergedNames = [...defaults.playerNames];
  if (Array.isArray(saved.playerNames)) {
    saved.playerNames.forEach((name, idx) => {
      if (idx < mergedNames.length && typeof name === 'string' && name.trim()) {
        mergedNames[idx] = name.trim();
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

export function saveConfig(config) {
  safeSet(STORAGE_KEYS.CONFIG, config);
}

export function loadUsedPairs() {
  const list = safeGet(STORAGE_KEYS.USED_PAIRS, []);
  return Array.isArray(list) ? list : [];
}

export function addUsedPair(pairKey) {
  const list = loadUsedPairs();
  if (!list.includes(pairKey)) {
    list.push(pairKey);
    safeSet(STORAGE_KEYS.USED_PAIRS, list);
  }
  return list;
}

export function clearUsedPairs() {
  safeSet(STORAGE_KEYS.USED_PAIRS, []);
}

export function loadCustomPairs() {
  const list = safeGet(STORAGE_KEYS.CUSTOM_PAIRS, []);
  return Array.isArray(list) ? list : [];
}

export function addCustomPair(wordA, wordB) {
  const a = (wordA || '').trim();
  const b = (wordB || '').trim();
  if (!a || !b) throw new Error('两个词语都不能为空');
  if (a === b) throw new Error('两个词语不能完全相同');

  const list = loadCustomPairs();
  const duplicate = list.some(
    (item) => (item.wordA === a && item.wordB === b) || (item.wordA === b && item.wordB === a),
  );
  if (duplicate) throw new Error('这组词对已经存在啦');

  const next = [
    { id: `custom_${Date.now()}`, wordA: a, wordB: b, createdAt: Date.now() },
    ...list,
  ];
  safeSet(STORAGE_KEYS.CUSTOM_PAIRS, next);
  return next;
}

export function removeCustomPair(id) {
  const list = loadCustomPairs().filter((item) => item.id !== id);
  safeSet(STORAGE_KEYS.CUSTOM_PAIRS, list);
  return list;
}

export function loadRecords() {
  const list = safeGet(STORAGE_KEYS.RECORDS, []);
  return Array.isArray(list) ? list : [];
}

export function saveGameRecord(session) {
  if (!session || session.winner === 'aborted') return loadRecords();
  const list = loadRecords();
  const record = {
    id: session.id,
    finishedAt: session.finishedAt || Date.now(),
    playerCount: session.players.length,
    rounds: session.round,
    categoryName: session.wordInfo.categoryName,
    categoryIcon: session.wordInfo.categoryIcon,
    civilianWord: session.wordInfo.civilianWord,
    undercoverWord: session.wordInfo.undercoverWord,
    winner: session.winner,
    winTitle: session.winTitle,
  };
  const next = [record, ...list].slice(0, 30);
  safeSet(STORAGE_KEYS.RECORDS, next);
  return next;
}

export function loadSoundEnabled() {
  const val = safeGet(STORAGE_KEYS.SOUND, true);
  return val !== false;
}

export function saveSoundEnabled(enabled) {
  safeSet(STORAGE_KEYS.SOUND, Boolean(enabled));
}
