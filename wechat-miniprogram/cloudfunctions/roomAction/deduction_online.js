/**
 * 间谍危机（Spyfall, sf*）与阿瓦隆（Avalon, av*）多人联机权威服务端逻辑
 * 复用 whoru_rooms / whoru_secrets 集合（通过 gameType = 'spyfall' | 'avalon' 隔离）
 */

const { PLAYER_AVATARS, shuffleArray } = require('./engine');

// 间谍危机 30 个精选地点与职业
const SPYFALL_LOCATIONS = [
  { id: 'hospital', name: '医院', icon: '🏥', roles: ['主治医生', '护士长', '挂号员', '住院病人', '实习医生', '救护车司机'] },
  { id: 'airplane', name: '民航客机', icon: '✈️', roles: ['机长', '空姐', '头等舱乘客', '经济舱乘客', '航空安全员', '机械师'] },
  { id: 'school', name: '大学校园', icon: '🎓', roles: ['教授', '班长', '图书馆管理员', '大一新生', '食堂阿姨', '保安大叔'] },
  { id: 'restaurant', name: '五星级餐厅', icon: '🍽️', roles: ['米其林主厨', '侍酒师', '服务员', '美食评论家', '收银员', '大堂经理'] },
  { id: 'cinema', name: '电影院', icon: '🎬', roles: ['放映员', '检票员', '爆米花售卖员', '情侣观众', '影评人', '保洁员'] },
  { id: 'bank', name: '银行大厅', icon: '🏦', roles: ['行长', '柜员', '运钞保安', '大客户经理', '理财顾问', '排队储户'] },
  { id: 'beach', name: '海滨浴场', icon: '🏖️', roles: ['救生员', '冲浪教练', '冷饮小贩', '日光浴游客', '摄影师', '沙滩排球手'] },
  { id: 'supermarket', name: '大型超市', icon: '🛒', roles: ['收银员', '理货员', '试吃促销员', '防损保安', '采购经理', '推车顾客'] },
  { id: 'train', name: '高铁列车', icon: '🚄', roles: ['列车长', '乘务员', '餐车推销员', '商务座乘客', '检票员', '乘警'] },
  { id: 'hotel', name: '豪华酒店', icon: '🏨', roles: ['前台接待', '门童行李员', '客房保洁', '大堂经理', 'VIP 住客', '婚礼策划师'] },
  { id: 'amusement', name: '游乐园', icon: '🎢', roles: ['过山车操作员', '玩偶扮演者', '棉花糖小贩', '检票员', '游客家长', '园区摄影师'] },
  { id: 'gym', name: '健身房', icon: '🏋️', roles: ['私教', '前台顾问', '撸铁达人', '瑜伽老师', '保洁阿姨', '办卡新手'] },
  { id: 'police', name: '派出所', icon: '🚓', roles: ['片警', '刑侦队长', '户籍民警', '报案市民', '法医', '辅警'] },
  { id: 'space', name: '空间站', icon: '🚀', roles: ['指令长', '太空植物学家', '机械工程师', '太空医生', '通讯专家', '太空游客'] },
  { id: 'cruise', name: '豪华邮轮', icon: '🚢', roles: ['船长', '驻唱歌手', '酒吧调酒师', '甲板水手', '度蜜月游客', '赌场荷官'] },
  { id: 'museum', name: '博物馆', icon: '🏛️', roles: ['金牌讲解员', '文物修复师', '展厅保安', '馆长', '写生学生', '打卡游客'] },
  { id: 'concert', name: '演唱会现场', icon: '🎤', roles: ['主唱歌手', '调音师', '现场安保', '前排粉丝', '黄牛', '荧光棒小贩'] },
  { id: 'court', name: '法院法庭', icon: '⚖️', roles: ['审判长', '辩护律师', '公诉人', '书记员', '法警', '旁听记者'] },
  { id: 'studio', name: '影视剧组', icon: '🎥', roles: ['导演', '男主角', '灯光师', '化妆师', '场务', '群演'] },
  { id: 'zoo', name: '动物园', icon: '🦁', roles: ['熊猫饲养员', '兽医', '导游', '检票员', '观光车司机', '亲子游客'] },
  { id: 'wedding', name: '婚礼现场', icon: '💍', roles: ['新郎', '新娘', '伴郎', '司仪', '跟拍摄影师', '随礼亲戚'] },
  { id: 'ktv', name: 'KTV 包厢', icon: '🎶', roles: ['麦霸', '服务员', 'DJ 气氛组', '果盘配送员', '前台经理', '安静听歌人'] },
  { id: 'hotpot', name: '火锅店', icon: '🍲', roles: ['甩面师傅', '美甲服务员', '店长', '配菜厨师', '等位食客', '调料台补货员'] },
  { id: 'office', name: '互联网大厂', icon: '💻', roles: ['程序员', '产品经理', '设计师', 'HR', '保洁阿姨', '实习生'] },
  { id: 'camping', name: '露营基地', icon: '⛺', roles: ['营地主理人', '烧烤大厨', '吉他弹唱手', '搭帐篷新手', '摄影博主', '巡逻保安'] },
  { id: 'submarine', name: '深海潜艇', icon: '🌊', roles: ['艇长', '声呐兵', '轮机长', '随艇厨师', '导航员', '军医'] },
  { id: 'ski', name: '滑雪场', icon: '⛷️', roles: ['滑雪教练', '缆车操作员', '雪场救援队', '装备租赁员', '单板大神', '摔跤新手'] },
  { id: 'salon', name: '理发店', icon: '💇', roles: ['Tony 总监', '洗头小哥', '推销办卡经理', '烫发顾客', '收银前台', '学徒'] },
  { id: 'nightmarket', name: '网红夜市', icon: '🏮', roles: ['烧烤摊主', '套圈老板', '探店博主', '城管队员', '奶茶摊主', '逛吃游客'] },
  { id: 'circus', name: '马戏团', icon: '🎪', roles: ['魔术师', '小丑', '驯兽师', '杂技演员', '售票员', '报幕员'] },
];

