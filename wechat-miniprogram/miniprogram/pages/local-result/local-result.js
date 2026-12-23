const { ROLES, ROLE_META, createGameSession } = require('../../utils/engine');
const {
  loadConfig,
  loadCustomPairs,
  loadUsedPairs,
  addUsedPair,
  clearUsedPairs,
  vibrate,
} = require('../../utils/storage');

const EMOJI_MAP = {
  civilian: '🏆',
  undercover: '🕵️',
  blank: '🃏',
  undercover_and_blank: '🎭',
  aborted: '🔓',
};

Page({
  data: {
    winnerClass: 'aborted',
    winnerEmoji: '🏆',
    winTitle: '',
    winReason: '',
    rounds: 1,
    categoryIcon: '',
    categoryName: '',
    civilianWord: '',
    undercoverWord: '',
    roster: [],
    logs: [],
  },

  onShow() {
    const app = getApp();
    const session = app.globalData.localSession;
    if (!session) {
      wx.reLaunch({ url: '/pages/home/home' });
      return;
    }

    const order = { [ROLES.UNDERCOVER]: 0, [ROLES.BLANK]: 1, [ROLES.CIVILIAN]: 2 };
    const roster = [...session.players]
      .sort((a, b) => order[a.role] - order[b.role] || a.seat - b.seat)
      .map((p) => {
        const meta = ROLE_META[p.role];
        return {
          ...p,
          roleIcon: meta.icon,
          roleLabel: meta.label,
          wordLabel: p.role === ROLES.BLANK ? '白板（无词）' : p.word,
          statusLabel: p.alive ? '存活至终局' : `第${p.eliminatedRound}轮出局`,
        };
      });

    const logs = (session.history || []).map((ev) => {
      if (ev.type === 'eliminate') {
        const meta = ROLE_META[ev.role];
        return `第 ${ev.round} 轮 · ${ev.playerName} 被投票出局（${meta.icon} ${meta.label}）`;
      }
      if (ev.type === 'pk') {
        return `第 ${ev.round} 轮 · 平票 PK：${(ev.tiedNames || []).join(' vs ')}`;
      }
      if (ev.type === 'white_guess') {
        const g = ev.guessedWord ? `「${ev.guessedWord}」` : '';
        return `第 ${ev.round} 轮 · 白板 ${ev.playerName} 猜词${g}：${ev.isCorrect ? '🎉 猜中翻盘' : '❌ 未猜中'}`;
      }
      return '';
    }).filter(Boolean);

    const winnerClass = session.winner || 'aborted';
    this.setData({
      winnerClass,
      winnerEmoji: EMOJI_MAP[winnerClass] || '🎉',
      winTitle: session.winTitle || '本局结束',
      winReason: session.winReason || '',
      rounds: session.round,
      categoryIcon: session.wordInfo.categoryIcon,
      categoryName: session.wordInfo.categoryName,
      civilianWord: session.wordInfo.civilianWord,
      undercoverWord: session.wordInfo.undercoverWord,
      roster,
      logs,
    });
  },

  onBackSetup() {
    vibrate();
    wx.redirectTo({ url: '/pages/local-setup/local-setup' });
  },

  onPlayAgain() {
    vibrate('medium');
    const cfg = loadConfig();
    const customPairs = loadCustomPairs();
    const usedPairs = loadUsedPairs();
    const nextSession = createGameSession(cfg, customPairs, usedPairs);
    if (nextSession.wordInfo.poolReset) clearUsedPairs();
    addUsedPair(nextSession.wordInfo.key);
    const app = getApp();
    app.globalData.localSession = nextSession;
    wx.redirectTo({ url: '/pages/local-reveal/local-reveal' });
  },
});
