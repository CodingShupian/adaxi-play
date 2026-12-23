// 自动同步自核心源码，请勿手改；如需更新词库或规则，请运行 python3 scripts/sync_mp_shared.py

/**
 * 谁是卧底（WhoRU）核心游戏规则引擎
 * 纯逻辑模块，零 DOM 依赖，后续可直接复用到微信小程序云函数/服务端。
 */

const { getCandidatePairs } = require('./wordbank');

const ROLES = {
  CIVILIAN: 'civilian',
  UNDERCOVER: 'undercover',
  BLANK: 'blank',
};

const ROLE_META = {
  [ROLES.CIVILIAN]: {
    id: ROLES.CIVILIAN,
    label: '平民',
    short: '平',
    icon: '🛡️',
    color: '#2563EB',
    bgSoft: 'rgba(37, 99, 235, 0.14)',
    tip: '你拿到了平民词，仔细听大家的描述，找出隐藏的卧底和白板！',
  },
  [ROLES.UNDERCOVER]: {
    id: ROLES.UNDERCOVER,
    label: '卧底',
    short: '卧',
    icon: '🕵️',
    color: '#E11D48',
    bgSoft: 'rgba(225, 29, 72, 0.15)',
    tip: '你的词语和大多数人略有不同，尽量自然描述，别暴露自己！',
  },
  [ROLES.BLANK]: {
    id: ROLES.BLANK,
    label: '白板',
    short: '白',
    icon: '🃏',
    color: '#D97706',
    bgSoft: 'rgba(217, 119, 6, 0.16)',
    tip: '你是白板，没有词语！仔细聆听他人发言来推断平民词并伪装自己。',
  },
};

const PHASES = {
  SETUP: 'setup',
  PASS_REVEAL: 'pass_reveal',
  SPEAKING: 'speaking',
  WHITE_GUESS: 'white_guess',
  FINISHED: 'finished',
};

const PLAYER_AVATARS = [
  '🦊', '🐱', '🐶', '🐼', '🐨', '🐯', '🦁', '🐸',
  '🐵', '🐰', '🐻', '🦄', '🐙', '🐳', '🦉', '🐧',
];

const PLAYER_COLORS = [
  '#F97316', '#EC4899', '#3B82F6', '#10B981',
  '#8B5CF6', '#EF4444', '#06B6D4', '#F59E0B',
  '#6366F1', '#14B8A6', '#D946EF', '#84CC16',
  '#0EA5E9', '#F43F5E', '#A855F7', '#EAB308',
];

/**
 * 根据总人数返回推荐的身份配比
 */
function getRecommendedDistribution(playerCount) {
  const n = Math.max(3, Math.min(16, Math.floor(playerCount)));
  let undercover = 1;
  let blank = 0;

  if (n <= 4) {
    undercover = 1;
    blank = 0;
  } else if (n <= 7) {
    undercover = 1;
    blank = 1;
  } else if (n <= 12) {
    undercover = 2;
    blank = 1;
  } else if (n <= 14) {
    undercover = 3;
    blank = 1;
  } else {
    undercover = 3;
    blank = 2;
  }

  return {
    playerCount: n,
    civilianCount: n - undercover - blank,
    undercoverCount: undercover,
    blankCount: blank,
  };
}

/**
 * 校验人数与身份配置是否合法
 */
function validateConfig({ playerCount, undercoverCount, blankCount }) {
  const total = Number(playerCount);
  const uc = Number(undercoverCount);
  const bl = Number(blankCount);

  if (!Number.isInteger(total) || total < 3 || total > 16) {
    return { valid: false, error: '游戏人数需在 3 至 16 人之间' };
  }
  if (!Number.isInteger(uc) || uc < 0 || !Number.isInteger(bl) || bl < 0) {
    return { valid: false, error: '卧底和白板人数不能为负数' };
  }
  if (uc + bl < 1) {
    return { valid: false, error: '至少需要设置 1 名卧底或白板' };
  }
  const civ = total - uc - bl;
  if (civ < 2) {
    return { valid: false, error: '平民人数至少需要 2 人' };
  }
  if (civ < uc + bl) {
    return { valid: false, error: '平民人数不能少于卧底与白板之和' };
  }
  return {
    valid: true,
    error: null,
    civilianCount: civ,
  };
}