// 阿瓦隆角色与 5-10 人标准配置
const AVALON_ROLES = {
  merlin: { id: 'merlin', name: '梅林', icon: '🧙', camp: 'good' },
  percival: { id: 'percival', name: '派西维尔', icon: '🛡️', camp: 'good' },
  servant: { id: 'servant', name: '亚瑟忠臣', icon: '⚔️', camp: 'good' },
  morgana: { id: 'morgana', name: '莫甘娜', icon: '🔮', camp: 'evil' },
  assassin: { id: 'assassin', name: '刺客', icon: '🗡️', camp: 'evil' },
  mordred: { id: 'mordred', name: '莫德雷德', icon: '👑', camp: 'evil' },
  oberon: { id: 'oberon', name: '奥伯伦', icon: '👻', camp: 'evil' },
  minion: { id: 'minion', name: '莫德雷德爪牙', icon: '🦇', camp: 'evil' },
};

const AVALON_PRESETS = {
  5: { roles: ['merlin', 'percival', 'servant', 'morgana', 'assassin'], quests: [2, 3, 2, 3, 3] },
  6: { roles: ['merlin', 'percival', 'servant', 'servant', 'morgana', 'assassin'], quests: [2, 3, 4, 3, 4] },
  7: { roles: ['merlin', 'percival', 'servant', 'servant', 'morgana', 'assassin', 'oberon'], quests: [2, 3, 3, 4, 4] },
  8: { roles: ['merlin', 'percival', 'servant', 'servant', 'servant', 'morgana', 'assassin', 'minion'], quests: [3, 4, 4, 5, 5] },
  9: { roles: ['merlin', 'percival', 'servant', 'servant', 'servant', 'servant', 'morgana', 'assassin', 'mordred'], quests: [3, 4, 4, 5, 5] },
  10: { roles: ['merlin', 'percival', 'servant', 'servant', 'servant', 'servant', 'morgana', 'assassin', 'mordred', 'oberon'], quests: [3, 4, 4, 5, 5] },
};

function computeAvalonVision(player, allPlayers) {
  const fmt = (list) => list.map((p) => `${p.seat}号 ${p.name}`).join('、') || '无';
  if (player.roleId === 'merlin') {
    const evils = allPlayers.filter((p) => p.camp === 'evil' && p.roleId !== 'mordred');
    return `你看到的红方坏人有：${fmt(evils)}（注意隐藏梅林身份，小心刺客！）`;
  }
  if (player.roleId === 'percival') {
    const pair = allPlayers.filter((p) => p.roleId === 'merlin' || p.roleId === 'morgana');
    return `以下两人中有一位是真梅林、一位是假梅林莫甘娜：${fmt(pair)}，请保护真梅林！`;
  }
  if (player.roleId === 'servant') {
    return '你是亚瑟忠臣，没有特殊夜晚视野。请通过逻辑推理与投票完成 3 轮任务！';
  }
  if (player.roleId === 'oberon') {
    return '你是孤狼坏人奥伯伦：你不知道红方队友是谁，队友也不知道你。伺机破坏任务吧！';
  }
  const mates = allPlayers.filter(
    (p) => p.camp === 'evil' && p.roleId !== 'oberon' && p.openId !== player.openId,
  );
  return `你的红方队友是：${fmt(mates)}。携手破坏 3 轮任务或终局刺杀梅林！`;
}

