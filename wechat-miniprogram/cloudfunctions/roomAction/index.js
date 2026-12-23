/**
 * 谁是卧底（WhoRU）多人联机权威云函数（微信云开发 CloudBase）
 *
 * 安全防作弊设计：
 * - 公开房间状态存储在集合 `whoru_rooms`，供房间内玩家通过 watch() 实时订阅；
 * - 秘密手牌与暗投票据存储在集合 `whoru_secrets`，仅在云函数服务端读写，绝不广播给客户端；
 * - 玩家只能通过 `getMyCard` 获取基于 `wxContext.OPENID` 鉴权后的本人卡牌。
 */

const cloud = require('wx-server-sdk');
const {
  ROLES,
  ROLE_META,
  PLAYER_AVATARS,
  getRecommendedDistribution,
  validateConfig,
  shuffleArray,
  pickWordPair,
  checkWinCondition,
} = require('./engine');
const { handleWerewolfAction } = require('./werewolf');
const { handleSpyfallAction, handleAvalonAction } = require('./deduction_online');

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
});

const ROOMS_COL = 'whoru_rooms';
const SECRETS_COL = 'whoru_secrets';

function getDb() {
  return cloud.database();
}

function generateRoomCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

const GAME_NAMES = {
  undercover: '谁是卧底',
  werewolf: '狼人杀',
  spyfall: '间谍危机',
  avalon: '阿瓦隆',
};

/**
 * 解析并校验创建房间时的 4 位房间号：
 * - 若用户传入了 4 位数字，优先使用该房间号；若已被占用则给出明确状态（同游戏等待中可一键加入）
 * - 若未传入则自动分配一个未被占用的随机 4 位数字
 */
async function resolveCreateRoomCode(db, desiredCode, gameType) {
  const cleaned = String(desiredCode || '').trim();
  if (cleaned) {
    if (!/^\d{4}$/.test(cleaned)) {
      return { ok: false, error: '房间号必须是 4 位数字（例如 6688）' };
    }
    const exists = await db
      .collection(ROOMS_COL)
      .where({ roomCode: cleaned, status: db.command.neq('closed') })
      .orderBy('createdAt', 'desc')
      .limit(1)
      .get();
    if (exists.data && exists.data.length > 0) {
      const existing = exists.data[0];
      const existingType = existing.gameType || 'undercover';
      if (existingType === gameType && existing.status === 'lobby') {
        return {
          ok: false,
          code: 'ROOM_EXISTS_LOBBY',
          roomId: existing._id,
          roomCode: cleaned,
          error: `房间 ${cleaned} 已存在且正在等待好友加入`,
        };
      }
      const gName = GAME_NAMES[existingType] || '其他游戏';
      return {
        ok: false,
        error: `房间号 ${cleaned} 正被「${gName}」使用中，请换一个 4 位数字`,
      };
    }
    return { ok: true, roomCode: cleaned };
  }

  let roomCode = generateRoomCode();
  for (let i = 0; i < 8; i += 1) {
    const exists = await db
      .collection(ROOMS_COL)
      .where({ roomCode, status: db.command.neq('closed') })
      .limit(1)
      .get();
    if (!exists.data || exists.data.length === 0) break;
    roomCode = generateRoomCode();
  }
  return { ok: true, roomCode };
}

function buildDefaultRoomConfig() {
  return {
    undercoverCount: 1,
    blankCount: 0,
    manualRoles: false,
    selectedCategories: [],
    showRoleOnCard: false,
    revealRoleOnEliminate: true,
    allowWhiteGuess: true,
    avoidBlankFirstSpeaker: true,
    speakSeconds: 45,
  };
}

function computeAutoConfigForCount(config, playerCount) {
  if (playerCount < 3) return config;
  const check = validateConfig({
    playerCount,
    undercoverCount: config.undercoverCount,
    blankCount: config.blankCount,
  });
  if (!config.manualRoles || !check.valid) {
    const rec = getRecommendedDistribution(playerCount);
    return {
      ...config,
      undercoverCount: rec.undercoverCount,
      blankCount: rec.blankCount,
    };
  }
  return config;
}

function buildSpeakingOrder(players, firstSpeakerOpenId, direction) {
  const alive = players.filter((p) => p.alive);
  if (alive.length === 0) return [];
  let startIdx = alive.findIndex((p) => p.openId === firstSpeakerOpenId);
  if (startIdx === -1) startIdx = 0;

  const order = [];
  const len = alive.length;
  for (let i = 0; i < len; i += 1) {
    const idx =
      direction === 'clockwise' ? (startIdx + i) % len : (startIdx - i + len * 2) % len;
    order.push(alive[idx].openId);
  }
  return order;
}