/**
 * Fisher-Yates 洗牌（返回新数组）
 */
function shuffleArray(list, rng = Math.random) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 从所选分类中抽取一组未重复词对，并随机指定平民词与卧底词
 */
function pickWordPair(
  selectedCategoryIds = [],
  customPairs = [],
  usedPairKeys = [],
  rng = Math.random,
) {
  const candidates = getCandidatePairs(selectedCategoryIds, customPairs);
  if (candidates.length === 0) {
    throw new Error('当前所选分类下没有可用词对，请至少选择一个包含词对的分类');
  }

  const usedSet = new Set(usedPairKeys || []);
  let available = candidates.filter((item) => !usedSet.has(item.key));
  let poolReset = false;

  if (available.length === 0) {
    available = candidates;
    poolReset = true;
  }

  const chosen = available[Math.floor(rng() * available.length)];
  const flipOrder = rng() < 0.5;
  const civilianWord = flipOrder ? chosen.pair[1] : chosen.pair[0];
  const undercoverWord = flipOrder ? chosen.pair[0] : chosen.pair[1];

  return {
    categoryId: chosen.categoryId,
    categoryName: chosen.categoryName,
    categoryIcon: chosen.categoryIcon,
    key: chosen.key,
    civilianWord,
    undercoverWord,
    poolReset,
  };
}

/**
 * 创建新的一局游戏状态
 */
function createGameSession(config, customPairs = [], usedPairKeys = [], rng = Math.random) {
  const validation = validateConfig(config);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const wordResult = pickWordPair(
    config.selectedCategories || [],
    customPairs,
    usedPairKeys,
    rng,
  );

  // 构建身份池并洗牌
  const roles = [];
  for (let i = 0; i < validation.civilianCount; i += 1) roles.push(ROLES.CIVILIAN);
  for (let i = 0; i < config.undercoverCount; i += 1) roles.push(ROLES.UNDERCOVER);
  for (let i = 0; i < config.blankCount; i += 1) roles.push(ROLES.BLANK);
  const shuffledRoles = shuffleArray(roles, rng);

  const playerNames = Array.isArray(config.playerNames) ? config.playerNames : [];
  const players = shuffledRoles.map((role, idx) => {
    const num = idx + 1;
    const rawName = (playerNames[idx] || '').trim();
    const word =
      role === ROLES.CIVILIAN
        ? wordResult.civilianWord
        : role === ROLES.UNDERCOVER
          ? wordResult.undercoverWord
          : '';

    return {
      id: num,
      seat: num,
      name: rawName || `${num}号玩家`,
      avatar: PLAYER_AVATARS[idx % PLAYER_AVATARS.length],
      color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
      role,
      word,
      alive: true,
      eliminatedRound: null,
      hasViewedCard: false,
    };
  });

  // 随机选出首轮首位发言玩家（尽量避免纯白板首轮第一位发言，除非开启允许或全员皆白板）
  const nonBlankPlayers = players.filter((p) => p.role !== ROLES.BLANK);
  const speakerPool =
    config.avoidBlankFirstSpeaker !== false && nonBlankPlayers.length > 0
      ? nonBlankPlayers
      : players;
  const firstSpeaker = speakerPool[Math.floor(rng() * speakerPool.length)];
  const speakDirection = rng() < 0.5 ? 'clockwise' : 'counterclockwise';

  return {
    id: `game_${Date.now()}_${Math.floor(rng() * 10000)}`,
    createdAt: Date.now(),
    finishedAt: null,
    phase: PHASES.PASS_REVEAL,
    config: {
      playerCount: config.playerCount,
      civilianCount: validation.civilianCount,
      undercoverCount: config.undercoverCount,
      blankCount: config.blankCount,
      selectedCategories: [...(config.selectedCategories || [])],
      showRoleOnCard: Boolean(config.showRoleOnCard),
      revealRoleOnEliminate: config.revealRoleOnEliminate !== false,
      allowWhiteGuess: config.allowWhiteGuess !== false,
      avoidBlankFirstSpeaker: config.avoidBlankFirstSpeaker !== false,
      speakSeconds: Number.isFinite(config.speakSeconds) ? config.speakSeconds : 45,
    },
    wordInfo: {
      categoryId: wordResult.categoryId,
      categoryName: wordResult.categoryName,
      categoryIcon: wordResult.categoryIcon,
      key: wordResult.key,
      civilianWord: wordResult.civilianWord,
      undercoverWord: wordResult.undercoverWord,
      poolReset: wordResult.poolReset,
    },
    players,
    currentRevealIndex: 0,
    round: 1,
    firstSpeakerId: firstSpeaker.id,
    speakDirection,
    pkCandidateIds: null,
    pendingWhiteGuess: null,
    winner: null,
    winReason: '',
    history: [],
  };
}

