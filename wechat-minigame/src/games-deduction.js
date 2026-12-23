/**
 * 推理与阵营专区（4 款游戏）
 * 1. 谁是卧底（同屏传玩 + 微信云开发真实多人联机 + 18 分类 450 词内部词库）
 * 2. 间谍危机（同屏传玩 + 微信云开发真实多人联机 + 30 地点排查 + 8 分钟计时）
 * 3. 狼人杀法官助手（同屏传玩 + 微信云开发真实多人联机 + 夜间角色分步引导）
 * 4. 阿瓦隆（同屏传玩 + 微信云开发真实多人联机 + 自动视野 + 5 轮任务投票 + 刺杀梅林）
 *
 * 严格遵循联机防作弊与交互规范：
 * - 所有含联机入口的页面，「🔢 创建房间号」统一位于「🚀 加入房间」正下方，单行不换行；
 * - 无论创建还是加入房间，均先进入实时等待大厅（lobby），不能提前看牌或切换别人座位；
 * - 人齐后由房主点击「🚀 人齐了 · 开始游戏」，服务端按 OPENID 严格隔离手牌，每人只能看到自己的词/身份！
 */

const WW_PRESETS = [
  { id: '6p', name: '6人速战局', desc: '2狼 · 1预 · 1女 · 2民', roles: ['wolf', 'wolf', 'seer', 'witch', 'villager', 'villager'] },
  { id: '9p', name: '9人经典局', desc: '3狼 · 1预 · 1女 · 1猎 · 3民', roles: ['wolf', 'wolf', 'wolf', 'seer', 'witch', 'hunter', 'villager', 'villager', 'villager'] },
  { id: '12p', name: '12人标准局', desc: '4狼 · 1预 · 1女 · 1猎 · 1白 · 4民', roles: ['wolf', 'wolf', 'wolf', 'wolf', 'seer', 'witch', 'hunter', 'idiot', 'villager', 'villager', 'villager', 'villager'] },
];

const WW_META = {
  wolf: { name: '狼人', icon: '🐺', camp: 'evil', desc: '每晚与队友商议袭击一名玩家，白天伪装好人。' },
  seer: { name: '预言家', icon: '🔮', camp: 'good', desc: '每晚查验一名玩家的阵营（好人 / 狼人）。' },
  witch: { name: '女巫', icon: '🧪', camp: 'good', desc: '拥有一瓶解药与一瓶毒药，全场各限用一次。' },
  hunter: { name: '猎人', icon: '🔫', camp: 'good', desc: '被淘汰时（非毒杀）可开枪带走一名玩家。' },
  idiot: { name: '白痴', icon: '🃏', camp: 'good', desc: '白天被投票放逐时可亮牌免死，失去投票权。' },
  villager: { name: '平民', icon: '🧑', camp: 'good', desc: '没有特殊技能，依靠发言与投票找出狼人。' },
};

const AV_PRESETS = {
  5: { roles: ['merlin', 'percival', 'loyal', 'morgana', 'assassin'], quests: [2, 3, 2, 3, 3], desc: '3蓝(梅林/派西/忠臣) · 2红(莫甘娜/刺客)' },
  6: { roles: ['merlin', 'percival', 'loyal', 'loyal', 'morgana', 'assassin'], quests: [2, 3, 4, 3, 4], desc: '4蓝(梅林/派西/2忠) · 2红(莫甘娜/刺客)' },
  7: { roles: ['merlin', 'percival', 'loyal', 'loyal', 'morgana', 'assassin', 'minion'], quests: [2, 3, 3, 4, 4], desc: '4蓝 · 3红(莫甘娜/刺客/爪牙)' },
  8: { roles: ['merlin', 'percival', 'loyal', 'loyal', 'loyal', 'morgana', 'assassin', 'minion'], quests: [3, 4, 4, 5, 5], desc: '5蓝 · 3红(莫甘娜/刺客/爪牙)' },
};

const AV_ROLES = {
  merlin: ['梅林', '🧙', 'good'],
  percival: ['派西维尔', '🛡️', 'good'],
  loyal: ['亚瑟忠臣', '⚔️', 'good'],
  morgana: ['莫甘娜', '🦹', 'evil'],
  assassin: ['刺客', '🗡️', 'evil'],
  minion: ['红方爪牙', '😈', 'evil'],
};

const WW_NIGHT_LABEL = {
  guard: '🛡️ 守卫',
  wolf: '🐺 狼人',
  witch: '🧪 女巫',
  seer: '🔮 预言家',
};

