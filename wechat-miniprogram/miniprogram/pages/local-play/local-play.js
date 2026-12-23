const {
  PHASES,
  ROLES,
  ROLE_META,
  abortGameToReveal,
  eliminatePlayer,
  getAliveCounts,
  getSpeakingOrder,
  resolveWhiteGuess,
  setPkCandidates,
  tallyVotes,
} = require('../../utils/engine');
const { saveGameRecord, vibrate } = require('../../utils/storage');

function formatSec(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

Page({
  data: {
    round: 1,
    totalPlayers: 0,
    aliveTotal: 0,
    badAlive: 0,
    categoryIcon: '',
    categoryName: '',
    directionLabel: '顺时针',
    speakingOrder: [],
    speakerCursor: 0,
    currentSpeaker: null,
    defaultSpeakSec: 45,
    timerLeft: 45,
    timerText: '00:45',
    timerRunning: false,
    voteMode: 'quick',
    voteCounts: {},
    totalVotes: 0,
    isPk: false,
    revealRoleOnEliminate: true,
    playerCards: [],
    peekPlayer: null,
    peekShowRole: false,
    peekRoleIcon: '',
    peekRoleLabel: '',
    peekWord: '',
    holdingPeek: false,
    showPkModal: false,
    pkPickList: [],
    isWhiteGuess: false,
    whiteGuessName: '',
    whiteGuessInput: '',
    civilianWord: '',
    holdingJudge: false,
  },

  timerId: null,

  onShow() {
    this.syncSession();
  },

  onHide() {
    this.stopTimer();
  },

  onUnload() {
    this.stopTimer();
  },

  noop() {},

  stopTimer() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.data.timerRunning) {
      this.setData({ timerRunning: false });
    }
  },

  syncSession(resetRoundUi = false) {
    const app = getApp();
    const session = app.globalData.localSession;
    if (!session) {
      wx.navigateBack();
      return;
    }

    if (session.phase === PHASES.FINISHED) {
      wx.redirectTo({ url: '/pages/local-result/local-result' });
      return;
    }

    const aliveCounts = getAliveCounts(session);
    const speakingOrder = getSpeakingOrder(session);
    const pkSet = new Set(session.pkCandidateIds || []);
    const isPk = pkSet.size > 0;
    const defaultSpeakSec = session.config.speakSeconds || 0;

    let speakerCursor = resetRoundUi ? 0 : this.data.speakerCursor;
    if (speakerCursor >= speakingOrder.length) speakerCursor = 0;

    const voteCounts = resetRoundUi ? {} : this.data.voteCounts;
    const timerLeft = resetRoundUi ? defaultSpeakSec : this.data.timerLeft;

    let totalVotes = 0;
    const playerCards = session.players.map((p) => {
      const meta = ROLE_META[p.role];
      const isPkCand = isPk && pkSet.has(p.id);
      const dimmed = isPk && p.alive && !isPkCand;
      const votes = p.alive && !dimmed ? Number(voteCounts[p.id] || 0) : 0;
      totalVotes += votes;
      return {
        ...p,
        roleIcon: meta.icon,
        roleLabel: meta.label,
        isPk: isPkCand,
        dimmed,
        votes,
      };
    });

    const isWhiteGuess = session.phase === PHASES.WHITE_GUESS && Boolean(session.pendingWhiteGuess);

    this.setData({
      round: session.round,
      totalPlayers: session.players.length,
      aliveTotal: aliveCounts.total,
      badAlive: aliveCounts.undercover + aliveCounts.blank,
      categoryIcon: session.wordInfo.categoryIcon,
      categoryName: session.wordInfo.categoryName,
      directionLabel: session.speakDirection === 'clockwise' ? '顺时针' : '逆时针',
      speakingOrder,
      speakerCursor,
      currentSpeaker: speakingOrder[speakerCursor] || speakingOrder[0] || null,
      defaultSpeakSec,
      timerLeft,
      timerText: formatSec(timerLeft),
      voteCounts,
      totalVotes,
      isPk,
      revealRoleOnEliminate: session.config.revealRoleOnEliminate,
      playerCards,
      isWhiteGuess,
      whiteGuessName: isWhiteGuess ? session.pendingWhiteGuess.playerName : '',
      civilianWord: session.wordInfo.civilianWord,
      holdingJudge: false,
    });
  },

  onToggleTimer() {
    vibrate();
    if (this.data.timerRunning) {
      this.stopTimer();
      return;
    }
    let left = this.data.timerLeft;
    if (left <= 0) left = this.data.defaultSpeakSec;
    this.setData({ timerLeft: left, timerText: formatSec(left), timerRunning: true });

    this.timerId = setInterval(() => {
      const next = Math.max(0, this.data.timerLeft - 1);
      this.setData({ timerLeft: next, timerText: formatSec(next) });
      if (next <= 5 && next > 0) vibrate('light');
      if (next === 0) {
        this.stopTimer();
        vibrate('heavy');
        wx.showToast({ title: '⏰ 发言时间到！', icon: 'none' });
      }
    }, 1000);
  },

  onNextSpeaker() {
    vibrate();
    this.stopTimer();
    const len = Math.max(1, this.data.speakingOrder.length);
    const nextCursor = (this.data.speakerCursor + 1) % len;
    this.setData({
      speakerCursor: nextCursor,
      currentSpeaker: this.data.speakingOrder[nextCursor] || null,
      timerLeft: this.data.defaultSpeakSec,
      timerText: formatSec(this.data.defaultSpeakSec),
    });
  },

  onSelectSpeaker(e) {
    vibrate();
    this.stopTimer();
    const idx = Number(e.currentTarget.dataset.idx);
    this.setData({
      speakerCursor: idx,
      currentSpeaker: this.data.speakingOrder[idx] || null,
      timerLeft: this.data.defaultSpeakSec,
      timerText: formatSec(this.data.defaultSpeakSec),
    });
  },

  onSwitchVoteMode(e) {
    vibrate();
    this.stopTimer();
    this.setData({ voteMode: e.currentTarget.dataset.mode });
  },

  onResetVotes() {
    vibrate();
    this.setData({ voteCounts: {} });
    this.syncSession(false);
  },

  onTapPlayer(e) {
    if (this.data.voteMode !== 'quick') return;
    const id = Number(e.currentTarget.dataset.id);
    const app = getApp();
    const session = app.globalData.localSession;
    const player = session && session.players.find((p) => p.id === id);
    if (!player || !player.alive) return;

    if (this.data.isPk && !(session.pkCandidateIds || []).includes(id)) {
      wx.showToast({ title: '当前为平票 PK，请从高亮候选中选择', icon: 'none' });
      return;
    }

    vibrate();
    wx.showActionSheet({
      itemList: [`🚨 指认淘汰「${player.name}」`, `👁️ 我是 ${player.name}，忘词了安全重看`],
      success: (res) => {
        if (res.tapIndex === 0) {
          this.confirmEliminate(player);
        } else if (res.tapIndex === 1) {
          this.openPeekModal(player);
        }
      },
    });
  },

  onOpenPeekById(e) {
    const id = Number(e.currentTarget.dataset.id);
    const app = getApp();
    const session = app.globalData.localSession;
    const player = session && session.players.find((p) => p.id === id);
    if (player) this.openPeekModal(player);
  },

  openPeekModal(player) {
    const app = getApp();
    const session = app.globalData.localSession;
    const isBlank = player.role === ROLES.BLANK;
    const meta = ROLE_META[player.role];
    this.setData({
      peekPlayer: player,
      peekShowRole: session.config.showRoleOnCard || isBlank,
      peekRoleIcon: meta.icon,
      peekRoleLabel: meta.label,
      peekWord: isBlank ? '白板（无词语）' : player.word,
      holdingPeek: false,
    });
  },

  onClosePeek() {
    this.setData({ peekPlayer: null, holdingPeek: false });
  },

  onHoldPeekStart() {
    vibrate('light');
    this.setData({ holdingPeek: true });
  },

  onHoldPeekEnd() {
    this.setData({ holdingPeek: false });
  },

  confirmEliminate(player) {
    wx.showModal({
      title: `确认淘汰 ${player.name}？`,
      content: `${player.seat}号「${player.name}」将在本轮出局。`,
      confirmColor: '#f43f5e',
      success: (res) => {
        if (res.confirm) this.executeEliminate(player.id);
      },
    });
  },

  executeEliminate(playerId) {
    this.stopTimer();
    vibrate('heavy');
    const app = getApp();
    const session = app.globalData.localSession;
    const result = eliminatePlayer(session, playerId);

    if (result.outcome === 'white_guess') {
      this.setData({ whiteGuessInput: '' });
      this.syncSession(true);
      return;
    }

    if (result.outcome === 'finished') {
      saveGameRecord(session);
      wx.redirectTo({ url: '/pages/local-result/local-result' });
      return;
    }

    const p = result.eliminatedPlayer;
    const meta = ROLE_META[p.role];
    const roleHint = session.config.revealRoleOnEliminate
      ? `真实身份：${meta.icon} ${meta.label}`
      : '本局出局身份保密';

    this.syncSession(true);
    wx.showModal({
      title: `${p.name} 出局！`,
      content: `${roleHint}\n胜负未分，进入第 ${session.round} 轮发言！`,
      showCancel: false,
      confirmText: `进入第 ${session.round} 轮`,
    });
  },

  onChangeVote(e) {
    vibrate();
    const id = Number(e.currentTarget.dataset.id);
    const delta = Number(e.currentTarget.dataset.delta);
    const next = { ...this.data.voteCounts };
    next[id] = Math.max(0, Number(next[id] || 0) + delta);
    this.setData({ voteCounts: next });
    this.syncSession(false);
  },

  onSubmitTally() {
    if (this.data.totalVotes <= 0) {
      wx.showToast({ title: '请先记录至少 1 票', icon: 'none' });
      return;
    }
    const app = getApp();
    const session = app.globalData.localSession;
    const tally = tallyVotes(session, this.data.voteCounts);
    if (tally.status === 'tie') {
      vibrate('medium');
      const names = tally.tiedIds
        .map((id) => session.players.find((p) => p.id === id)?.name || `${id}号`)
        .join('、');
      this.setData({ voteCounts: {} });
      this.syncSession(false);
      wx.showModal({
        title: '⚔️ 出现平票 PK！',
        content: `${names} 并列最高票（${tally.maxVotes}票），请平票玩家加时发言后再次投票！`,
        showCancel: false,
      });
      return;
    }
    if (tally.status === 'eliminated' && tally.targetId) {
      this.executeEliminate(tally.targetId);
    }
  },

  onOpenManualPk() {
    vibrate();
    const app = getApp();
    const session = app.globalData.localSession;
    const pkSet = new Set(session.pkCandidateIds || []);
    const list = session.players
      .filter((p) => p.alive)
      .map((p) => ({ ...p, checked: pkSet.has(p.id) }));
    this.setData({ showPkModal: true, pkPickList: list });
  },

  onClosePkModal() {
    this.setData({ showPkModal: false });
  },

  onTogglePkPick(e) {
    vibrate();
    const id = Number(e.currentTarget.dataset.id);
    const list = this.data.pkPickList.map((item) =>
      item.id === id ? { ...item, checked: !item.checked } : item,
    );
    this.setData({ pkPickList: list });
  },

  onConfirmPkPick() {
    const ids = this.data.pkPickList.filter((x) => x.checked).map((x) => x.id);
    if (ids.length < 2) {
      wx.showToast({ title: '请至少勾选 2 位平票玩家', icon: 'none' });
      return;
    }
    const app = getApp();
    setPkCandidates(app.globalData.localSession, ids);
    this.setData({ showPkModal: false, voteCounts: {} });
    this.syncSession(false);
  },

  onClearPk() {
    vibrate();
    const app = getApp();
    setPkCandidates(app.globalData.localSession, []);
    this.setData({ voteCounts: {} });
    this.syncSession(false);
  },

  onWhiteGuessInput(e) {
    this.setData({ whiteGuessInput: e.detail.value });
  },

  onHoldJudgeStart() {
    vibrate('light');
    this.setData({ holdingJudge: true });
  },

  onHoldJudgeEnd() {
    this.setData({ holdingJudge: false });
  },

  onResolveWhiteGuess(e) {
    const isCorrect = e.currentTarget.dataset.right === '1';
    vibrate('medium');
    const app = getApp();
    const session = app.globalData.localSession;
    const res = resolveWhiteGuess(session, isCorrect, this.data.whiteGuessInput);
    if (res.outcome === 'finished') {
      saveGameRecord(session);
      wx.redirectTo({ url: '/pages/local-result/local-result' });
    } else {
      wx.showToast({ title: `白板未猜中，进入第 ${session.round} 轮`, icon: 'none' });
      this.syncSession(true);
    }
  },

  onOpenMenu() {
    vibrate();
    wx.showActionSheet({
      itemList: ['📖 查看胜负规则', '🔓 提前结束并全员亮牌', '🏠 放弃本局返回首页'],
      success: (res) => {
        if (res.tapIndex === 0) {
          wx.showModal({
            title: '胜负规则速查',
            content:
              '平民胜：淘汰所有卧底与白板。\n卧底/白板胜：存活平民数 ≤ 存活卧底+白板数（或仅剩 2 人）。\n白板翻盘：出局时猜中平民词直接获胜！',
            showCancel: false,
          });
        } else if (res.tapIndex === 1) {
          this.onRevealAbortPrompt();
        } else if (res.tapIndex === 2) {
          this.stopTimer();
          wx.reLaunch({ url: '/pages/home/home' });
        }
      },
    });
  },

  onRevealAbortPrompt() {
    wx.showModal({
      title: '提前揭晓全员身份？',
      content: '将直接结束本局并公布平民词、卧底词及每位玩家的真实身份。',
      success: (res) => {
        if (!res.confirm) return;
        this.stopTimer();
        const app = getApp();
        abortGameToReveal(app.globalData.localSession);
        wx.redirectTo({ url: '/pages/local-result/local-result' });
      },
    });
  },
});
