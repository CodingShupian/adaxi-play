const { PLAYER_AVATARS } = require('../../../utils/engine');
const { loadProfile, saveProfile, vibrate } = require('../../../utils/storage');
const { callRoomAction, createRoomSync, consumePendingRoom } = require('../../../utils/cloud');
const { SPYFALL_LOCATIONS } = require('../data/spyfall-locations');

const GAME_META = {
  werewolf: { name: '狼人杀', icon: '🐺', prefix: 'ww', minPlayers: 4 },
  spyfall: { name: '间谍危机', icon: '🗺️', prefix: 'sf', minPlayers: 3 },
  avalon: { name: '阿瓦隆', icon: '⚔️', prefix: 'av', minPlayers: 5 },
};

const WW_ROLE_DEFS = [
  { id: 'wolf', name: '狼人', icon: '🐺' },
  { id: 'wolfKing', name: '白狼王', icon: '👑' },
  { id: 'villager', name: '平民', icon: '🛡️' },
  { id: 'seer', name: '预言家', icon: '🔮' },
  { id: 'witch', name: '女巫', icon: '🧪' },
  { id: 'hunter', name: '猎人', icon: '🔫' },
  { id: 'guard', name: '守卫', icon: '🛡️' },
  { id: 'idiot', name: '白痴', icon: '🃏' },
];

const WW_NIGHT_SCRIPTS = {
  guard: { title: '守卫请睁眼', desc: '请守卫在自己手机上选择今晚守护的玩家（不可连守同一人）。' },
  wolf: { title: '狼人请睁眼', desc: '请狼人阵营在手机上点选今晚袭击的目标座位。' },
  witch: { title: '女巫请睁眼', desc: '请女巫查看今晚倒牌情况，选择使用解药、毒药或跳过。' },
  seer: { title: '预言家请睁眼', desc: '请预言家点选要查验的玩家，查验结果仅显示在预言家手机上。' },
};

const AV_PREVIEW_TEXT = {
  5: { goodText: '梅林、派西维尔、忠臣', evilText: '莫甘娜、刺客' },
  6: { goodText: '梅林、派西维尔、忠臣×2', evilText: '莫甘娜、刺客' },
  7: { goodText: '梅林、派西维尔、忠臣×2', evilText: '莫甘娜、刺客、奥伯伦' },
  8: { goodText: '梅林、派西维尔、忠臣×3', evilText: '莫甘娜、刺客、爪牙' },
  9: { goodText: '梅林、派西维尔、忠臣×4', evilText: '莫甘娜、刺客、莫德雷德' },
  10: { goodText: '梅林、派西维尔、忠臣×4', evilText: '莫甘娜、刺客、莫德雷德、奥伯伦' },
};

function autoWwCounts(n) {
  const c = Math.max(4, Math.min(16, Number(n) || 6));
  if (c === 4) return { wolf: 1, wolfKing: 0, villager: 2, seer: 1, witch: 0, hunter: 0, guard: 0, idiot: 0 };
  if (c === 5) return { wolf: 1, wolfKing: 0, villager: 2, seer: 1, witch: 1, hunter: 0, guard: 0, idiot: 0 };
  if (c === 6) return { wolf: 2, wolfKing: 0, villager: 2, seer: 1, witch: 1, hunter: 0, guard: 0, idiot: 0 };
  if (c === 7) return { wolf: 2, wolfKing: 0, villager: 2, seer: 1, witch: 1, hunter: 1, guard: 0, idiot: 0 };
  if (c === 8) return { wolf: 2, wolfKing: 0, villager: 3, seer: 1, witch: 1, hunter: 1, guard: 0, idiot: 0 };
  if (c === 9) return { wolf: 3, wolfKing: 0, villager: 3, seer: 1, witch: 1, hunter: 1, guard: 0, idiot: 0 };
  if (c === 10) return { wolf: 3, wolfKing: 0, villager: 3, seer: 1, witch: 1, hunter: 1, guard: 1, idiot: 0 };
  if (c === 11) return { wolf: 3, wolfKing: 0, villager: 4, seer: 1, witch: 1, hunter: 1, guard: 1, idiot: 0 };
  if (c === 12) return { wolf: 4, wolfKing: 0, villager: 4, seer: 1, witch: 1, hunter: 1, guard: 0, idiot: 1 };
  const wolves = Math.min(5, Math.floor(c / 3));
  return { wolf: wolves, wolfKing: 0, villager: Math.max(1, c - wolves - 4), seer: 1, witch: 1, hunter: 1, guard: 1, idiot: 0 };
}

