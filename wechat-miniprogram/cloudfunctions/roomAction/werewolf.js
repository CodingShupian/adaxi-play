/**
 * 狼人杀多人联机权威服务端逻辑（复用 whoru_rooms / whoru_secrets 集合，gameType = 'werewolf'）
 *
 * 防作弊隔离原则：
 * - 公开房间文档（whoru_rooms）仅存放座位、昵称、存活状态、当前夜晚步骤名、白天死讯与终局复盘；
 * - 真实身份、狼刀目标、女巫药水、查验记录与暗投票据全部隔离在 whoru_secrets，仅由服务端按 OPENID 鉴权返回。
 */

const { PLAYER_AVATARS, shuffleArray } = require('./engine');

const WW_ROLES = {
  wolf: { id: 'wolf', name: '狼人', icon: '🐺', camp: 'wolf', tip: '每晚与同伴协商袭击一名玩家，白天伪装好人扰乱视听！' },
  wolfKing: { id: 'wolfKing', name: '白狼王', icon: '👑', camp: 'wolf', tip: '属于狼人阵营，白天自爆时可强行带走场上任意一名玩家！' },
  villager: { id: 'villager', name: '平民', icon: '🛡️', camp: 'villager', tip: '你是好人阵营的平民，仔细倾听发言并投出隐藏的狼人！' },
  seer: { id: 'seer', name: '预言家', icon: '🔮', camp: 'god', tip: '每晚可查验一名玩家的真实阵营（好人/狼人），带领好人走向胜利！' },
  witch: { id: 'witch', name: '女巫', icon: '🧪', camp: 'god', tip: '拥有 1 瓶解药和 1 瓶毒药（每晚最多用一瓶），关键时刻扭转战局！' },
  hunter: { id: 'hunter', name: '猎人', icon: '🔫', camp: 'god', tip: '被狼人袭击或白天被放逐时（被毒除外），可开枪带走一名玩家！' },
  guard: { id: 'guard', name: '守卫', icon: '🛡️', camp: 'god', tip: '每晚可守护一名玩家抵挡狼刀，但不可连续两晚守护同一人！' },
  idiot: { id: 'idiot', name: '白痴', icon: '🃏', camp: 'god', tip: '白天被放逐时可亮明身份免死一次，但此后失去投票权。' },
};

const WW_ROLE_ORDER = ['wolf', 'wolfKing', 'villager', 'seer', 'witch', 'hunter', 'guard', 'idiot'];

function buildAutoRoleCounts(playerCount) {
  const n = Math.max(4, Math.min(16, Number(playerCount) || 6));
  const counts = { wolf: 2, wolfKing: 0, villager: 2, seer: 1, witch: 1, hunter: 0, guard: 0, idiot: 0 };
  if (n <= 4) return { wolf: 1, wolfKing: 0, villager: 2, seer: 1, witch: 0, hunter: 0, guard: 0, idiot: 0 };
  if (n === 5) return { wolf: 1, wolfKing: 0, villager: 2, seer: 1, witch: 1, hunter: 0, guard: 0, idiot: 0 };
  if (n === 6) return counts;
  if (n === 7) return { wolf: 2, wolfKing: 0, villager: 2, seer: 1, witch: 1, hunter: 1, guard: 0, idiot: 0 };
  if (n === 8) return { wolf: 2, wolfKing: 0, villager: 3, seer: 1, witch: 1, hunter: 1, guard: 0, idiot: 0 };
  if (n === 9) return { wolf: 3, wolfKing: 0, villager: 3, seer: 1, witch: 1, hunter: 1, guard: 0, idiot: 0 };
  if (n === 10) return { wolf: 3, wolfKing: 0, villager: 3, seer: 1, witch: 1, hunter: 1, guard: 1, idiot: 0 };
  if (n === 11) return { wolf: 3, wolfKing: 0, villager: 4, seer: 1, witch: 1, hunter: 1, guard: 1, idiot: 0 };
  if (n === 12) return { wolf: 4, wolfKing: 0, villager: 4, seer: 1, witch: 1, hunter: 1, guard: 0, idiot: 1 };
  const wolves = Math.min(5, Math.floor(n / 3));
  const gods = 4;
  const villagers = Math.max(1, n - wolves - gods);
  return { wolf: wolves, wolfKing: 0, villager: villagers, seer: 1, witch: 1, hunter: 1, guard: 1, idiot: 0 };
}

