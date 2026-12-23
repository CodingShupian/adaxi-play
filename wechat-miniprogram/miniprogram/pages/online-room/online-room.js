const { getCategorySummary } = require('../../utils/wordbank');
const { PLAYER_AVATARS, validateConfig } = require('../../utils/engine');
const {
  loadProfile,
  saveProfile,
  loadCustomPairs,
  saveGameRecord,
  vibrate,
} = require('../../utils/storage');
const { callRoomAction, createRoomSync, consumePendingRoom } = require('../../utils/cloud');

const FINISH_EMOJI = {
  civilian: '🏆',
  undercover: '🕵️',
  blank: '🃏',
  undercover_and_blank: '🎭',
  aborted: '🔓',
};

Page({
  data: {
    roomId: '',
    roomCode: '',
    myOpenId: '',
    room: null,
    isHost: false,
    loadingText: '正在连接联机房间...',
    actionLoading: false,
    lobbyCivilianCount: 0,
    categoryChips: [],
    selectedCatCount: 0,
    myCard: null,
    cardOpen: false,
    aliveCount: 0,
    votedCount: 0,
    amIAlive: false,
    haveIVoted: false,
    speakingList: [],
    currentSpeakerName: '',
    isMyTurnToSpeak: false,
    displayPlayers: [],
    isPendingWhitePlayer: false,
    whiteGuessText: '',
    finishEmoji: '🏆',
    loadError: '',
    avatars: PLAYER_AVATARS,
    showProfileModal: false,
    editName: '',
    editAvatar: '🦊',
  },

  roomSync: null,
  lastCardGameMarker: '',
  lastRecordedFinishAt: 0,

  async onLoad(options) {
    const roomId = options.roomId || '';
    const code = options.code || '';

    try {
      const profile = loadProfile();
      if (roomId) {
        // 1. 先检查刚建房/入房缓存，实现 0ms 秒开等待页
        const pending = consumePendingRoom(roomId);
        if (pending && pending.room) {
          this.setData({
            roomId,
            roomCode: pending.room.roomCode || code,
            myOpenId: pending.openId || '',
            loadError: '',
          });
          this.applyRoomSnapshot(pending.room);
          if (!pending.openId) {
            callRoomAction('whoami')
              .then((me) => {
                if (me && me.openId) {
                  this.setData({ myOpenId: me.openId });
                  if (this.data.room) this.applyRoomSnapshot(this.data.room);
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
          loadError: '',
        });
        if (res.room) this.applyRoomSnapshot(res.room);
        this.startWatching(roomId);
      } else if (code) {
        // 通过微信好友分享卡片进入
        const joinRes = await callRoomAction('joinRoom', {
          roomCode: code,
          name: profile.name,
          avatar: profile.avatar,
        });
        this.setData({
          roomId: joinRes.roomId,
          roomCode: joinRes.roomCode,
          myOpenId: joinRes.openId,
          loadError: '',
        });
        if (joinRes.room) this.applyRoomSnapshot(joinRes.room);
        this.startWatching(joinRes.roomId);
      } else {
        this.setData({ loadingText: '房间参数无效，请返回重试', loadError: '缺少房间号参数' });
      }
    } catch (err) {
      const errMsg = (err && err.message) || '连接房间失败';
      this.setData({ loadingText: errMsg, loadError: errMsg });
      wx.showModal({
        title: '无法进入房间',
        content: errMsg,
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
      onChange: (roomDoc) => this.applyRoomSnapshot(roomDoc),
      onError: (err) => {
        console.warn('[WhoRU] 房间同步异常:', err);
      },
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

  onRetryConnect() {
    if (this.data.roomId) {
      this.setData({ loadingText: '正在重新连接...', loadError: '' });
      this.startWatching(this.data.roomId);
    } else {
      wx.navigateBack();
    }
  },

  onOpenProfileModal() {
    vibrate();
    const p = loadProfile();
    this.setData({ showProfileModal: true, editName: p.name, editAvatar: p.avatar });
  },

  onCloseProfileModal() {
    this.setData({ showProfileModal: false });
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
      wx.showToast({ title: '请输入昵称', icon: 'none' });
      return;
    }
    const saved = saveProfile({ name, avatar: this.data.editAvatar });
    try {
      await callRoomAction('updateProfile', {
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

  applyRoomSnapshot(room) {
    if (!room) return;
    if (room.status === 'closed') {
      wx.showModal({
        title: '房间已关闭',
        content: '所有玩家均已离开大厅。',
        showCancel: false,
        success: () => wx.reLaunch({ url: '/pages/home/home' }),
      });
      return;
    }

    const myOpenId = this.data.myOpenId;
    const isHost = room.hostOpenId === myOpenId;
    const cfg = room.config || {};
    const customPairs = loadCustomPairs();
    const selSet = new Set(cfg.selectedCategories || []);
    const categoryChips = getCategorySummary(customPairs).map((c) => ({
      ...c,
      selected: selSet.has(c.id),
    }));

    const lobbyCivilianCount = Math.max(
      0,
      room.players.length - (cfg.undercoverCount || 0) - (cfg.blankCount || 0),
    );

    const alivePlayers = room.players.filter((p) => p.alive);
    const me = room.players.find((p) => p.openId === myOpenId);
    const amIAlive = Boolean(me && me.alive);
    const haveIVoted = Boolean(me && me.hasVoted);
    const votedCount = alivePlayers.filter((p) => p.hasVoted).length;
    const pkSet = new Set(room.pkCandidateOpenIds || []);
    const isPk = pkSet.size > 0;

    const speakingOrder = room.speakingOrder || [];
    const curIdx = room.currentSpeakerIndex || 0;
    const speakingList = speakingOrder.map((oid, idx) => {
      const p = room.players.find((x) => x.openId === oid);
      return {
        openId: oid,
        name: p ? p.name : '玩家',
        isCurrent: idx === curIdx,
      };
    });
    const curSpeaker = speakingList[curIdx] || speakingList[0];

    const displayPlayers = room.players.map((p) => {
      const isPkCand = isPk && pkSet.has(p.openId);
      const canVoteTarget =
        room.phase === 'voting' &&
        amIAlive &&
        !haveIVoted &&
        p.alive &&
        p.openId !== myOpenId &&
        (!isPk || isPkCand);
      return {
        ...p,
        isPk: isPkCand,
        canVoteTarget,
      };
    });

    // 为亮票摘要拼接投票人文本
    let normalizedRoom = room;
    if (room.lastVoteSummary && Array.isArray(room.lastVoteSummary.breakdown)) {
      normalizedRoom = {
        ...room,
        lastVoteSummary: {
          ...room.lastVoteSummary,
          breakdown: room.lastVoteSummary.breakdown.map((b) => ({
            ...b,
            votersText: Array.isArray(b.voters) ? b.voters.join('、') : '',
          })),
        },
      };
    }

    // 新一局开局时自动清空上一局的手牌缓存
    const gameMarker =
      room.status === 'playing' ? `${room.categoryName}_${room.players.length}_${room.updatedAt && room.round === 1 && !room.lastVoteSummary ? 'new' : ''}` : '';
    if (room.status === 'lobby') {
      this.lastCardGameMarker = '';
      if (this.data.myCard) this.setData({ myCard: null, cardOpen: false });
    } else if (room.status === 'playing' && !this.data.myCard && this.lastCardGameMarker !== 'fetched') {
      this.lastCardGameMarker = 'fetched';
      this.fetchMyCardSilent();
    }

    // 终局自动写入本地历史战绩
    if (
      room.status === 'finished' &&
      room.revealedResult &&
      room.revealedResult.finishedAt &&
      room.revealedResult.finishedAt !== this.lastRecordedFinishAt
    ) {
      this.lastRecordedFinishAt = room.revealedResult.finishedAt;
      saveGameRecord({
        id: `${room._id}_${room.revealedResult.finishedAt}`,
        mode: 'online',
        finishedAt: room.revealedResult.finishedAt,
        players: room.players,
        round: room.round,
        wordInfo: {
          categoryName: room.revealedResult.categoryName,
          categoryIcon: room.revealedResult.categoryIcon,
          civilianWord: room.revealedResult.civilianWord,
          undercoverWord: room.revealedResult.undercoverWord,
        },
        winner: room.revealedResult.winner,
        winTitle: room.revealedResult.winTitle,
      });
    }

    const isPendingWhitePlayer = Boolean(
      room.status === 'white_guess' &&
        room.pendingWhiteGuess &&
        room.pendingWhiteGuess.openId === myOpenId,
    );

    const finishEmoji =
      room.revealedResult && FINISH_EMOJI[room.revealedResult.winner]
        ? FINISH_EMOJI[room.revealedResult.winner]
        : '🎉';

    this.setData({
      room: normalizedRoom,
      roomCode: room.roomCode,
      isHost,
      lobbyCivilianCount,
      categoryChips,
      selectedCatCount: selSet.size,
      aliveCount: alivePlayers.length,
      votedCount,
      amIAlive,
      haveIVoted,
      speakingList,
      currentSpeakerName: curSpeaker ? curSpeaker.name : '暂无',
      isMyTurnToSpeak: Boolean(curSpeaker && curSpeaker.openId === myOpenId),
      displayPlayers,
      isPendingWhitePlayer,
      finishEmoji,
    });
  },

  async fetchMyCardSilent() {
    try {
      const res = await callRoomAction('getMyCard', { roomId: this.data.roomId });
      this.setData({ myCard: res.card });
    } catch (err) {
      this.lastCardGameMarker = '';
    }
  },

  async onToggleMyCard() {
    vibrate('light');
    if (!this.data.myCard) {
      try {
        const res = await callRoomAction('getMyCard', { roomId: this.data.roomId });
        this.setData({ myCard: res.card, cardOpen: true });
      } catch (err) {
        wx.showToast({ title: err.message || '获取卡牌失败', icon: 'none' });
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

  async onAdjustOnlineRole(e) {
    if (!this.data.isHost || !this.data.room) return;
    const { field, delta } = e.currentTarget.dataset;
    const cfg = this.data.room.config;
    const nextVal = Math.max(0, Number(cfg[field] || 0) + Number(delta));
    const nextCfg = { ...cfg, [field]: nextVal, manualRoles: true };

    if (this.data.room.players.length >= 3) {
      const check = validateConfig({
        playerCount: this.data.room.players.length,
        undercoverCount: nextCfg.undercoverCount,
        blankCount: nextCfg.blankCount,
      });
      if (!check.valid) {
        wx.showToast({ title: check.error, icon: 'none' });
        return;
      }
    }

    vibrate();
    try {
      await callRoomAction('updateConfig', { roomId: this.data.roomId, config: nextCfg });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onToggleOnlineCategory(e) {
    if (!this.data.isHost || !this.data.room) return;
    vibrate();
    const id = e.currentTarget.dataset.id;
    const set = new Set(this.data.room.config.selectedCategories || []);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    try {
      await callRoomAction('updateConfig', {
        roomId: this.data.roomId,
        config: { selectedCategories: Array.from(set) },
      });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onClearOnlineCategories() {
    if (!this.data.isHost) return;
    vibrate();
    try {
      await callRoomAction('updateConfig', {
        roomId: this.data.roomId,
        config: { selectedCategories: [] },
      });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onOnlineSwitch(e) {
    if (!this.data.isHost) return;
    vibrate();
    const key = e.currentTarget.dataset.key;
    try {
      await callRoomAction('updateConfig', {
        roomId: this.data.roomId,
        config: { [key]: Boolean(e.detail.value) },
      });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onStartOnlineGame() {
    if (this.data.actionLoading) return;
    if (!this.data.room || this.data.room.players.length < 3) {
      wx.showToast({ title: '至少需要 3 人才能发牌开局', icon: 'none' });
      return;
    }
    vibrate('medium');
    this.setData({ actionLoading: true, myCard: null, cardOpen: false });
    this.lastCardGameMarker = '';
    try {
      const customPairs = loadCustomPairs();
      await callRoomAction('startGame', {
        roomId: this.data.roomId,
        customPairs,
      });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message || '开局失败', icon: 'none' });
    } finally {
      this.setData({ actionLoading: false });
    }
  },

  async onNextSpeaker() {
    vibrate();
    try {
      await callRoomAction('nextSpeaker', { roomId: this.data.roomId });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onStartVoting() {
    if (this.data.actionLoading) return;
    vibrate('medium');
    this.setData({ actionLoading: true });
    try {
      await callRoomAction('startVoting', { roomId: this.data.roomId });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    } finally {
      this.setData({ actionLoading: false });
    }
  },

  onTapOnlinePlayer(e) {
    const { openid, name, canvote } = e.currentTarget.dataset;
    if (!canvote) return;
    vibrate();
    wx.showModal({
      title: `确认投票给「${name}」？`,
      content: '提交后不可更改，待所有存活玩家投票完成后自动亮票结算。',
      confirmColor: '#ff6b4a',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await callRoomAction('submitVote', {
            roomId: this.data.roomId,
            targetOpenId: openid,
          });
          this.refreshRoom();
          wx.showToast({ title: '已投票', icon: 'success' });
        } catch (err) {
          wx.showToast({ title: err.message || '投票失败', icon: 'none' });
        }
      },
    });
  },

  async onForceSettleVotes() {
    if (this.data.actionLoading) return;
    vibrate();
    this.setData({ actionLoading: true });
    try {
      await callRoomAction('forceSettleVotes', { roomId: this.data.roomId });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message || '结算失败', icon: 'none' });
    } finally {
      this.setData({ actionLoading: false });
    }
  },

  onWhiteGuessInput(e) {
    this.setData({ whiteGuessText: e.detail.value });
  },

  async onSubmitWhiteGuess() {
    if (this.data.actionLoading) return;
    const text = String(this.data.whiteGuessText || '').trim();
    if (!text) {
      wx.showToast({ title: '请先输入猜测的平民词', icon: 'none' });
      return;
    }
    vibrate('medium');
    this.setData({ actionLoading: true });
    try {
      const res = await callRoomAction('submitWhiteGuess', {
        roomId: this.data.roomId,
        guessedWord: text,
      });
      this.setData({ whiteGuessText: '' });
      this.refreshRoom();
      if (!res.exactWin) {
        wx.showToast({ title: '已提交，等待房主裁定', icon: 'none' });
      }
    } catch (err) {
      wx.showToast({ title: err.message || '提交失败', icon: 'none' });
    } finally {
      this.setData({ actionLoading: false });
    }
  },

  async onJudgeWhiteGuess(e) {
    const isCorrect = e.currentTarget.dataset.ok === '1';
    vibrate('medium');
    try {
      await callRoomAction('judgeWhiteGuess', {
        roomId: this.data.roomId,
        isCorrect,
      });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message || '裁定失败', icon: 'none' });
    }
  },

  onAbortReveal() {
    wx.showModal({
      title: '提前结束并全员亮牌？',
      content: '所有玩家将立刻看到本局平民词、卧底词与全员身份。',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await callRoomAction('abortReveal', { roomId: this.data.roomId });
          this.refreshRoom();
        } catch (err) {
          wx.showToast({ title: err.message, icon: 'none' });
        }
      },
    });
  },

  async onRestartLobby() {
    vibrate();
    try {
      await callRoomAction('restartLobby', { roomId: this.data.roomId });
      this.refreshRoom();
    } catch (err) {
      wx.showToast({ title: err.message, icon: 'none' });
    }
  },

  async onLeaveRoom() {
    vibrate();
    try {
      await callRoomAction('leaveRoom', { roomId: this.data.roomId });
    } catch (e) {
      // 忽略退出错误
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
      title: `🎉 阿达西一起玩！谁是卧底开局啦，房间号 ${code}，点击一键加入`,
      path: `/pages/online-room/online-room?code=${code}`,
    };
  },
});