async function allocateUniqueRoomCode(db, ROOMS_COL, generateRoomCode) {
  let roomCode = generateRoomCode();
  for (let i = 0; i < 6; i += 1) {
    const exists = await db
      .collection(ROOMS_COL)
      .where({ roomCode, status: db.command.neq('closed') })
      .limit(1)
      .get();
    if (!exists.data || exists.data.length === 0) break;
    roomCode = generateRoomCode();
  }
  return roomCode;
}

const GAME_LABELS = {
  undercover: '谁是卧底',
  werewolf: '狼人杀',
  spyfall: '间谍危机',
  avalon: '阿瓦隆',
};

// ==================== 间谍危机（Spyfall） ====================

async function handleSpyfallAction({ action, event, OPENID, db, ROOMS_COL, SECRETS_COL, resolveCreateRoomCode, getRoomAndSecret }) {
  if (action === 'sfCreateRoom') {
    const name = String(event.name || '').trim() || '房主';
    const avatar = event.avatar || PLAYER_AVATARS[0];
    const codeCheck = await resolveCreateRoomCode(db, event.roomCode, 'spyfall');
    if (!codeCheck.ok) return codeCheck;
    const roomCode = codeCheck.roomCode;
    const now = Date.now();
    const docData = {
      gameType: 'spyfall',
      roomCode,
      hostOpenId: OPENID,
      status: 'lobby',
      phase: 'lobby',
      config: { spyCount: 1, minutes: 8 },
      players: [{ openId: OPENID, seat: 1, name, avatar, hasViewed: false }],
      firstQuestioner: '',
      startedAt: 0,
      revealedResult: null,
      createdAt: now,
      updatedAt: now,
    };
    const addRes = await db.collection(ROOMS_COL).add({ data: docData });
    return { ok: true, roomId: addRes._id, roomCode, openId: OPENID, room: { _id: addRes._id, ...docData } };
  }

  if (action === 'sfJoinRoom') {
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
    if (!room || room.status === 'closed') return { ok: false, error: '未找到该房间，请核对 4 位房间号' };
    if (room.gameType !== 'spyfall') {
      const lbl = GAME_LABELS[room.gameType || 'undercover'] || '其他游戏';
      return { ok: false, error: `该房间号是「${lbl}」房间，请前往对应游戏联机入口加入` };
    }
    const existingIdx = room.players.findIndex((p) => p.openId === OPENID);
    if (existingIdx !== -1) {
      const nextPlayers = [...room.players];
      nextPlayers[existingIdx] = { ...nextPlayers[existingIdx], name, avatar };
      const now = Date.now();
      await db.collection(ROOMS_COL).doc(room._id).update({ data: { players: nextPlayers, updatedAt: now } });
      return { ok: true, roomId: room._id, roomCode: room.roomCode, openId: OPENID, rejoined: true, room: { ...room, players: nextPlayers, updatedAt: now } };
    }
    if (room.status !== 'lobby') return { ok: false, error: '该间谍危机房间已开局，请等本局结束返回大厅后再加入' };
    if (room.players.length >= 12) return { ok: false, error: '间谍危机最多支持 12 人' };

    const nextPlayers = [...room.players, { openId: OPENID, seat: room.players.length + 1, name, avatar, hasViewed: false }];
    const now = Date.now();
    await db.collection(ROOMS_COL).doc(room._id).update({ data: { players: nextPlayers, updatedAt: now } });
    return { ok: true, roomId: room._id, roomCode: room.roomCode, openId: OPENID, room: { ...room, players: nextPlayers, updatedAt: now } };
  }

  const roomId = event.roomId;
  if (!roomId) return { ok: false, error: '缺少 roomId 参数' };
  const { room, secret } = await getRoomAndSecret(db, roomId);
  if (room.gameType !== 'spyfall') return { ok: false, error: '该房间不是间谍危机房间' };

  if (action === 'sfUpdateProfile') {
    const name = String(event.name || '').trim();
    if (!name) return { ok: false, error: '玩家名称不能为空' };
    const idx = room.players.findIndex((p) => p.openId === OPENID);
    if (idx === -1) return { ok: false, error: '你不在房间中' };
    const nextPlayers = [...room.players];
    nextPlayers[idx] = { ...nextPlayers[idx], name: name.slice(0, 12), avatar: event.avatar || nextPlayers[idx].avatar };
    await db.collection(ROOMS_COL).doc(roomId).update({ data: { players: nextPlayers, updatedAt: Date.now() } });
    return { ok: true };
  }

  if (action === 'sfLeaveRoom') {
    if (room.status !== 'lobby') return { ok: true, left: true };
    const remaining = room.players.filter((p) => p.openId !== OPENID).map((p, i) => ({ ...p, seat: i + 1 }));
    if (remaining.length === 0) {
      await db.collection(ROOMS_COL).doc(roomId).update({ data: { status: 'closed', players: [], updatedAt: Date.now() } });
      return { ok: true, closed: true };
    }
    const nextHost = room.hostOpenId === OPENID ? remaining[0].openId : room.hostOpenId;
    await db.collection(ROOMS_COL).doc(roomId).update({ data: { hostOpenId: nextHost, players: remaining, updatedAt: Date.now() } });
    return { ok: true, left: true };
  }

  if (action === 'sfUpdateConfig') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可修改配置' };
    if (room.status !== 'lobby') return { ok: false, error: '仅大厅阶段可修改配置' };
    const nextConfig = { ...(room.config || {}), ...(event.config || {}) };
    await db.collection(ROOMS_COL).doc(roomId).update({ data: { config: nextConfig, updatedAt: Date.now() } });
    return { ok: true };
  }

  if (action === 'sfStartGame') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可以发牌开局' };
    const n = room.players.length;
    if (n < 3) return { ok: false, error: '间谍危机至少需要 3 名玩家' };
    const maxSpy = n >= 7 ? 2 : 1;
    const spies = Math.max(1, Math.min(maxSpy, Number(room.config && room.config.spyCount) || 1));

    const loc = SPYFALL_LOCATIONS[Math.floor(Math.random() * SPYFALL_LOCATIONS.length)];
    const flags = [];
    for (let i = 0; i < spies; i += 1) flags.push(true);
    for (let i = 0; i < n - spies; i += 1) flags.push(false);
    const shuffledFlags = shuffleArray(flags);
    const shuffledRoles = shuffleArray(loc.roles);

    let roleCursor = 0;
    const hands = {};
    const nextPlayers = room.players.map((p, idx) => {
      const isSpy = shuffledFlags[idx];
      const role = isSpy ? '间谍' : shuffledRoles[roleCursor++ % shuffledRoles.length];
      hands[p.openId] = { isSpy, role };
      return { ...p, seat: idx + 1, hasViewed: false };
    });

    const first = nextPlayers[Math.floor(Math.random() * nextPlayers.length)];
    await db.collection(SECRETS_COL).doc(roomId).set({
      data: { roomId, gameType: 'spyfall', location: { id: loc.id, name: loc.name, icon: loc.icon }, hands, updatedAt: Date.now() },
    });
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: {
        status: 'playing',
        phase: 'playing',
        config: { ...(room.config || {}), spyCount: spies },
        players: nextPlayers,
        firstQuestioner: `${first.seat}号 ${first.name}`,
        startedAt: Date.now(),
        revealedResult: null,
        updatedAt: Date.now(),
      },
    });
    return { ok: true };
  }

  if (action === 'sfGetMyCard') {
    if (!secret || !secret.hands || !secret.hands[OPENID]) return { ok: false, error: '尚未发牌或你不在此局中' };
    const hand = secret.hands[OPENID];
    const nextPlayers = room.players.map((p) => (p.openId === OPENID ? { ...p, hasViewed: true } : p));
    await db.collection(ROOMS_COL).doc(roomId).update({ data: { players: nextPlayers, updatedAt: Date.now() } });
    return {
      ok: true,
      card: hand.isSpy
        ? { isSpy: true, role: '间谍', locationName: '', locationIcon: '' }
        : { isSpy: false, role: hand.role, locationName: secret.location.name, locationIcon: secret.location.icon },
    };
  }

  if (action === 'sfSpyGuess') {
    if (room.status !== 'playing' || !secret) return { ok: false, error: '当前不在对局中' };
    const hand = secret.hands[OPENID];
    if ((!hand || !hand.isSpy) && room.hostOpenId !== OPENID) {
      return { ok: false, error: '仅间谍本人（或房主代操作）可抢猜地点' };
    }
    const locId = event.locationId;
    const guessedLoc = SPYFALL_LOCATIONS.find((l) => l.id === locId);
    if (!guessedLoc) return { ok: false, error: '地点无效' };
    const right = locId === secret.location.id;
    const playersWithRoles = room.players.map((p) => ({
      ...p,
      isSpy: Boolean(secret.hands[p.openId] && secret.hands[p.openId].isSpy),
      role: (secret.hands[p.openId] && secret.hands[p.openId].role) || '平民',
    }));
    const revealedResult = {
      winner: right ? 'spy' : 'civilian',
      winTitle: right ? '间谍猜中地点，翻盘获胜！' : '间谍猜错了，平民阵营获胜！',
      winReason: right
        ? `间谍精准反推出秘密地点就是「${secret.location.name}」！`
        : `间谍误猜了「${guessedLoc.name}」，真正的秘密地点是「${secret.location.name}」。`,
      location: secret.location,
      playersWithRoles,
      finishedAt: Date.now(),
    };
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { status: 'finished', phase: 'finished', revealedResult, updatedAt: Date.now() },
    });
    return { ok: true, right };
  }

  if (action === 'sfAccuse') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '请由房主提交大家商议后的指认结果' };
    if (room.status !== 'playing' || !secret) return { ok: false, error: '当前不在对局中' };
    const targetOpenId = event.targetOpenId;
    const target = room.players.find((p) => p.openId === targetOpenId);
    const targetHand = secret.hands[targetOpenId];
    if (!target || !targetHand) return { ok: false, error: '目标玩家不存在' };
    const caught = Boolean(targetHand.isSpy);
    const playersWithRoles = room.players.map((p) => ({
      ...p,
      isSpy: Boolean(secret.hands[p.openId] && secret.hands[p.openId].isSpy),
      role: (secret.hands[p.openId] && secret.hands[p.openId].role) || '平民',
    }));
    const revealedResult = {
      winner: caught ? 'civilian' : 'spy',
      winTitle: caught ? '成功抓出间谍，平民获胜！' : '指认错误，间谍逃脱获胜！',
      winReason: caught
        ? `大家准确识破了 ${target.seat}号 ${target.name} 的间谍身份！`
        : `${target.seat}号 ${target.name} 其实是无辜的「${targetHand.role}」，真间谍成功逃脱！`,
      location: secret.location,
      playersWithRoles,
      finishedAt: Date.now(),
    };
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { status: 'finished', phase: 'finished', revealedResult, updatedAt: Date.now() },
    });
    return { ok: true, caught };
  }

  if (action === 'sfAbortReveal') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可提前亮牌' };
    if (!secret) return { ok: false, error: '尚未发牌' };
    const playersWithRoles = room.players.map((p) => ({
      ...p,
      isSpy: Boolean(secret.hands[p.openId] && secret.hands[p.openId].isSpy),
      role: (secret.hands[p.openId] && secret.hands[p.openId].role) || '平民',
    }));
    const revealedResult = {
      winner: 'civilian',
      winTitle: '本局已提前亮牌',
      winReason: `秘密地点为「${secret.location.name}」，以下是全员身份与职业复盘。`,
      location: secret.location,
      playersWithRoles,
      finishedAt: Date.now(),
    };
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { status: 'finished', phase: 'finished', revealedResult, updatedAt: Date.now() },
    });
    return { ok: true };
  }

  if (action === 'sfRestartLobby') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可返回大厅' };
    const nextPlayers = room.players.map((p, i) => ({ ...p, seat: i + 1, hasViewed: false }));
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { status: 'lobby', phase: 'lobby', players: nextPlayers, firstQuestioner: '', revealedResult: null, updatedAt: Date.now() },
    });
    return { ok: true };
  }

  return { ok: false, error: `未知间谍危机操作: ${action}` };
}

