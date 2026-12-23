const { PLAYER_AVATARS, shuffleArray } = require('../../../utils/engine');
const { loadProfile, saveProfile, vibrate } = require('../../../utils/storage');
const { callRoomAction, stashPendingRoom } = require('../../../utils/cloud');

const ROLE_DEFS = [
  { id: 'wolf', name: '狼人', icon: '🐺', camp: 'wolf', shortDesc: '每夜合谋袭击一名玩家', tip: '每晚与同伴协商袭击一名玩家，白天伪装好人扰乱视听！' },
  { id: 'wolfKing', name: '白狼王', icon: '👑', camp: 'wolf', shortDesc: '自爆时可带走一名玩家', tip: '属于狼人阵营，白天自爆时可以强行带走场上任意一名玩家！' },
  { id: 'villager', name: '平民', icon: '🛡️', camp: 'villager', shortDesc: '无技能，靠推理投票找狼', tip: '你是好人阵营的平民，仔细倾听发言并投出隐藏的狼人！' },
  { id: 'seer', name: '预言家', icon: '🔮', camp: 'god', shortDesc: '每夜查验一名玩家阵营', tip: '每晚可查验一名玩家的真实阵营（好人/狼人），带领好人走向胜利！' },
  { id: 'witch', name: '女巫', icon: '🧪', camp: 'god', shortDesc: '一瓶解药救人、一瓶毒药毒人', tip: '拥有 1 瓶解药和 1 瓶毒药（每晚最多用一瓶），关键时刻扭转战局！' },
  { id: 'hunter', name: '猎人', icon: '🔫', camp: 'god', shortDesc: '被刀或被放逐时可开枪带走一人', tip: '当你被狼人袭击或白天被投票放逐时（被毒除外），可开枪带走一名玩家！' },
  { id: 'guard', name: '守卫', icon: '🛡️', camp: 'god', shortDesc: '每夜守护一人免受狼刀（不可连守）', tip: '每晚可守护一名玩家抵挡狼人袭击，但不能连续两晚守护同一个人！' },
  { id: 'idiot', name: '白痴', icon: '🃏', camp: 'god', shortDesc: '白天被投出可翻牌免死一次', tip: '白天被放逐时可亮明身份免于出局，但此后失去投票权。' },
];

const ROLE_MAP = Object.fromEntries(ROLE_DEFS.map((r) => [r.id, r]));

const PRESETS = [
  { id: 'p6', name: '6人速推', counts: { wolf: 2, wolfKing: 0, villager: 2, seer: 1, witch: 1, hunter: 0, guard: 0, idiot: 0 } },
  { id: 'p9', name: '9人预女猎', counts: { wolf: 3, wolfKing: 0, villager: 3, seer: 1, witch: 1, hunter: 1, guard: 0, idiot: 0 } },
  { id: 'p10', name: '10人预女猎守', counts: { wolf: 3, wolfKing: 0, villager: 3, seer: 1, witch: 1, hunter: 1, guard: 1, idiot: 0 } },
  { id: 'p12a', name: '12人预女猎白', counts: { wolf: 4, wolfKing: 0, villager: 4, seer: 1, witch: 1, hunter: 1, guard: 0, idiot: 1 } },
  { id: 'p12b', name: '12人狼王守卫', counts: { wolf: 3, wolfKing: 1, villager: 4, seer: 1, witch: 1, hunter: 1, guard: 1, idiot: 0 } },
];