/**
 * 标记当前玩家已看完牌，推进到下一位玩家或进入发言阶段
 */
function completePlayerCardView(session) {
  if (session.phase !== PHASES.PASS_REVEAL) return session;
  const current = session.players[session.currentRevealIndex];
  if (current) {
    current.hasViewedCard = true;
  }

  if (session.currentRevealIndex + 1 < session.players.length) {
    session.currentRevealIndex += 1;
  } else {
    session.phase = PHASES.SPEAKING;
  }
  return session;
}

/**
 * 统计当前存活的各阵营人数
 */
function getAliveCounts(session) {
  let civilian = 0;
  let undercover = 0;
  let blank = 0;
  for (const p of session.players) {
    if (!p.alive) continue;
    if (p.role === ROLES.CIVILIAN) civilian += 1;
    else if (p.role === ROLES.UNDERCOVER) undercover += 1;
    else if (p.role === ROLES.BLANK) blank += 1;
  }
  return {
    total: civilian + undercover + blank,
    civilian,
    undercover,
    blank,
  };
}

/**
 * 按存活顺序获取本轮发言列表（从指定首发言人开始按方向排序）
 */
function getSpeakingOrder(session) {
  const alive = session.players.filter((p) => p.alive);
  if (alive.length === 0) return [];

  let startIdx = alive.findIndex((p) => p.id === session.firstSpeakerId);
  if (startIdx === -1) {
    // 若原首发言人已出局，取座号紧随其后的存活玩家
    startIdx = alive.findIndex((p) => p.id > session.firstSpeakerId);
    if (startIdx === -1) startIdx = 0;
  }

  const ordered = [];
  const len = alive.length;
  for (let i = 0; i < len; i += 1) {
    const idx =
      session.speakDirection === 'clockwise'
        ? (startIdx + i) % len
        : (startIdx - i + len * 2) % len;
    ordered.push(alive[idx]);
  }
  return ordered;
}

/**
 * 判定当前局势是否已分出胜负
 */