function summarizeRoleCounts(roleCounts) {
  const c = roleCounts || {};
  const wolfTotal = (c.wolf || 0) + (c.wolfKing || 0);
  const godTotal = (c.seer || 0) + (c.witch || 0) + (c.hunter || 0) + (c.guard || 0) + (c.idiot || 0);
  const villagerTotal = c.villager || 0;
  return { wolfTotal, godTotal, villagerTotal, total: wolfTotal + godTotal + villagerTotal };
}

function buildNightSteps(hands) {
  const roleSet = new Set(Object.values(hands || {}).map((h) => h.roleId));
  const steps = [];
  if (roleSet.has('guard')) steps.push('guard');
  steps.push('wolf');
  if (roleSet.has('witch')) steps.push('witch');
  if (roleSet.has('seer')) steps.push('seer');
  return steps;
}

function checkWerewolfWin(players, hands, winRule) {
  let wolves = 0;
  let villagers = 0;
  let gods = 0;
  let hasVillagers = false;
  let hasGods = false;

  for (const p of players) {
    const h = hands[p.openId];
    if (!h) continue;
    if (h.camp === 'villager') hasVillagers = true;
    if (h.camp === 'god') hasGods = true;
    if (!p.alive) continue;
    if (h.camp === 'wolf') wolves += 1;
    else if (h.camp === 'villager') villagers += 1;
    else if (h.camp === 'god') gods += 1;
  }

  if (wolves === 0) {
    return {
      finished: true,
      winner: 'good',
      winTitle: '好人阵营获胜！',
      winReason: '所有狼人已被放逐出局，村庄恢复了和平！',
    };
  }

  const sideWin =
    (winRule || 'side') === 'side' &&
    ((hasVillagers && villagers === 0) || (hasGods && gods === 0));
  const allWin = villagers + gods === 0;

  if (sideWin || allWin) {
    return {
      finished: true,
      winner: 'wolf',
      winTitle: '狼人阵营获胜！',
      winReason: sideWin ? '狼人达成屠边条件，拿下本局胜利！' : '所有好人已出局，狼人获胜！',
    };
  }

  return { finished: false };
}

function buildWwRevealedResult(room, secret, winner, winTitle, winReason) {
  const playersWithRoles = room.players.map((p) => {
    const h = (secret && secret.hands && secret.hands[p.openId]) || {
      roleId: 'villager',
      roleName: '平民',
      roleIcon: '🛡️',
      camp: 'villager',
    };
    return {
      openId: p.openId,
      seat: p.seat,
      name: p.name,
      avatar: p.avatar,
      alive: p.alive,
      deathReason: p.deathReason || '',
      roleId: h.roleId,
      roleName: h.roleName,
      roleIcon: h.roleIcon,
      camp: h.camp,
    };
  });
  return {
    winner,
    winTitle,
    winReason,
    playersWithRoles,
    finishedAt: Date.now(),
  };
}