function fmtSec(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function createDeductionGames(ui, data, codec, cloudRoom, analytics) {
  const P = ui.PALETTE;
  let profile = cloudRoom.getPlayerProfile();

  function editMyNickname(onUpdated) {
    ui.openNativeTextInput('输入你的游戏昵称后点完成', 12, (val) => {
      profile = cloudRoom.savePlayerProfile({ name: val, avatar: profile.avatar });
      ui.toast(`昵称已更新为「${profile.name}」`);
      if (onUpdated) onUpdated(profile);
      ui.state.dirty = true;
    });
  }

  /* 公共：模式切换（单屏传玩 / 线上联机） */
  function drawModeSwitch(y, x, w, mode, onChange) {
    ui.drawBox(x, y, w, 52, { r: 16, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
    ui.drawSeg(x + 8, y + 8, w - 16, 36, [
      { value: 'local', label: '📱 同屏传玩' },
      { value: 'online', label: '🌐 线上联机' },
    ], mode, onChange);
    return y + 64;
  }

  /* 公共：玩家昵称条 + 加入房间 + 创建房间号（严格遵守「创建房间号在加入房间正下方」） */
  function drawOnlineEntryCard(y, x, w, opts) {
    // 玩家昵称卡
    ui.drawBox(x, y, w, 54, { r: 16, fill: P.softYellow, strokeWidth: 2.2, shadowX: 2, shadowY: 3 });
    ui.drawText(`${profile.avatar} 我的昵称：${profile.name}`, x + 14, y + 27, { size: 14, weight: 900, baseline: 'middle', maxW: w - 108 });
    ui.drawBtn(x + w - 86, y + 11, 74, 32, '✏️ 改名', 'sec', () => {
      ui.vib('light');
      editMyNickname();
    }, { size: 12, r: 10, shadowX: 1, shadowY: 2 });
    y += 66;

    // 4 位房间号加入 + 创建卡片
    const h = 236;
    ui.drawBox(x, y, w, h, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
    ui.drawText('🌐 线上联机房间（每人只看自己底牌）', x + 14, y + 14, { size: 15, weight: 900 });
    ui.drawText('输入 4 位房间号加入好友；创建房间留空将自动分配号码', x + 14, y + 36, { size: 11.5, weight: 700, color: P.muted, maxW: w - 28 });

    const boxY = y + 60;
    const raw = opts.codeVal || '';
    const disp = raw || '点击输入 4 位数字房间号';
    ui.drawBox(x + 14, boxY, w - 28, 46, { r: 13, fill: P.cream, strokeWidth: 2, shadowX: 0, shadowY: 0 });
    ui.drawText(disp, x + w / 2, boxY + 23, {
      size: raw ? 22 : 14,
      weight: 900,
      color: raw ? P.ink : P.muted,
      align: 'center',
      baseline: 'middle',
    });
    ui.regHit({ x: x + 14, y: boxY, w: w - 28, h: 46 }, () => {
      ui.vib('light');
      ui.openNumpad('输入 4 位房间号', 4, raw, (val) => {
        opts.onCodeChange(val);
        if (val.length === 4) opts.onJoin(val);
      });
    });

    // 1) 加入房间按钮
    ui.drawBtn(x + 14, boxY + 56, w - 28, 46, opts.busy ? '⏳ 连接房间中…' : '🚀 加入房间', 'ok', () => {
      if (opts.busy) return;
      ui.vib('medium');
      if (!opts.codeVal || opts.codeVal.length !== 4) {
        ui.openNumpad('输入 4 位房间号', 4, opts.codeVal || '', (val) => {
          opts.onCodeChange(val);
          if (val.length === 4) opts.onJoin(val);
          else ui.toast('请输入完整的 4 位数字房间号');
        });
      } else {
        opts.onJoin(opts.codeVal);
      }
    }, { size: 15, disabled: opts.busy });

    // 2) 创建房间号按钮（紧贴加入房间正下方，单行不换行）
    ui.drawBtn(x + 14, boxY + 112, w - 28, 46, opts.busy ? '⏳ 创建中…' : '🔢 创建房间号', 'main', () => {
      if (opts.busy) return;
      ui.vib('medium');
      opts.onCreate(opts.codeVal || '');
    }, { size: 15, disabled: opts.busy });

    return y + h + 14;
  }

  /* 公共：真实联机等待大厅（严格等人齐，不允许看牌或切换座位） */
  function drawOnlineLobby(y, x, w, ctxObj, opts) {
    const room = ctxObj.room;
    const myOpenId = ctxObj.myOpenId;
    const isHost = room.hostOpenId === myOpenId;
    const players = room.players || [];
    const minP = opts.minPlayers || 3;
    const maxP = opts.maxPlayers || 16;
    const enough = players.length >= minP;

    // 房间号顶部横幅
    ui.drawBox(x, y, w, 126, { r: 20, fill: P.yellow, strokeWidth: 2.8, shadowX: 3.5, shadowY: 4.5 });
    ui.drawPill(x + 14, y + 12, '⏳ 等待好友加入中', { fill: P.ink, color: P.yellow });
    ui.drawText(`${players.length} / ${maxP} 人`, x + w - 14, y + 16, { size: 13, weight: 900, align: 'right' });
    ui.drawText(String(room.roomCode || '----'), x + w / 2, y + 68, { size: 38, weight: 900, align: 'center', baseline: 'middle' });
    ui.drawText(
      isHost ? '把房间号发给好友，人齐后点击下方「开始游戏」发牌' : '已进入等待大厅，等待房主点击「开始游戏」后自动发牌',
      x + w / 2,
      y + 106,
      { size: 11.5, weight: 800, color: P.muted, align: 'center', baseline: 'middle', maxW: w - 24 }
    );
    y += 138;

    // 已入房玩家列表
    const rowH = 44;
    const listH = 48 + Math.max(1, players.length) * rowH + 10;
    ui.drawBox(x, y, w, listH, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
    ui.drawText(`👥 房间成员（至少 ${minP} 人开局）`, x + 14, y + 14, { size: 14.5, weight: 900 });
    ui.drawBtn(x + w - 76, y + 9, 64, 28, '🔄 刷新', 'sec', () => {
      ui.vib('light');
      if (ctxObj.sync) ctxObj.sync.refreshNow();
    }, { size: 11.5, r: 9, shadowX: 1, shadowY: 2 });

    let py = y + 46;
    players.forEach((p) => {
      const isMe = p.openId === myOpenId;
      const isRoomHost = p.openId === room.hostOpenId;
      ui.drawBox(x + 12, py, w - 24, 36, {
        r: 11,
        fill: isMe ? P.softYellow : P.cream,
        stroke: isMe ? P.orange : P.ink,
        strokeWidth: isMe ? 2 : 1.5,
        shadowX: 0,
        shadowY: 0,
      });
      ui.drawText(`${p.seat}号  ${p.avatar || '🦊'} ${p.name}${isMe ? '（我）' : ''}`, x + 22, py + 18, { size: 13.5, weight: 900, baseline: 'middle', maxW: w - 120 });
      if (isRoomHost) {
        ui.drawPill(x + w - 78, py + 7, '👑 房主', { fill: P.ink, color: P.yellow, h: 22, size: 10.5 });
      } else {
        ui.drawText('已准备', x + w - 24, py + 18, { size: 11.5, weight: 800, color: P.green, align: 'right', baseline: 'middle' });
      }
      py += rowH;
    });
    y += listH + 12;

    // 可选：房主在等待大厅微调房间规则
    if (isHost && opts.renderHostConfig) {
      y = opts.renderHostConfig(y, x, w, room);
    }

    // 主按钮：仅房主在人齐后可开局，普通玩家只能等待
    if (isHost) {
      const startLabel = ctxObj.busy
        ? '⏳ 正在发牌…'
        : enough
          ? `🚀 人齐了（${players.length}人）· 开始游戏`
          : `⏳ 等待好友加入（还差 ${minP - players.length} 人）`;
      y = ui.drawBtn(x, y, w, 52, startLabel, enough ? 'main' : 'sec', () => {
        if (!enough || ctxObj.busy) return;
        ui.vib('heavy');
        opts.onStart();
      }, { size: 16, disabled: !enough || ctxObj.busy }) + 12;
    } else {
      ui.drawBox(x, y, w, 50, { r: 15, fill: P.ink, strokeWidth: 2.5, shadowX: 2, shadowY: 3 });
      ui.drawText('⏳ 等待房主点击「开始游戏」…', x + w / 2, y + 25, { size: 15, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
      y += 62;
    }

    // 底部次操作：修改昵称 / 退出房间
    const halfW = (w - 10) / 2;
    ui.drawBtn(x, y, halfW, 44, '✏️ 修改我的昵称', 'sec', () => {
      ui.vib('light');
      editMyNickname((prof) => {
        if (opts.onUpdateProfile) opts.onUpdateProfile(prof);
      });
    }, { size: 13.5 });
    ui.drawBtn(x + halfW + 10, y, halfW, 44, '🚪 退出房间', 'danger', () => {
      ui.vib('medium');
      opts.onLeave();
    }, { size: 13.5 });
    return y + 58;
  }

  /* 公共：开局后的本人私密底牌卡片（服务端 OPENID 严格隔离，绝不可看别人！） */
  function drawMySecretCard(y, x, w, revealed, onToggle, renderContent) {
    const h = 192;
    ui.drawBox(x, y, w, h, { r: 20, fill: revealed ? P.softYellow : P.ink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
    if (!revealed) {
      ui.drawPill(x + 14, y + 14, '🔒 仅本人可见', { fill: P.orange, color: P.white, h: 22, size: 11 });
      ui.drawText('你的本局秘密底牌已送达', x + w / 2, y + 72, { size: 18, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
      ui.drawText('确认周围无人偷看后，点击卡片翻开', x + w / 2, y + 106, { size: 12.5, weight: 700, color: P.white, align: 'center', baseline: 'middle' });
      ui.drawPill(x + w / 2 - 64, y + 138, '👀 点击查看我的底牌', { fill: P.green, color: P.ink, h: 32, size: 13, px: 16 });
    } else {
      renderContent(x + 16, y + 14, w - 32, h - 28);
    }
    ui.regHit({ x, y, w, h }, () => {
      ui.vib('medium');
      onToggle();
    });
    return y + h + 14;
  }

  /* 公共：步进器卡片行 */
  function drawStepperRow(x, y, w, label, sub, val, min, max, onChange) {
    ui.drawText(label, x, y + 2, { size: 14, weight: 900 });
    if (sub) ui.drawText(sub, x, y + 22, { size: 11.5, weight: 700, color: P.muted });
    const bx = x + w - 118;
    ui.drawBtn(bx, y + 2, 34, 34, '−', 'warn', () => {
      if (val > min) { ui.vib('light'); onChange(val - 1); }
    }, { size: 18, r: 10, shadowX: 1, shadowY: 2, disabled: val <= min });
    ui.drawText(String(val), bx + 59, y + 19, { size: 18, weight: 900, align: 'center', baseline: 'middle' });
    ui.drawBtn(bx + 84, y + 2, 34, 34, '+', 'warn', () => {
      if (val < max) { ui.vib('light'); onChange(val + 1); }
    }, { size: 18, r: 10, shadowX: 1, shadowY: 2, disabled: val >= max });
    return y + 48;
  }

  /* =========================================================
   * 1. 谁是卧底
   * ========================================================= */
  const uc = {
    mode: 'local', // local | online
    phase: 'setup', // setup | wordbank | online_room | reveal | play | white_guess | result
    playerCount: 6,
    ucCount: 1,
    blCount: 1,
    catId: '',
    showRole: false,
    joinCode: '',
    // 线上联机态
    online: { room: null, myOpenId: '', myCard: null, cardRevealed: false, sync: null, busy: false, loadingCard: false },
    // 单屏对局态
    players: [],
    wordInfo: null,
    revealIdx: 0,
    revealed: false,
    round: 1,
    winner: '',
    winDesc: '',
    peekWord: false,
    wbCatIdx: 0,
  };

  function ucStopSync() {
    if (uc.online.sync) {
      uc.online.sync.stop();
      uc.online.sync = null;
    }
  }

  function ucClampCounts() {
    const maxSpecial = Math.max(1, Math.floor((uc.playerCount - 1) / 2));
    if (uc.ucCount + uc.blCount > maxSpecial) {
      uc.blCount = Math.max(0, maxSpecial - uc.ucCount);
      if (uc.ucCount + uc.blCount > maxSpecial) uc.ucCount = Math.max(1, maxSpecial);
    }
    if (uc.ucCount + uc.blCount < 1) uc.ucCount = 1;
  }

  function ucFetchMyCard(roomId) {
    if (uc.online.loadingCard) return;
    uc.online.loadingCard = true;
    cloudRoom.callRoomAction('getMyCard', { roomId }).then((res) => {
      uc.online.myCard = res.card;
      uc.online.loadingCard = false;
      ui.state.dirty = true;
    }).catch((err) => {
      uc.online.loadingCard = false;
      ui.toast(err.message);
    });
  }

  function ucBindOnlineRoom(room, openId) {
    ucStopSync();
    uc.online.room = room;
    uc.online.myOpenId = openId;
    uc.online.myCard = null;
    uc.online.cardRevealed = false;
    uc.phase = 'online_room';
    ui.state.scrollY = 0;
    ui.state.dirty = true;

    if (room.status !== 'lobby') ucFetchMyCard(room._id);

    uc.online.sync = cloudRoom.createRoomSync(room._id, {
      onChange(doc) {
        const prevStatus = uc.online.room && uc.online.room.status;
        uc.online.room = doc;
        if (doc.status === 'lobby') {
          uc.online.myCard = null;
          uc.online.cardRevealed = false;
        } else if (prevStatus === 'lobby' || !uc.online.myCard) {
          ucFetchMyCard(doc._id);
        }
        ui.state.dirty = true;
      },
    });
  }

  function ucOnlineCreate(desiredCode) {
    uc.online.busy = true;
    ui.state.dirty = true;
    cloudRoom.callRoomAction('createRoom', {
      roomCode: desiredCode || '',
      name: profile.name,
      avatar: profile.avatar,
    }).then((res) => {
      uc.online.busy = false;
      analytics.trackRoom('undercover', 'create');
      ucBindOnlineRoom(res.room, res.openId);
      ui.toast(`已创建房间 ${res.roomCode}，等待好友加入`);
    }).catch((err) => {
      uc.online.busy = false;
      if (err && err.code === 'ROOM_EXISTS_LOBBY' && err.roomCode) {
        ui.toast(`房间 ${err.roomCode} 正在等好友，已为你直接加入！`);
        ucOnlineJoin(err.roomCode);
      } else {
        ui.toast(err.message);
      }
      ui.state.dirty = true;
    });
  }

  function ucOnlineJoin(code) {
    uc.online.busy = true;
    ui.state.dirty = true;
    cloudRoom.callRoomAction('joinRoom', {
      roomCode: code,
      name: profile.name,
      avatar: profile.avatar,
    }).then((res) => {
      uc.online.busy = false;
      analytics.trackRoom('undercover', 'join');
      ucBindOnlineRoom(res.room, res.openId);
      ui.toast(`已加入房间 ${res.roomCode}`);
    }).catch((err) => {
      uc.online.busy = false;
      ui.toast(err.message);
      ui.state.dirty = true;
    });
  }

  function ucStartLocal() {
    ucClampCounts();
    const res = codec.encodeUndercover({
      playerCount: uc.playerCount,
      ucCount: uc.ucCount,
      blCount: uc.blCount,
      catId: uc.catId,
      showRole: uc.showRole,
    }, data.WORD_CATEGORIES);
    uc.players = res.players;
    uc.wordInfo = res.wordInfo;
    uc.revealIdx = 0;
    uc.revealed = false;
    uc.round = 1;
    uc.winner = '';
    uc.phase = 'reveal';
    ui.state.scrollY = 0;
    analytics.trackStart('undercover', 'local', uc.playerCount);
  }

  function ucCheckWinner() {
    const alive = uc.players.filter((p) => p.alive);
    const civ = alive.filter((p) => p.role === 'civilian').length;
    const bad = alive.filter((p) => p.role !== 'civilian').length;
    if (bad === 0) {
      uc.winner = '🎉 平民阵营胜利！';
      uc.winDesc = '所有卧底与白板已被成功投出。';
      uc.phase = 'result';
      analytics.trackFinish('undercover', 'local');
      return true;
    }
    if (bad >= civ) {
      uc.winner = '🕵️ 卧底 / 白板阵营胜利！';
      uc.winDesc = '卧底人数已不少于平民，卧底成功潜伏到底！';
      uc.phase = 'result';
      analytics.trackFinish('undercover', 'local');
      return true;
    }
    return false;
  }

  function renderUcOnlineRoom(y, x, w) {
    const o = uc.online;
    const room = o.room;
    if (!room) return y;
    const isHost = room.hostOpenId === o.myOpenId;

    if (room.status === 'lobby') {
      return drawOnlineLobby(y, x, w, o, {
        minPlayers: 3,
        maxPlayers: 16,
        renderHostConfig(cy, cx, cw, rm) {
          const cfg = rm.config || { undercoverCount: 1, blankCount: 0, showRoleOnCard: false };
          ui.drawBox(cx, cy, cw, 152, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
          ui.drawText('⚙️ 房主配置（开局前可调）', cx + 14, cy + 12, { size: 14, weight: 900 });
          let sy = cy + 42;
          sy = drawStepperRow(cx + 14, sy, cw - 28, '🕵️ 卧底人数', '开局前自动校验合法人数', cfg.undercoverCount || 1, 0, 5, (v) => {
            cloudRoom.callRoomAction('updateConfig', { roomId: rm._id, config: { undercoverCount: v, manualRoles: true } })
              .then(() => o.sync && o.sync.refreshNow())
              .catch((e) => ui.toast(e.message));
          });
          drawStepperRow(cx + 14, sy, cw - 28, '👻 白板人数', '无词语，被投出可猜平民词', cfg.blankCount || 0, 0, 3, (v) => {
            cloudRoom.callRoomAction('updateConfig', { roomId: rm._id, config: { blankCount: v, manualRoles: true } })
              .then(() => o.sync && o.sync.refreshNow())
              .catch((e) => ui.toast(e.message));
          });
          return cy + 164;
        },
        onStart() {
          o.busy = true;
          ui.state.dirty = true;
          cloudRoom.callRoomAction('startGame', { roomId: room._id }).then(() => {
            o.busy = false;
            analytics.trackStart('undercover', 'online', room.players.length);
            if (o.sync) o.sync.refreshNow();
          }).catch((e) => {
            o.busy = false;
            ui.toast(e.message);
            ui.state.dirty = true;
          });
        },
        onUpdateProfile(prof) {
          cloudRoom.callRoomAction('updateProfile', { roomId: room._id, name: prof.name, avatar: prof.avatar })
            .then(() => o.sync && o.sync.refreshNow())
            .catch((e) => ui.toast(e.message));
        },
        onLeave() {
          cloudRoom.callRoomAction('leaveRoom', { roomId: room._id }).catch(() => {});
          ucStopSync();
          o.room = null;
          uc.phase = 'setup';
          ui.state.scrollY = 0;
        },
      });
    }

    // 对局结束复盘
    if (room.status === 'finished' && room.revealedResult) {
      const res = room.revealedResult;
      ui.drawBox(x, y, w, 134, { r: 20, fill: P.green, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText(res.winTitle || '本局结束', x + w / 2, y + 32, { size: 20, weight: 900, align: 'center', baseline: 'middle' });
      ui.drawText(res.winReason || '', x + w / 2, y + 64, { size: 12.5, weight: 800, align: 'center', maxW: w - 28 });
      ui.drawText(`平民词：${res.civilianWord}   |   卧底词：${res.undercoverWord}`, x + w / 2, y + 102, { size: 15, weight: 900, color: P.white, align: 'center', baseline: 'middle', maxW: w - 24 });
      y += 148;

      const list = res.playersWithRoles || [];
      const boxH = 44 + list.length * 36 + 10;
      ui.drawBox(x, y, w, boxH, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
      ui.drawText('📋 全体玩家复盘', x + 14, y + 14, { size: 15, weight: 900 });
      list.forEach((p, i) => {
        const ry = y + 44 + i * 36;
        ui.drawText(`${p.seat}号 ${p.avatar || ''} ${p.name} · ${p.roleIcon || ''}${p.roleLabel}`, x + 14, ry + 14, { size: 13, weight: 800, baseline: 'middle', maxW: w - 108 });
        ui.drawText(p.word || '（白板）', x + w - 14, ry + 14, { size: 13, weight: 900, color: P.orange, align: 'right', baseline: 'middle' });
      });
      y += boxH + 14;

      if (isHost) {
        y = ui.drawBtn(x, y, w, 50, '🔄 返回等待大厅再来一局', 'main', () => {
          cloudRoom.callRoomAction('restartLobby', { roomId: room._id })
            .then(() => o.sync && o.sync.refreshNow())
            .catch((e) => ui.toast(e.message));
        }) + 12;
      } else {
        ui.drawBox(x, y, w, 46, { r: 14, fill: P.ink, strokeWidth: 2, shadowX: 2, shadowY: 3 });
        ui.drawText('⏳ 等待房主带大家返回大厅开启下一局…', x + w / 2, y + 23, { size: 13.5, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
        y += 58;
      }
      return y;
    }

    // 进行中：先展示「仅本人可见」的私密底牌（绝无座位切换器！）
    const me = (room.players || []).find((p) => p.openId === o.myOpenId);
    ui.drawBox(x, y, w, 50, { r: 15, fill: P.orange, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
    ui.drawText(`房间 ${room.roomCode} · 第 ${room.round || 1} 轮`, x + 14, y + 25, { size: 14.5, weight: 900, color: P.white, baseline: 'middle' });
    ui.drawText(me ? `${me.seat}号 ${me.name}` : '已入局', x + w - 14, y + 25, { size: 13, weight: 900, color: P.yellow, align: 'right', baseline: 'middle' });
    y += 62;

    y = drawMySecretCard(y, x, w, o.cardRevealed, () => {
      if (!o.myCard) ucFetchMyCard(room._id);
      o.cardRevealed = !o.cardRevealed;
    }, (sx, sy, sw, sh) => {
      const card = o.myCard;
      if (!card) {
        ui.drawText('正在从云端读取你的专属底牌…', sx + sw / 2, sy + sh / 2, { size: 15, weight: 900, align: 'center', baseline: 'middle' });
        return;
      }
      ui.drawText(`${card.roleIcon || '🤫'} ${card.roleLabel || '我的词语'}（仅你本人可见）`, sx + sw / 2, sy + 18, { size: 13.5, weight: 800, color: P.muted, align: 'center' });
      ui.drawText(card.isBlank ? '【你是白板】' : card.word, sx + sw / 2, sy + 72, { size: 34, weight: 900, color: card.isBlank ? P.redText : P.ink, align: 'center', baseline: 'middle', maxW: sw });
      ui.drawText(`分类：${card.categoryIcon || ''} ${card.categoryName || ''}`, sx + sw / 2, sy + 118, { size: 12.5, weight: 800, color: P.muted, align: 'center' });
      ui.drawText('🙈 记好后点击卡片隐藏，防止旁边偷看', sx + sw / 2, sy + sh - 12, { size: 12, weight: 900, color: P.orange, align: 'center', baseline: 'middle' });
    });

    // 白板猜词阶段
    if (room.status === 'white_guess' && room.pendingWhiteGuess) {
      const wg = room.pendingWhiteGuess;
      const isBlankMe = wg.openId === o.myOpenId;
      ui.drawBox(x, y, w, 174, { r: 18, fill: P.yellow, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
      ui.drawText(`👻 白板 ${wg.name} 出局 · 绝地猜词时刻！`, x + w / 2, y + 26, { size: 16, weight: 900, align: 'center' });
      ui.drawText(wg.submitted ? `白板提交了猜测：「${wg.guessedWord}」` : '等待白板输入猜测的平民词…', x + w / 2, y + 66, { size: 14, weight: 900, color: P.redText, align: 'center', maxW: w - 28 });
      if (isBlankMe && !wg.submitted) {
        ui.drawBtn(x + 20, y + 104, w - 40, 48, '✍️ 输入我猜的平民词', 'main', () => {
          ui.openNativeTextInput('输入你猜的平民词后点完成', 16, (word) => {
            cloudRoom.callRoomAction('submitWhiteGuess', { roomId: room._id, guessedWord: word })
              .then(() => o.sync && o.sync.refreshNow())
              .catch((e) => ui.toast(e.message));
          });
        });
      } else if (isHost) {
        const hw = (w - 50) / 2;
        ui.drawBtn(x + 20, y + 104, hw, 48, '✅ 判猜对翻盘', 'ok', () => {
          cloudRoom.callRoomAction('judgeWhiteGuess', { roomId: room._id, isCorrect: true }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }, { size: 14 });
        ui.drawBtn(x + 30 + hw, y + 104, hw, 48, '❌ 判没猜中', 'danger', () => {
          cloudRoom.callRoomAction('judgeWhiteGuess', { roomId: room._id, isCorrect: false }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }, { size: 14 });
      }
      return y + 190;
    }

    // 发言阶段 vs 投票阶段
    const isVoting = room.phase === 'voting';
    const order = room.speakingOrder || [];
    const curSpkId = order[room.currentSpeakerIndex || 0];
    const curSpk = (room.players || []).find((p) => p.openId === curSpkId);

    ui.drawBox(x, y, w, 62, { r: 16, fill: isVoting ? P.pink : P.blue, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
    ui.drawText(
      isVoting ? '🗳️ 全员暗投阶段 · 点击你要投票淘汰的玩家' : `🗣️ 当前发言：${curSpk ? `${curSpk.seat}号 ${curSpk.name}` : '自由发言中'}`,
      x + 14,
      y + 20,
      { size: 14, weight: 900, color: P.white, maxW: w - 28 }
    );
    const viewedCount = (room.players || []).filter((p) => p.hasViewed).length;
    const votedCount = (room.players || []).filter((p) => p.alive && p.hasVoted).length;
    const aliveCount = (room.players || []).filter((p) => p.alive).length;
    ui.drawText(
      isVoting ? `已投票：${votedCount} / ${aliveCount}（全员投完自动结算）` : `已看牌：${viewedCount} / ${(room.players || []).length} 人`,
      x + 14,
      y + 42,
      { size: 12, weight: 800, color: P.yellow }
    );
    y += 74;

    // 玩家状态网格（投票阶段可直接点选他人投票）
    const cols = 3;
    const gap = 8;
    const cw = (w - gap * 2) / 3;
    const ch = 72;
    const canIVote = isVoting && me && me.alive && !me.hasVoted;
    (room.players || []).forEach((p, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const cx = x + col * (cw + gap);
      const cy = y + row * (ch + gap);
      const isMe = p.openId === o.myOpenId;
      const votable = canIVote && p.alive && !isMe;
      ui.drawBox(cx, cy, cw, ch, {
        r: 14,
        fill: !p.alive ? '#E5E7EB' : isMe ? P.softYellow : P.white,
        stroke: votable ? P.pink : P.ink,
        strokeWidth: votable ? 2.5 : 2,
        shadowX: p.alive ? 2 : 0,
        shadowY: p.alive ? 3 : 0,
      });
      ui.drawText(`${p.seat}号 ${p.avatar || ''}`, cx + cw / 2, cy + 20, { size: 13.5, weight: 900, color: p.alive ? P.ink : P.muted, align: 'center', baseline: 'middle' });
      ui.drawText(p.name, cx + cw / 2, cy + 39, { size: 11.5, weight: 800, color: P.muted, align: 'center', baseline: 'middle', maxW: cw - 10 });
      const st = !p.alive
        ? (p.revealedRoleLabel ? `出局·${p.revealedRoleLabel}` : '已出局')
        : isVoting
          ? (p.hasVoted ? '✓ 已投票' : (votable ? '点此投TA' : '等待投票'))
          : (p.hasViewed ? '✓ 已看词' : '未看词');
      ui.drawText(st, cx + cw / 2, cy + 58, { size: 10.5, weight: 900, color: votable ? P.redText : P.green, align: 'center', baseline: 'middle' });

      if (votable) {
        ui.regHit({ x: cx, y: cy, w: cw, h: ch }, () => {
          ui.vib('heavy');
          cloudRoom.callRoomAction('submitVote', { roomId: room._id, targetOpenId: p.openId })
            .then(() => {
              ui.toast(`已匿名投票给 ${p.seat}号 ${p.name}`);
              if (o.sync) o.sync.refreshNow();
            })
            .catch((e) => ui.toast(e.message));
        });
      }
    });
    y += Math.ceil((room.players || []).length / 3) * (ch + gap) + 12;

    // 房主 / 当前发言人控制按钮
    if (!isVoting && (isHost || curSpkId === o.myOpenId)) {
      const halfW = (w - 10) / 2;
      ui.drawBtn(x, y, halfW, 46, '⏭️ 下一位发言', 'sec', () => {
        cloudRoom.callRoomAction('nextSpeaker', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
      }, { size: 13.5 });
      if (isHost) {
        ui.drawBtn(x + halfW + 10, y, halfW, 46, '🗳️ 开启全员投票', 'main', () => {
          cloudRoom.callRoomAction('startVoting', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }, { size: 13.5 });
      }
      y += 56;
    } else if (isVoting && isHost) {
      y = ui.drawBtn(x, y, w, 46, '⚡ 房主提前结算本轮投票', 'warn', () => {
        cloudRoom.callRoomAction('forceSettleVotes', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
      }, { size: 14 }) + 10;
    }

    if (isHost) {
      y = ui.drawBtn(x, y, w, 42, '📢 房主提前亮牌结束本局', 'sec', () => {
        cloudRoom.callRoomAction('abortReveal', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
      }, { size: 13 }) + 16;
    }
    return y;
  }

  const undercover = {
    title: '谁是卧底',
    reset() {
      ucStopSync();
      uc.phase = 'setup';
      uc.online.room = null;
      uc.online.myCard = null;
      uc.peekWord = false;
    },
    rightBtn() {
      if (uc.phase === 'setup') {
        return { label: '📚 词库', fill: P.yellow, onTap: () => { uc.phase = 'wordbank'; ui.state.scrollY = 0; } };
      }
      if (uc.phase === 'wordbank') {
        return { label: '← 返回', fill: P.white, onTap: () => { uc.phase = 'setup'; ui.state.scrollY = 0; } };
      }
      if (uc.phase === 'online_room') {
        return { label: '🔄 同步', fill: P.white, onTap: () => { if (uc.online.sync) uc.online.sync.refreshNow(); } };
      }
      return { label: '重开', fill: P.white, onTap: () => { uc.phase = 'setup'; ui.state.scrollY = 0; } };
    },
    render(y, x, w) {
      if (uc.phase === 'online_room') return renderUcOnlineRoom(y, x, w);

      if (uc.phase === 'wordbank') {
        const cats = data.WORD_CATEGORIES;
        ui.drawBox(x, y, w, 64, { r: 16, fill: P.orange, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText('📚 谁是卧底精选词库', x + 14, y + 12, { size: 16, weight: 900, color: P.white });
        ui.drawText('18 大主题分类 · 共 450 组高质量词对', x + 14, y + 36, { size: 12, weight: 800, color: P.yellow });
        y += 76;

        const chips = cats.map((c, idx) => ({ id: idx, label: `${c.icon} ${c.name}`, active: uc.wbCatIdx === idx }));
        y = ui.drawChipFlow(x, y, w, chips, (it) => { uc.wbCatIdx = it.id; }) + 14;

        const curCat = cats[uc.wbCatIdx] || cats[0];
        const rowH = 38;
        const boxH = 44 + curCat.pairs.length * rowH + 10;
        ui.drawBox(x, y, w, boxH, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`${curCat.icon} ${curCat.name}（${curCat.pairs.length}组）`, x + 14, y + 14, { size: 15, weight: 900 });
        let ry = y + 44;
        curCat.pairs.forEach((pair, idx) => {
          ui.drawBox(x + 12, ry, w - 24, 32, { r: 10, fill: idx % 2 === 0 ? P.cream : P.white, strokeWidth: 1.5, shadowX: 0, shadowY: 0 });
          ui.drawText(`${idx + 1}.  ${pair[0]}   VS   ${pair[1]}`, x + 22, ry + 16, { size: 13, weight: 800, baseline: 'middle', maxW: w - 44 });
          ry += rowH;
        });
        return y + boxH + 20;
      }

      if (uc.phase === 'setup') {
        y = drawModeSwitch(y, x, w, uc.mode, (val) => { uc.mode = val; });
        if (uc.mode === 'online') {
          return drawOnlineEntryCard(y, x, w, {
            codeVal: uc.joinCode,
            busy: uc.online.busy,
            onCodeChange: (v) => { uc.joinCode = v; },
            onJoin: (v) => ucOnlineJoin(v),
            onCreate: (v) => ucOnlineCreate(v),
          });
        }

        // 同屏传玩配置
        const civCount = uc.playerCount - uc.ucCount - uc.blCount;
        ui.drawBox(x, y, w, 198, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText('👥 同屏人数与身份配置', x + 14, y + 14, { size: 15, weight: 900 });
        let sy = y + 46;
        sy = drawStepperRow(x + 14, sy, w - 28, '总人数 (3–16人)', `平民 ${civCount} · 卧底 ${uc.ucCount} · 白板 ${uc.blCount}`, uc.playerCount, 3, 16, (v) => { uc.playerCount = v; ucClampCounts(); });
        sy = drawStepperRow(x + 14, sy, w - 28, '🕵️ 卧底人数', '至少 1 名卧底或白板', uc.ucCount, 0, Math.floor((uc.playerCount - 1) / 2), (v) => { uc.ucCount = v; ucClampCounts(); });
        drawStepperRow(x + 14, sy, w - 28, '👻 白板人数', '无词语，被投出可猜平民词翻盘', uc.blCount, 0, Math.floor((uc.playerCount - 1) / 2), (v) => { uc.blCount = v; ucClampCounts(); });
        y += 210;

        const catItems = [{ id: '', label: '🎲 全部分类随机', active: uc.catId === '' }].concat(
          data.WORD_CATEGORIES.map((c) => ({ id: c.id, label: `${c.icon} ${c.name}`, active: uc.catId === c.id }))
        );
        ui.drawText('📦 词库分类（共 450 组词对）', x + 4, y, { size: 14, weight: 900 });
        y += 26;
        y = ui.drawChipFlow(x, y, w, catItems, (it) => { uc.catId = it.id; }) + 14;

        ui.drawBox(x, y, w, 52, { r: 16, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawSeg(x + 8, y + 8, w - 16, 36, [
          { value: false, label: '经典暗牌（推荐）' },
          { value: true, label: '明身份模式' },
        ], uc.showRole, (v) => { uc.showRole = v; });
        y += 66;

        return ui.drawBtn(x, y, w, 52, '🚀 开始发牌', 'main', () => { ui.vib('medium'); ucStartLocal(); }, { size: 17 }) + 16;
      }

      if (uc.phase === 'reveal') {
        const cur = uc.players[uc.revealIdx];
        ui.drawBox(x, y, w, 54, { r: 16, fill: P.yellow, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`传递看词进度：${uc.revealIdx + 1} / ${uc.players.length}`, x + w / 2, y + 27, { size: 16, weight: 900, align: 'center', baseline: 'middle' });
        y += 68;
        const cardH = 240;
        ui.drawBox(x, y, w, cardH, { r: 22, fill: uc.revealed ? P.white : P.ink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        if (!uc.revealed) {
          ui.drawText(`${cur.avatar} 请交给 ${cur.seat}号玩家`, x + w / 2, y + 72, { size: 22, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
          ui.drawText('其他人请回避屏幕，点击下方按钮看词', x + w / 2, y + 120, { size: 13.5, weight: 700, color: P.white, align: 'center', baseline: 'middle' });
          ui.drawBtn(x + 30, y + 162, w - 60, 50, '👀 查看我的词语', 'main', () => { ui.vib('medium'); uc.revealed = true; });
        } else {
          ui.drawText(`${cur.avatar} ${cur.seat}号玩家的词语`, x + w / 2, y + 32, { size: 14, weight: 800, color: P.muted, align: 'center' });
          ui.drawText(cur.role === 'blank' ? '【你是白板】' : cur.word, x + w / 2, y + 96, { size: 36, weight: 900, color: cur.role === 'blank' ? P.redText : P.ink, align: 'center', baseline: 'middle', maxW: w - 32 });
          const hint = cur.role === 'blank' ? '听发言假装自己有词，别露馅！' : (uc.showRole ? `身份：${cur.role === 'undercover' ? '卧底' : '平民'}` : `分类：${uc.wordInfo.cat}`);
          ui.drawText(hint, x + w / 2, y + 142, { size: 13, weight: 800, color: P.muted, align: 'center' });
          const nextLabel = uc.revealIdx + 1 < uc.players.length ? `✅ 记住了，传给 ${uc.revealIdx + 2}号` : '🎉 全员看完，开始发言！';
          ui.drawBtn(x + 24, y + 172, w - 48, 48, nextLabel, 'ok', () => {
            ui.vib('medium');
            uc.revealed = false;
            if (uc.revealIdx + 1 < uc.players.length) uc.revealIdx += 1;
            else { uc.phase = 'play'; ui.state.scrollY = 0; }
          });
        }
        return y + cardH + 20;
      }

      if (uc.phase === 'play') {
        ui.drawBox(x, y, w, 74, { r: 16, fill: P.orange, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`🗣️ 第 ${uc.round} 轮发言与投票`, x + 14, y + 14, { size: 17, weight: 900, color: P.white });
        ui.drawText('轮流描述词语后，点击得票最高者将其淘汰', x + 14, y + 42, { size: 12.5, weight: 800, color: P.yellow });
        y += 88;
        const gap = 8;
        const cw = (w - gap * 2) / 3;
        const ch = 76;
        uc.players.forEach((p, idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          const cx = x + col * (cw + gap);
          const cy = y + row * (ch + gap);
          ui.drawBox(cx, cy, cw, ch, { r: 14, fill: p.alive ? P.white : '#E5E7EB', strokeWidth: 2.2, shadowX: p.alive ? 2 : 0, shadowY: p.alive ? 3 : 0 });
          ui.drawText(`${p.avatar} ${p.seat}号`, cx + cw / 2, cy + 24, { size: 15, weight: 900, color: p.alive ? P.ink : P.muted, align: 'center', baseline: 'middle' });
          const st = p.alive ? '点击淘汰' : (p.role === 'undercover' ? '已出局·卧底' : p.role === 'blank' ? '已出局·白板' : '已出局·平民');
          ui.drawText(st, cx + cw / 2, cy + 52, { size: 11.5, weight: 800, color: p.alive ? P.orange : P.redText, align: 'center', baseline: 'middle' });
          if (p.alive) {
            ui.regHit({ x: cx, y: cy, w: cw, h: ch }, () => {
              ui.vib('heavy');
              p.alive = false;
              uc.round += 1;
              if (p.role === 'blank') {
                uc.phase = 'white_guess';
                uc.peekWord = false;
                ui.state.scrollY = 0;
              } else {
                ui.toast(`${p.seat}号出局（${p.role === 'undercover' ? '卧底' : '平民'}）`);
                ucCheckWinner();
              }
            });
          }
        });
        y += Math.ceil(uc.players.length / 3) * (ch + gap) + 14;
        const halfW = (w - 10) / 2;
        ui.drawBtn(x, y, halfW, 46, '🏆 提前揭晓答案', 'warn', () => {
          uc.winner = '📢 本局答案揭晓';
          uc.winDesc = '全体身份与词语已公开。';
          uc.phase = 'result';
          analytics.trackFinish('undercover', 'local');
          ui.state.scrollY = 0;
        }, { size: 14 });
        ui.drawBtn(x + halfW + 10, y, halfW, 46, '🔄 再来一局', 'sec', () => { uc.phase = 'setup'; ui.state.scrollY = 0; }, { size: 14 });
        return y + 60;
      }

      if (uc.phase === 'white_guess') {
        ui.drawBox(x, y, w, 240, { r: 20, fill: P.yellow, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        ui.drawText('👻 白板出局 · 绝地猜词时刻！', x + w / 2, y + 34, { size: 18, weight: 900, align: 'center', baseline: 'middle' });
        ui.drawText('如果白板能大声说出「平民词」，白板直接反杀获胜！', x + w / 2, y + 74, { size: 13, weight: 800, color: P.muted, align: 'center', maxW: w - 32, wrap: true });
        ui.drawBtn(x + 24, y + 116, w - 48, 46, uc.peekWord ? `平民词：${uc.wordInfo.civWord}` : '👀 按住偷看平民词（裁判核对）', 'dark', null, {
          size: 14,
          onHoldStart: () => { uc.peekWord = true; },
          onHoldEnd: () => { uc.peekWord = false; },
        });
        const halfW = (w - 56) / 2;
        ui.drawBtn(x + 24, y + 176, halfW, 46, '✅ 猜对了！', 'ok', () => {
          uc.winner = '👻 白板绝地翻盘胜利！';
          uc.winDesc = `白板成功猜出平民词「${uc.wordInfo.civWord}」！`;
          uc.phase = 'result';
          analytics.trackFinish('undercover', 'local');
        });
        ui.drawBtn(x + 32 + halfW, y + 176, halfW, 46, '❌ 没猜中', 'danger', () => { uc.phase = 'play'; ucCheckWinner(); });
        return y + 256;
      }

      ui.drawBox(x, y, w, 134, { r: 20, fill: P.green, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText(uc.winner || '本局结束', x + w / 2, y + 32, { size: 20, weight: 900, align: 'center', baseline: 'middle' });
      ui.drawText(uc.winDesc || '', x + w / 2, y + 62, { size: 13, weight: 800, align: 'center', maxW: w - 30 });
      if (uc.wordInfo) {
        ui.drawText(`平民词：${uc.wordInfo.civWord}   |   卧底词：${uc.wordInfo.ucWord}`, x + w / 2, y + 100, { size: 15, weight: 900, color: P.white, align: 'center', baseline: 'middle', maxW: w - 24 });
      }
      y += 148;
      const boxH = 44 + uc.players.length * 36 + 10;
      ui.drawBox(x, y, w, boxH, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
      ui.drawText('📋 全体玩家复盘', x + 14, y + 14, { size: 15, weight: 900 });
      uc.players.forEach((p, i) => {
        const ry = y + 44 + i * 36;
        const tag = p.role === 'undercover' ? '🕵️ 卧底' : p.role === 'blank' ? '👻 白板' : '🛡️ 平民';
        ui.drawText(`${p.avatar} ${p.seat}号 · ${tag}`, x + 16, ry + 14, { size: 13.5, weight: 800, baseline: 'middle' });
        ui.drawText(p.word || '（无词）', x + w - 16, ry + 14, { size: 13.5, weight: 900, color: P.orange, align: 'right', baseline: 'middle' });
      });
      y += boxH + 14;
      return ui.drawBtn(x, y, w, 50, '🔄 再来一局', 'main', () => { uc.phase = 'setup'; ui.state.scrollY = 0; }) + 16;
    },
  };

  /* =========================================================
   * 2. 间谍危机
   * ========================================================= */
  const sp = {
    mode: 'local',
    phase: 'setup', // setup | online_room | reveal | play | result
    count: 6,
    joinCode: '',
    online: { room: null, myOpenId: '', myCard: null, cardRevealed: false, sync: null, busy: false, loadingCard: false, subPanel: 'board', crossed: {} },
    loc: null,
    players: [],
    revealIdx: 0,
    revealed: false,
    secLeft: 480,
    running: false,
    lastTick: 0,
    crossed: {},
    subPanel: 'board',
    resultTitle: '',
    resultDesc: '',
  };

  function spStopSync() {
    if (sp.online.sync) { sp.online.sync.stop(); sp.online.sync = null; }
  }

  function spFetchMyCard(roomId) {
    if (sp.online.loadingCard) return;
    sp.online.loadingCard = true;
    cloudRoom.callRoomAction('sfGetMyCard', { roomId }).then((res) => {
      sp.online.myCard = res.card;
      sp.online.loadingCard = false;
      ui.state.dirty = true;
    }).catch((err) => {
      sp.online.loadingCard = false;
      ui.toast(err.message);
    });
  }

  function spBindOnlineRoom(room, openId) {
    spStopSync();
    sp.online.room = room;
    sp.online.myOpenId = openId;
    sp.online.myCard = null;
    sp.online.cardRevealed = false;
    sp.online.subPanel = 'board';
    sp.online.crossed = {};
    sp.phase = 'online_room';
    ui.state.scrollY = 0;
    ui.state.dirty = true;
    if (room.status !== 'lobby') spFetchMyCard(room._id);

    sp.online.sync = cloudRoom.createRoomSync(room._id, {
      onChange(doc) {
        const prev = sp.online.room && sp.online.room.status;
        sp.online.room = doc;
        if (doc.status === 'lobby') {
          sp.online.myCard = null;
          sp.online.cardRevealed = false;
        } else if (prev === 'lobby' || !sp.online.myCard) {
          spFetchMyCard(doc._id);
        }
        ui.state.dirty = true;
      },
    });
  }

  function spOnlineCreate(code) {
    sp.online.busy = true;
    ui.state.dirty = true;
    cloudRoom.callRoomAction('sfCreateRoom', { roomCode: code || '', name: profile.name, avatar: profile.avatar }).then((res) => {
      sp.online.busy = false;
      analytics.trackRoom('spyfall', 'create');
      spBindOnlineRoom(res.room, res.openId);
      ui.toast(`已创建间谍危机房间 ${res.roomCode}`);
    }).catch((err) => {
      sp.online.busy = false;
      if (err && err.code === 'ROOM_EXISTS_LOBBY' && err.roomCode) spOnlineJoin(err.roomCode);
      else ui.toast(err.message);
      ui.state.dirty = true;
    });
  }

  function spOnlineJoin(code) {
    sp.online.busy = true;
    ui.state.dirty = true;
    cloudRoom.callRoomAction('sfJoinRoom', { roomCode: code, name: profile.name, avatar: profile.avatar }).then((res) => {
      sp.online.busy = false;
      analytics.trackRoom('spyfall', 'join');
      spBindOnlineRoom(res.room, res.openId);
      ui.toast(`已加入间谍危机房间 ${res.roomCode}`);
    }).catch((err) => {
      sp.online.busy = false;
      ui.toast(err.message);
      ui.state.dirty = true;
    });
  }

  function renderSpOnlineRoom(y, x, w) {
    const o = sp.online;
    const room = o.room;
    if (!room) return y;
    const isHost = room.hostOpenId === o.myOpenId;

    if (room.status === 'lobby') {
      return drawOnlineLobby(y, x, w, o, {
        minPlayers: 3,
        maxPlayers: 12,
        onStart() {
          o.busy = true;
          ui.state.dirty = true;
          cloudRoom.callRoomAction('sfStartGame', { roomId: room._id }).then(() => {
            o.busy = false;
            analytics.trackStart('spyfall', 'online', room.players.length);
            if (o.sync) o.sync.refreshNow();
          }).catch((e) => { o.busy = false; ui.toast(e.message); ui.state.dirty = true; });
        },
        onUpdateProfile(prof) {
          cloudRoom.callRoomAction('sfUpdateProfile', { roomId: room._id, name: prof.name, avatar: prof.avatar }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        },
        onLeave() {
          cloudRoom.callRoomAction('sfLeaveRoom', { roomId: room._id }).catch(() => {});
          spStopSync();
          o.room = null;
          sp.phase = 'setup';
          ui.state.scrollY = 0;
        },
      });
    }

    if (room.status === 'finished' && room.revealedResult) {
      const r = room.revealedResult;
      ui.drawBox(x, y, w, 134, { r: 20, fill: P.green, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText(r.winTitle, x + w / 2, y + 32, { size: 18, weight: 900, align: 'center', baseline: 'middle', maxW: w - 24 });
      ui.drawText(r.winReason, x + w / 2, y + 78, { size: 13.5, weight: 800, color: P.white, align: 'center', maxW: w - 28, wrap: true });
      y += 148;
      if (isHost) {
        y = ui.drawBtn(x, y, w, 50, '🔄 返回等待大厅再来一局', 'main', () => {
          cloudRoom.callRoomAction('sfRestartLobby', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }) + 16;
      }
      return y;
    }

    const elapsed = room.startedAt ? Math.floor((Date.now() - room.startedAt) / 1000) : 0;
    const left = Math.max(0, 480 - elapsed);
    ui.drawBox(x, y, w, 58, { r: 16, fill: P.blue, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
    ui.drawText(`房间 ${room.roomCode} · ⏱️ ${fmtSec(left)}`, x + 14, y + 29, { size: 16, weight: 900, color: P.white, baseline: 'middle' });
    ui.drawText(`首位提问：${room.firstQuestioner || ''}`, x + w - 14, y + 29, { size: 12, weight: 800, color: P.yellow, align: 'right', baseline: 'middle', maxW: w / 2 });
    y += 70;

    y = drawMySecretCard(y, x, w, o.cardRevealed, () => {
      if (!o.myCard) spFetchMyCard(room._id);
      o.cardRevealed = !o.cardRevealed;
    }, (sx, sy, sw, sh) => {
      const c = o.myCard;
      if (!c) { ui.drawText('正在加载你的专属身份…', sx + sw / 2, sy + sh / 2, { size: 15, weight: 900, align: 'center', baseline: 'middle' }); return; }
      if (c.isSpy) {
        ui.drawText('🕵️ 你是间谍！', sx + sw / 2, sy + 64, { size: 30, weight: 900, color: P.redText, align: 'center', baseline: 'middle' });
        ui.drawText('你不知道秘密地点，套出线索并抢猜地点即可获胜', sx + sw / 2, sy + 112, { size: 12.5, weight: 800, color: P.muted, align: 'center', maxW: sw });
      } else {
        ui.drawText(`${c.locationIcon || '📍'} ${c.locationName}`, sx + sw / 2, sy + 58, { size: 30, weight: 900, align: 'center', baseline: 'middle' });
        ui.drawText(`你的职业身份：${c.role}`, sx + sw / 2, sy + 108, { size: 16, weight: 900, color: P.blue, align: 'center' });
      }
      ui.drawText('🙈 记好后点击卡片隐藏', sx + sw / 2, sy + sh - 12, { size: 12, weight: 900, color: P.orange, align: 'center', baseline: 'middle' });
    });

    ui.drawSeg(x, y, w, 40, [
      { value: 'board', label: '🗺️ 排查地点' },
      { value: 'guess', label: '🕵️ 间谍猜地' },
      { value: 'accuse', label: '🗳️ 房主指认' },
    ], o.subPanel, (v) => { o.subPanel = v; });
    y += 52;

    if (o.subPanel === 'board') {
      const items = data.SPYFALL_LOCATIONS.map((l) => ({ id: l.id, label: `${l.icon} ${l.name}`, crossed: Boolean(o.crossed[l.id]) }));
      y = ui.drawChipFlow(x, y, w, items, (it) => { o.crossed[it.id] = !o.crossed[it.id]; }) + 16;
    } else if (o.subPanel === 'guess') {
      const items = data.SPYFALL_LOCATIONS.map((l) => ({ id: l.id, label: `${l.icon} ${l.name}` }));
      y = ui.drawChipFlow(x, y, w, items, (it) => {
        cloudRoom.callRoomAction('sfSpyGuess', { roomId: room._id, locationId: it.id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
      }) + 16;
    } else {
      const gap = 8;
      const cw = (w - gap * 2) / 3;
      (room.players || []).forEach((p, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        ui.drawBtn(x + col * (cw + gap), y + row * 54, cw, 46, `${p.seat}号 ${p.name}`, 'sec', () => {
          cloudRoom.callRoomAction('sfAccuse', { roomId: room._id, targetOpenId: p.openId }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }, { size: 12.5 });
      });
      y += Math.ceil((room.players || []).length / 3) * 54 + 14;
    }
    if (isHost) {
      y = ui.drawBtn(x, y, w, 42, '📢 房主提前亮牌', 'sec', () => {
        cloudRoom.callRoomAction('sfAbortReveal', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
      }, { size: 13 }) + 14;
    }
    return y;
  }

  function spStartLocal() {
    const res = codec.encodeSpyfall(sp.count, data.SPYFALL_LOCATIONS);
    sp.loc = res.loc;
    sp.players = res.players;
    sp.revealIdx = 0;
    sp.revealed = false;
    sp.secLeft = 480;
    sp.running = true;
    sp.lastTick = Date.now();
    sp.crossed = {};
    sp.subPanel = 'board';
    sp.phase = 'reveal';
    ui.state.scrollY = 0;
    analytics.trackStart('spyfall', 'local', sp.count);
  }

  const spyfall = {
    title: '间谍危机',
    reset() { spStopSync(); sp.phase = 'setup'; sp.running = false; sp.online.room = null; },
    rightBtn() {
      if (sp.phase === 'online_room') return { label: '🔄 同步', fill: P.white, onTap: () => { if (sp.online.sync) sp.online.sync.refreshNow(); } };
      return sp.phase === 'setup' ? null : { label: '重开', fill: P.white, onTap: () => { sp.phase = 'setup'; sp.running = false; ui.state.scrollY = 0; } };
    },
    tick(now) {
      if (sp.phase === 'online_room' && sp.online.room && sp.online.room.status === 'playing') {
        if (!sp.lastTick || now - sp.lastTick >= 1000) { sp.lastTick = now; ui.state.dirty = true; }
      }
      if (sp.phase === 'play' && sp.running && sp.secLeft > 0) {
        if (!sp.lastTick) sp.lastTick = now;
        if (now - sp.lastTick >= 1000) {
          sp.secLeft = Math.max(0, sp.secLeft - Math.floor((now - sp.lastTick) / 1000));
          sp.lastTick = now;
          ui.state.dirty = true;
          if (sp.secLeft === 0) { sp.running = false; ui.vib('long'); ui.toast('⏰ 8 分钟到！请立刻指认间谍！'); }
        }
      }
    },
    render(y, x, w) {
      if (sp.phase === 'online_room') return renderSpOnlineRoom(y, x, w);
      if (sp.phase === 'setup') {
        y = drawModeSwitch(y, x, w, sp.mode, (v) => { sp.mode = v; });
        if (sp.mode === 'online') {
          return drawOnlineEntryCard(y, x, w, {
            codeVal: sp.joinCode,
            busy: sp.online.busy,
            onCodeChange: (v) => { sp.joinCode = v; },
            onJoin: (v) => spOnlineJoin(v),
            onCreate: (v) => spOnlineCreate(v),
          });
        }
        ui.drawBox(x, y, w, 140, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText('🗺️ 30 个精选地点 · 互问抓间谍', x + 14, y + 14, { size: 15, weight: 900 });
        drawStepperRow(x + 14, y + 48, w - 28, '参与人数 (3–12人)', '1 名未知地点的间谍 + 其余本地职员', sp.count, 3, 12, (v) => { sp.count = v; });
        ui.drawText('规则：好人互问找出间谍，间谍猜出地点即可反杀！', x + 14, y + 108, { size: 12, weight: 700, color: P.muted, maxW: w - 28 });
        y += 154;
        return ui.drawBtn(x, y, w, 52, '🚀 开始发身份', 'main', () => { ui.vib('medium'); spStartLocal(); }, { size: 17 }) + 16;
      }

      if (sp.phase === 'reveal') {
        const cur = sp.players[sp.revealIdx];
        ui.drawBox(x, y, w, 54, { r: 16, fill: P.blue, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`查看身份：${sp.revealIdx + 1} / ${sp.players.length}`, x + w / 2, y + 27, { size: 16, weight: 900, color: P.white, align: 'center', baseline: 'middle' });
        y += 68;
        const cardH = 240;
        ui.drawBox(x, y, w, cardH, { r: 22, fill: sp.revealed ? P.white : P.ink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        if (!sp.revealed) {
          ui.drawText(`${cur.avatar} 请交给 ${cur.seat}号玩家`, x + w / 2, y + 78, { size: 22, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
          ui.drawBtn(x + 30, y + 158, w - 60, 50, '👀 查看地点与职业', 'main', () => { ui.vib('medium'); sp.revealed = true; });
        } else {
          if (cur.isSpy) {
            ui.drawText('🕵️ 你是间谍！', x + w / 2, y + 72, { size: 32, weight: 900, color: P.redText, align: 'center', baseline: 'middle' });
            ui.drawText('你不知道当前地点，小心伪装！', x + w / 2, y + 124, { size: 14, weight: 800, color: P.muted, align: 'center' });
          } else {
            ui.drawText(`${sp.loc.icon} ${sp.loc.name}`, x + w / 2, y + 66, { size: 32, weight: 900, align: 'center', baseline: 'middle' });
            ui.drawText(`职业：${cur.role}`, x + w / 2, y + 120, { size: 17, weight: 900, color: P.blue, align: 'center' });
          }
          const lbl = sp.revealIdx + 1 < sp.players.length ? `✅ 记住了，传给 ${sp.revealIdx + 2}号` : '⏱️ 开始 8 分钟互问！';
          ui.drawBtn(x + 24, y + 170, w - 48, 48, lbl, 'ok', () => {
            ui.vib('medium');
            sp.revealed = false;
            if (sp.revealIdx + 1 < sp.players.length) sp.revealIdx += 1;
            else { sp.phase = 'play'; sp.running = true; sp.lastTick = Date.now(); ui.state.scrollY = 0; }
          });
        }
        return y + cardH + 20;
      }

      if (sp.phase === 'play') {
        ui.drawBox(x, y, w, 92, { r: 18, fill: P.blue, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(fmtSec(sp.secLeft), x + 20, y + 46, { size: 34, weight: 900, color: P.white, baseline: 'middle' });
        ui.drawBtn(x + w - 114, y + 24, 100, 44, sp.running ? '⏸ 暂停' : '▶ 继续', 'warn', () => { sp.running = !sp.running; sp.lastTick = Date.now(); }, { size: 14 });
        y += 106;
        ui.drawSeg(x, y, w, 40, [{ value: 'board', label: '🗺️ 排查地点' }, { value: 'guess', label: '🕵️ 间谍猜地' }, { value: 'accuse', label: '🗳️ 指认间谍' }], sp.subPanel, (v) => { sp.subPanel = v; });
        y += 52;
        if (sp.subPanel === 'board') {
          const items = data.SPYFALL_LOCATIONS.map((l) => ({ id: l.name, label: `${l.icon} ${l.name}`, crossed: Boolean(sp.crossed[l.name]) }));
          y = ui.drawChipFlow(x, y, w, items, (it) => { sp.crossed[it.id] = !sp.crossed[it.id]; }) + 16;
        } else if (sp.subPanel === 'guess') {
          const items = data.SPYFALL_LOCATIONS.map((l) => ({ id: l.name, label: `${l.icon} ${l.name}` }));
          y = ui.drawChipFlow(x, y, w, items, (it) => {
            sp.running = false;
            const win = it.id === sp.loc.name;
            sp.resultTitle = win ? '🕵️ 间谍猜中地点，反杀胜利！' : '🎉 间谍猜错了，好人阵营胜利！';
            sp.resultDesc = `间谍猜测「${it.id}」，正确地点是「${sp.loc.icon} ${sp.loc.name}」。`;
            sp.phase = 'result';
            analytics.trackFinish('spyfall', 'local');
            ui.state.scrollY = 0;
          }) + 16;
        } else {
          const gap = 8;
          const cw = (w - gap * 2) / 3;
          sp.players.forEach((p, idx) => {
            ui.drawBtn(x + (idx % 3) * (cw + gap), y + Math.floor(idx / 3) * 56, cw, 48, `${p.avatar} ${p.seat}号`, 'sec', () => {
              sp.running = false;
              sp.resultTitle = p.isSpy ? '🎉 抓到间谍！好人阵营胜利！' : '🕵️ 投错好人！间谍潜伏胜利！';
              const realSpy = sp.players.find((k) => k.isSpy);
              sp.resultDesc = `真正的间谍是 ${realSpy.seat}号，地点是「${sp.loc.icon} ${sp.loc.name}」。`;
              sp.phase = 'result';
              analytics.trackFinish('spyfall', 'local');
              ui.state.scrollY = 0;
            }, { size: 14 });
          });
          y += Math.ceil(sp.players.length / 3) * 56 + 16;
        }
        return y;
      }

      ui.drawBox(x, y, w, 148, { r: 20, fill: P.green, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText(sp.resultTitle, x + w / 2, y + 36, { size: 18, weight: 900, align: 'center', baseline: 'middle', maxW: w - 24 });
      ui.drawText(sp.resultDesc, x + w / 2, y + 86, { size: 14, weight: 800, color: P.white, align: 'center', maxW: w - 32, wrap: true });
      y += 164;
      return ui.drawBtn(x, y, w, 50, '🔄 再来一局', 'main', () => { sp.phase = 'setup'; ui.state.scrollY = 0; }) + 16;
    },
  };

  /* =========================================================
   * 3. 狼人杀法官助手
   * ========================================================= */
  const ww = {
    mode: 'local',
    phase: 'setup', // setup | online_room | reveal | night | day | result
    presetIdx: 1,
    joinCode: '',
    online: { room: null, myOpenId: '', myCard: null, nightInfo: null, cardRevealed: false, sync: null, busy: false, loadingCard: false },
    players: [],
    revealIdx: 0,
    revealed: false,
    nightNum: 1,
    wolfTarget: null,
    witchSaveUsed: false,
    witchPoisonUsed: false,
    witchSavedThisNight: false,
    witchPoisonTarget: null,
    seerCheckSeat: null,
    lastDeaths: [],
    judgePeek: false,
    winner: '',
  };

  function wwStopSync() {
    if (ww.online.sync) { ww.online.sync.stop(); ww.online.sync = null; }
  }

  function wwFetchMyCard(roomId) {
    if (ww.online.loadingCard) return;
    ww.online.loadingCard = true;
    cloudRoom.callRoomAction('wwGetMyCard', { roomId }).then((res) => {
      ww.online.myCard = res.card;
      ww.online.loadingCard = false;
      ui.state.dirty = true;
    }).catch((err) => { ww.online.loadingCard = false; ui.toast(err.message); });
  }

  function wwFetchNightInfo(roomId) {
    cloudRoom.callRoomAction('wwGetNightInfo', { roomId }).then((res) => {
      ww.online.nightInfo = res;
      ui.state.dirty = true;
    }).catch(() => {});
  }

  function wwBindOnlineRoom(room, openId) {
    wwStopSync();
    ww.online.room = room;
    ww.online.myOpenId = openId;
    ww.online.myCard = null;
    ww.online.nightInfo = null;
    ww.online.cardRevealed = false;
    ww.phase = 'online_room';
    ui.state.scrollY = 0;
    ui.state.dirty = true;
    if (room.status !== 'lobby') {
      wwFetchMyCard(room._id);
      if (room.phase === 'night') wwFetchNightInfo(room._id);
    }
    ww.online.sync = cloudRoom.createRoomSync(room._id, {
      onChange(doc) {
        const prev = ww.online.room && ww.online.room.status;
        ww.online.room = doc;
        if (doc.status === 'lobby') {
          ww.online.myCard = null;
          ww.online.nightInfo = null;
          ww.online.cardRevealed = false;
        } else {
          if (prev === 'lobby' || !ww.online.myCard) wwFetchMyCard(doc._id);
          if (doc.phase === 'night') wwFetchNightInfo(doc._id);
          else ww.online.nightInfo = null;
        }
        ui.state.dirty = true;
      },
    });
  }

  function wwOnlineCreate(code) {
    ww.online.busy = true;
    ui.state.dirty = true;
    cloudRoom.callRoomAction('wwCreateRoom', { roomCode: code || '', name: profile.name, avatar: profile.avatar }).then((res) => {
      ww.online.busy = false;
      analytics.trackRoom('werewolf', 'create');
      wwBindOnlineRoom(res.room, res.openId);
      ui.toast(`已创建狼人杀房间 ${res.roomCode}`);
    }).catch((err) => {
      ww.online.busy = false;
      if (err && err.code === 'ROOM_EXISTS_LOBBY' && err.roomCode) wwOnlineJoin(err.roomCode);
      else ui.toast(err.message);
      ui.state.dirty = true;
    });
  }

  function wwOnlineJoin(code) {
    ww.online.busy = true;
    ui.state.dirty = true;
    cloudRoom.callRoomAction('wwJoinRoom', { roomCode: code, name: profile.name, avatar: profile.avatar }).then((res) => {
      ww.online.busy = false;
      analytics.trackRoom('werewolf', 'join');
      wwBindOnlineRoom(res.room, res.openId);
      ui.toast(`已加入狼人杀房间 ${res.roomCode}`);
    }).catch((err) => {
      ww.online.busy = false;
      ui.toast(err.message);
      ui.state.dirty = true;
    });
  }

  function renderWwOnlineRoom(y, x, w) {
    const o = ww.online;
    const room = o.room;
    if (!room) return y;
    const isHost = room.hostOpenId === o.myOpenId;

    if (room.status === 'lobby') {
      return drawOnlineLobby(y, x, w, o, {
        minPlayers: 4,
        maxPlayers: 12,
        onStart() {
          o.busy = true;
          ui.state.dirty = true;
          cloudRoom.callRoomAction('wwStartGame', { roomId: room._id }).then(() => {
            o.busy = false;
            analytics.trackStart('werewolf', 'online', room.players.length);
            if (o.sync) o.sync.refreshNow();
          }).catch((e) => { o.busy = false; ui.toast(e.message); ui.state.dirty = true; });
        },
        onUpdateProfile(prof) {
          cloudRoom.callRoomAction('wwUpdateProfile', { roomId: room._id, name: prof.name, avatar: prof.avatar }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        },
        onLeave() {
          cloudRoom.callRoomAction('wwLeaveRoom', { roomId: room._id }).catch(() => {});
          wwStopSync();
          o.room = null;
          ww.phase = 'setup';
          ui.state.scrollY = 0;
        },
      });
    }

    if (room.status === 'finished' && room.revealedResult) {
      const r = room.revealedResult;
      ui.drawBox(x, y, w, 108, { r: 20, fill: P.green, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText(r.winTitle || '本局结束', x + w / 2, y + 36, { size: 18, weight: 900, align: 'center', baseline: 'middle' });
      ui.drawText(r.winReason || '', x + w / 2, y + 74, { size: 13, weight: 800, color: P.white, align: 'center', maxW: w - 28 });
      y += 122;
      const list = r.playersWithRoles || [];
      const bh = 44 + list.length * 34 + 10;
      ui.drawBox(x, y, w, bh, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
      ui.drawText('📋 全体底牌复盘', x + 14, y + 14, { size: 15, weight: 900 });
      list.forEach((p, idx) => {
        const ry = y + 44 + idx * 34;
        ui.drawText(`${p.seat}号 ${p.name} · ${p.roleIcon || ''}${p.roleName}`, x + 14, ry + 14, { size: 13, weight: 800, baseline: 'middle' });
        ui.drawText(p.alive ? '存活' : '出局', x + w - 14, ry + 14, { size: 12, weight: 800, color: p.alive ? P.green : P.muted, align: 'right', baseline: 'middle' });
      });
      y += bh + 14;
      if (isHost) {
        y = ui.drawBtn(x, y, w, 50, '🔄 返回等待大厅再来一局', 'main', () => {
          cloudRoom.callRoomAction('wwRestartLobby', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }) + 16;
      }
      return y;
    }

    ui.drawBox(x, y, w, 52, { r: 15, fill: room.phase === 'night' ? P.ink : P.purple, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
    ui.drawText(
      `房间 ${room.roomCode} · 第 ${room.day || 1} ${room.phase === 'night' ? '夜 🌙' : '天 ☀️'}`,
      x + 14,
      y + 26,
      { size: 15, weight: 900, color: P.yellow, baseline: 'middle' }
    );
    y += 64;

    y = drawMySecretCard(y, x, w, o.cardRevealed, () => {
      if (!o.myCard) wwFetchMyCard(room._id);
      o.cardRevealed = !o.cardRevealed;
    }, (sx, sy, sw, sh) => {
      const c = o.myCard;
      if (!c) { ui.drawText('正在读取你的专属身份牌…', sx + sw / 2, sy + sh / 2, { size: 15, weight: 900, align: 'center', baseline: 'middle' }); return; }
      ui.drawText(`${c.roleIcon || ''} ${c.roleName}`, sx + sw / 2, sy + 52, { size: 30, weight: 900, color: c.camp === 'wolf' ? P.redText : P.ink, align: 'center', baseline: 'middle' });
      const mateStr = c.teammates && c.teammates.length ? `狼人队友：${c.teammates.map((m) => `${m.seat}号${m.name}`).join('、')}` : (c.tip || '');
      ui.drawText(mateStr, sx + sw / 2, sy + 104, { size: 12.5, weight: 800, color: P.muted, align: 'center', maxW: sw - 8, wrap: true });
      ui.drawText('🙈 记好后点击卡片隐藏', sx + sw / 2, sy + sh - 12, { size: 12, weight: 900, color: P.orange, align: 'center', baseline: 'middle' });
    });

    const me = (room.players || []).find((p) => p.openId === o.myOpenId);
    if (room.phase === 'night') {
      const roleLbl = WW_NIGHT_LABEL[room.currentNightRole] || room.currentNightRole;
      const ni = o.nightInfo;
      ui.drawBox(x, y, w, 68, { r: 16, fill: P.ink, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
      ui.drawText(`🌙 当前行动：${roleLbl}`, x + 14, y + 20, { size: 15, weight: 900, color: P.yellow });
      ui.drawText(ni && ni.canAct ? '轮到你行动了，请点选下方目标！' : '请耐心闭眼等待对应角色完成夜间操作…', x + 14, y + 44, { size: 12, weight: 700, color: P.white });
      y += 80;

      if (ni && ni.canAct) {
        const alive = (room.players || []).filter((p) => p.alive);
        if (ni.stepRole === 'witch' && ni.wolfVictimName && ni.witchHasSave) {
          y = ui.drawBtn(x, y, w, 46, `💚 使用解药救活 ${ni.wolfVictimName}`, 'ok', () => {
            cloudRoom.callRoomAction('wwNightAction', { roomId: room._id, witchAction: 'save' }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
          }) + 10;
        }
        const chips = alive.map((p) => ({ id: p.openId, label: `${p.seat}号 ${p.name}` }));
        y = ui.drawChipFlow(x, y, w, chips, (it) => {
          const payload = ni.stepRole === 'witch'
            ? { roomId: room._id, witchAction: 'poison', targetOpenId: it.id }
            : { roomId: room._id, targetOpenId: it.id };
          cloudRoom.callRoomAction('wwNightAction', payload).then((res) => {
            if (res.seerResult) ui.toast(`查验结果：${res.seerResult}`);
            if (o.sync) o.sync.refreshNow();
          }).catch((e) => ui.toast(e.message));
        }) + 12;
        y = ui.drawBtn(x, y, w, 44, '⏭️ 本夜放弃操作 / 跳过', 'sec', () => {
          cloudRoom.callRoomAction('wwNightAction', { roomId: room._id, skip: true, witchAction: 'skip' }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }) + 12;
      }
      return y;
    }

    // 白天 / 投票阶段
    if (room.dawnMessage) {
      ui.drawBox(x, y, w, 54, { r: 14, fill: P.yellow, strokeWidth: 2, shadowX: 2, shadowY: 3 });
      ui.drawText(room.dawnMessage, x + 14, y + 27, { size: 13.5, weight: 900, baseline: 'middle', maxW: w - 28 });
      y += 66;
    }
    const isVoting = room.phase === 'voting';
    const gap = 8;
    const cw = (w - gap * 2) / 3;
    const canVote = isVoting && me && me.alive && !me.hasVoted;
    (room.players || []).forEach((p, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const cx = x + col * (cw + gap);
      const cy = y + row * 72;
      const votable = canVote && p.alive && p.openId !== o.myOpenId;
      ui.drawBox(cx, cy, cw, 64, { r: 13, fill: p.alive ? P.white : '#E5E7EB', stroke: votable ? P.pink : P.ink, strokeWidth: 2, shadowX: p.alive ? 2 : 0, shadowY: p.alive ? 3 : 0 });
      ui.drawText(`${p.seat}号 ${p.name}`, cx + cw / 2, cy + 22, { size: 12.5, weight: 900, align: 'center', baseline: 'middle', maxW: cw - 8 });
      ui.drawText(!p.alive ? '已出局' : (votable ? '点此放逐' : (p.hasVoted ? '✓已投' : '存活')), cx + cw / 2, cy + 44, { size: 11, weight: 800, color: votable ? P.redText : P.muted, align: 'center', baseline: 'middle' });
      if (votable) {
        ui.regHit({ x: cx, y: cy, w: cw, h: 64 }, () => {
          cloudRoom.callRoomAction('wwSubmitVote', { roomId: room._id, targetOpenId: p.openId }).then(() => { ui.toast(`已投给 ${p.seat}号`); if (o.sync) o.sync.refreshNow(); }).catch((e) => ui.toast(e.message));
        });
      }
    });
    y += Math.ceil((room.players || []).length / 3) * 72 + 12;

    if (isHost) {
      if (!isVoting) {
        const hw = (w - 10) / 2;
        ui.drawBtn(x, y, hw, 46, '🗳️ 开启白天投票', 'main', () => {
          cloudRoom.callRoomAction('wwStartVoting', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }, { size: 13.5 });
        ui.drawBtn(x + hw + 10, y, hw, 46, '🌙 进入下一夜', 'dark', () => {
          cloudRoom.callRoomAction('wwNextNight', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }, { size: 13.5 });
        y += 56;
      } else {
        y = ui.drawBtn(x, y, w, 46, '⚡ 房主提前结算投票', 'warn', () => {
          cloudRoom.callRoomAction('wwForceSettleVotes', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }, { size: 14 }) + 10;
      }
      y = ui.drawBtn(x, y, w, 42, '📢 房主提前亮牌', 'sec', () => {
        cloudRoom.callRoomAction('wwAbortReveal', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
      }, { size: 13 }) + 14;
    }
    return y;
  }

  function wwStartLocal() {
    const res = codec.encodeWerewolf(ww.presetIdx, WW_PRESETS, WW_META);
    ww.players = res.players;
    ww.revealIdx = 0;
    ww.revealed = false;
    ww.nightNum = 1;
    ww.witchSaveUsed = false;
    ww.witchPoisonUsed = false;
    ww.wolfTarget = null;
    ww.witchSavedThisNight = false;
    ww.witchPoisonTarget = null;
    ww.seerCheckSeat = null;
    ww.lastDeaths = [];
    ww.judgePeek = false;
    ww.phase = 'reveal';
    ui.state.scrollY = 0;
    analytics.trackStart('werewolf', 'local', ww.players.length);
  }

  function wwCheckWin() {
    const alive = ww.players.filter((p) => p.alive);
    const wolves = alive.filter((p) => p.camp === 'evil').length;
    const goods = alive.length - wolves;
    if (wolves === 0) { ww.winner = '🎉 好人阵营胜利！所有狼人已出局！'; ww.phase = 'result'; analytics.trackFinish('werewolf', 'local'); return true; }
    if (wolves >= goods) { ww.winner = '🐺 狼人阵营胜利！狼人数量已达屠边条件！'; ww.phase = 'result'; analytics.trackFinish('werewolf', 'local'); return true; }
    return false;
  }

  const werewolf = {
    title: '狼人杀法官助手',
    reset() { wwStopSync(); ww.phase = 'setup'; ww.online.room = null; },
    rightBtn() {
      if (ww.phase === 'online_room') return { label: '🔄 同步', fill: P.white, onTap: () => { if (ww.online.sync) ww.online.sync.refreshNow(); } };
      return ww.phase === 'setup' ? null : { label: '重开', fill: P.white, onTap: () => { ww.phase = 'setup'; ui.state.scrollY = 0; } };
    },
    render(y, x, w) {
      if (ww.phase === 'online_room') return renderWwOnlineRoom(y, x, w);
      if (ww.phase === 'setup') {
        y = drawModeSwitch(y, x, w, ww.mode, (v) => { ww.mode = v; });
        if (ww.mode === 'online') {
          return drawOnlineEntryCard(y, x, w, {
            codeVal: ww.joinCode,
            busy: ww.online.busy,
            onCodeChange: (v) => { ww.joinCode = v; },
            onJoin: (v) => wwOnlineJoin(v),
            onCreate: (v) => wwOnlineCreate(v),
          });
        }
        ui.drawText('🐺 选择板子配置', x + 4, y, { size: 15, weight: 900 });
        y += 26;
        WW_PRESETS.forEach((pre, idx) => {
          const on = ww.presetIdx === idx;
          ui.drawBox(x, y, w, 66, { r: 16, fill: on ? P.purple : P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
          ui.drawText(pre.name, x + 16, y + 14, { size: 16, weight: 900, color: on ? P.white : P.ink });
          ui.drawText(pre.desc, x + 16, y + 38, { size: 12.5, weight: 800, color: on ? P.yellow : P.muted });
          if (on) ui.drawPill(x + w - 72, y + 20, '已选', { fill: P.ink, color: P.yellow });
          ui.regHit({ x, y, w, h: 66 }, () => { ui.vib('light'); ww.presetIdx = idx; });
          y += 78;
        });
        return ui.drawBtn(x, y, w, 52, '🚀 开始发身份', 'main', () => { ui.vib('medium'); wwStartLocal(); }, { size: 17 }) + 16;
      }

      if (ww.phase === 'reveal') {
        const cur = ww.players[ww.revealIdx];
        ui.drawBox(x, y, w, 54, { r: 16, fill: P.purple, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`传递看牌：${ww.revealIdx + 1} / ${ww.players.length}`, x + w / 2, y + 27, { size: 16, weight: 900, color: P.white, align: 'center', baseline: 'middle' });
        y += 68;
        const cardH = 240;
        ui.drawBox(x, y, w, cardH, { r: 22, fill: ww.revealed ? P.white : P.ink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        if (!ww.revealed) {
          ui.drawText(`${cur.avatar} 请交给 ${cur.seat}号玩家`, x + w / 2, y + 78, { size: 22, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
          ui.drawBtn(x + 30, y + 158, w - 60, 50, '👀 查看身份牌', 'main', () => { ui.vib('medium'); ww.revealed = true; });
        } else {
          ui.drawText(`${cur.icon} ${cur.name}`, x + w / 2, y + 66, { size: 32, weight: 900, color: cur.camp === 'evil' ? P.redText : P.ink, align: 'center', baseline: 'middle' });
          ui.drawText(cur.desc, x + w / 2, y + 114, { size: 13, weight: 800, color: P.muted, align: 'center', maxW: w - 40, wrap: true });
          const lbl = ww.revealIdx + 1 < ww.players.length ? `✅ 传给 ${ww.revealIdx + 2}号` : '🌙 天黑请闭眼（交法官）';
          ui.drawBtn(x + 24, y + 170, w - 48, 48, lbl, 'ok', () => {
            ui.vib('medium');
            ww.revealed = false;
            if (ww.revealIdx + 1 < ww.players.length) ww.revealIdx += 1;
            else { ww.phase = 'night'; ui.state.scrollY = 0; }
          });
        }
        return y + cardH + 20;
      }

      if (ww.phase === 'night') {
        const alive = ww.players.filter((p) => p.alive);
        ui.drawBox(x, y, w, 66, { r: 16, fill: P.ink, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`🌙 第 ${ww.nightNum} 夜 · 法官控制台`, x + 14, y + 12, { size: 16, weight: 900, color: P.yellow });
        ui.drawText('按步骤口播引导，点选各角色夜间行动', x + 14, y + 38, { size: 12, weight: 700, color: P.white });
        y += 78;
        ui.drawText(`1. 🐺 狼人睁眼（目标：${ww.wolfTarget ? ww.wolfTarget + '号' : '空刀'}）`, x + 2, y, { size: 13.5, weight: 900 });
        y += 24;
        y = ui.drawChipFlow(x, y, w, alive.map((p) => ({ id: p.seat, label: `${p.seat}号`, active: ww.wolfTarget === p.seat })), (it) => { ww.wolfTarget = ww.wolfTarget === it.id ? null : it.id; }) + 14;
        ui.drawText(`2. 🧪 女巫（解药${ww.witchSaveUsed ? '已用' : '可用'} · 毒药${ww.witchPoisonUsed ? '已用' : '可用'}）`, x + 2, y, { size: 13.5, weight: 900 });
        y += 24;
        if (!ww.witchSaveUsed && ww.wolfTarget) {
          y = ui.drawBtn(x, y, w, 40, ww.witchSavedThisNight ? `✅ 已救 ${ww.wolfTarget}号（点此取消）` : `💚 使用解药救活 ${ww.wolfTarget}号`, ww.witchSavedThisNight ? 'ok' : 'sec', () => { ww.witchSavedThisNight = !ww.witchSavedThisNight; }, { size: 13 }) + 10;
        }
        if (!ww.witchPoisonUsed) {
          y = ui.drawChipFlow(x, y, w, alive.map((p) => ({ id: p.seat, label: `毒${p.seat}号`, active: ww.witchPoisonTarget === p.seat })), (it) => { ww.witchPoisonTarget = ww.witchPoisonTarget === it.id ? null : it.id; }) + 14;
        }
        ui.drawText('3. 🔮 预言家查验：', x + 2, y, { size: 13.5, weight: 900 });
        y += 24;
        y = ui.drawChipFlow(x, y, w, alive.map((p) => ({ id: p.seat, label: `验${p.seat}号`, active: ww.seerCheckSeat === p.seat })), (it) => { ww.seerCheckSeat = it.id; }) + 8;
        if (ww.seerCheckSeat) {
          const t = ww.players.find((p) => p.seat === ww.seerCheckSeat);
          ui.drawBox(x, y, w, 38, { r: 12, fill: t && t.camp === 'evil' ? P.pink : P.green, strokeWidth: 2, shadowX: 0, shadowY: 0 });
          ui.drawText(`查验结果：${ww.seerCheckSeat}号 是 ${t && t.camp === 'evil' ? '🐺 狼人阵营' : '🛡️ 好人阵营'}`, x + w / 2, y + 19, { size: 13.5, weight: 900, color: t && t.camp === 'evil' ? P.white : P.ink, align: 'center', baseline: 'middle' });
          y += 48;
        }
        return ui.drawBtn(x, y + 4, w, 50, '☀️ 天亮了 · 结算昨夜', 'main', () => {
          ui.vib('heavy');
          const dead = [];
          if (ww.wolfTarget && !ww.witchSavedThisNight) dead.push(ww.wolfTarget);
          if (ww.witchSavedThisNight) ww.witchSaveUsed = true;
          if (ww.witchPoisonTarget) { ww.witchPoisonUsed = true; if (dead.indexOf(ww.witchPoisonTarget) < 0) dead.push(ww.witchPoisonTarget); }
          dead.forEach((seat) => { const pl = ww.players.find((p) => p.seat === seat); if (pl) pl.alive = false; });
          ww.lastDeaths = dead;
          ww.wolfTarget = null;
          ww.witchSavedThisNight = false;
          ww.witchPoisonTarget = null;
          ww.seerCheckSeat = null;
          if (!wwCheckWin()) { ww.phase = 'day'; ui.state.scrollY = 0; }
        }, { size: 16 }) + 16;
      }

      if (ww.phase === 'day') {
        const msg = ww.lastDeaths.length ? `☠️ 昨夜出局：${ww.lastDeaths.map((s) => s + '号').join('、')}` : '🕊️ 昨夜是平安夜，无人出局！';
        ui.drawBox(x, y, w, 68, { r: 16, fill: P.yellow, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`☀️ 第 ${ww.nightNum} 天 · 发言与放逐`, x + 14, y + 12, { size: 16, weight: 900 });
        ui.drawText(msg, x + 14, y + 38, { size: 13, weight: 800, color: P.redText });
        y += 82;
        const gap = 8;
        const cw = (w - gap * 2) / 3;
        ww.players.forEach((p, idx) => {
          const cx = x + (idx % 3) * (cw + gap);
          const cy = y + Math.floor(idx / 3) * 80;
          ui.drawBox(cx, cy, cw, 72, { r: 14, fill: p.alive ? P.white : '#E5E7EB', strokeWidth: 2, shadowX: p.alive ? 2 : 0, shadowY: p.alive ? 3 : 0 });
          ui.drawText(`${p.avatar} ${p.seat}号`, cx + cw / 2, cy + 22, { size: 14, weight: 900, color: p.alive ? P.ink : P.muted, align: 'center', baseline: 'middle' });
          ui.drawText(ww.judgePeek ? `${p.icon}${p.name}` : (p.alive ? '点此放逐' : '已出局'), cx + cw / 2, cy + 48, { size: 11.5, weight: 800, color: p.alive ? P.orange : P.muted, align: 'center', baseline: 'middle' });
          if (p.alive) {
            ui.regHit({ x: cx, y: cy, w: cw, h: 72 }, () => { ui.vib('heavy'); p.alive = false; ui.toast(`${p.seat}号被投票放逐`); wwCheckWin(); });
          }
        });
        y += Math.ceil(ww.players.length / 3) * 80 + 14;
        const hw = (w - 10) / 2;
        ui.drawBtn(x, y, hw, 46, ww.judgePeek ? '🙈 隐藏底牌' : '👁️ 法官看底牌', 'sec', () => { ww.judgePeek = !ww.judgePeek; }, { size: 13.5 });
        ui.drawBtn(x + hw + 10, y, hw, 46, '🌙 进入下一夜', 'dark', () => { ww.nightNum += 1; ww.phase = 'night'; ui.state.scrollY = 0; }, { size: 13.5 });
        return y + 60;
      }

      ui.drawBox(x, y, w, 92, { r: 20, fill: P.green, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText(ww.winner, x + w / 2, y + 46, { size: 17, weight: 900, align: 'center', baseline: 'middle', maxW: w - 24, wrap: true });
      y += 108;
      return ui.drawBtn(x, y, w, 50, '🔄 再来一局', 'main', () => { ww.phase = 'setup'; ui.state.scrollY = 0; }) + 16;
    },
  };

  /* =========================================================
   * 4. 阿瓦隆
   * ========================================================= */
  const av = {
    mode: 'local',
    phase: 'setup', // setup | online_room | reveal | quest | vote | assassinate | result
    count: 6,
    joinCode: '',
    online: { room: null, myOpenId: '', myCard: null, cardRevealed: false, sync: null, busy: false, loadingCard: false },
    players: [],
    quests: [],
    qIdx: 0,
    revealIdx: 0,
    revealed: false,
    team: [],
    voteIdx: 0,
    fails: 0,
    winner: '',
    winDesc: '',
  };

  function avStopSync() {
    if (av.online.sync) { av.online.sync.stop(); av.online.sync = null; }
  }

  function avFetchMyCard(roomId) {
    if (av.online.loadingCard) return;
    av.online.loadingCard = true;
    cloudRoom.callRoomAction('avGetMyCard', { roomId }).then((res) => {
      av.online.myCard = res.card;
      av.online.loadingCard = false;
      ui.state.dirty = true;
    }).catch((err) => { av.online.loadingCard = false; ui.toast(err.message); });
  }

  function avBindOnlineRoom(room, openId) {
    avStopSync();
    av.online.room = room;
    av.online.myOpenId = openId;
    av.online.myCard = null;
    av.online.cardRevealed = false;
    av.phase = 'online_room';
    ui.state.scrollY = 0;
    ui.state.dirty = true;
    if (room.status !== 'lobby') avFetchMyCard(room._id);
    av.online.sync = cloudRoom.createRoomSync(room._id, {
      onChange(doc) {
        const prev = av.online.room && av.online.room.status;
        av.online.room = doc;
        if (doc.status === 'lobby') { av.online.myCard = null; av.online.cardRevealed = false; }
        else if (prev === 'lobby' || !av.online.myCard) avFetchMyCard(doc._id);
        ui.state.dirty = true;
      },
    });
  }

  function avOnlineCreate(code) {
    av.online.busy = true;
    ui.state.dirty = true;
    cloudRoom.callRoomAction('avCreateRoom', { roomCode: code || '', name: profile.name, avatar: profile.avatar }).then((res) => {
      av.online.busy = false;
      analytics.trackRoom('avalon', 'create');
      avBindOnlineRoom(res.room, res.openId);
      ui.toast(`已创建阿瓦隆房间 ${res.roomCode}`);
    }).catch((err) => {
      av.online.busy = false;
      if (err && err.code === 'ROOM_EXISTS_LOBBY' && err.roomCode) avOnlineJoin(err.roomCode);
      else ui.toast(err.message);
      ui.state.dirty = true;
    });
  }

  function avOnlineJoin(code) {
    av.online.busy = true;
    ui.state.dirty = true;
    cloudRoom.callRoomAction('avJoinRoom', { roomCode: code, name: profile.name, avatar: profile.avatar }).then((res) => {
      av.online.busy = false;
      analytics.trackRoom('avalon', 'join');
      avBindOnlineRoom(res.room, res.openId);
      ui.toast(`已加入阿瓦隆房间 ${res.roomCode}`);
    }).catch((err) => {
      av.online.busy = false;
      ui.toast(err.message);
      ui.state.dirty = true;
    });
  }

  function renderAvOnlineRoom(y, x, w) {
    const o = av.online;
    const room = o.room;
    if (!room) return y;
    const isHost = room.hostOpenId === o.myOpenId;

    if (room.status === 'lobby') {
      return drawOnlineLobby(y, x, w, o, {
        minPlayers: 5,
        maxPlayers: 10,
        onStart() {
          o.busy = true;
          ui.state.dirty = true;
          cloudRoom.callRoomAction('avStartGame', { roomId: room._id }).then(() => {
            o.busy = false;
            analytics.trackStart('avalon', 'online', room.players.length);
            if (o.sync) o.sync.refreshNow();
          }).catch((e) => { o.busy = false; ui.toast(e.message); ui.state.dirty = true; });
        },
        onUpdateProfile(prof) {
          cloudRoom.callRoomAction('avUpdateProfile', { roomId: room._id, name: prof.name, avatar: prof.avatar }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        },
        onLeave() {
          cloudRoom.callRoomAction('avLeaveRoom', { roomId: room._id }).catch(() => {});
          avStopSync();
          o.room = null;
          av.phase = 'setup';
          ui.state.scrollY = 0;
        },
      });
    }

    if (room.status === 'finished' && room.revealedResult) {
      const r = room.revealedResult;
      ui.drawBox(x, y, w, 120, { r: 20, fill: P.green, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText(r.winTitle || '本局结束', x + w / 2, y + 36, { size: 18, weight: 900, align: 'center', baseline: 'middle', maxW: w - 24 });
      ui.drawText(r.winReason || '', x + w / 2, y + 80, { size: 13.5, weight: 800, color: P.white, align: 'center', maxW: w - 28 });
      y += 136;
      if (isHost) {
        y = ui.drawBtn(x, y, w, 50, '🔄 返回等待大厅再来一局', 'main', () => {
          cloudRoom.callRoomAction('avRestartLobby', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }) + 16;
      }
      return y;
    }

    y = drawMySecretCard(y, x, w, o.cardRevealed, () => {
      if (!o.myCard) avFetchMyCard(room._id);
      o.cardRevealed = !o.cardRevealed;
    }, (sx, sy, sw, sh) => {
      const c = o.myCard;
      if (!c) { ui.drawText('正在读取你的角色与夜晚视野…', sx + sw / 2, sy + sh / 2, { size: 15, weight: 900, align: 'center', baseline: 'middle' }); return; }
      ui.drawText(`${c.icon || ''} ${c.roleName}`, sx + sw / 2, sy + 52, { size: 30, weight: 900, color: c.camp === 'evil' ? P.redText : P.blue, align: 'center', baseline: 'middle' });
      ui.drawText(c.visionText || '', sx + sw / 2, sy + 102, { size: 13, weight: 900, align: 'center', maxW: sw - 8, wrap: true });
      ui.drawText('🙈 记好后点击卡片隐藏', sx + sw / 2, sy + sh - 12, { size: 12, weight: 900, color: P.orange, align: 'center', baseline: 'middle' });
    });

    // 5 轮任务进度
    const quests = room.quests || [];
    const curQ = quests[room.questIndex || 0] || { size: 2 };
    ui.drawBox(x, y, w, 86, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
    ui.drawText(`🛡️ 第 ${(room.questIndex || 0) + 1} 轮 · 队长：${room.leaderSeat}号`, x + 14, y + 12, { size: 14, weight: 900 });
    const qw = (w - 28 - 32) / 5;
    quests.forEach((q, i) => {
      const qx = x + 14 + i * (qw + 8);
      const fill = q.status === 'good' ? P.blue : q.status === 'evil' ? P.pink : (i === room.questIndex ? P.yellow : P.cream);
      ui.drawBox(qx, y + 40, qw, 34, { r: 10, fill, strokeWidth: 2, shadowX: 0, shadowY: 0 });
      ui.drawText(q.status === 'good' ? '蓝胜' : q.status === 'evil' ? '红胜' : `${q.size}人`, qx + qw / 2, y + 57, { size: 12, weight: 900, color: q.status === 'pending' ? P.ink : P.white, align: 'center', baseline: 'middle' });
    });
    y += 98;

    const leader = (room.players || []).find((p) => p.seat === room.leaderSeat);
    const canPick = isHost || (leader && leader.openId === o.myOpenId);

    if (room.phase === 'team') {
      const sel = room.selectedOpenIds || [];
      const gap = 8;
      const cw = (w - gap * 2) / 3;
      (room.players || []).forEach((p, idx) => {
        const on = sel.indexOf(p.openId) >= 0;
        ui.drawBtn(x + (idx % 3) * (cw + gap), y + Math.floor(idx / 3) * 54, cw, 46, `${p.seat}号 ${p.name}`, on ? 'blue' : 'sec', () => {
          if (!canPick) { ui.toast('请等待当前队长选派队员'); return; }
          cloudRoom.callRoomAction('avToggleTeamSeat', { roomId: room._id, targetOpenId: p.openId }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }, { size: 12.5 });
      });
      y += Math.ceil((room.players || []).length / 3) * 54 + 12;
      if (canPick) {
        y = ui.drawBtn(x, y, w, 48, `🚀 确认车队（${sel.length}/${curQ.size}）并秘密投票`, 'main', () => {
          cloudRoom.callRoomAction('avLaunchQuest', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }, { disabled: sel.length !== curQ.size }) + 10;
      }
    } else if (room.phase === 'mission') {
      const inTeam = (room.selectedOpenIds || []).indexOf(o.myOpenId) >= 0;
      const me = (room.players || []).find((p) => p.openId === o.myOpenId);
      if (inTeam && me && !me.hasVoted) {
        const hw = (w - 10) / 2;
        ui.drawBtn(x, y, hw, 52, '🔵 任务成功', 'ok', () => {
          cloudRoom.callRoomAction('avCastMissionVote', { roomId: room._id, fail: false }).then(() => { ui.toast('已投任务成功'); if (o.sync) o.sync.refreshNow(); }).catch((e) => ui.toast(e.message));
        });
        ui.drawBtn(x + hw + 10, y, hw, 52, '🔴 破坏任务', 'danger', () => {
          cloudRoom.callRoomAction('avCastMissionVote', { roomId: room._id, fail: true }).then(() => { ui.toast('已秘密投破坏'); if (o.sync) o.sync.refreshNow(); }).catch((e) => ui.toast(e.message));
        });
        y += 64;
      } else {
        ui.drawBox(x, y, w, 52, { r: 15, fill: P.ink, strokeWidth: 2, shadowX: 2, shadowY: 3 });
        ui.drawText(inTeam ? '✅ 你已完成秘密投票，等待队友…' : '⏳ 等待本轮出征队员完成秘密投票…', x + w / 2, y + 26, { size: 14, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
        y += 64;
      }
    } else if (room.phase === 'assassinate') {
      ui.drawText('🗡️ 刺客行刺时刻：点击指认梅林', x + 2, y, { size: 14, weight: 900, color: P.redText });
      y += 26;
      const gap = 8;
      const cw = (w - gap * 2) / 3;
      (room.players || []).forEach((p, idx) => {
        ui.drawBtn(x + (idx % 3) * (cw + gap), y + Math.floor(idx / 3) * 54, cw, 46, `${p.seat}号 ${p.name}`, 'sec', () => {
          cloudRoom.callRoomAction('avAssassinate', { roomId: room._id, targetOpenId: p.openId }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
        }, { size: 12.5 });
      });
      y += Math.ceil((room.players || []).length / 3) * 54 + 12;
    }

    if (isHost) {
      y = ui.drawBtn(x, y, w, 42, '📢 房主提前亮牌', 'sec', () => {
        cloudRoom.callRoomAction('avAbortReveal', { roomId: room._id }).then(() => o.sync && o.sync.refreshNow()).catch((e) => ui.toast(e.message));
      }, { size: 13 }) + 14;
    }
    return y;
  }

  function avStartLocal() {
    const res = codec.encodeAvalon(av.count, AV_PRESETS, AV_ROLES);
    av.players = res.players;
    av.quests = res.quests;
    av.qIdx = 0;
    av.revealIdx = 0;
    av.revealed = false;
    av.team = [];
    av.phase = 'reveal';
    ui.state.scrollY = 0;
    analytics.trackStart('avalon', 'local', av.count);
  }

  const avalon = {
    title: '阿瓦隆',
    reset() { avStopSync(); av.phase = 'setup'; av.online.room = null; },
    rightBtn() {
      if (av.phase === 'online_room') return { label: '🔄 同步', fill: P.white, onTap: () => { if (av.online.sync) av.online.sync.refreshNow(); } };
      return av.phase === 'setup' ? null : { label: '重开', fill: P.white, onTap: () => { av.phase = 'setup'; ui.state.scrollY = 0; } };
    },
    render(y, x, w) {
      if (av.phase === 'online_room') return renderAvOnlineRoom(y, x, w);
      if (av.phase === 'setup') {
        y = drawModeSwitch(y, x, w, av.mode, (v) => { av.mode = v; });
        if (av.mode === 'online') {
          return drawOnlineEntryCard(y, x, w, {
            codeVal: av.joinCode,
            busy: av.online.busy,
            onCodeChange: (v) => { av.joinCode = v; },
            onJoin: (v) => avOnlineJoin(v),
            onCreate: (v) => avOnlineCreate(v),
          });
        }
        const pre = AV_PRESETS[av.count];
        ui.drawBox(x, y, w, 148, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText('🛡️ 自动分配夜晚视野 · 全员不淘汰', x + 14, y + 14, { size: 15, weight: 900 });
        drawStepperRow(x + 14, y + 48, w - 28, '参与人数 (5–8人)', pre.desc, av.count, 5, 8, (v) => { av.count = v; });
        ui.drawText(`5 轮发车人数：${pre.quests.join(' - ')}`, x + 14, y + 114, { size: 12.5, weight: 800, color: P.blue });
        y += 162;
        return ui.drawBtn(x, y, w, 52, '🚀 开始发身份与视野', 'main', () => { ui.vib('medium'); avStartLocal(); }, { size: 17 }) + 16;
      }

      if (av.phase === 'reveal') {
        const cur = av.players[av.revealIdx];
        ui.drawBox(x, y, w, 54, { r: 16, fill: P.yellow, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`传递看牌：${av.revealIdx + 1} / ${av.players.length}`, x + w / 2, y + 27, { size: 16, weight: 900, align: 'center', baseline: 'middle' });
        y += 68;
        const cardH = 246;
        ui.drawBox(x, y, w, cardH, { r: 22, fill: av.revealed ? P.white : P.ink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        if (!av.revealed) {
          ui.drawText(`${cur.avatar} 请交给 ${cur.seat}号玩家`, x + w / 2, y + 80, { size: 22, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
          ui.drawBtn(x + 30, y + 160, w - 60, 50, '👀 查看身份与视野', 'main', () => { ui.vib('medium'); av.revealed = true; });
        } else {
          ui.drawText(`${cur.icon} ${cur.name}`, x + w / 2, y + 60, { size: 30, weight: 900, color: cur.camp === 'evil' ? P.redText : P.blue, align: 'center', baseline: 'middle' });
          ui.drawText(cur.vis, x + w / 2, y + 108, { size: 13.5, weight: 900, align: 'center', maxW: w - 40, wrap: true });
          const lbl = av.revealIdx + 1 < av.players.length ? `✅ 传给 ${av.revealIdx + 2}号` : '🛡️ 开始 5 轮任务！';
          ui.drawBtn(x + 24, y + 174, w - 48, 48, lbl, 'ok', () => {
            ui.vib('medium');
            av.revealed = false;
            if (av.revealIdx + 1 < av.players.length) av.revealIdx += 1;
            else { av.phase = 'quest'; ui.state.scrollY = 0; }
          });
        }
        return y + cardH + 20;
      }

      if (av.phase === 'quest') {
        const curQ = av.quests[av.qIdx];
        ui.drawBox(x, y, w, 86, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`🛡️ 第 ${av.qIdx + 1} 轮任务（需选派 ${curQ.sz} 人出征）`, x + 14, y + 12, { size: 14.5, weight: 900 });
        const qw = (w - 28 - 32) / 5;
        av.quests.forEach((q, i) => {
          const qx = x + 14 + i * (qw + 8);
          const fill = q.st === 'good' ? P.blue : q.st === 'evil' ? P.pink : (i === av.qIdx ? P.yellow : P.cream);
          ui.drawBox(qx, y + 40, qw, 34, { r: 10, fill, strokeWidth: 2, shadowX: 0, shadowY: 0 });
          ui.drawText(q.st === 'good' ? '蓝胜' : q.st === 'evil' ? '红胜' : `${q.sz}人`, qx + qw / 2, y + 57, { size: 12, weight: 900, color: q.st === 'pending' ? P.ink : P.white, align: 'center', baseline: 'middle' });
        });
        y += 100;
        const gap = 8;
        const cw = (w - gap * 2) / 3;
        av.players.forEach((p, idx) => {
          const on = av.team.indexOf(p.seat) >= 0;
          ui.drawBtn(x + (idx % 3) * (cw + gap), y + Math.floor(idx / 3) * 56, cw, 48, `${p.avatar} ${p.seat}号`, on ? 'blue' : 'sec', () => {
            ui.vib('light');
            const pos = av.team.indexOf(p.seat);
            if (pos >= 0) av.team.splice(pos, 1);
            else if (av.team.length < curQ.sz) av.team.push(p.seat);
          }, { size: 14 });
        });
        y += Math.ceil(av.players.length / 3) * 56 + 14;
        return ui.drawBtn(x, y, w, 50, '🚀 确认车队 · 开始秘密投票', 'main', () => { av.voteIdx = 0; av.fails = 0; av.phase = 'vote'; ui.state.scrollY = 0; }, { disabled: av.team.length !== curQ.sz }) + 16;
      }

      if (av.phase === 'vote') {
        const seat = av.team[av.voteIdx];
        ui.drawBox(x, y, w, 224, { r: 22, fill: P.ink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        ui.drawText(`🗳️ 秘密任务投票（${av.voteIdx + 1} / ${av.team.length}）`, x + w / 2, y + 34, { size: 15, weight: 900, color: P.yellow, align: 'center' });
        ui.drawText(`请把手机交给 ${seat}号 出征队员`, x + w / 2, y + 76, { size: 20, weight: 900, color: P.white, align: 'center', baseline: 'middle' });
        const hw = (w - 52) / 2;
        const sub = (isFail) => {
          ui.vib('medium');
          if (isFail) av.fails += 1;
          if (av.voteIdx + 1 < av.team.length) av.voteIdx += 1;
          else {
            const needTwo = av.count >= 7 && av.qIdx === 3;
            const passed = av.fails < (needTwo ? 2 : 1);
            av.quests[av.qIdx].st = passed ? 'good' : 'evil';
            const goods = av.quests.filter((q) => q.st === 'good').length;
            const evils = av.quests.filter((q) => q.st === 'evil').length;
            if (goods >= 3) av.phase = 'assassinate';
            else if (evils >= 3) { av.winner = '😈 红方坏人阵营获胜！'; av.winDesc = '成功破坏 3 轮任务！'; av.phase = 'result'; analytics.trackFinish('avalon', 'local'); }
            else { av.qIdx += 1; av.team = []; av.phase = 'quest'; }
            ui.state.scrollY = 0;
          }
        };
        ui.drawBtn(x + 20, y + 150, hw, 50, '🔵 任务成功', 'ok', () => sub(false));
        ui.drawBtn(x + 32 + hw, y + 150, hw, 50, '🔴 破坏任务', 'danger', () => sub(true));
        return y + 240;
      }

      if (av.phase === 'assassinate') {
        ui.drawBox(x, y, w, 96, { r: 18, fill: P.pink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        ui.drawText('🗡️ 蓝方达成 3 胜 · 刺客行刺时刻！', x + w / 2, y + 32, { size: 17, weight: 900, color: P.white, align: 'center', baseline: 'middle' });
        ui.drawText('红方讨论后，点击指认谁是「梅林」：', x + w / 2, y + 66, { size: 13, weight: 800, color: P.yellow, align: 'center', baseline: 'middle' });
        y += 110;
        const gap = 8;
        const cw = (w - gap * 2) / 3;
        av.players.forEach((p, idx) => {
          ui.drawBtn(x + (idx % 3) * (cw + gap), y + Math.floor(idx / 3) * 56, cw, 48, `${p.avatar} ${p.seat}号`, 'sec', () => {
            ui.vib('heavy');
            if (p.rid === 'merlin') { av.winner = '🗡️ 刺杀成功！红方逆转获胜！'; av.winDesc = `刺客精准找出 ${p.seat}号 就是梅林！`; }
            else { const m = av.players.find((k) => k.rid === 'merlin'); av.winner = '🛡️ 刺杀失败！蓝方好人阵营胜利！'; av.winDesc = `真正的梅林是 ${m.seat}号！`; }
            av.phase = 'result';
            analytics.trackFinish('avalon', 'local');
            ui.state.scrollY = 0;
          }, { size: 14 });
        });
        return y + Math.ceil(av.players.length / 3) * 56 + 16;
      }

      ui.drawBox(x, y, w, 120, { r: 20, fill: P.green, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText(av.winner, x + w / 2, y + 38, { size: 18, weight: 900, align: 'center', baseline: 'middle', maxW: w - 24 });
      ui.drawText(av.winDesc, x + w / 2, y + 80, { size: 13.5, weight: 800, color: P.white, align: 'center', maxW: w - 28 });
      y += 136;
      return ui.drawBtn(x, y, w, 50, '🔄 再来一局', 'main', () => { av.phase = 'setup'; ui.state.scrollY = 0; }) + 16;
    },
  };

  return { undercover, spyfall, werewolf, avalon };
}

module.exports = { createDeductionGames };