function buildEnginePseudoSession(room, secret) {
  return {
    players: room.players.map((p) => ({
      id: p.seat,
      openId: p.openId,
      alive: p.alive,
      role: secret.hands[p.openId]?.role || ROLES.CIVILIAN,
    })),
  };
}

function countBadAlive(room, secret) {
  let count = 0;
  for (const p of room.players) {
    if (!p.alive) continue;
    const role = secret.hands[p.openId]?.role;
    if (role === ROLES.UNDERCOVER || role === ROLES.BLANK) count += 1;
  }
  return count;
}

function buildRevealedResult(room, secret, winner, winTitle, winReason) {
  const playersWithRoles = room.players.map((p) => {
    const hand = secret.hands[p.openId] || { role: ROLES.CIVILIAN, word: '' };
    const meta = ROLE_META[hand.role];
    return {
      openId: p.openId,
      seat: p.seat,
      name: p.name,
      avatar: p.avatar,
      alive: p.alive,
      eliminatedRound: p.eliminatedRound,
      role: hand.role,
      roleLabel: meta.label,
      roleIcon: meta.icon,
      word: hand.role === ROLES.BLANK ? '' : hand.word,
    };
  });

  return {
    winner,
    winTitle,
    winReason,
    categoryName: secret.wordInfo.categoryName,
    categoryIcon: secret.wordInfo.categoryIcon,
    civilianWord: secret.wordInfo.civilianWord,
    undercoverWord: secret.wordInfo.undercoverWord,
    playersWithRoles,
    finishedAt: Date.now(),
  };
}

async function getRoomAndSecret(db, roomId) {
  const roomRes = await db.collection(ROOMS_COL).doc(roomId).get();
  if (!roomRes || !roomRes.data) {
    throw new Error('房间不存在或已关闭');
  }
  let secret = null;
  try {
    const secRes = await db.collection(SECRETS_COL).doc(roomId).get();
    secret = secRes && secRes.data ? secRes.data : null;
  } catch (e) {
    secret = null;
  }
  return { room: roomRes.data, secret };
}