async function settleNightToDawn(db, ROOMS_COL, SECRETS_COL, room, secret) {
  const night = secret.night || {};
  const deadOpenIds = new Set();

  if (night.killOpenId) {
    const guarded = night.guardOpenId && night.guardOpenId === night.killOpenId;
    if (!guarded && !night.witchSaved) {
      deadOpenIds.add(night.killOpenId);
    }
  }
  if (night.poisonOpenId) {
    deadOpenIds.add(night.poisonOpenId);
  }

  let hunterAlert = '';
  const deadLabels = [];
  const nextPlayers = room.players.map((p) => {
    if (!deadOpenIds.has(p.openId)) return { ...p, hasVoted: false };
    const poisoned = p.openId === night.poisonOpenId;
    const h = secret.hands[p.openId];
    deadLabels.push(`${p.seat}号 ${p.name}`);
    if (h && h.roleId === 'hunter' && !poisoned) {
      hunterAlert = `🔫 提示：${p.seat}号 ${p.name}（猎人）倒牌，可发动开枪带人技能！`;
    }
    return {
      ...p,
      alive: false,
      hasVoted: false,
      deathReason: poisoned ? `第${room.day}夜被毒` : `第${room.day}夜倒牌`,
    };
  });

  const dawnMessage =
    deadLabels.length === 0
      ? '昨晚是平安夜，无人出局！'
      : `昨晚出局的是：${deadLabels.join('、')}`;

  const nextLogs = [...(room.logs || []), `🌙 第 ${room.day} 夜：${dawnMessage}`];
  const nextSecret = {
    ...secret,
    lastGuardedOpenId: night.guardOpenId || '',
    night: { guardOpenId: '', killOpenId: '', witchSaved: false, poisonOpenId: '' },
    updatedAt: Date.now(),
  };
  await db.collection(SECRETS_COL).doc(room._id).update({ data: nextSecret });

  const win = checkWerewolfWin(nextPlayers, secret.hands, room.config.winRule);
  if (win.finished) {
    const revealedResult = buildWwRevealedResult(
      { ...room, players: nextPlayers },
      secret,
      win.winner,
      win.winTitle,
      win.winReason,
    );
    await db.collection(ROOMS_COL).doc(room._id).update({
      data: {
        status: 'finished',
        phase: 'finished',
        players: nextPlayers,
        dawnMessage,
        hunterAlert,
        logs: nextLogs,
        revealedResult,
        updatedAt: Date.now(),
      },
    });
    return { phase: 'finished', winner: win.winner, dawnMessage };
  }

  await db.collection(ROOMS_COL).doc(room._id).update({
    data: {
      status: 'playing',
      phase: 'day',
      players: nextPlayers,
      dawnMessage,
      hunterAlert,
      lastVoteSummary: null,
      logs: nextLogs,
      updatedAt: Date.now(),
    },
  });
  return { phase: 'day', dawnMessage };
}

async function settleWwDayVotes(db, ROOMS_COL, room, secret) {
  const roundKey = `d${room.day}_${room.voteEpoch || 0}`;
  const votesMap = (secret.votesByDay && secret.votesByDay[roundKey]) || {};
  const alivePlayers = room.players.filter((p) => p.alive);

  const counts = {};
  const voterDetail = {};
  for (const p of alivePlayers) {
    counts[p.openId] = 0;
    voterDetail[p.openId] = [];
  }

  for (const [voterOid, targetOid] of Object.entries(votesMap)) {
    if (counts[targetOid] !== undefined) {
      counts[targetOid] += 1;
      const voter = room.players.find((p) => p.openId === voterOid);
      voterDetail[targetOid].push(voter ? `${voter.seat}号${voter.name}` : '玩家');
    }
  }

  let maxVotes = 0;
  let topOids = [];
  for (const p of alivePlayers) {
    const c = counts[p.openId] || 0;
    if (c > maxVotes) {
      maxVotes = c;
      topOids = [p.openId];
    } else if (c === maxVotes && c > 0) {
      topOids.push(p.openId);
    }
  }

  if (maxVotes === 0 || topOids.length === 0) {
    throw new Error('当前还没有有效投票，无法结算');
  }

  const breakdown = alivePlayers
    .map((p) => ({
      openId: p.openId,
      seat: p.seat,
      name: p.name,
      avatar: p.avatar,
      votes: counts[p.openId] || 0,
      voters: voterDetail[p.openId] || [],
    }))
    .filter((x) => x.votes > 0)
    .sort((a, b) => b.votes - a.votes);

  const nextPlayers = room.players.map((p) => ({ ...p, hasVoted: false }));
  const now = Date.now();

  if (topOids.length > 1) {
    const tiedNames = topOids.map((oid) => {
      const p = nextPlayers.find((x) => x.openId === oid);
      return p ? `${p.seat}号 ${p.name}` : '玩家';
    });
    const nextLogs = [...(room.logs || []), `☀️ 第 ${room.day} 天投票平票（${tiedNames.join(' / ')}）`];
    await db.collection(ROOMS_COL).doc(room._id).update({
      data: {
        phase: 'day',
        voteEpoch: (room.voteEpoch || 0) + 1,
        players: nextPlayers,
        lastVoteSummary: { status: 'tie', tiedNames, maxVotes, breakdown, timestamp: now },
        logs: nextLogs,
        updatedAt: now,
      },
    });
    return { settled: 'tie', tiedNames };
  }

  const targetOid = topOids[0];
  const target = nextPlayers.find((p) => p.openId === targetOid);
  const targetHand = secret.hands[targetOid];
  target.alive = false;
  target.deathReason = `第${room.day}天放逐`;

  const hunterAlert =
    targetHand && targetHand.roleId === 'hunter'
      ? `🔫 ${target.seat}号 ${target.name} 是猎人！可发动开枪带人技能。`
      : '';
  const nextLogs = [...(room.logs || []), `☀️ 第 ${room.day} 天白天：${target.seat}号 ${target.name} 被投票放逐`];
  const lastVoteSummary = {
    status: 'eliminated',
    eliminatedName: `${target.seat}号 ${target.name}`,
    eliminatedAvatar: target.avatar,
    maxVotes,
    breakdown,
    timestamp: now,
  };

  const win = checkWerewolfWin(nextPlayers, secret.hands, room.config.winRule);
  if (win.finished) {
    const revealedResult = buildWwRevealedResult(
      { ...room, players: nextPlayers },
      secret,
      win.winner,
      win.winTitle,
      win.winReason,
    );
    await db.collection(ROOMS_COL).doc(room._id).update({
      data: {
        status: 'finished',
        phase: 'finished',
        players: nextPlayers,
        hunterAlert,
        lastVoteSummary,
        logs: nextLogs,
        revealedResult,
        updatedAt: now,
      },
    });
    return { settled: 'finished', winner: win.winner };
  }

  await db.collection(ROOMS_COL).doc(room._id).update({
    data: {
      status: 'playing',
      phase: 'day',
      voteEpoch: (room.voteEpoch || 0) + 1,
      players: nextPlayers,
      hunterAlert,
      lastVoteSummary,
      logs: nextLogs,
      updatedAt: now,
    },
  });
  return { settled: 'eliminated', targetName: target.name };
}

