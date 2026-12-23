const {
  PHASES,
  ROLES,
  ROLE_META,
  completePlayerCardView,
  createGameSession,
} = require('../../utils/engine');
const {
  loadConfig,
  saveConfig,
  loadCustomPairs,
  loadUsedPairs,
  addUsedPair,
  clearUsedPairs,
  vibrate,
} = require('../../utils/storage');

Page({
  data: {
    players: [],
    totalPlayers: 0,
    currentIndex: 0,
    currentPlayer: null,
    isLastPlayer: false,
    nextPlayerName: '',
    isBlank: false,
    showRoleBadge: false,
    frontThemeClass: '',
    roleIcon: '',
    roleLabel: '',
    cardTip: '',
    categoryIcon: '',
    categoryName: '',
    isFlipped: false,
    isTransitioning: false,
    showRenameModal: false,
    renameValue: '',
  },

  onShow() {
    this.syncSession();
  },

  noop() {},

  syncSession() {
    const app = getApp();
    const session = app.globalData.localSession;
    if (!session) {
      wx.navigateBack();
      return;
    }
    if (session.phase !== PHASES.PASS_REVEAL) {
      wx.redirectTo({ url: '/pages/local-play/local-play' });
      return;
    }

    const idx = session.currentRevealIndex;
    const player = session.players[idx];
    const isBlank = player.role === ROLES.BLANK;
    const showRoleBadge = session.config.showRoleOnCard || isBlank;
    const meta = ROLE_META[player.role];
    const frontThemeClass = isBlank
      ? 'is-blank'
      : session.config.showRoleOnCard
        ? player.role === ROLES.UNDERCOVER
          ? 'is-undercover'
          : 'is-civilian'
        : '';
    const cardTip = isBlank
      ? meta.tip
      : session.config.showRoleOnCard
        ? meta.tip
        : '请记住你的词语！描述时不要直接说出原词，也别让别人轻易猜透。';

    this.setData({
      players: session.players,
      totalPlayers: session.players.length,
      currentIndex: idx,
      currentPlayer: player,
      isLastPlayer: idx === session.players.length - 1,
      nextPlayerName: idx + 1 < session.players.length ? session.players[idx + 1].name : '',
      isBlank,
      showRoleBadge,
      frontThemeClass,
      roleIcon: meta.icon,
      roleLabel: meta.label,
      cardTip,
      categoryIcon: session.wordInfo.categoryIcon,
      categoryName: session.wordInfo.categoryName,
      isFlipped: false,
      isTransitioning: false,
    });
  },

  onTapCard() {
    if (this.data.isTransitioning) return;
    if (!this.data.isFlipped) {
      vibrate('medium');
      this.setData({ isFlipped: true });
      return;
    }

    // 先盖回牌面，等翻转动画遮挡后再切下一位
    vibrate('light');
    this.setData({ isFlipped: false, isTransitioning: true });
    setTimeout(() => {
      const app = getApp();
      const session = app.globalData.localSession;
      if (!session) return;
      completePlayerCardView(session);
      if (session.phase === PHASES.SPEAKING) {
        wx.redirectTo({ url: '/pages/local-play/local-play' });
      } else {
        this.syncSession();
      }
    }, 360);
  },

  onOpenRename() {
    if (this.data.isFlipped) {
      wx.showToast({ title: '请先盖回卡牌后再修改昵称', icon: 'none' });
      return;
    }
    this.setData({
      showRenameModal: true,
      renameValue: this.data.currentPlayer.name,
    });
  },

  onCloseRename() {
    this.setData({ showRenameModal: false });
  },

  onRenameInput(e) {
    this.setData({ renameValue: e.detail.value });
  },

  onConfirmRename() {
    const app = getApp();
    const session = app.globalData.localSession;
    const idx = this.data.currentIndex;
    const nextName = String(this.data.renameValue || '').trim() || `${idx + 1}号玩家`;
    if (session && session.players[idx]) {
      session.players[idx].name = nextName;
    }
    const cfg = loadConfig();
    cfg.playerNames[idx] = nextName;
    saveConfig(cfg);
    this.setData({ showRenameModal: false });
    this.syncSession();
  },

  onRedeal() {
    wx.showModal({
      title: '换词重新发牌？',
      content: '将抽取一组新词并从 1 号玩家重新开始看牌。',
      success: (res) => {
        if (!res.confirm) return;
        vibrate('medium');
        const cfg = loadConfig();
        const customPairs = loadCustomPairs();
        const usedPairs = loadUsedPairs();
        const nextSession = createGameSession(cfg, customPairs, usedPairs);
        if (nextSession.wordInfo.poolReset) clearUsedPairs();
        addUsedPair(nextSession.wordInfo.key);
        const app = getApp();
        app.globalData.localSession = nextSession;
        this.syncSession();
      },
    });
  },
});
