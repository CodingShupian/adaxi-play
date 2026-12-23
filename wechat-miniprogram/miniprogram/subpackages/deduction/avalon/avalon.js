const { PLAYER_AVATARS, shuffleArray } = require('../../../utils/engine');
const { loadProfile, saveProfile, vibrate } = require('../../../utils/storage');
const { callRoomAction, stashPendingRoom } = require('../../../utils/cloud');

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
  5: {
    roles: ['merlin', 'percival', 'servant', 'morgana', 'assassin'],
    quests: [2, 3, 2, 3, 3],
  },
  6: {
    roles: ['merlin', 'percival', 'servant', 'servant', 'morgana', 'assassin'],
    quests: [2, 3, 4, 3, 4],
  },
  7: {
    roles: ['merlin', 'percival', 'servant', 'servant', 'morgana', 'assassin', 'oberon'],
    quests: [2, 3, 3, 4, 4],
  },
  8: {
    roles: ['merlin', 'percival', 'servant', 'servant', 'servant', 'morgana', 'assassin', 'minion'],
    quests: [3, 4, 4, 5, 5],
  },
  9: {
    roles: ['merlin', 'percival', 'servant', 'servant', 'servant', 'servant', 'morgana', 'assassin', 'mordred'],
    quests: [3, 4, 4, 5, 5],
  },
  10: {
    roles: ['merlin', 'percival', 'servant', 'servant', 'servant', 'servant', 'morgana', 'assassin', 'mordred', 'oberon'],
    quests: [3, 4, 4, 5, 5],
  },
};

function computeVisionText(player, allPlayers) {
  const seatStr = (list) => list.map((p) => `${p.seat}号`).join('、') || '无';

  if (player.roleId === 'merlin') {
    const evils = allPlayers.filter((p) => p.camp === 'evil' && p.roleId !== 'mordred');
    return `你看到的红方坏人有：${seatStr(evils)}（注意：不要暴露自己是梅林，小心刺客！）`;
  }
  if (player.roleId === 'percival') {
    const pair = allPlayers.filter((p) => p.roleId === 'merlin' || p.roleId === 'morgana');
    return `以下两人中有一位是真梅林、一位是假梅林莫甘娜：${seatStr(pair)}，请保护真梅林！`;
  }
  if (player.roleId === 'servant') {
    return '你是忠臣，没有特殊视野。请通过逻辑推理与投票找出可靠队友完成任务！';
  }
  if (player.roleId === 'oberon') {
    return '你是孤狼坏人奥伯伦：你不知道红方队友是谁，队友也不知道你。伺机破坏任务吧！';
  }
  // 其他红方成员互认（不含奥伯伦）
  const mates = allPlayers.filter(
    (p) => p.camp === 'evil' && p.roleId !== 'oberon' && p.seat !== player.seat,
  );
  return `你的红方队友是：${seatStr(mates)}。携手隐藏身份并破坏 3 轮任务（或终局刺杀梅林）！`;
}