// ==================== 阿瓦隆（Avalon） ====================

async function handleAvalonAction({ action, event, OPENID, db, ROOMS_COL, SECRETS_COL, resolveCreateRoomCode, getRoomAndSecret }) {
  if (action === 'avCreateRoom') {
    const name = String(event.name || '').trim() || '房主';
    const avatar = event.avatar || PLAYER_AVATARS[0];
    const codeCheck = await resolveCreateRoomCode(db, event.roomCode, 'avalon');
    if (!codeCheck.ok) return codeCheck;
    const roomCode = codeCheck.roomCode;
    const now = Date.now();
    const docData = {
      gameType: 'avalon',
      roomCode,
      hostOpenId: OPENID,
      status: 'lobby',
      phase: 'lobby',
      players: [{ openId: OPENID, seat: 1, name, avatar, hasViewed: false, hasVoted: false }],
      quests: [],
      questIndex: 0,
      goodWins: 0,
      evilWins: 0,
      leaderSeat: 1,
      selectedOpenIds: [],
      lastQuestSummary: null,
      assassinInfo: null,
      revealedResult: null,
      createdAt: now,
      updatedAt: now,
    };
    const addRes = await db.collection(ROOMS_COL).add({ data: docData });
    return { ok: true, roomId: addRes._id, roomCode, openId: OPENID, room: { _id: addRes._id, ...docData } };
  }

  if (action === 'avJoinRoom') {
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
    if (!room || room.status === 'closed') return { ok: false, error: '未找到该房间，请核对 4 位房间号' };
    if (room.gameType !== 'avalon') {
      const lbl = GAME_LABELS[room.gameType || 'undercover'] || '其他游戏';
      return { ok: false, error: `该房间号是「${lbl}」房间，请前往对应游戏联机入口加入` };
    }
    const existingIdx = room.players.findIndex((p) => p.openId === OPENID);
    if (existingIdx !== -1) {
      const nextPlayers = [...room.players];
      nextPlayers[existingIdx] = { ...nextPlayers[existingIdx], name, avatar };
      const now = Date.now();
      await db.collection(ROOMS_COL).doc(room._id).update({ data: { players: nextPlayers, updatedAt: now } });
      return { ok: true, roomId: room._id, roomCode: room.roomCode, openId: OPENID, rejoined: true, room: { ...room, players: nextPlayers, updatedAt: now } };
    }
    if (room.status !== 'lobby') return { ok: false, error: '该阿瓦隆房间已开局，请等本局结束返回大厅后再加入' };
    if (room.players.length >= 10) return { ok: false, error: '阿瓦隆最多支持 10 名玩家' };

    const nextPlayers = [...room.players, { openId: OPENID, seat: room.players.length + 1, name, avatar, hasViewed: false, hasVoted: false }];
    const now = Date.now();
    await db.collection(ROOMS_COL).doc(room._id).update({ data: { players: nextPlayers, updatedAt: now } });
    return { ok: true, roomId: room._id, roomCode: room.roomCode, openId: OPENID, room: { ...room, players: nextPlayers, updatedAt: now } };
  }

  const roomId = event.roomId;
  if (!roomId) return { ok: false, error: '缺少 roomId 参数' };
  const { room, secret } = await getRoomAndSecret(db, roomId);
  if (room.gameType !== 'avalon') return { ok: false, error: '该房间不是阿瓦隆房间' };

  if (action === 'avUpdateProfile') {
    const name = String(event.name || '').trim();
    if (!name) return { ok: false, error: '玩家名称不能为空' };
    const idx = room.players.findIndex((p) => p.openId === OPENID);
    if (idx === -1) return { ok: false, error: '你不在房间中' };
    const nextPlayers = [...room.players];
    nextPlayers[idx] = { ...nextPlayers[idx], name: name.slice(0, 12), avatar: event.avatar || nextPlayers[idx].avatar };
    await db.collection(ROOMS_COL).doc(roomId).update({ data: { players: nextPlayers, updatedAt: Date.now() } });
    return { ok: true };
  }

  if (action === 'avLeaveRoom') {
    if (room.status !== 'lobby') return { ok: true, left: true };
    const remaining = room.players.filter((p) => p.openId !== OPENID).map((p, i) => ({ ...p, seat: i + 1 }));
    if (remaining.length === 0) {
      await db.collection(ROOMS_COL).doc(roomId).update({ data: { status: 'closed', players: [], updatedAt: Date.now() } });
      return { ok: true, closed: true };
    }
    const nextHost = room.hostOpenId === OPENID ? remaining[0].openId : room.hostOpenId;
    await db.collection(ROOMS_COL).doc(roomId).update({ data: { hostOpenId: nextHost, players: remaining, updatedAt: Date.now() } });
    return { ok: true, left: true };
  }

  if (action === 'avStartGame') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可以开始游戏' };
    const n = room.players.length;
    if (n < 5 || n > 10) return { ok: false, error: `阿瓦隆需 5–10 人开局（当前 ${n} 人）` };

    const preset = AVALON_PRESETS[n];
    const shuffled = shuffleArray(preset.roles);
    const enriched = room.players.map((p, idx) => {
      const roleId = shuffled[idx];
      const def = AVALON_ROLES[roleId];
      return {
        openId: p.openId,
        seat: idx + 1,
        name: p.name,
        avatar: p.avatar,
        roleId,
        roleName: def.name,
        icon: def.icon,
        camp: def.camp,
      };
    });

    const hands = {};
    for (const p of enriched) {
      hands[p.openId] = {
        roleId: p.roleId,
        roleName: p.roleName,
        icon: p.icon,
        camp: p.camp,
        visionText: computeAvalonVision(p, enriched),
      };
    }

    const quests = preset.quests.map((size, idx) => ({
      idx,
      size,
      twoFails: n >= 7 && idx === 3,
      status: 'pending',
    }));
    const firstLeader = Math.floor(Math.random() * n) + 1;
    const nextPlayers = room.players.map((p, idx) => ({
      ...p,
      seat: idx + 1,
      hasViewed: false,
      hasVoted: false,
    }));

    await db.collection(SECRETS_COL).doc(roomId).set({
      data: { roomId, gameType: 'avalon', hands, missionVotes: {}, updatedAt: Date.now() },
    });
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: {
        status: 'playing',
        phase: 'team',
        players: nextPlayers,
        quests,
        questIndex: 0,
        goodWins: 0,
        evilWins: 0,
        leaderSeat: firstLeader,
        selectedOpenIds: [],
        lastQuestSummary: null,
        assassinInfo: null,
        revealedResult: null,
        updatedAt: Date.now(),
      },
    });
    return { ok: true };
  }

  if (action === 'avGetMyCard') {
    if (!secret || !secret.hands || !secret.hands[OPENID]) return { ok: false, error: '尚未发牌或你不在此局中' };
    const nextPlayers = room.players.map((p) => (p.openId === OPENID ? { ...p, hasViewed: true } : p));
    await db.collection(ROOMS_COL).doc(roomId).update({ data: { players: nextPlayers, updatedAt: Date.now() } });
    return { ok: true, card: secret.hands[OPENID] };
  }

  if (action === 'avNextLeader') {
    const leader = room.players.find((p) => p.seat === room.leaderSeat);
    if (room.hostOpenId !== OPENID && (!leader || leader.openId !== OPENID)) {
      return { ok: false, error: '仅房主或当前队长可切换队长' };
    }
    const nextLeader = (room.leaderSeat % room.players.length) + 1;
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { leaderSeat: nextLeader, selectedOpenIds: [], updatedAt: Date.now() },
    });
    return { ok: true, leaderSeat: nextLeader };
  }

  if (action === 'avToggleTeamSeat') {
    if (room.phase !== 'team') return { ok: false, error: '当前不在组队阶段' };
    const leader = room.players.find((p) => p.seat === room.leaderSeat);
    if (room.hostOpenId !== OPENID && (!leader || leader.openId !== OPENID)) {
      return { ok: false, error: '仅当前队长或房主可挑选出征队员' };
    }
    const targetOpenId = event.targetOpenId;
    const reqSize = room.quests[room.questIndex].size;
    const set = new Set(room.selectedOpenIds || []);
    if (set.has(targetOpenId)) set.delete(targetOpenId);
    else {
      if (set.size >= reqSize) return { ok: false, error: `本轮最多挑选 ${reqSize} 名队员` };
      set.add(targetOpenId);
    }
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { selectedOpenIds: Array.from(set), updatedAt: Date.now() },
    });
    return { ok: true };
  }

  if (action === 'avLaunchQuest') {
    if (room.phase !== 'team') return { ok: false, error: '当前不在组队阶段' };
    const leader = room.players.find((p) => p.seat === room.leaderSeat);
    if (room.hostOpenId !== OPENID && (!leader || leader.openId !== OPENID)) {
      return { ok: false, error: '仅当前队长或房主可确认发车' };
    }
    const reqSize = room.quests[room.questIndex].size;
    if ((room.selectedOpenIds || []).length !== reqSize) {
      return { ok: false, error: `请选满 ${reqSize} 名出征队员` };
    }
    const nextPlayers = room.players.map((p) => ({ ...p, hasVoted: false }));
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { phase: 'quest_vote', players: nextPlayers, updatedAt: Date.now() },
    });
    return { ok: true };
  }

  if (action === 'avCastMissionVote') {
    if (room.phase !== 'quest_vote' || !secret) return { ok: false, error: '当前不在任务暗投阶段' };
    const selected = room.selectedOpenIds || [];
    if (!selected.includes(OPENID)) return { ok: false, error: '你不是本轮出征队员，无需投票' };
    const hand = secret.hands[OPENID];
    const okVote = Boolean(event.ok);
    if (!okVote && hand && hand.camp === 'good') {
      return { ok: false, error: '蓝方好人只能投「任务成功」' };
    }

    const qKey = `q${room.questIndex}`;
    const missionVotes = { ...(secret.missionVotes || {}) };
    missionVotes[qKey] = { ...(missionVotes[qKey] || {}), [OPENID]: okVote ? 1 : 0 };
    await db.collection(SECRETS_COL).doc(roomId).update({ data: { missionVotes, updatedAt: Date.now() } });

    const nextPlayers = room.players.map((p) => (p.openId === OPENID ? { ...p, hasVoted: true } : p));
    const allVoted = selected.every((oid) => missionVotes[qKey][oid] !== undefined);
    if (!allVoted) {
      await db.collection(ROOMS_COL).doc(roomId).update({ data: { players: nextPlayers, updatedAt: Date.now() } });
      return { ok: true, autoSettled: false };
    }

    // 全部出征队员投票完毕，自动结算本轮任务
    const votesArr = selected.map((oid) => missionVotes[qKey][oid]);
    const failCount = votesArr.filter((v) => v === 0).length;
    const quest = room.quests[room.questIndex];
    const neededFails = quest.twoFails ? 2 : 1;
    const failed = failCount >= neededFails;
    const nextQuests = room.quests.map((q, i) => (i === room.questIndex ? { ...q, status: failed ? 'evil' : 'good' } : q));
    const goodWins = (room.goodWins || 0) + (failed ? 0 : 1);
    const evilWins = (room.evilWins || 0) + (failed ? 1 : 0);
    const lastQuestSummary = {
      round: room.questIndex + 1,
      failed,
      failCount,
      neededFails,
      timestamp: Date.now(),
    };

    const buildAvReveal = (winner, winTitle, winReason) => ({
      winner,
      winTitle,
      winReason,
      playersWithRoles: room.players.map((p) => ({
        ...p,
        ...secret.hands[p.openId],
      })),
      finishedAt: Date.now(),
    });

    if (evilWins >= 3) {
      const revealedResult = buildAvReveal('evil', '红方破坏 3 轮任务，邪恶获胜！', '红方成功干扰了三次关键任务，夺取最终胜利！');
      await db.collection(ROOMS_COL).doc(roomId).update({
        data: { status: 'finished', phase: 'finished', quests: nextQuests, goodWins, evilWins, lastQuestSummary, revealedResult, updatedAt: Date.now() },
      });
      return { ok: true, autoSettled: true, finished: true, winner: 'evil' };
    }

    if (goodWins >= 3) {
      const assassinPlayer = room.players.find((p) => secret.hands[p.openId] && secret.hands[p.openId].roleId === 'assassin');
      const assassinInfo = assassinPlayer
        ? { openId: assassinPlayer.openId, seat: assassinPlayer.seat, name: assassinPlayer.name }
        : { openId: room.hostOpenId, seat: 1, name: '红方刺客' };
      await db.collection(ROOMS_COL).doc(roomId).update({
        data: { phase: 'assassinate', quests: nextQuests, goodWins, evilWins, lastQuestSummary, assassinInfo, updatedAt: Date.now() },
      });
      return { ok: true, autoSettled: true, phase: 'assassinate' };
    }

    const nextLeader = (room.leaderSeat % room.players.length) + 1;
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: {
        phase: 'team',
        quests: nextQuests,
        questIndex: room.questIndex + 1,
        goodWins,
        evilWins,
        leaderSeat: nextLeader,
        selectedOpenIds: [],
        players: nextPlayers.map((p) => ({ ...p, hasVoted: false })),
        lastQuestSummary,
        updatedAt: Date.now(),
      },
    });
    return { ok: true, autoSettled: true, nextQuest: room.questIndex + 2 };
  }

  if (action === 'avAssassinate') {
    if (room.phase !== 'assassinate' || !secret) return { ok: false, error: '当前不在刺杀阶段' };
    const isAssassin = room.assassinInfo && room.assassinInfo.openId === OPENID;
    if (!isAssassin && room.hostOpenId !== OPENID) {
      return { ok: false, error: '仅刺客本人（或房主代操作）可选择刺杀目标' };
    }
    const targetOpenId = event.targetOpenId;
    const target = room.players.find((p) => p.openId === targetOpenId);
    const targetHand = secret.hands[targetOpenId];
    if (!target || !targetHand) return { ok: false, error: '目标不存在' };
    const hitMerlin = targetHand.roleId === 'merlin';
    const revealedResult = {
      winner: hitMerlin ? 'evil' : 'good',
      winTitle: hitMerlin ? '🗡️ 刺客精准刺杀梅林，红方翻盘获胜！' : '🏆 刺杀落空，蓝方正义获胜！',
      winReason: hitMerlin
        ? `刺客准确锁定了 ${target.seat}号 ${target.name} 就是真梅林，红方逆转夺冠！`
        : `${target.seat}号 ${target.name} 其实是「${targetHand.roleName}」，梅林安全隐身，蓝方获胜！`,
      playersWithRoles: room.players.map((p) => ({ ...p, ...secret.hands[p.openId] })),
      finishedAt: Date.now(),
    };
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { status: 'finished', phase: 'finished', revealedResult, updatedAt: Date.now() },
    });
    return { ok: true, hitMerlin };
  }

  if (action === 'avAbortReveal') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可提前亮牌' };
    if (!secret) return { ok: false, error: '尚未发牌' };
    const revealedResult = {
      winner: 'good',
      winTitle: '本局已提前亮牌',
      winReason: '房主提前结束了本局阿瓦隆，以下是全员身份复盘。',
      playersWithRoles: room.players.map((p) => ({ ...p, ...secret.hands[p.openId] })),
      finishedAt: Date.now(),
    };
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: { status: 'finished', phase: 'finished', revealedResult, updatedAt: Date.now() },
    });
    return { ok: true };
  }

  if (action === 'avRestartLobby') {
    if (room.hostOpenId !== OPENID) return { ok: false, error: '仅房主可返回大厅' };
    const nextPlayers = room.players.map((p, i) => ({ ...p, seat: i + 1, hasViewed: false, hasVoted: false }));
    await db.collection(ROOMS_COL).doc(roomId).update({
      data: {
        status: 'lobby',
        phase: 'lobby',
        players: nextPlayers,
        quests: [],
        questIndex: 0,
        goodWins: 0,
        evilWins: 0,
        selectedOpenIds: [],
        lastQuestSummary: null,
        assassinInfo: null,
        revealedResult: null,
        updatedAt: Date.now(),
      },
    });
    return { ok: true };
  }

  return { ok: false, error: `未知阿瓦隆操作: ${action}` };
}

module.exports = {
  handleSpyfallAction,
  handleAvalonAction,
};