Page({
  data: {
    playMode: 'local', // local | online
    profileName: '玩家',
    profileAvatar: '🦊',
    avatars: PLAYER_AVATARS,
    roomCodeInput: '',
    creatingRoom: false,
    joiningRoom: false,
    phase: 'setup', // setup | reveal | night | day | result
    presets: PRESETS,
    activePreset: 'p9',
    roleDefs: ROLE_DEFS,
    roleCounts: { ...PRESETS[1].counts },
    totalPlayers: 9,
    wolfTotal: 3,
    godTotal: 3,
    winRule: 'side', // side | all
    players: [],
    revealIndex: 0,
    currentPlayer: null,
    cardFlipped: false,
    day: 1,
    nightSteps: [],
    nightStepIdx: 0,
    currentNightRole: '',
    nightStepTitle: '',
    nightStepDesc: '',
    nightSelectedSeat: 0,
    lastGuardedSeat: 0,
    nightGuardSeat: 0,
    nightKillSeat: 0,
    nightWitchSaved: false,
    nightPoisonSeat: 0,
    witchHasSave: true,
    witchHasPoison: true,
    dawnMessage: '',
    hunterAlert: '',
    judgeReveal: false,
    winner: '',
    winTitle: '',
    winReason: '',
    logs: [],
  },

  onShow() {
    const p = loadProfile();
    this.setData({ profileName: p.name, profileAvatar: p.avatar });
  },

  onSwitchPlayMode(e) {
    const mode = e.currentTarget.dataset.mode;
    if (!mode || mode === this.data.playMode) return;
    vibrate();
    this.setData({ playMode: mode });
  },

  onProfileNameInput(e) {
    const name = e.detail.value;
    this.setData({ profileName: name });
    if (String(name || '').trim()) {
      saveProfile({ name, avatar: this.data.profileAvatar });
    }
  },

  onPickProfileAvatar(e) {
    vibrate();
    const avatar = e.currentTarget.dataset.avatar;
    this.setData({ profileAvatar: avatar });
    saveProfile({ name: this.data.profileName, avatar });
  },

  onRandomRoomCode() {
    vibrate();
    this.setData({ roomCodeInput: String(Math.floor(1000 + Math.random() * 9000)) });
  },

  onRoomCodeInput(e) {
    this.setData({ roomCodeInput: e.detail.value });
  },

  async enterOnlineRoomWithCode(code) {
    const saved = saveProfile({ name: this.data.profileName, avatar: this.data.profileAvatar });
    this.setData({ joiningRoom: true, profileName: saved.name });
    try {
      const res = await callRoomAction('wwJoinRoom', {
        roomCode: code,
        name: saved.name,
        avatar: saved.avatar,
      });
      if (res.room) stashPendingRoom(res.room, res.openId);
      wx.navigateTo({
        url: `/subpackages/deduction/online-deduction/online-deduction?game=werewolf&roomId=${res.roomId}&code=${res.roomCode}`,
      });
    } catch (err) {
      wx.showModal({
        title: '加入房间失败',
        content: err.message || '未找到该房间，请核对 4 位房间号',
        showCancel: false,
      });
    } finally {
      this.setData({ joiningRoom: false });
    }
  },

  async onCreateOnlineRoom() {
    if (this.data.creatingRoom) return;
    const rawCode = String(this.data.roomCodeInput || '').trim();
    if (rawCode && !/^\d{4}$/.test(rawCode)) {
      wx.showToast({ title: '房间号需为 4 位数字（或留空随机）', icon: 'none' });
      return;
    }
    vibrate();
    const saved = saveProfile({ name: this.data.profileName, avatar: this.data.profileAvatar });
    this.setData({ creatingRoom: true, profileName: saved.name });
    try {
      const res = await callRoomAction('wwCreateRoom', {
        roomCode: rawCode,
        name: saved.name,
        avatar: saved.avatar,
      });
      if (res.room) stashPendingRoom(res.room, res.openId);
      wx.navigateTo({
        url: `/subpackages/deduction/online-deduction/online-deduction?game=werewolf&roomId=${res.roomId}&code=${res.roomCode}`,
      });
    } catch (err) {
      if (err && err.code === 'ROOM_EXISTS_LOBBY' && err.roomCode) {
        wx.showModal({
          title: `房间 ${err.roomCode} 已在等待中`,
          content: '该 4 位房间号已经有人创建了「狼人杀」等待大厅，是否直接加入？',
          confirmText: '直接加入',
          cancelText: '换个房号',
          success: (mRes) => {
            if (mRes.confirm) this.enterOnlineRoomWithCode(err.roomCode);
          },
        });
      } else {
        wx.showModal({
          title: '创建房间失败',
          content: err.message || '请稍后重试',
          showCancel: false,
          confirmText: '知道了',
        });
      }
    } finally {
      this.setData({ creatingRoom: false });
    }
  },

  async onJoinOnlineRoom() {
    const code = String(this.data.roomCodeInput || '').trim();
    if (!/^\d{4}$/.test(code)) {
      wx.showToast({ title: '请先输入 4 位数字房间号', icon: 'none' });
      return;
    }
    if (this.data.joiningRoom) return;
    vibrate();
    await this.enterOnlineRoomWithCode(code);
  },

  computeTotals(counts) {
    const wolfTotal = (counts.wolf || 0) + (counts.wolfKing || 0);
    const godTotal =
      (counts.seer || 0) + (counts.witch || 0) + (counts.hunter || 0) + (counts.guard || 0) + (counts.idiot || 0);
    const totalPlayers = wolfTotal + godTotal + (counts.villager || 0);
    return { wolfTotal, godTotal, totalPlayers };
  },

  onPickPreset(e) {
    vibrate();
    const id = e.currentTarget.dataset.id;
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    const counts = { ...p.counts };
    this.setData({ activePreset: id, roleCounts: counts, ...this.computeTotals(counts) });
  },

  onAdjustRole(e) {
    const { id, delta } = e.currentTarget.dataset;
    const nextCounts = { ...this.data.roleCounts };
    const limit = id === 'wolf' || id === 'villager' ? 6 : 1;
    nextCounts[id] = Math.max(0, Math.min(limit, (nextCounts[id] || 0) + Number(delta)));
    const totals = this.computeTotals(nextCounts);
    if (totals.totalPlayers > 16) return;
    vibrate();
    this.setData({ activePreset: '', roleCounts: nextCounts, ...totals });
  },

  onSetWinRule(e) {
    vibrate();
    this.setData({ winRule: e.currentTarget.dataset.rule });
  },

  onStartDeal() {
    const { wolfTotal, totalPlayers, roleCounts } = this.data;
    if (totalPlayers < 4 || wolfTotal < 1 || wolfTotal >= totalPlayers - wolfTotal) {
      wx.showToast({ title: '请确保至少 4 人且好人数多于狼人数', icon: 'none' });
      return;
    }
    vibrate('medium');

    const pool = [];
    ROLE_DEFS.forEach((r) => {
      for (let i = 0; i < (roleCounts[r.id] || 0); i += 1) pool.push(r.id);
    });
    const shuffled = shuffleArray(pool);
    const players = shuffled.map((roleId, idx) => {
      const def = ROLE_MAP[roleId];
      return {
        seat: idx + 1,
        avatar: PLAYER_AVATARS[idx % PLAYER_AVATARS.length],
        roleId,
        roleName: def.name,
        roleIcon: def.icon,
        roleTip: def.tip,
        camp: def.camp,
        alive: true,
        deathReason: '',
      };
    });

    this.setData({
      phase: 'reveal',
      players,
      revealIndex: 0,
      currentPlayer: players[0],
      cardFlipped: false,
      day: 1,
      lastGuardedSeat: 0,
      witchHasSave: true,
      witchHasPoison: true,
      judgeReveal: false,
      logs: [],
    });
  },

  onTapReveal() {
    if (!this.data.cardFlipped) {
      vibrate('medium');
      this.setData({ cardFlipped: true });
      return;
    }
    vibrate('light');
    const nextIdx = this.data.revealIndex + 1;
    if (nextIdx >= this.data.players.length) {
      this.beginNight(1);
    } else {
      this.setData({
        revealIndex: nextIdx,
        currentPlayer: this.data.players[nextIdx],
        cardFlipped: false,
      });
    }
  },

  beginNight(dayNum) {
    const { players } = this.data;
    const hasRole = (rid) => players.some((p) => p.roleId === rid);
    const steps = [];
    if (hasRole('guard')) steps.push('guard');
    steps.push('wolf');
    if (hasRole('witch')) steps.push('witch');
    if (hasRole('seer')) steps.push('seer');

    this.setData({
      phase: 'night',
      day: dayNum,
      nightSteps: steps,
      nightStepIdx: 0,
      nightGuardSeat: 0,
      nightKillSeat: 0,
      nightWitchSaved: false,
      nightPoisonSeat: 0,
      nightSelectedSeat: 0,
    });
    this.applyNightStep(0);
  },

  applyNightStep(idx) {
    const role = this.data.nightSteps[idx];
    const scripts = {
      guard: {
        title: '守卫请睁眼',
        desc: `请选择今晚要守护的座位（上夜守护了 ${this.data.lastGuardedSeat || '无'} 号，不可连续两夜守同一人）。`,
      },
      wolf: {
        title: '狼人请睁眼',
        desc: '狼人同伴互相确认，并共同点选今晚要袭击的目标座位。',
      },
      witch: {
        title: '女巫请睁眼',
        desc: '可选择使用解药救人、使用毒药毒杀一名存活玩家，或本夜不用药。',
      },
      seer: {
        title: '预言家请睁眼',
        desc: '请点选今晚要查验的玩家座位，点击确认后将立即显示其好坏阵营！',
      },
    };
    const s = scripts[role] || { title: '夜晚行动', desc: '' };
    this.setData({
      nightStepIdx: idx,
      currentNightRole: role,
      nightStepTitle: s.title,
      nightStepDesc: s.desc,
      nightSelectedSeat: 0,
    });
  },

  onPickNightSeat(e) {
    const seat = Number(e.currentTarget.dataset.seat);
    const p = this.data.players.find((x) => x.seat === seat);
    if (!p || !p.alive) return;
    if (this.data.currentNightRole === 'guard' && seat === this.data.lastGuardedSeat) {
      wx.showToast({ title: '不能连续两夜守护同一个人', icon: 'none' });
      return;
    }
    if (this.data.currentNightRole === 'witch' && !this.data.witchHasPoison) {
      wx.showToast({ title: '毒药已用完，请点解药或跳过', icon: 'none' });
      return;
    }
    vibrate();
    this.setData({ nightSelectedSeat: seat });
  },

  onWitchSave() {
    if (!this.data.witchHasSave || !this.data.nightKillSeat) return;
    vibrate('medium');
    this.setData({
      nightWitchSaved: true,
      witchHasSave: false,
    });
    this.advanceNightStep();
  },

  onNightSkip() {
    vibrate();
    this.advanceNightStep();
  },

  onConfirmNightStep() {
    const role = this.data.currentNightRole;
    const seat = this.data.nightSelectedSeat;
    if (!seat) {
      wx.showToast({ title: '请先点选目标座位，或点左下角跳过', icon: 'none' });
      return;
    }
    vibrate('medium');

    if (role === 'guard') {
      this.setData({ nightGuardSeat: seat });
      this.advanceNightStep();
      return;
    }
    if (role === 'wolf') {
      this.setData({ nightKillSeat: seat });
      this.advanceNightStep();
      return;
    }
    if (role === 'witch') {
      this.setData({ nightPoisonSeat: seat, witchHasPoison: false });
      this.advanceNightStep();
      return;
    }
    if (role === 'seer') {
      const target = this.data.players.find((p) => p.seat === seat);
      const isWolf = target && target.camp === 'wolf';
      wx.showModal({
        title: `🔮 查验结果：${seat} 号玩家`,
        content: isWolf ? '🐺 TA 是【狼人】阵营！' : '👍 TA 是【好人】阵营！',
        showCancel: false,
        confirmText: '看清了，闭眼',
        success: () => this.advanceNightStep(),
      });
    }
  },

  advanceNightStep() {
    const next = this.data.nightStepIdx + 1;
    if (next < this.data.nightSteps.length) {
      this.applyNightStep(next);
    } else {
      this.settleDawn();
    }
  },

  settleDawn() {
    const {
      players,
      day,
      nightGuardSeat,
      nightKillSeat,
      nightWitchSaved,
      nightPoisonSeat,
      logs,
    } = this.data;

    const deadSeats = new Set();
    // 狼刀结算（同守同救仍按常规规则护住/若未救未守则倒牌）
    if (nightKillSeat) {
      const guarded = nightGuardSeat === nightKillSeat;
      if (!guarded && !nightWitchSaved) {
        deadSeats.add(nightKillSeat);
      }
    }
    if (nightPoisonSeat) {
      deadSeats.add(nightPoisonSeat);
    }

    let hunterAlert = '';
    const nextPlayers = players.map((p) => {
      if (!deadSeats.has(p.seat)) return p;
      const poisoned = p.seat === nightPoisonSeat;
      if (p.roleId === 'hunter' && !poisoned) {
        hunterAlert = `🔫 提示：${p.seat}号猎人倒牌，请确认是否发动开枪带人技能！`;
      }
      return {
        ...p,
        alive: false,
        deathReason: poisoned ? `第${day}夜被毒` : `第${day}夜倒牌`,
      };
    });

    const deadList = Array.from(deadSeats).sort((a, b) => a - b);
    const dawnMessage =
      deadList.length === 0
        ? '昨晚是平安夜，无人出局！'
        : `昨晚出局的是：${deadList.map((s) => `${s}号`).join('、')} 玩家！`;

    const nextLogs = [...logs, `第 ${day} 夜：${dawnMessage}`];
    this.setData({
      players: nextPlayers,
      lastGuardedSeat: nightGuardSeat,
      dawnMessage,
      hunterAlert,
      logs: nextLogs,
    });

    if (!this.checkWerewolfWin(nextPlayers)) {
      this.setData({ phase: 'day' });
    }
  },

  onTapDayPlayer(e) {
    const seat = Number(e.currentTarget.dataset.seat);
    const p = this.data.players.find((x) => x.seat === seat);
    if (!p || !p.alive) return;
    vibrate();

    wx.showModal({
      title: `白天投票放逐 ${seat} 号？`,
      content: `确认将 ${seat} 号玩家移出局（如为白痴可免死一次）。`,
      confirmColor: '#f43f5e',
      success: (res) => {
        if (!res.confirm) return;
        const { players, day, logs } = this.data;
        const nextPlayers = players.map((item) =>
          item.seat === seat ? { ...item, alive: false, deathReason: `第${day}天放逐` } : item,
        );
        const nextLogs = [...logs, `第 ${day} 天白天：${seat} 号玩家被投票放逐`];
        this.setData({ players: nextPlayers, logs: nextLogs });

        if (!this.checkWerewolfWin(nextPlayers)) {
          wx.showModal({
            title: `${seat} 号已放逐`,
            content:
              p.roleId === 'hunter'
                ? '🔫 该玩家是猎人！若开枪带人，可在下方再点目标放逐，或直接进入下一夜。'
                : '胜负未分，准备进入下一夜！',
            confirmText: '进入下一夜',
            cancelText: '留在白天',
            success: (r2) => {
              if (r2.confirm) this.beginNight(day + 1);
            },
          });
        }
      },
    });
  },

  checkWerewolfWin(players) {
    const wolves = players.filter((p) => p.alive && p.camp === 'wolf').length;
    const villagers = players.filter((p) => p.alive && p.camp === 'villager').length;
    const gods = players.filter((p) => p.alive && p.camp === 'god').length;
    const hasVillagersInGame = players.some((p) => p.camp === 'villager');
    const hasGodsInGame = players.some((p) => p.camp === 'god');

    if (wolves === 0) {
      this.setData({
        phase: 'result',
        winner: 'good',
        winTitle: '好人阵营获胜！',
        winReason: '所有狼人已被放逐出局，村庄恢复了和平！',
      });
      return true;
    }

    const sideWin =
      this.data.winRule === 'side' &&
      ((hasVillagersInGame && villagers === 0) || (hasGodsInGame && gods === 0));
    const allWin = villagers + gods === 0;

    if (sideWin || allWin) {
      this.setData({
        phase: 'result',
        winner: 'wolf',
        winTitle: '狼人阵营获胜！',
        winReason: sideWin ? '狼人达成屠边条件，拿下本局胜利！' : '所有好人已出局，狼人获胜！',
      });
      return true;
    }
    return false;
  },

  onToggleJudgeReveal() {
    vibrate();
    this.setData({ judgeReveal: !this.data.judgeReveal });
  },

  onEnterNextNight() {
    vibrate('medium');
    this.beginNight(this.data.day + 1);
  },

  onForceEnd() {
    wx.showModal({
      title: '提前亮牌复盘？',
      content: '将立即结束本局并公布所有玩家的真实身份。',
      success: (res) => {
        if (!res.confirm) return;
        this.setData({
          phase: 'result',
          winner: 'good',
          winTitle: '本局已提前亮牌',
          winReason: '法官提前结束了本局游戏，以下是全员身份复盘。',
        });
      },
    });
  },

  onResetSetup() {
    this.setData({ phase: 'setup' });
  },
});