Page({
  data: {
    playMode: 'local',
    profileName: '玩家',
    profileAvatar: '🦊',
    avatars: PLAYER_AVATARS,
    roomCodeInput: '',
    creatingRoom: false,
    joiningRoom: false,
    phase: 'setup', // setup | reveal | team | quest_vote | assassinate | result
    countOptions: [5, 6, 7, 8, 9, 10],
    playerCount: 6,
    goodRoles: [],
    evilRoles: [],
    goodRolesText: '',
    evilRolesText: '',
    questSizesText: '',
    players: [],
    revealIndex: 0,
    currentPlayer: null,
    cardFlipped: false,
    quests: [],
    questIndex: 0,
    goodWins: 0,
    evilWins: 0,
    leaderSeat: 1,
    requiredTeamSize: 2,
    selectedSeats: [],
    teamMembers: [],
    voteCursor: 0,
    currentVoter: null,
    voterUnlocked: false,
    failVotesCount: 0,
    assassinSeat: 0,
    winner: '',
    winTitle: '',
    winReason: '',
  },

  onLoad() {
    this.syncSetupPreview(6);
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
    if (String(name || '').trim()) saveProfile({ name, avatar: this.data.profileAvatar });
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
      const res = await callRoomAction('avJoinRoom', { roomCode: code, name: saved.name, avatar: saved.avatar });
      if (res.room) stashPendingRoom(res.room, res.openId);
      wx.navigateTo({
        url: `/subpackages/deduction/online-deduction/online-deduction?game=avalon&roomId=${res.roomId}&code=${res.roomCode}`,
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
      const res = await callRoomAction('avCreateRoom', { roomCode: rawCode, name: saved.name, avatar: saved.avatar });
      if (res.room) stashPendingRoom(res.room, res.openId);
      wx.navigateTo({
        url: `/subpackages/deduction/online-deduction/online-deduction?game=avalon&roomId=${res.roomId}&code=${res.roomCode}`,
      });
    } catch (err) {
      if (err && err.code === 'ROOM_EXISTS_LOBBY' && err.roomCode) {
        wx.showModal({
          title: `房间 ${err.roomCode} 已在等待中`,
          content: '该 4 位房间号已经有人创建了「阿瓦隆」等待大厅，是否直接加入？',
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

  syncSetupPreview(count) {
    const preset = AVALON_PRESETS[count];
    const goodRoles = preset.roles.filter((id) => AVALON_ROLES[id].camp === 'good');
    const evilRoles = preset.roles.filter((id) => AVALON_ROLES[id].camp === 'evil');
    this.setData({
      playerCount: count,
      goodRoles,
      evilRoles,
      goodRolesText: goodRoles.map((id) => AVALON_ROLES[id].name).join('、'),
      evilRolesText: evilRoles.map((id) => AVALON_ROLES[id].name).join('、'),
      questSizesText: preset.quests.join(' → '),
    });
  },

  onPickCount(e) {
    vibrate();
    this.syncSetupPreview(Number(e.currentTarget.dataset.count));
  },

  onStartDeal() {
    vibrate('medium');
    const n = this.data.playerCount;
    const preset = AVALON_PRESETS[n];
    const shuffled = shuffleArray(preset.roles);

    const rawPlayers = shuffled.map((roleId, idx) => {
      const def = AVALON_ROLES[roleId];
      return {
        seat: idx + 1,
        avatar: PLAYER_AVATARS[idx % PLAYER_AVATARS.length],
        roleId,
        roleName: def.name,
        icon: def.icon,
        camp: def.camp,
        selected: false,
      };
    });

    const players = rawPlayers.map((p) => ({
      ...p,
      visionText: computeVisionText(p, rawPlayers),
    }));

    const quests = preset.quests.map((size, idx) => ({
      idx,
      size,
      twoFails: n >= 7 && idx === 3,
      status: 'pending', // pending | good | evil
    }));

    const firstLeader = Math.floor(Math.random() * n) + 1;
    const assassin = players.find((p) => p.roleId === 'assassin');

    this.setData({
      phase: 'reveal',
      players,
      revealIndex: 0,
      currentPlayer: players[0],
      cardFlipped: false,
      quests,
      questIndex: 0,
      goodWins: 0,
      evilWins: 0,
      leaderSeat: firstLeader,
      requiredTeamSize: quests[0].size,
      selectedSeats: [],
      assassinSeat: assassin ? assassin.seat : 1,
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
      this.setData({ phase: 'team', cardFlipped: false });
    } else {
      this.setData({
        revealIndex: nextIdx,
        currentPlayer: this.data.players[nextIdx],
        cardFlipped: false,
      });
    }
  },

  onNextLeader() {
    vibrate();
    const next = (this.data.leaderSeat % this.data.players.length) + 1;
    this.setData({ leaderSeat: next });
  },

  onToggleTeamSeat(e) {
    const seat = Number(e.currentTarget.dataset.seat);
    const set = new Set(this.data.selectedSeats);
    if (set.has(seat)) {
      set.delete(seat);
    } else {
      if (set.size >= this.data.requiredTeamSize) {
        wx.showToast({ title: `本轮最多选 ${this.data.requiredTeamSize} 名队员`, icon: 'none' });
        return;
      }
      set.add(seat);
    }
    vibrate();
    const selectedSeats = Array.from(set).sort((a, b) => a - b);
    const players = this.data.players.map((p) => ({ ...p, selected: set.has(p.seat) }));
    this.setData({ selectedSeats, players });
  },

  onLaunchQuest() {
    if (this.data.selectedSeats.length !== this.data.requiredTeamSize) {
      wx.showToast({ title: `请选满 ${this.data.requiredTeamSize} 名出征队员`, icon: 'none' });
      return;
    }
    vibrate('medium');
    const teamMembers = this.data.selectedSeats.map((s) =>
      this.data.players.find((p) => p.seat === s),
    );
    this.setData({
      phase: 'quest_vote',
      teamMembers,
      voteCursor: 0,
      currentVoter: teamMembers[0],
      voterUnlocked: false,
      failVotesCount: 0,
    });
  },

  onUnlockVoter() {
    vibrate();
    this.setData({ voterUnlocked: true });
  },

  onCastMissionVote(e) {
    const ok = e.currentTarget.dataset.ok === '1';
    const voter = this.data.currentVoter;
    if (!ok && voter.camp === 'good') {
      wx.showToast({ title: '蓝方好人只能投任务成功！', icon: 'none' });
      return;
    }
    vibrate('medium');
    const nextFails = this.data.failVotesCount + (ok ? 0 : 1);
    const nextCursor = this.data.voteCursor + 1;

    if (nextCursor < this.data.teamMembers.length) {
      this.setData({
        failVotesCount: nextFails,
        voteCursor: nextCursor,
        currentVoter: this.data.teamMembers[nextCursor],
        voterUnlocked: false,
      });
      return;
    }

    // 结算本轮任务
    const qIdx = this.data.questIndex;
    const quest = this.data.quests[qIdx];
    const neededFails = quest.twoFails ? 2 : 1;
    const failed = nextFails >= neededFails;
    const nextQuests = this.data.quests.map((q, i) =>
      i === qIdx ? { ...q, status: failed ? 'evil' : 'good' } : q,
    );
    const goodWins = this.data.goodWins + (failed ? 0 : 1);
    const evilWins = this.data.evilWins + (failed ? 1 : 0);

    const summaryTitle = failed ? `❌ 第 ${qIdx + 1} 轮任务失败！` : `✅ 第 ${qIdx + 1} 轮任务成功！`;
    const summaryContent = `共出现 ${nextFails} 张「失败」票（本轮需 ${neededFails} 张失败才算破坏）。\n当前比分：蓝方 ${goodWins} : ${evilWins} 红方`;

    wx.showModal({
      title: summaryTitle,
      content: summaryContent,
      showCancel: false,
      confirmText: '继续',
      success: () => {
        if (evilWins >= 3) {
          this.setData({
            quests: nextQuests,
            goodWins,
            evilWins,
            phase: 'result',
            winner: 'evil',
            winTitle: '红方破坏 3 轮任务，邪恶获胜！',
            winReason: '红方成功干扰了三次关键任务，夺取了最终胜利！',
          });
          return;
        }
        if (goodWins >= 3) {
          this.setData({
            quests: nextQuests,
            goodWins,
            evilWins,
            phase: 'assassinate',
          });
          return;
        }
        const nextQIdx = qIdx + 1;
        const nextLeader = (this.data.leaderSeat % this.data.players.length) + 1;
        const cleanPlayers = this.data.players.map((p) => ({ ...p, selected: false }));
        this.setData({
          quests: nextQuests,
          goodWins,
          evilWins,
          questIndex: nextQIdx,
          leaderSeat: nextLeader,
          requiredTeamSize: nextQuests[nextQIdx].size,
          selectedSeats: [],
          players: cleanPlayers,
          phase: 'team',
        });
      },
    });
  },

  onAssassinateTarget(e) {
    const seat = Number(e.currentTarget.dataset.seat);
    const target = this.data.players.find((p) => p.seat === seat);
    if (!target) return;
    vibrate('heavy');
    const hitMerlin = target.roleId === 'merlin';
    this.setData({
      phase: 'result',
      winner: hitMerlin ? 'evil' : 'good',
      winTitle: hitMerlin ? '🗡️ 刺客精准刺杀梅林，红方翻盘获胜！' : '🏆 刺杀落空，蓝方正义获胜！',
      winReason: hitMerlin
        ? `刺客准确锁定了 ${seat} 号就是真梅林，红方实现惊天逆转！`
        : `${seat} 号其实是「${target.roleName}」，梅林安全隐身，蓝方夺冠！`,
    });
  },

  onForceReveal() {
    wx.showModal({
      title: '提前亮牌复盘？',
      content: '将直接结束本局并公开所有玩家身份。',
      success: (res) => {
        if (!res.confirm) return;
        this.setData({
          phase: 'result',
          winner: 'good',
          winTitle: '本局已提前亮牌',
          winReason: '以下是全员阿瓦隆身份复盘。',
        });
      },
    });
  },

  onBackSetup() {
    this.setData({ phase: 'setup' });
  },
});