async function handleWerewolfAction({ action, event, OPENID, db, ROOMS_COL, SECRETS_COL, generateRoomCode, resolveCreateRoomCode, getRoomAndSecret }) {
  // 1. 创建狼人杀联机房间（支持自定义 4 位房间号）
  if (action === 'wwCreateRoom') {
    const name = String(event.name || '').trim() || '房主';
    const avatar = event.avatar || PLAYER_AVATARS[0];
    const codeCheck = await resolveCreateRoomCode(db, event.roomCode, 'werewolf');
    if (!codeCheck.ok) return codeCheck;
    const roomCode = codeCheck.roomCode;

    const now = Date.now();
    const docData = {
      gameType: 'werewolf',
      roomCode,
      hostOpenId: OPENID,
      status: 'lobby',
      phase: 'lobby',
      config: {
        roleCounts: buildAutoRoleCounts(6),
        manualRoles: false,
        winRule: 'side',
      },
      players: [
        {
          openId: OPENID,
          seat: 1,
          name,
          avatar,
          alive: true,
          hasViewed: false,
          hasVoted: false,
          deathReason: '',
        },
      ],
      day: 0,
      voteEpoch: 0,
      nightSteps: [],
      nightStepIdx: 0,
      currentNightRole: '',
      dawnMessage: '',
      hunterAlert: '',
      lastVoteSummary: null,
      revealedResult: null,
      logs: [],
      createdAt: now,
      updatedAt: now,
    };
    const addRes = await db.collection(ROOMS_COL).add({ data: docData });
    return { ok: true, roomId: addRes._id, roomCode, openId: OPENID, room: { _id: addRes._id, ...docData } };
  }

  // 2. 加入狼人杀联机房间（支持 4 位房号或 roomId，支持断线重连同步昵称）
  if (action === 'wwJoinRoom') {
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
    if (room.gameType !== 'werewolf') {
      return { ok: false, error: '该房间号不是「狼人杀」房间，请前往对应游戏联机入口加入' };
    }

    const existingIdx = room.players.findIndex((p) => p.openId === OPENID);
    if (existingIdx !== -1) {
      const nextPlayers = [...room.players];
      nextPlayers[existingIdx] = { ...nextPlayers[existingIdx], name, avatar };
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
      return { ok: false, error: '该狼人杀房间已开局，请等本局结束返回大厅后再加入' };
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
        hasViewed: false,
        hasVoted: false,
        deathReason: '',
      },
    ];
    const nextConfig =
      room.config && room.config.manualRoles
        ? room.config
        : { ...(room.config || {}), roleCounts: buildAutoRoleCounts(nextPlayers.length) };
    const now = Date.now();

    await db.collection(ROOMS_COL).doc(room._id).update({
      data: { players: nextPlayers, config: nextConfig, updatedAt: now },
    });
    return {
      ok: true,
      roomId: room._id,
      roomCode: room.roomCode,
      openId: OPENID,
      room: { ...room, players: nextPlayers, config: nextConfig, updatedAt: now },
    };
  }

  // 以下操作需要 roomId
  const roomId = event.roomId;
  if (!roomId) return { ok: false, error: '缺少 roomId 参数' };
  const { room, secret } = await getRoomAndSecret(db, roomId);
  if (room.gameType !== 'werewolf') {
    return { ok: false, error: '该房间不是狼人杀房间' };
  }

  // 3. 玩家在房间内修改自己的昵称与头像
  if (action === 'wwUpdateProfile') {
    const name = String(event.name || '').trim();
    if (!name) return { ok: false, error: '玩家名称不能为空' };
    const avatar = event.avatar;
    const idx = room.players.findIndex((p) => p.openId === OPENID);
    if (idx === -1) return { ok: false, error: '你不在当前房间中' };
    const nextPlayers = [...room.players];
    nextPlayers[idx] = {
      ...nextPlayers[idx],
      name: name.slice(0, 12),
      avatar: avatar || nextPlayers[idx].avatar,
    };
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { players: nextPlayers, updatedAt: Date.now() },
    });
    return { ok: true };
  }

  // 4. 离开房间
  if (action === 'wwLeaveRoom') {
    if (room.status !== 'lobby') return { ok: true, left: true };
    const remaining = room.players
      .filter((p) => p.openId !== OPENID)
      .map((p, idx) => ({ ...p, seat: idx + 1 }));
    if (remaining.length === 0) {
      await db.collection(ROOMS_COL).doc(roomId).update({
        data: { status: 'closed', players: [], updatedAt: Date.now() },
      });
      return { ok: true, closed: true };
    }
    const nextHost = room.hostOpenId === OPENID ? remaining[0].openId : room.hostOpenId;
    const nextConfig =
      room.config && room.config.manualRoles
        ? room.config
        : { ...(room.config || {}), roleCounts: buildAutoRoleCounts(remaining.length) };
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { hostOpenId: nextHost, players: remaining, config: nextConfig, updatedAt: Date.now() },
    });
    return { ok: true, left: true };
  }

  // 5. 房主修改板子配置
  if (action === 'wwUpdateConfig') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可修改板子配置' };
    if (room.status !== 'lobby') return { ok: false, error: '仅在大厅等待阶段可修改配置' };
    const patch = event.config || {};
    const nextConfig = {
      ...room.config,
      ...patch,
    };
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { config: nextConfig, updatedAt: Date.now() },
    });
    return { ok: true };
  }

  // 6. 房主发身份牌开局
  if (action === 'wwStartGame') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可以开始游戏' };
    const n = room.players.length;
    if (n < 4) return { ok: false, error: '狼人杀至少需要 4 名玩家才能开局' };

    let roleCounts = (room.config && room.config.roleCounts) || buildAutoRoleCounts(n);
    let summary = summarizeRoleCounts(roleCounts);
    if (summary.total !== n) {
      // 若房主未手动对齐人数，自动按当前人数配板
      roleCounts = buildAutoRoleCounts(n);
      summary = summarizeRoleCounts(roleCounts);
    }
    if (summary.wolfTotal < 1 || summary.wolfTotal >= n - summary.wolfTotal) {
      return { ok: false, error: '板子配置不合理：请确保至少 1 狼且好人数大于狼人数' };
    }

    const pool = [];
    for (const rid of WW_ROLE_ORDER) {
      const cnt = roleCounts[rid] || 0;
      for (let i = 0; i < cnt; i += 1) pool.push(rid);
    }
    const shuffled = shuffleArray(pool);
    const hands = {};
    const nextPlayers = room.players.map((p, idx) => {
      const roleId = shuffled[idx];
      const def = WW_ROLES[roleId];
      hands[p.openId] = {
        roleId,
        roleName: def.name,
        roleIcon: def.icon,
        camp: def.camp,
        tip: def.tip,
      };
      return {
        ...p,
        seat: idx + 1,
        alive: true,
        hasViewed: false,
        hasVoted: false,
        deathReason: '',
      };
    });

    const nightSteps = buildNightSteps(hands);
    const secretDoc = {
      roomId,
      gameType: 'werewolf',
      hands,
      witchHasSave: true,
      witchHasPoison: true,
      lastGuardedOpenId: '',
      night: { guardOpenId: '', killOpenId: '', witchSaved: false, poisonOpenId: '' },
      votesByDay: {},
      updatedAt: Date.now(),
    };
    await db.collection(SECRETS_COL).doc(roomId).set({ data: secretDoc });

    await db.collection(ROOMS_COL).doc(roomId).update({
      data: {
        status: 'playing',
        phase: 'night',
        config: { ...(room.config || {}), roleCounts },
        players: nextPlayers,
        day: 1,
        voteEpoch: 0,
        nightSteps,
        nightStepIdx: 0,
        currentNightRole: nightSteps[0] || 'wolf',
        dawnMessage: '',
        hunterAlert: '',
        lastVoteSummary: null,
        revealedResult: null,
        logs: [],
        updatedAt: Date.now(),
      },
    });
    return { ok: true };
  }

  // 7. 玩家私密获取自己的身份牌（狼人可见队友）
  if (action === 'wwGetMyCard') {
    if (!secret || !secret.hands || !secret.hands[OPENID]) {
      return { ok: false, error: '当前对局尚未发牌或你不在此局中' };
    }
    const hand = secret.hands[OPENID];
    const teammates =
      hand.camp === 'wolf'
        ? room.players
            .filter((p) => p.openId !== OPENID && secret.hands[p.openId] && secret.hands[p.openId].camp === 'wolf')
            .map((p) => ({ seat: p.seat, name: p.name, avatar: p.avatar, roleName: secret.hands[p.openId].roleName }))
        : [];

    const nextPlayers = room.players.map((p) => (p.openId === OPENID ? { ...p, hasViewed: true } : p));
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { players: nextPlayers, updatedAt: Date.now() },
    });

    return {
      ok: true,
      card: {
        ...hand,
        teammates,
      },
    };
  }

  // 8. 获取当前夜晚步骤的私密信息（仅限对应角色本人）
  if (action === 'wwGetNightInfo') {
    if (room.status !== 'playing' || room.phase !== 'night' || !secret) {
      return { ok: true, canAct: false };
    }
    const hand = secret.hands[OPENID];
    const me = room.players.find((p) => p.openId === OPENID);
    const stepRole = room.currentNightRole;
    const isMyRole =
      Boolean(me && me.alive && hand) &&
      (stepRole === 'wolf' ? hand.camp === 'wolf' : hand.roleId === stepRole);

    if (!isMyRole) {
      return { ok: true, canAct: false, stepRole };
    }

    if (stepRole === 'witch') {
      const killedPlayer = room.players.find((p) => p.openId === secret.night.killOpenId);
      return {
        ok: true,
        canAct: true,
        stepRole,
        witchHasSave: Boolean(secret.witchHasSave),
        witchHasPoison: Boolean(secret.witchHasPoison),
        killedSeat: killedPlayer ? killedPlayer.seat : 0,
        killedName: killedPlayer ? killedPlayer.name : '',
      };
    }

    if (stepRole === 'guard') {
      return {
        ok: true,
        canAct: true,
        stepRole,
        lastGuardedOpenId: secret.lastGuardedOpenId || '',
      };
    }

    return { ok: true, canAct: true, stepRole };
  }

  // 9. 提交夜晚行动（角色本人提交，或房主兜底跳过）
  if (action === 'wwNightAction') {
    if (room.status !== 'playing' || room.phase !== 'night' || !secret) {
      return { ok: false, error: '当前不在夜晚阶段' };
    }
    const stepRole = room.currentNightRole;
    const op = event.op || 'act'; // act | save | poison | skip
    const targetOpenId = event.targetOpenId || '';
    const hand = secret.hands[OPENID];
    const me = room.players.find((p) => p.openId === OPENID);
    const isMyRole =
      Boolean(me && me.alive && hand) &&
      (stepRole === 'wolf' ? hand.camp === 'wolf' : hand.roleId === stepRole);
    const isHostSkip = op === 'skip' && room.hostOpenId === OPENID;

    if (!isMyRole && !isHostSkip) {
      return { ok: false, error: '当前不是你的夜晚行动回合' };
    }

    const nextSecret = {
      ...secret,
      night: { ...(secret.night || {}) },
      updatedAt: Date.now(),
    };
    let seerResult = null;

    if (op !== 'skip') {
      if (stepRole === 'guard') {
        if (!targetOpenId) return { ok: false, error: '请选择守护目标' };
        if (targetOpenId === secret.lastGuardedOpenId) {
          return { ok: false, error: '不能连续两晚守护同一名玩家' };
        }
        nextSecret.night.guardOpenId = targetOpenId;
      } else if (stepRole === 'wolf') {
        if (!targetOpenId) return { ok: false, error: '请选择袭击目标' };
        nextSecret.night.killOpenId = targetOpenId;
      } else if (stepRole === 'witch') {
        if (op === 'save') {
          if (!secret.witchHasSave || !secret.night.killOpenId) {
            return { ok: false, error: '当前无法使用解药' };
          }
          nextSecret.night.witchSaved = true;
          nextSecret.witchHasSave = false;
        } else if (op === 'poison') {
          if (!secret.witchHasPoison || !targetOpenId) {
            return { ok: false, error: '当前无法使用毒药' };
          }
          nextSecret.night.poisonOpenId = targetOpenId;
          nextSecret.witchHasPoison = false;
        }
      } else if (stepRole === 'seer') {
        if (!targetOpenId) return { ok: false, error: '请选择要查验的玩家' };
        const target = room.players.find((p) => p.openId === targetOpenId);
        const targetHand = secret.hands[targetOpenId];
        if (!target || !targetHand) return { ok: false, error: '查验目标不存在' };
        seerResult = {
          seat: target.seat,
          name: target.name,
          isWolf: targetHand.camp === 'wolf',
        };
      }
    }

    await db.collection(SECRETS_COL).doc(roomId).update({ data: nextSecret });

    const nextIdx = (room.nightStepIdx || 0) + 1;
    if (nextIdx < (room.nightSteps || []).length) {
      await db.collection(ROOMS_COL).doc(roomId).update({
        data: {
          nightStepIdx: nextIdx,
          currentNightRole: room.nightSteps[nextIdx],
          updatedAt: Date.now(),
        },
      });
      return { ok: true, nextStep: room.nightSteps[nextIdx], seerResult };
    }

    const dawn = await settleNightToDawn(db, ROOMS_COL, SECRETS_COL, room, nextSecret);
    return { ok: true, ...dawn, seerResult };
  }

  // 10. 白天开启全员暗投放逐
  if (action === 'wwStartVoting') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可开启放逐投票' };
    if (room.status !== 'playing' || room.phase !== 'day') {
      return { ok: false, error: '当前不在白天讨论阶段' };
    }
    const nextPlayers = room.players.map((p) => ({ ...p, hasVoted: false }));
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { phase: 'voting', players: nextPlayers, updatedAt: Date.now() },
    });
    return { ok: true };
  }

  // 11. 玩家白天提交暗投（全员投完自动结算）
  if (action === 'wwSubmitVote') {
    if (room.status !== 'playing' || room.phase !== 'voting' || !secret) {
      return { ok: false, error: '当前不处于投票阶段' };
    }
    const voter = room.players.find((p) => p.openId === OPENID);
    if (!voter || !voter.alive) return { ok: false, error: '仅存活玩家可以投票' };
    const targetOpenId = event.targetOpenId;
    const target = room.players.find((p) => p.openId === targetOpenId);
    if (!target || !target.alive) return { ok: false, error: '目标不存在或已出局' };
    if (targetOpenId === OPENID) return { ok: false, error: '不能投票给自己' };

    const roundKey = `d${room.day}_${room.voteEpoch || 0}`;
    const votesByDay = { ...(secret.votesByDay || {}) };
    votesByDay[roundKey] = { ...(votesByDay[roundKey] || {}), [OPENID]: targetOpenId };
    await db.collection(SECRETS_COL).doc(roomId).update({
      data: { votesByDay, updatedAt: Date.now() },
    });

    const nextPlayers = room.players.map((p) => (p.openId === OPENID ? { ...p, hasVoted: true } : p));
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { players: nextPlayers, updatedAt: Date.now() },
    });

    if (nextPlayers.filter((p) => p.alive).every((p) => p.hasVoted)) {
      const settled = await settleWwDayVotes(
        db,
        ROOMS_COL,
        { ...room, players: nextPlayers },
        { ...secret, votesByDay },
      );
      return { ok: true, autoSettled: true, ...settled };
    }
    return { ok: true, autoSettled: false };
  }

  // 12. 房主提前结算白天投票
  if (action === 'wwForceSettleVotes') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可提前结算投票' };
    if (room.status !== 'playing' || room.phase !== 'voting') {
      return { ok: false, error: '当前不处于投票阶段' };
    }
    const settled = await settleWwDayVotes(db, ROOMS_COL, room, secret);
    return { ok: true, ...settled };
  }

  // 13. 房主带大家进入下一夜
  if (action === 'wwNextNight') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可宣布入夜' };
    if (room.status !== 'playing' || !secret) return { ok: false, error: '当前不在对局中' };
    const nightSteps = buildNightSteps(secret.hands);
    await db.collection(SECRETS_COL).doc(roomId).update({
      data: {
        night: { guardOpenId: '', killOpenId: '', witchSaved: false, poisonOpenId: '' },
        updatedAt: Date.now(),
      },
    });
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: {
        phase: 'night',
        day: (room.day || 1) + 1,
        voteEpoch: 0,
        nightSteps,
        nightStepIdx: 0,
        currentNightRole: nightSteps[0] || 'wolf',
        hunterAlert: '',
        updatedAt: Date.now(),
      },
    });
    return { ok: true };
  }

  // 14. 房主提前亮牌复盘
  if (action === 'wwAbortReveal') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可提前亮牌' };
    if (!secret) return { ok: false, error: '尚未发牌' };
    const revealedResult = buildWwRevealedResult(
      room,
      secret,
      'aborted',
      '本局已提前亮牌',
      '房主提前结束了本局狼人杀，以下是全员真实身份复盘。',
    );
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: {
        status: 'finished',
        phase: 'finished',
        revealedResult,
        updatedAt: Date.now(),
      },
    });
    return { ok: true };
  }

  // 15. 房主带大家返回房间大厅
  if (action === 'wwRestartLobby') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可返回大厅' };
    const nextPlayers = room.players.map((p, idx) => ({
      ...p,
      seat: idx + 1,
      alive: true,
      hasViewed: false,
      hasVoted: false,
      deathReason: '',
    }));
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: {
        status: 'lobby',
        phase: 'lobby',
        day: 0,
        voteEpoch: 0,
        players: nextPlayers,
        nightSteps: [],
        nightStepIdx: 0,
        currentNightRole: '',
        dawnMessage: '',
        hunterAlert: '',
        lastVoteSummary: null,
        revealedResult: null,
        logs: [],
        updatedAt: Date.now(),
      },
    });
    return { ok: true };
  }

  return { ok: false, error: `未知狼人杀操作: ${action}` };
}

module.exports = {
  WW_ROLES,
  buildAutoRoleCounts,
  handleWerewolfAction,
};