async function settleVotingRound(db, room, secret) {
  const roundKey = `r${room.round}_${room.voteEpoch || 0}`;
  const votesMap = (secret.votesByRound && secret.votesByRound[roundKey]) || {};
  const pkSet = new Set(room.pkCandidateOpenIds || []);
  const isPk = pkSet.size > 0;
  const eligible = room.players.filter((p) => p.alive && (!isPk || pkSet.has(p.openId)));

  const counts = {};
  const voterDetail = {};
  for (const p of eligible) {
    counts[p.openId] = 0;
    voterDetail[p.openId] = [];
  }

  for (const [voterOpenId, targetOpenId] of Object.entries(votesMap)) {
    if (counts[targetOpenId] !== undefined) {
      counts[targetOpenId] += 1;
      const voter = room.players.find((p) => p.openId === voterOpenId);
      voterDetail[targetOpenId].push(voter ? voter.name : '玩家');
    }
  }

  let maxVotes = 0;
  let topOpenIds = [];
  for (const p of eligible) {
    const c = counts[p.openId] || 0;
    if (c > maxVotes) {
      maxVotes = c;
      topOpenIds = [p.openId];
    } else if (c === maxVotes && c > 0) {
      topOpenIds.push(p.openId);
    }
  }

  if (maxVotes === 0 || topOpenIds.length === 0) {
    throw new Error('当前还没有任何有效投票，无法结算');
  }

  const breakdown = eligible
    .map((p) => ({
      openId: p.openId,
      seat: p.seat,
      name: p.name,
      avatar: p.avatar,
      votes: counts[p.openId] || 0,
      voters: voterDetail[p.openId] || [],
    }))
    .filter((item) => item.votes > 0)
    .sort((a, b) => b.votes - a.votes);

  const now = Date.now();
  const nextPlayers = room.players.map((p) => ({ ...p, hasVoted: false }));
  const nextHistory = [...(room.history || [])];

  // 平票进入 PK
  if (topOpenIds.length > 1) {
    const tiedNames = topOpenIds.map(
      (oid) => nextPlayers.find((p) => p.openId === oid)?.name || '玩家',
    );
    nextHistory.push({
      type: 'pk',
      round: room.round,
      tiedNames,
      maxVotes,
      timestamp: now,
    });

    await db
      .collection(ROOMS_COL)
      .doc(room._id)
      .update({
        data: {
          phase: 'speaking',
          pkCandidateOpenIds: topOpenIds,
          voteEpoch: (room.voteEpoch || 0) + 1,
          players: nextPlayers,
          lastVoteSummary: {
            round: room.round,
            status: 'tie',
            tiedNames,
            maxVotes,
            breakdown,
            timestamp: now,
          },
          history: nextHistory,
          updatedAt: now,
        },
      });
    return { settled: 'tie', tiedNames };
  }

  // 唯一最高票淘汰
  const targetOpenId = topOpenIds[0];
  const target = nextPlayers.find((p) => p.openId === targetOpenId);
  const targetHand = secret.hands[targetOpenId] || { role: ROLES.CIVILIAN, word: '' };
  const targetMeta = ROLE_META[targetHand.role];

  target.alive = false;
  target.eliminatedRound = room.round;
  if (room.config.revealRoleOnEliminate) {
    target.revealedRole = targetHand.role;
    target.revealedRoleLabel = targetMeta.label;
    target.revealedRoleIcon = targetMeta.icon;
  }

  nextHistory.push({
    type: 'eliminate',
    round: room.round,
    playerName: target.name,
    role: room.config.revealRoleOnEliminate ? targetHand.role : null,
    roleLabel: room.config.revealRoleOnEliminate ? targetMeta.label : '保密',
    timestamp: now,
  });

  const updatedRoom = {
    ...room,
    players: nextPlayers,
  };
  const badAliveCount = countBadAlive(updatedRoom, secret);

  const lastVoteSummary = {
    round: room.round,
    status: 'eliminated',
    eliminatedName: target.name,
    eliminatedAvatar: target.avatar,
    eliminatedRoleLabel: room.config.revealRoleOnEliminate ? targetMeta.label : '身份保密',
    maxVotes,
    breakdown,
    timestamp: now,
  };

  // 若淘汰者为白板且开启了猜词翻盘
  if (targetHand.role === ROLES.BLANK && room.config.allowWhiteGuess) {
    await db
      .collection(ROOMS_COL)
      .doc(room._id)
      .update({
        data: {
          status: 'white_guess',
          phase: 'white_guess',
          players: nextPlayers,
          badAliveCount,
          pkCandidateOpenIds: [],
          lastVoteSummary,
          pendingWhiteGuess: {
            openId: target.openId,
            name: target.name,
            avatar: target.avatar,
            round: room.round,
            guessedWord: '',
            submitted: false,
          },
          history: nextHistory,
          updatedAt: now,
        },
      });
    return { settled: 'white_guess', targetName: target.name };
  }

  // 判定胜负
  const winCheck = checkWinCondition(buildEnginePseudoSession(updatedRoom, secret));
  if (winCheck.finished) {
    const revealedResult = buildRevealedResult(
      updatedRoom,
      secret,
      winCheck.winner,
      winCheck.title,
      winCheck.reason,
    );
    await db
      .collection(ROOMS_COL)
      .doc(room._id)
      .update({
        data: {
          status: 'finished',
          phase: 'finished',
          players: nextPlayers,
          badAliveCount,
          pkCandidateOpenIds: [],
          lastVoteSummary,
          revealedResult,
          history: nextHistory,
          updatedAt: now,
        },
      });
    return { settled: 'finished', winner: winCheck.winner };
  }

  // 进入下一轮
  const alivePlayers = nextPlayers.filter((p) => p.alive);
  const nextFirst = alivePlayers[0] ? alivePlayers[0].openId : '';
  const speakingOrder = buildSpeakingOrder(nextPlayers, nextFirst, room.speakDirection);

  await db
    .collection(ROOMS_COL)
    .doc(room._id)
    .update({
      data: {
        status: 'playing',
        phase: 'speaking',
        round: room.round + 1,
        voteEpoch: 0,
        players: nextPlayers,
        badAliveCount,
        pkCandidateOpenIds: [],
        speakingOrder,
        currentSpeakerIndex: 0,
        lastVoteSummary,
        history: nextHistory,
        updatedAt: now,
      },
    });

  return { settled: 'continue', nextRound: room.round + 1 };
}