function checkWinCondition(session) {
  const counts = getAliveCounts(session);
  const badAlive = counts.undercover + counts.blank;

  // 1. 所有卧底和白板全部出局 -> 平民获胜
  if (badAlive === 0) {
    return {
      finished: true,
      winner: 'civilian',
      title: '平民阵营获胜！',
      reason: '所有卧底与白板都已被成功揪出，平民取得最终胜利。',
    };
  }

  // 2. 好人失去票权优势（平民数 <= 卧底+白板数）或场上仅剩 <= 2 人 -> 反派获胜
  if (counts.civilian <= badAlive || counts.total <= 2) {
    if (counts.undercover > 0 && counts.blank > 0) {
      return {
        finished: true,
        winner: 'undercover_and_blank',
        title: '卧底 & 白板联合获胜！',
        reason: '卧底与白板同时潜伏至终局，平民已无法挽回局势。',
      };
    }
    if (counts.undercover > 0) {
      return {
        finished: true,
        winner: 'undercover',
        title: '卧底阵营获胜！',
        reason: '卧底凭借出色伪装存活到最后，成功拿下胜利！',
      };
    }
    return {
      finished: true,
      winner: 'blank',
      title: '白板绝境获胜！',
      reason: '白板在毫无词语提示的情况下成功混淆视听，笑到最后！',
    };
  }

  return {
    finished: false,
    winner: null,
    title: '',
    reason: '',
  };
}

/**
 * 选定下一轮首位发言人
 */
function pickNextSpeakerId(session) {
  const alive = session.players.filter((p) => p.alive);
  if (alive.length === 0) return session.firstSpeakerId;
  const next = alive.find((p) => p.id > session.firstSpeakerId) || alive[0];
  return next.id;
}

/**
 * 淘汰指定玩家并推进游戏状态
 */
function eliminatePlayer(session, playerId) {
  if (session.phase !== PHASES.SPEAKING) {
    throw new Error('当前阶段不能执行淘汰操作');
  }
  const target = session.players.find((p) => p.id === playerId);
  if (!target || !target.alive) {
    throw new Error('目标玩家不存在或已出局');
  }

  target.alive = false;
  target.eliminatedRound = session.round;
  session.pkCandidateIds = null;

  session.history.push({
    type: 'eliminate',
    round: session.round,
    playerId: target.id,
    playerName: target.name,
    role: target.role,
    timestamp: Date.now(),
  });

  // 若淘汰者为白板且开启了「白板猜词翻盘」
  if (target.role === ROLES.BLANK && session.config.allowWhiteGuess) {
    session.phase = PHASES.WHITE_GUESS;
    session.pendingWhiteGuess = {
      playerId: target.id,
      playerName: target.name,
      round: session.round,
    };
    return {
      outcome: 'white_guess',
      eliminatedPlayer: target,
      winCheck: null,
    };
  }

  const winCheck = checkWinCondition(session);
  if (winCheck.finished) {
    session.phase = PHASES.FINISHED;
    session.winner = winCheck.winner;
    session.winTitle = winCheck.title;
    session.winReason = winCheck.reason;
    session.finishedAt = Date.now();
    return {
      outcome: 'finished',
      eliminatedPlayer: target,
      winCheck,
    };
  }

  session.round += 1;
  session.firstSpeakerId = pickNextSpeakerId(session);
  return {
    outcome: 'continue',
    eliminatedPlayer: target,
    winCheck,
  };
}

/**
 * 处理白板出局后的猜词判定
 */
function resolveWhiteGuess(session, isCorrect, guessedWord = '') {
  if (session.phase !== PHASES.WHITE_GUESS || !session.pendingWhiteGuess) {
    throw new Error('当前不处于白板猜词阶段');
  }

  const { playerId, playerName, round } = session.pendingWhiteGuess;
  session.pendingWhiteGuess = null;

  session.history.push({
    type: 'white_guess',
    round,
    playerId,
    playerName,
    guessedWord: (guessedWord || '').trim(),
    isCorrect: Boolean(isCorrect),
    timestamp: Date.now(),
  });

  if (isCorrect) {
    session.phase = PHASES.FINISHED;
    session.winner = 'blank';
    session.winTitle = '白板猜词翻盘胜利！';
    session.winReason = `${playerName}（白板）在出局前精准猜中平民词「${session.wordInfo.civilianWord}」，实现绝地翻盘！`;
    session.finishedAt = Date.now();
    return {
      outcome: 'finished',
      winner: 'blank',
      winCheck: {
        finished: true,
        winner: 'blank',
        title: session.winTitle,
        reason: session.winReason,
      },
    };
  }

  const winCheck = checkWinCondition(session);
  if (winCheck.finished) {
    session.phase = PHASES.FINISHED;
    session.winner = winCheck.winner;
    session.winTitle = winCheck.title;
    session.winReason = winCheck.reason;
    session.finishedAt = Date.now();
    return {
      outcome: 'finished',
      winner: winCheck.winner,
      winCheck,
    };
  }

  session.phase = PHASES.SPEAKING;
  session.round += 1;
  session.firstSpeakerId = pickNextSpeakerId(session);
  return {
    outcome: 'continue',
    winner: null,
    winCheck,
  };
}