Page({
  data: {
    game: 'werewolf',
    gameName: '狼人杀',
    gameIcon: '🐺',
    roomId: '',
    roomCode: '',
    myOpenId: '',
    room: null,
    isHost: false,
    loadingText: '正在连接联机房间...',
    actionLoading: false,
    canStartGame: false,
    startBlockedText: '等待更多玩家',
    viewedCount: 0,
    myCard: null,
    cardOpen: false,
    myWolfMatesText: '',
    displayPlayers: [],
    aliveCount: 0,
    votedCount: 0,
    haveIVoted: false,
    // 狼人杀专用
    wwRoleDefs: WW_ROLE_DEFS,
    wwRoleSummary: { wolfTotal: 0, godTotal: 0, villagerTotal: 0, total: 0 },
    wwNightStepTitle: '',
    wwNightStepDesc: '',
    wwNightInfo: { canAct: false },
    wwTiedText: '',
    selectedTargetOpenId: '',
    // 间谍危机专用
    sfLocations: SPYFALL_LOCATIONS.map((l) => ({ ...l, crossed: false })),
    showSfGuessModal: false,
    showSfAccuseModal: false,
    // 阿瓦隆专用
    avPreview: null,
    avLeaderName: '',
    avCanLead: false,
    avReqSize: 2,
    avAmIOnTeam: false,
    avVotedCount: 0,
    // 个人昵称弹窗
    avatars: PLAYER_AVATARS,
    showProfileModal: false,
    editName: '',
    editAvatar: '🦊',
  },

  roomSync: null,
  cardFetched: false,
  lastNightKey: '',

  async onLoad(options) {
    const game = GAME_META[options.game] ? options.game : 'werewolf';
    const meta = GAME_META[game];
    wx.setNavigationBarTitle({ title: `${meta.name} · 联机房间` });
    this.setData({ game, gameName: meta.name, gameIcon: meta.icon });

    const roomId = options.roomId || '';
    const code = options.code || '';

    try {
      const profile = loadProfile();
      if (roomId) {
        const pending = consumePendingRoom(roomId);
        if (pending && pending.room) {
          this.setData({
            roomId,
            roomCode: pending.room.roomCode || code,
            myOpenId: pending.openId || '',
          });
          this.applySnapshot(pending.room);
          if (!pending.openId) {
            callRoomAction('whoami')
              .then((me) => {
                if (me && me.openId) {
                  this.setData({ myOpenId: me.openId });
                  if (this.data.room) this.applySnapshot(this.data.room);
                }
              })
              .catch(() => {});
          }
          this.startWatching(roomId);
          return;
        }

        const res = await callRoomAction('getRoom', { roomId });
        this.setData({
          roomId,
          roomCode: (res.room && res.room.roomCode) || code,
          myOpenId: res.openId || '',
        });
        if (res.room) this.applySnapshot(res.room);
        this.startWatching(roomId);
      } else if (code) {
        const joinRes = await callRoomAction(`${meta.prefix}JoinRoom`, {
          roomCode: code,
          name: profile.name,
          avatar: profile.avatar,
        });
        this.setData({ roomId: joinRes.roomId, roomCode: joinRes.roomCode, myOpenId: joinRes.openId });
        if (joinRes.room) this.applySnapshot(joinRes.room);
        this.startWatching(joinRes.roomId);
      } else {
        this.setData({ loadingText: '房间参数无效，请返回重试' });
      }
    } catch (err) {
      this.setData({ loadingText: err.message || '连接房间失败' });
      wx.showModal({
        title: '无法进入房间',
        content: err.message || '请确认微信云开发已配置',
        showCancel: false,
        success: () => wx.navigateBack(),
      });
    }
  },

  onShow() {
    if (this.roomSync) this.roomSync.resume();
  },

  onHide() {
    if (this.roomSync) this.roomSync.pause();
  },

  onUnload() {
    this.stopWatching();
  },

  noop() {},

  startWatching(roomId) {
    this.stopWatching();
    this.roomSync = createRoomSync(roomId, {
      onChange: (doc) => this.applySnapshot(doc),
      onError: (err) => console.warn('[DeductionOnline] sync error:', err),
    });
  },

  stopWatching() {
    if (this.roomSync) {
      this.roomSync.stop();
      this.roomSync = null;
    }
  },

  refreshRoom() {
    if (this.roomSync) this.roomSync.refreshNow();
  },

  applySnapshot(room) {
    if (!room) return;
    if (room.status === 'closed') {
      wx.showModal({
        title: '房间已关闭',
        content: '所有玩家均已离开房间。',
        showCancel: false,
        success: () => wx.reLaunch({ url: '/pages/home/home' }),
      });
      return;
    }

    const game = room.gameType && GAME_META[room.gameType] ? room.gameType : this.data.game;
    const meta = GAME_META[game];
    const myOpenId = this.data.myOpenId;
    const isHost = room.hostOpenId === myOpenId;
    const players = room.players || [];
    const me = players.find((p) => p.openId === myOpenId);
    const viewedCount = players.filter((p) => p.hasViewed).length;
    const haveIVoted = Boolean(me && me.hasVoted);

    // 开局资格校验
    let canStartGame = players.length >= meta.minPlayers;
    let startBlockedText = `至少需 ${meta.minPlayers} 人开局（当前 ${players.length} 人）`;
    if (game === 'avalon' && players.length > 10) {
      canStartGame = false;
      startBlockedText = '阿瓦隆最多支持 10 人';
    }

    // 狼人杀统计
    const rc = (room.config && room.config.roleCounts) || {};
    const wwRoleSummary = {
      wolfTotal: (rc.wolf || 0) + (rc.wolfKing || 0),
      godTotal: (rc.seer || 0) + (rc.witch || 0) + (rc.hunter || 0) + (rc.guard || 0) + (rc.idiot || 0),
      villagerTotal: rc.villager || 0,
      total: 0,
    };
    wwRoleSummary.total = wwRoleSummary.wolfTotal + wwRoleSummary.godTotal + wwRoleSummary.villagerTotal;

    const nightScript = WW_NIGHT_SCRIPTS[room.currentNightRole] || { title: '夜晚行动', desc: '' };
    const alivePlayers = players.filter((p) => p.alive !== false);
    const votedCount = alivePlayers.filter((p) => p.hasVoted).length;
    const amIAlive = Boolean(me && me.alive !== false);

    // 阿瓦隆状态
    const selectedSet = new Set(room.selectedOpenIds || []);
    const leader = players.find((p) => p.seat === room.leaderSeat);
    const avCanLead = Boolean(isHost || (leader && leader.openId === myOpenId));
    const avReqSize = room.quests && room.quests[room.questIndex] ? room.quests[room.questIndex].size : 2;
    const avAmIOnTeam = selectedSet.has(myOpenId);
    const avVotedCount = players.filter((p) => selectedSet.has(p.openId) && p.hasVoted).length;

    const displayPlayers = players.map((p) => ({
      ...p,
      isSelected: selectedSet.has(p.openId),
      canVoteTarget:
        game === 'werewolf' &&
        room.phase === 'voting' &&
        amIAlive &&
        !haveIVoted &&
        p.alive &&
        p.openId !== myOpenId,
    }));

    const wwTiedText =
      room.lastVoteSummary && Array.isArray(room.lastVoteSummary.tiedNames)
        ? room.lastVoteSummary.tiedNames.join(' / ')
        : '';

    if (room.status === 'lobby') {
      this.cardFetched = false;
      this.lastNightKey = '';
      if (this.data.myCard) this.setData({ myCard: null, cardOpen: false, myWolfMatesText: '' });
    } else if (room.status === 'playing' && !this.cardFetched) {
      this.cardFetched = true;
      this.fetchMyCardSilent(meta.prefix);
    }

    if (game === 'werewolf' && room.status === 'playing' && room.phase === 'night') {
      const nKey = `${room.day}_${room.nightStepIdx}_${room.currentNightRole}`;
      if (nKey !== this.lastNightKey) {
        this.lastNightKey = nKey;
        this.setData({ selectedTargetOpenId: '' });
        this.fetchWwNightInfo();
      }
    }

    this.setData({
      game,
      gameName: meta.name,
      gameIcon: meta.icon,
      room,
      roomCode: room.roomCode,
      isHost,
      canStartGame,
      startBlockedText,
      viewedCount,
      displayPlayers,
      aliveCount: alivePlayers.length,
      votedCount,
      haveIVoted,
      wwRoleSummary,
      wwNightStepTitle: nightScript.title,
      wwNightStepDesc: nightScript.desc,
      wwTiedText,
      avPreview: AV_PREVIEW_TEXT[players.length] || null,
      avLeaderName: leader ? `${leader.seat}号 ${leader.name}` : `${room.leaderSeat}号`,
      avCanLead,
      avReqSize,
      avAmIOnTeam,
      avVotedCount,
    });
  },

  async fetchMyCardSilent(prefix) {
    try {
      const res = await callRoomAction(`${prefix}GetMyCard`, { roomId: this.data.roomId });
      const card = res.card;
      const matesText =
        card && Array.isArray(card.teammates)
          ? card.teammates.map((m) => `${m.seat}号 ${m.name}`).join('、')
          : '';
      this.setData({ myCard: card, myWolfMatesText: matesText });
    } catch (e) {
      this.cardFetched = false;
    }
  },

  async fetchWwNightInfo() {
    try {
      const res = await callRoomAction('wwGetNightInfo', { roomId: this.data.roomId });
      this.setData({ wwNightInfo: res || { canAct: false } });
    } catch (e) {
      this.setData({ wwNightInfo: { canAct: false } });
    }
  },

  async onToggleMyCard() {
    vibrate('light');
    if (!this.data.myCard) {
      const prefix = GAME_META[this.data.game].prefix;
      try {
        const res = await callRoomAction(`${prefix}GetMyCard`, { roomId: this.data.roomId });
        const card = res.card;
        const matesText =
          card && Array.isArray(card.teammates)
            ? card.teammates.map((m) => `${m.seat}号 ${m.name}`).join('、')
            : '';
        this.setData({ myCard: card, myWolfMatesText: matesText, cardOpen: true });
      } catch (err) {
        wx.showToast({ title: err.message || '获取身份牌失败', icon: 'none' });
      }
      return;
    }
    this.setData({ cardOpen: !this.data.cardOpen });
  },

  onCopyCode() {
    vibrate();
    wx.setClipboardData({
      data: this.data.roomCode,
      success: () => wx.showToast({ title: '房间号已复制', icon: 'success' }),
    });
  },

  // ===== 改名与头像 =====
  onOpenProfileModal() {
    vibrate();
    const p = loadProfile();
    this.setData({ showProfileModal: true, editName: p.name, editAvatar: p.avatar });
  },

  onCloseModals() {
    this.setData({ showProfileModal: false, showSfGuessModal: false, showSfAccuseModal: false });
  },

  onEditNameInput(e) {
    this.setData({ editName: e.detail.value });
  },

  onPickAvatar(e) {
    vibrate();
    this.setData({ editAvatar: e.currentTarget.dataset.avatar });
  },

  async onSaveProfile() {
    const name = String(this.data.editName || '').trim();
    if (!name) {
      wx.showToast({ title: '请输入玩家名称', icon: 'none' });
      return;
    }
    const saved = saveProfile({ name, avatar: this.data.editAvatar });
    const prefix = GAME_META[this.data.game].prefix;
    try {
      await callRoomAction(`${prefix}UpdateProfile`, {
        roomId: this.data.roomId,
        name: saved.name,
        avatar: saved.avatar,
      });
      this.setData({ showProfileModal: false });
      this.refreshRoom();
      wx.showToast({ title: '名称已更新', icon: 'success' });
    } catch (err) {
      wx.showToast({ title: err.message || '保存失败', icon: 'none' });
    }
  },

  // ===== 大厅配置与开局 =====
  async onWwAutoRoles() {
    if (!this.data.isHost || !this.data.room) return;
    vibrate();
    const roleCounts = autoWwCounts(this.data.room.players.length);
    try {
      await callRoomAction('wwUpdateConfig', {
        roomId: this.data.roomId,
        config: { roleCounts, manualRoles: false },
      });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onWwAdjustRole(e) {
    if (!this.data.isHost || !this.data.room) return;
    const { id, delta } = e.currentTarget.dataset;
    const nextCounts = { ...(this.data.room.config.roleCounts || {}) };
    const limit = id === 'wolf' || id === 'villager' ? 6 : 1;
    nextCounts[id] = Math.max(0, Math.min(limit, (nextCounts[id] || 0) + Number(delta)));
    vibrate();
    try {
      await callRoomAction('wwUpdateConfig', {
        roomId: this.data.roomId,
        config: { roleCounts: nextCounts, manualRoles: true },
      });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onWwSetWinRule(e) {
    if (!this.data.isHost) return;
    vibrate();
    try {
      await callRoomAction('wwUpdateConfig', {
        roomId: this.data.roomId,
        config: { winRule: e.currentTarget.dataset.rule },
      });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onSfAdjustSpy(e) {
    if (!this.data.isHost || !this.data.room) return;
    const maxSpy = this.data.room.players.length >= 7 ? 2 : 1;
    const cur = (this.data.room.config && this.data.room.config.spyCount) || 1;
    const next = Math.max(1, Math.min(maxSpy, cur + Number(e.currentTarget.dataset.delta)));
    vibrate();
    try {
      await callRoomAction('sfUpdateConfig', { roomId: this.data.roomId, config: { spyCount: next } });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onStartGame() {
    if (this.data.actionLoading || !this.data.canStartGame) {
      if (!this.data.canStartGame) wx.showToast({ title: this.data.startBlockedText, icon: 'none' });
      return;
    }
    vibrate('medium');
    this.setData({ actionLoading: true, myCard: null, cardOpen: false });
    this.cardFetched = false;
    this.lastNightKey = '';
    const prefix = GAME_META[this.data.game].prefix;
    try {
      await callRoomAction(`${prefix}StartGame`, { roomId: this.data.roomId });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message || '开局失败', icon: 'none' });
    } finally {
      this.setData({ actionLoading: false });
    }
  },

  // ===== 狼人杀对局操作 =====
  onPickTarget(e) {
    const oid = e.currentTarget.dataset.openid;
    const p = (this.data.room.players || []).find((x) => x.openId === oid);
    if (!p || !p.alive) return;
    vibrate();
    this.setData({ selectedTargetOpenId: oid });
  },

  async onWwWitchSave() {
    if (!this.data.wwNightInfo.witchHasSave || !this.data.wwNightInfo.killedSeat) return;
    vibrate('medium');
    try {
      await callRoomAction('wwNightAction', { roomId: this.data.roomId, op: 'save' });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onWwNightSkip() {
    vibrate();
    try {
      await callRoomAction('wwNightAction', { roomId: this.data.roomId, op: 'skip' });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onWwHostSkipNight() {
    vibrate();
    try {
      await callRoomAction('wwNightAction', { roomId: this.data.roomId, op: 'skip' });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onWwSubmitNightAction() {
    const targetOpenId = this.data.selectedTargetOpenId;
    if (!targetOpenId) {
      wx.showToast({ title: '请先点选目标玩家', icon: 'none' });
      return;
    }
    vibrate('medium');
    this.setData({ actionLoading: true });
    const op = this.data.room.currentNightRole === 'witch' ? 'poison' : 'act';
    try {
      const res = await callRoomAction('wwNightAction', {
        roomId: this.data.roomId,
        op,
        targetOpenId,
      });
      this.setData({ selectedTargetOpenId: '' });
      this.refreshRoom();
      if (res.seerResult) {
        wx.showModal({
          title: `🔮 查验结果：${res.seerResult.seat}号 ${res.seerResult.name}`,
          content: res.seerResult.isWolf ? '🐺 TA 是【狼人】阵营！' : '👍 TA 是【好人】阵营！',
          showCancel: false,
          confirmText: '记住了',
        });
      }
    } catch (err) {
      wx.showToast({ title: err.message || '操作失败', icon: 'none' });
    } finally {
      this.setData({ actionLoading: false });
    }
  },

  async onWwStartVoting() {
    vibrate('medium');
    try {
      await callRoomAction('wwStartVoting', { roomId: this.data.roomId });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  onWwTapVotePlayer(e) {
    const { openid, name, canvote } = e.currentTarget.dataset;
    if (!canvote) return;
    vibrate();
    wx.showModal({
      title: `确认放逐投票给「${name}」？`,
      content: '提交后不可更改，全员投完自动结算。',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await callRoomAction('wwSubmitVote', { roomId: this.data.roomId, targetOpenId: openid });
          this.refreshRoom();
          wx.showToast({ title: '已投票', icon: 'success' });
        } catch (err) {
          wx.showToast({ title: err.message, icon: 'none' });
        }
      },
    });
  },

  async onWwForceSettle() {
    vibrate();
    try {
      await callRoomAction('wwForceSettleVotes', { roomId: this.data.roomId });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onWwNextNight() {
    vibrate('medium');
    try {
      await callRoomAction('wwNextNight', { roomId: this.data.roomId });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  // ===== 间谍危机对局操作 =====
  onSfCrossLocation(e) {
    vibrate();
    const id = e.currentTarget.dataset.id;
    const sfLocations = this.data.sfLocations.map((l) => (l.id === id ? { ...l, crossed: !l.crossed } : l));
    this.setData({ sfLocations });
  },

  onSfOpenGuess() {
    vibrate();
    this.setData({ showSfGuessModal: true });
  },

  onSfOpenAccuse() {
    vibrate();
    this.setData({ showSfAccuseModal: true });
  },

  async onSfSubmitGuess(e) {
    vibrate('medium');
    try {
      await callRoomAction('sfSpyGuess', { roomId: this.data.roomId, locationId: e.currentTarget.dataset.id });
      this.setData({ showSfGuessModal: false });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onSfConfirmAccuse(e) {
    vibrate('medium');
    try {
      await callRoomAction('sfAccuse', { roomId: this.data.roomId, targetOpenId: e.currentTarget.dataset.openid });
      this.setData({ showSfAccuseModal: false });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  // ===== 阿瓦隆对局操作 =====
  async onAvNextLeader() {
    vibrate();
    try {
      await callRoomAction('avNextLeader', { roomId: this.data.roomId });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onAvToggleTeam(e) {
    if (!this.data.avCanLead) return;
    vibrate();
    try {
      await callRoomAction('avToggleTeamSeat', {
        roomId: this.data.roomId,
        targetOpenId: e.currentTarget.dataset.openid,
      });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onAvLaunchQuest() {
    if (!this.data.avCanLead) return;
    vibrate('medium');
    try {
      await callRoomAction('avLaunchQuest', { roomId: this.data.roomId });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onAvCastVote(e) {
    const ok = e.currentTarget.dataset.ok === '1';
    vibrate('medium');
    try {
      await callRoomAction('avCastMissionVote', { roomId: this.data.roomId, ok });
      this.refreshRoom();
      wx.showToast({ title: '已投出任务票', icon: 'success' });
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  onAvAssassinate(e) {
    const { openid, name } = e.currentTarget.dataset;
    vibrate();
    wx.showModal({
      title: `确认刺杀「${name}」？`,
      content: '若刺中梅林红方立刻翻盘获胜，刺错则蓝方获胜！',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await callRoomAction('avAssassinate', { roomId: this.data.roomId, targetOpenId: openid });
          this.refreshRoom();
        } catch (err) {
          wx.showToast({ title: err.message, icon: 'none' });
        }
      },
    });
  },

  // ===== 通用收尾操作 =====
  onAbortReveal() {
    wx.showModal({
      title: '提前亮牌结束本局？',
      content: '所有玩家将立刻看到全员真实身份复盘。',
      success: async (res) => {
        if (!res.confirm) return;
        const prefix = GAME_META[this.data.game].prefix;
        try {
          await callRoomAction(`${prefix}AbortReveal`, { roomId: this.data.roomId });
          this.refreshRoom();
        } catch (err) {
          wx.showToast({ title: err.message, icon: 'none' });
        }
      },
    });
  },

  async onRestartLobby() {
    vibrate();
    const prefix = GAME_META[this.data.game].prefix;
    try {
      await callRoomAction(`${prefix}RestartLobby`, { roomId: this.data.roomId });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onLeaveRoom() {
    vibrate();
    const prefix = GAME_META[this.data.game].prefix;
    try {
      await callRoomAction(`${prefix}LeaveRoom`, { roomId: this.data.roomId });
    } catch (e) {
      // ignore
    }
    this.stopWatching();
    wx.navigateBack();
  },

  onBackHome() {
    this.stopWatching();
    wx.reLaunch({ url: '/pages/home/home' });
  },

  onShareAppMessage() {
    const code = this.data.roomCode || '';
    return {
      title: `🎉 阿达西一起玩！${this.data.gameName}联机开局啦，房间号 ${code}，点我直接进房！`,
      path: `/subpackages/deduction/online-deduction/online-deduction?game=${this.data.game}&code=${code}`,
    };
  },
});