exports.main = async (event) => {
  try {
    const wxContext = cloud.getWXContext() || {};
    const OPENID = wxContext.FROM_OPENID || wxContext.OPENID;
    if (!OPENID) {
      return { ok: false, error: '无法获取微信用户身份（OPENID）' };
    }

    const db = getDb();
    const action = event && event.action;
    // 通用：获取指定房间最新公开状态（供所有 4 款游戏首屏兜底与双通道同步使用，绝不泄露 whoru_secrets）
    if (action === 'getRoom') {
      const targetId = event.roomId;
      if (!targetId) return { ok: false, error: '缺少 roomId 参数' };
      const roomRes = await db.collection(ROOMS_COL).doc(targetId).get();
      if (!roomRes || !roomRes.data) {
        return { ok: false, error: '房间不存在或已关闭' };
      }
      return { ok: true, room: roomRes.data, openId: OPENID };
    }

    // 狼人杀 / 间谍危机 / 阿瓦隆多人联机动作统一分发（ww* / sf* / av*）
    if (typeof action === 'string' && action.startsWith('ww')) {
      return await handleWerewolfAction({
        action,
        event,
        OPENID,
        db,
        ROOMS_COL,
        SECRETS_COL,
        generateRoomCode,
        resolveCreateRoomCode,
        getRoomAndSecret,
      });
    }
    if (typeof action === 'string' && action.startsWith('sf')) {
      return await handleSpyfallAction({
        action,
        event,
        OPENID,
        db,
        ROOMS_COL,
        SECRETS_COL,
        generateRoomCode,
        resolveCreateRoomCode,
        getRoomAndSecret,
      });
    }
    if (typeof action === 'string' && action.startsWith('av')) {
      return await handleAvalonAction({
        action,
        event,
        OPENID,
        db,
        ROOMS_COL,
        SECRETS_COL,
        generateRoomCode,
        resolveCreateRoomCode,
        getRoomAndSecret,
      });
    }

    // 1. 创建房间（支持自定义 4 位房间号，留空自动随机生成）
    if (action === 'createRoom') {
      const name = String(event.name || '').trim() || '房主';
      const avatar = event.avatar || PLAYER_AVATARS[0];
      const codeCheck = await resolveCreateRoomCode(db, event.roomCode, 'undercover');
      if (!codeCheck.ok) {
        return codeCheck;
      }
      const roomCode = codeCheck.roomCode;

      const now = Date.now();
      const docData = {
        gameType: 'undercover',
        roomCode,
        hostOpenId: OPENID,
        status: 'lobby',
        phase: 'lobby',
        config: buildDefaultRoomConfig(),
        players: [
          {
            openId: OPENID,
            seat: 1,
            name,
            avatar,
            alive: true,
            eliminatedRound: null,
            hasViewed: false,
            hasVoted: false,
            revealedRole: null,
          },
        ],
        round: 0,
        voteEpoch: 0,
        categoryName: '',
        categoryIcon: '',
        badAliveCount: 0,
        speakDirection: 'clockwise',
        speakingOrder: [],
        currentSpeakerIndex: 0,
        pkCandidateOpenIds: [],
        lastVoteSummary: null,
        pendingWhiteGuess: null,
        revealedResult: null,
        history: [],
        createdAt: now,
        updatedAt: now,
      };

      const addRes = await db.collection(ROOMS_COL).add({ data: docData });
      const createdRoom = { _id: addRes._id, ...docData };
      return { ok: true, roomId: addRes._id, roomCode, openId: OPENID, room: createdRoom };
    }

    // 2. 加入房间（支持房间号或 roomId，断线自动重连，直接返回最新房间数据）
    if (action === 'joinRoom') {
      const name = String(event.name || '').trim() || '玩家';
      const avatar = event.avatar || PLAYER_AVATARS[Math.floor(Math.random() * PLAYER_AVATARS.length)];

      let room = null;
      if (event.roomId) {
        const res = await db.collection(ROOMS_COL).doc(event.roomId).get();
        room = res && res.data ? res.data : null;
      } else if (event.roomCode) {
        const res = await db
          .collection(ROOMS_COL)
          .where({ roomCode: String(event.roomCode).trim(), status: db.command.neq('closed') })
          .orderBy('createdAt', 'desc')
          .limit(1)
          .get();
        room = res.data && res.data.length > 0 ? res.data[0] : null;
      }

      if (!room || room.status === 'closed') {
        return { ok: false, error: '未找到该房间，请核对 4 位房间号' };
      }
      if (room.gameType && room.gameType !== 'undercover') {
        return { ok: false, error: `该房间号是「${GAME_NAMES[room.gameType] || '其他游戏'}」房间，请前往对应游戏联机入口加入` };
      }

      const existingIdx = room.players.findIndex((p) => p.openId === OPENID);
      if (existingIdx !== -1) {
        // 断线重连，同步最新昵称头像
        const nextPlayers = [...room.players];
        nextPlayers[existingIdx] = {
          ...nextPlayers[existingIdx],
          name,
          avatar,
        };
        const now = Date.now();
        await db.collection(ROOMS_COL).doc(room._id).update({
          data: { players: nextPlayers, updatedAt: now },
        });
        return {
          ok: true,
          roomId: room._id,
          roomCode: room.roomCode,
          openId: OPENID,
          rejoined: true,
          room: { ...room, players: nextPlayers, updatedAt: now },
        };
      }

      if (room.status !== 'lobby') {
        return { ok: false, error: '该房间已开始游戏，请等本局结束返回大厅后再加入' };
      }
      if (room.players.length >= 16) {
        return { ok: false, error: '房间人数已达上限（16人）' };
      }

      const nextPlayers = [
        ...room.players,
        {
          openId: OPENID,
          seat: room.players.length + 1,
          name,
          avatar,
          alive: true,
          eliminatedRound: null,
          hasViewed: false,
          hasVoted: false,
          revealedRole: null,
        },
      ];
      const nextConfig = computeAutoConfigForCount(room.config, nextPlayers.length);
      const now = Date.now();

      await db.collection(ROOMS_COL).doc(room._id).update({
        data: {
          players: nextPlayers,
          config: nextConfig,
          updatedAt: now,
        },
      });
      return {
        ok: true,
        roomId: room._id,
        roomCode: room.roomCode,
        openId: OPENID,
        room: { ...room, players: nextPlayers, config: nextConfig, updatedAt: now },
      };
    }

    // 3. 获取本人身份 ID（用于页面重连识别）
    if (action === 'whoami') {
      return { ok: true, openId: OPENID };
    }

    // 以下操作均需要 roomId
    const roomId = event.roomId;
    if (!roomId) {
      return { ok: false, error: '缺少 roomId 参数' };
    }

    const { room, secret } = await getRoomAndSecret(db, roomId);

    // 4. 玩家在房间内修改自己的昵称与头像
    if (action === 'updateProfile') {
      const name = String(event.name || '').trim();
      if (!name) return { ok: false, error: '玩家名称不能为空' };
      const idx = room.players.findIndex((p) => p.openId === OPENID);
      if (idx === -1) return { ok: false, error: '你不在当前房间中' };
      const nextPlayers = [...room.players];
      nextPlayers[idx] = {
        ...nextPlayers[idx],
        name: name.slice(0, 12),
        avatar: event.avatar || nextPlayers[idx].avatar,
      };
      await db.collection(ROOMS_COL).doc(roomId).update({
        data: { players: nextPlayers, updatedAt: Date.now() },
      });
      return { ok: true };
    }

    // 4b. 离开房间（大厅阶段自动重排座位与移交房主）
    if (action === 'leaveRoom') {
      if (room.status !== 'lobby') {
        return { ok: true, left: true };
      }
      const remaining = room.players
        .filter((p) => p.openId !== OPENID)
        .map((p, idx) => ({ ...p, seat: idx + 1 }));

      if (remaining.length === 0) {
        await db.collection(ROOMS_COL).doc(roomId).update({
          data: { status: 'closed', players: [], updatedAt: Date.now() },
        });
        return { ok: true, closed: true };
      }

      const nextHost =
        room.hostOpenId === OPENID ? remaining[0].openId : room.hostOpenId;
      const nextConfig = computeAutoConfigForCount(room.config, remaining.length);

      await db.collection(ROOMS_COL).doc(roomId).update({
        data: {
          hostOpenId: nextHost,
          players: remaining,
          config: nextConfig,
          updatedAt: Date.now(),
        },
      });
      return { ok: true, left: true };
    }

    // 5. 房主更新房间配置
    if (action === 'updateConfig') {
      if (room.hostOpenId !== OPENID) {
        return { ok: false, error: '仅房主可修改房间配置' };
      }
      if (room.status !== 'lobby') {
        return { ok: false, error: '仅在大厅等待阶段可修改配置' };
      }
      const patch = event.config || {};
      const nextConfig = {
        ...room.config,
        ...patch,
      };
      if (room.players.length >= 3) {
        const check = validateConfig({
          playerCount: room.players.length,
          undercoverCount: nextConfig.undercoverCount,
          blankCount: nextConfig.blankCount,
        });
        if (!check.valid) {
          return { ok: false, error: check.error };
        }
      }
      await db.collection(ROOMS_COL).doc(roomId).update({
        data: { config: nextConfig, updatedAt: Date.now() },
      });
      return { ok: true };
    }

    // 6. 房主发牌开局
    if (action === 'startGame') {
      if (room.hostOpenId !== OPENID) {
        return { ok: false, error: '仅房主可以开始游戏' };
      }
      const n = room.players.length;
      if (n < 3) {
        return { ok: false, error: '至少需要 3 名玩家才能开局（可点邀请好友进房）' };
      }

      const cfg = computeAutoConfigForCount(room.config, n);
      const check = validateConfig({
        playerCount: n,
        undercoverCount: cfg.undercoverCount,
        blankCount: cfg.blankCount,
      });
      if (!check.valid) {
        return { ok: false, error: check.error };
      }

      const customPairs = Array.isArray(event.customPairs) ? event.customPairs : [];
      const prevUsedKeys = (secret && Array.isArray(secret.usedPairKeys)) ? secret.usedPairKeys : [];
      const wordInfo = pickWordPair(cfg.selectedCategories || [], customPairs, prevUsedKeys);
      const nextUsedKeys = wordInfo.poolReset
        ? [wordInfo.key]
        : [...prevUsedKeys, wordInfo.key];

      const roles = [];
      for (let i = 0; i < check.civilianCount; i += 1) roles.push(ROLES.CIVILIAN);
      for (let i = 0; i < cfg.undercoverCount; i += 1) roles.push(ROLES.UNDERCOVER);
      for (let i = 0; i < cfg.blankCount; i += 1) roles.push(ROLES.BLANK);
      const shuffledRoles = shuffleArray(roles);

      const hands = {};
      const nextPlayers = room.players.map((p, idx) => {
        const role = shuffledRoles[idx];
        const word =
          role === ROLES.CIVILIAN
            ? wordInfo.civilianWord
            : role === ROLES.UNDERCOVER
              ? wordInfo.undercoverWord
              : '';
        hands[p.openId] = { role, word };
        return {
          ...p,
          seat: idx + 1,
          alive: true,
          eliminatedRound: null,
          hasViewed: false,
          hasVoted: false,
          revealedRole: null,
          revealedRoleLabel: '',
          revealedRoleIcon: '',
        };
      });

      const nonBlank = nextPlayers.filter((p) => hands[p.openId].role !== ROLES.BLANK);
      const speakerPool =
        cfg.avoidBlankFirstSpeaker !== false && nonBlank.length > 0 ? nonBlank : nextPlayers;
      const firstSpeaker = speakerPool[Math.floor(Math.random() * speakerPool.length)];
      const speakDirection = Math.random() < 0.5 ? 'clockwise' : 'counterclockwise';
      const speakingOrder = buildSpeakingOrder(nextPlayers, firstSpeaker.openId, speakDirection);

      const secretDoc = {
        roomId,
        wordInfo,
        hands,
        votesByRound: {},
        usedPairKeys: nextUsedKeys,
        updatedAt: Date.now(),
      };

      // 写入/覆盖私有手牌集合
      await db.collection(SECRETS_COL).doc(roomId).set({ data: secretDoc });

      await db
        .collection(ROOMS_COL)
        .doc(roomId)
        .update({
          data: {
            status: 'playing',
            phase: 'speaking',
            config: cfg,
            round: 1,
            voteEpoch: 0,
            categoryName: wordInfo.categoryName,
            categoryIcon: wordInfo.categoryIcon,
            badAliveCount: cfg.undercoverCount + cfg.blankCount,
            speakDirection,
            speakingOrder,
            currentSpeakerIndex: 0,
            pkCandidateOpenIds: [],
            lastVoteSummary: null,
            pendingWhiteGuess: null,
            revealedResult: null,
            players: nextPlayers,
            history: [],
            updatedAt: Date.now(),
          },
        });

      return { ok: true };
    }

    // 7. 获取本人私密卡牌（服务端基于 OPENID 严格隔离）
    if (action === 'getMyCard') {
      if (!secret || !secret.hands || !secret.hands[OPENID]) {
        return { ok: false, error: '当前对局尚未发牌或你不在此局中' };
      }
      const hand = secret.hands[OPENID];
      const isBlank = hand.role === ROLES.BLANK;
      const showRole = Boolean(room.config.showRoleOnCard);
      const exposedRole = showRole ? hand.role : isBlank ? ROLES.BLANK : 'mystery';
      const meta = ROLE_META[hand.role];

      const nextPlayers = room.players.map((p) =>
        p.openId === OPENID ? { ...p, hasViewed: true } : p,
      );
      await db.collection(ROOMS_COL).doc(roomId).update({
        data: { players: nextPlayers, updatedAt: Date.now() },
      });

      return {
        ok: true,
        card: {
          role: exposedRole,
          isBlank,
          roleLabel: showRole || isBlank ? meta.label : '神秘身份',
          roleIcon: showRole || isBlank ? meta.icon : '🤫',
          tip:
            isBlank || showRole
              ? meta.tip
              : '记住你的词语！描述时别直接说出原词，仔细听大家发言判断谁是卧底。',
          word: isBlank ? '' : hand.word,
          categoryName: secret.wordInfo.categoryName,
          categoryIcon: secret.wordInfo.categoryIcon,
        },
      };
    }

    // 8. 切换下一位发言人
    if (action === 'nextSpeaker') {
      if (room.status !== 'playing') return { ok: false, error: '当前不在发言阶段' };
      const order = room.speakingOrder || [];
      const currentSpeakerOpenId = order[room.currentSpeakerIndex || 0];
      if (room.hostOpenId !== OPENID && currentSpeakerOpenId !== OPENID) {
        return { ok: false, error: '仅房主或当前发言人可切换到下一位' };
      }
      const nextIdx = order.length > 0 ? ((room.currentSpeakerIndex || 0) + 1) % order.length : 0;
      await db.collection(ROOMS_COL).doc(roomId).update({
        data: { currentSpeakerIndex: nextIdx, updatedAt: Date.now() },
      });
      return { ok: true, currentSpeakerIndex: nextIdx };
    }

    // 9. 房主开启本轮全员同时暗投
    if (action === 'startVoting') {
      if (room.hostOpenId !== OPENID) {
        return { ok: false, error: '仅房主可开启投票' };
      }
      if (room.status !== 'playing') {
        return { ok: false, error: '当前阶段不能发起投票' };
      }
      const nextPlayers = room.players.map((p) => ({ ...p, hasVoted: false }));
      await db.collection(ROOMS_COL).doc(roomId).update({
        data: { phase: 'voting', players: nextPlayers, updatedAt: Date.now() },
      });
      return { ok: true };
    }

    // 10. 玩家提交暗投票（全员投完自动结算）
    if (action === 'submitVote') {
      if (room.status !== 'playing' || room.phase !== 'voting') {
        return { ok: false, error: '当前不处于投票阶段' };
      }
      const voter = room.players.find((p) => p.openId === OPENID);
      if (!voter || !voter.alive) {
        return { ok: false, error: '仅存活玩家可以投票' };
      }
      const targetOpenId = event.targetOpenId;
      const target = room.players.find((p) => p.openId === targetOpenId);
      if (!target || !target.alive) {
        return { ok: false, error: '投票目标不存在或已出局' };
      }
      if (targetOpenId === OPENID) {
        return { ok: false, error: '不能投票给自己' };
      }
      const pkList = room.pkCandidateOpenIds || [];
      if (pkList.length > 0 && !pkList.includes(targetOpenId)) {
        return { ok: false, error: '当前正在平票 PK，请投票给 PK 候选人' };
      }

      const roundKey = `r${room.round}_${room.voteEpoch || 0}`;
      const votesByRound = { ...(secret.votesByRound || {}) };
      const curVotes = { ...(votesByRound[roundKey] || {}), [OPENID]: targetOpenId };
      votesByRound[roundKey] = curVotes;

      await db.collection(SECRETS_COL).doc(roomId).update({
        data: { votesByRound, updatedAt: Date.now() },
      });

      const nextPlayers = room.players.map((p) =>
        p.openId === OPENID ? { ...p, hasVoted: true } : p,
      );
      await db.collection(ROOMS_COL).doc(roomId).update({
        data: { players: nextPlayers, updatedAt: Date.now() },
      });

      const allAliveVoted = nextPlayers.filter((p) => p.alive).every((p) => p.hasVoted);
      if (allAliveVoted) {
        const latestRoom = { ...room, players: nextPlayers };
        const latestSecret = { ...secret, votesByRound };
        const settled = await settleVotingRound(db, latestRoom, latestSecret);
        return { ok: true, autoSettled: true, ...settled };
      }
      return { ok: true, autoSettled: false };
    }

    // 11. 房主提前结算当前投票（防掉线卡住）
    if (action === 'forceSettleVotes') {
      if (room.hostOpenId !== OPENID) {
        return { ok: false, error: '仅房主可提前结算投票' };
      }
      if (room.status !== 'playing' || room.phase !== 'voting') {
        return { ok: false, error: '当前不处于投票阶段' };
      }
      const settled = await settleVotingRound(db, room, secret);
      return { ok: true, ...settled };
    }

    // 12. 白板提交猜测的平民词（精确命中直接判胜，否则交由房主裁定）
    if (action === 'submitWhiteGuess') {
      if (room.status !== 'white_guess' || !room.pendingWhiteGuess) {
        return { ok: false, error: '当前不处于白板猜词阶段' };
      }
      if (room.pendingWhiteGuess.openId !== OPENID) {
        return { ok: false, error: '仅被淘汰的白板玩家可以提交猜词' };
      }
      const guessedWord = String(event.guessedWord || '').trim();
      if (!guessedWord) {
        return { ok: false, error: '请输入你猜测的平民词' };
      }

      const exactMatch =
        guessedWord.toLowerCase() === String(secret.wordInfo.civilianWord || '').trim().toLowerCase();

      if (exactMatch) {
        const nextHistory = [
          ...(room.history || []),
          {
            type: 'white_guess',
            round: room.pendingWhiteGuess.round,
            playerName: room.pendingWhiteGuess.name,
            guessedWord,
            isCorrect: true,
            timestamp: Date.now(),
          },
        ];
        const winTitle = '白板猜词翻盘胜利！';
        const winReason = `${room.pendingWhiteGuess.name}（白板）精准猜中平民词「${secret.wordInfo.civilianWord}」，绝地翻盘获胜！`;
        const revealedResult = buildRevealedResult(room, secret, 'blank', winTitle, winReason);
        await db.collection(ROOMS_COL).doc(roomId).update({
          data: {
            status: 'finished',
            phase: 'finished',
            pendingWhiteGuess: null,
            revealedResult,
            history: nextHistory,
            updatedAt: Date.now(),
          },
        });
        return { ok: true, exactWin: true };
      }

      await db.collection(ROOMS_COL).doc(roomId).update({
        data: {
          pendingWhiteGuess: {
            ...room.pendingWhiteGuess,
            guessedWord,
            submitted: true,
          },
          updatedAt: Date.now(),
        },
      });
      return { ok: true, exactWin: false };
    }

    // 13. 房主裁定白板猜词结果（应对同义词/错别字或放弃猜词）
    if (action === 'judgeWhiteGuess') {
      if (room.hostOpenId !== OPENID) {
        return { ok: false, error: '仅房主可裁定猜词结果' };
      }
      if (room.status !== 'white_guess' || !room.pendingWhiteGuess) {
        return { ok: false, error: '当前不处于白板猜词阶段' };
      }
      const isCorrect = Boolean(event.isCorrect);
      const wg = room.pendingWhiteGuess;
      const nextHistory = [
        ...(room.history || []),
        {
          type: 'white_guess',
          round: wg.round,
          playerName: wg.name,
          guessedWord: wg.guessedWord || '',
          isCorrect,
          timestamp: Date.now(),
        },
      ];

      if (isCorrect) {
        const winTitle = '白板猜词翻盘胜利！';
        const winReason = `${wg.name}（白板）成功猜出平民词「${secret.wordInfo.civilianWord}」，实现绝地翻盘！`;
        const revealedResult = buildRevealedResult(room, secret, 'blank', winTitle, winReason);
        await db.collection(ROOMS_COL).doc(roomId).update({
          data: {
            status: 'finished',
            phase: 'finished',
            pendingWhiteGuess: null,
            revealedResult,
            history: nextHistory,
            updatedAt: Date.now(),
          },
        });
        return { ok: true, finished: true };
      }

      const winCheck = checkWinCondition(buildEnginePseudoSession(room, secret));
      if (winCheck.finished) {
        const revealedResult = buildRevealedResult(
          room,
          secret,
          winCheck.winner,
          winCheck.title,
          winCheck.reason,
        );
        await db.collection(ROOMS_COL).doc(roomId).update({
          data: {
            status: 'finished',
            phase: 'finished',
            pendingWhiteGuess: null,
            revealedResult,
            history: nextHistory,
            updatedAt: Date.now(),
          },
        });
        return { ok: true, finished: true };
      }

      const alivePlayers = room.players.filter((p) => p.alive);
      const nextFirst = alivePlayers[0] ? alivePlayers[0].openId : '';
      const speakingOrder = buildSpeakingOrder(room.players, nextFirst, room.speakDirection);

      await db.collection(ROOMS_COL).doc(roomId).update({
        data: {
          status: 'playing',
          phase: 'speaking',
          round: room.round + 1,
          voteEpoch: 0,
          pendingWhiteGuess: null,
          speakingOrder,
          currentSpeakerIndex: 0,
          history: nextHistory,
          updatedAt: Date.now(),
        },
      });
      return { ok: true, finished: false };
    }

    // 14. 房主提前亮牌结束
    if (action === 'abortReveal') {
      if (room.hostOpenId !== OPENID) {
        return { ok: false, error: '仅房主可提前结束本局' };
      }
      if (!secret) {
        return { ok: false, error: '尚未发牌' };
      }
      const revealedResult = buildRevealedResult(
        room,
        secret,
        'aborted',
        '本局已提前揭晓',
        '房主提前结束了本局游戏，以下是全员身份与词语复盘。',
      );
      await db.collection(ROOMS_COL).doc(roomId).update({
        data: {
          status: 'finished',
          phase: 'finished',
          pendingWhiteGuess: null,
          revealedResult,
          updatedAt: Date.now(),
        },
      });
      return { ok: true };
    }

    // 15. 房主带大家返回房间大厅准备下一局
    if (action === 'restartLobby') {
      if (room.hostOpenId !== OPENID) {
        return { ok: false, error: '仅房主可返回大厅' };
      }
      const nextPlayers = room.players.map((p, idx) => ({
        ...p,
        seat: idx + 1,
        alive: true,
        eliminatedRound: null,
        hasViewed: false,
        hasVoted: false,
        revealedRole: null,
        revealedRoleLabel: '',
        revealedRoleIcon: '',
      }));
      await db.collection(ROOMS_COL).doc(roomId).update({
        data: {
          status: 'lobby',
          phase: 'lobby',
          round: 0,
          voteEpoch: 0,
          players: nextPlayers,
          pkCandidateOpenIds: [],
          lastVoteSummary: null,
          pendingWhiteGuess: null,
          revealedResult: null,
          history: [],
          updatedAt: Date.now(),
        },
      });
      return { ok: true };
    }

    return { ok: false, error: `未知操作: ${action}` };
  } catch (err) {
    return {
      ok: false,
      error: (err && err.message) || String(err),
    };
  }
};