/**
 * 统计票数，判定最高票出局或触发平票 PK
 * @param {object} session
 * @param {Record<number, number>} voteCounts 玩家ID -> 票数
 */
function tallyVotes(session, voteCounts) {
  const eligibleIds = session.pkCandidateIds
    ? session.pkCandidateIds
    : session.players.filter((p) => p.alive).map((p) => p.id);

  let maxVotes = 0;
  let topIds = [];

  for (const id of eligibleIds) {
    const count = Number(voteCounts[id] || 0);
    if (count > maxVotes) {
      maxVotes = count;
      topIds = [id];
    } else if (count === maxVotes && count > 0) {
      topIds.push(id);
    }
  }

  if (maxVotes <= 0 || topIds.length === 0) {
    return { status: 'empty', maxVotes: 0, tiedIds: [], targetId: null };
  }

  if (topIds.length === 1) {
    return { status: 'eliminated', maxVotes, tiedIds: [], targetId: topIds[0] };
  }

  // 平票进入 PK
  session.pkCandidateIds = topIds;
  session.history.push({
    type: 'pk',
    round: session.round,
    tiedIds: [...topIds],
    tiedNames: topIds.map((id) => session.players.find((p) => p.id === id)?.name || `${id}号`),
    maxVotes,
    timestamp: Date.now(),
  });

  return { status: 'tie', maxVotes, tiedIds: topIds, targetId: null };
}

/**
 * 手动进入/取消平票 PK 状态（适合线下举手投票平票场景）
 */
function setPkCandidates(session, playerIds) {
  if (!playerIds || playerIds.length < 2) {
    session.pkCandidateIds = null;
    return;
  }
  const aliveIds = new Set(session.players.filter((p) => p.alive).map((p) => p.id));
  const validIds = playerIds.filter((id) => aliveIds.has(id));
  session.pkCandidateIds = validIds.length >= 2 ? validIds : null;
  if (session.pkCandidateIds) {
    session.history.push({
      type: 'pk',
      round: session.round,
      tiedIds: [...session.pkCandidateIds],
      tiedNames: session.pkCandidateIds.map(
        (id) => session.players.find((p) => p.id === id)?.name || `${id}号`,
      ),
      maxVotes: null,
      timestamp: Date.now(),
    });
  }
}

/**
 * 提前结束游戏并强制亮牌复盘
 */
function abortGameToReveal(session) {
  session.phase = PHASES.FINISHED;
  session.winner = 'aborted';
  session.winTitle = '本局已提前揭晓';
  session.winReason = '主持人提前结束了本局游戏，以下是全员身份与词语复盘。';
  session.finishedAt = Date.now();
  return session;
}

module.exports = {
  ROLES,
  ROLE_META,
  PHASES,
  PLAYER_AVATARS,
  PLAYER_COLORS,
  getRecommendedDistribution,
  validateConfig,
  shuffleArray,
  pickWordPair,
  createGameSession,
  completePlayerCardView,
  getAliveCounts,
  getSpeakingOrder,
  checkWinCondition,
  eliminatePlayer,
  resolveWhiteGuess,
  tallyVotes,
  setPkCandidates,
  abortGameToReveal,
};
