const { SPYFALL_LOCATIONS } = require('../data/spyfall-locations');
const { PLAYER_AVATARS, shuffleArray } = require('../../../utils/engine');
const { loadProfile, saveProfile, vibrate } = require('../../../utils/storage');
const { callRoomAction, stashPendingRoom } = require('../../../utils/cloud');

function formatClock(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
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
    phase: 'setup', // setup | reveal | play | result
    locationCount: SPYFALL_LOCATIONS.length,
    playerCount: 6,
    spyCount: 1,
    minutes: 8,
    timeOptions: [
      { value: 5, label: '5 分钟' },
      { value: 8, label: '8 分钟' },
      { value: 10, label: '10 分钟' },
    ],
    location: null,
    locations: [],
    players: [],
    revealIndex: 0,
    currentPlayer: null,
    cardFlipped: false,
    firstQuestioner: '',
    secondsLeft: 480,
    clockText: '08:00',
    timerRunning: false,
    showGuessModal: false,
    showAccuseModal: false,
    winner: '',
    winTitle: '',
    winReason: '',
  },

  timerId: null,

  onShow() {
    const p = loadProfile();
    this.setData({ profileName: p.name, profileAvatar: p.avatar });
  },

  onUnload() {
    this.stopTimer();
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
      const res = await callRoomAction('sfJoinRoom', { roomCode: code, name: saved.name, avatar: saved.avatar });
      if (res.room) stashPendingRoom(res.room, res.openId);
      wx.navigateTo({
        url: `/subpackages/deduction/online-deduction/online-deduction?game=spyfall&roomId=${res.roomId}&code=${res.roomCode}`,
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
      const res = await callRoomAction('sfCreateRoom', { roomCode: rawCode, name: saved.name, avatar: saved.avatar });
      if (res.room) stashPendingRoom(res.room, res.openId);
      wx.navigateTo({
        url: `/subpackages/deduction/online-deduction/online-deduction?game=spyfall&roomId=${res.roomId}&code=${res.roomCode}`,
      });
    } catch (err) {
      if (err && err.code === 'ROOM_EXISTS_LOBBY' && err.roomCode) {
        wx.showModal({
          title: `房间 ${err.roomCode} 已在等待中`,
          content: '该 4 位房间号已经有人创建了「间谍危机」等待大厅，是否直接加入？',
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

  noop() {},

  stopTimer() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.setData({ timerRunning: false });
  },

  startTimer() {
    this.stopTimer();
    this.setData({ timerRunning: true });
    this.timerId = setInterval(() => {
      const next = Math.max(0, this.data.secondsLeft - 1);
      this.setData({ secondsLeft: next, clockText: formatClock(next) });
      if (next === 0) {
        this.stopTimer();
        vibrate('heavy');
        wx.showToast({ title: '⏰ 倒计时结束，请立即指认间谍！', icon: 'none' });
      }
    }, 1000);
  },

  onStep(e) {
    const { field, delta } = e.currentTarget.dataset;
    const d = Number(delta);
    vibrate();
    if (field === 'playerCount') {
      const next = Math.max(3, Math.min(12, this.data.playerCount + d));
      const maxSpy = next >= 7 ? 2 : 1;
      this.setData({
        playerCount: next,
        spyCount: Math.min(this.data.spyCount, maxSpy),
      });
    } else if (field === 'spyCount') {
      const maxSpy = this.data.playerCount >= 7 ? 2 : 1;
      const next = Math.max(1, Math.min(maxSpy, this.data.spyCount + d));
      this.setData({ spyCount: next });
    }
  },

  onPickMinutes(e) {
    vibrate();
    this.setData({ minutes: Number(e.currentTarget.dataset.min) });
  },

  onStartGame() {
    vibrate('medium');
    this.stopTimer();
    const loc = SPYFALL_LOCATIONS[Math.floor(Math.random() * SPYFALL_LOCATIONS.length)];
    const n = this.data.playerCount;
    const spies = this.data.spyCount;

    const flags = [];
    for (let i = 0; i < spies; i += 1) flags.push(true);
    for (let i = 0; i < n - spies; i += 1) flags.push(false);
    const shuffledFlags = shuffleArray(flags);
    const shuffledRoles = shuffleArray(loc.roles);

    let roleCursor = 0;
    const players = shuffledFlags.map((isSpy, idx) => {
      const seat = idx + 1;
      const role = isSpy ? '间谍' : shuffledRoles[roleCursor++ % shuffledRoles.length];
      return {
        seat,
        name: `${seat}号玩家`,
        avatar: PLAYER_AVATARS[idx % PLAYER_AVATARS.length],
        isSpy,
        role,
      };
    });

    const first = players[Math.floor(Math.random() * players.length)];
    const secs = this.data.minutes * 60;

    this.setData({
      phase: 'reveal',
      location: loc,
      locations: SPYFALL_LOCATIONS.map((l) => ({ ...l, crossed: false })),
      players,
      revealIndex: 0,
      currentPlayer: players[0],
      cardFlipped: false,
      firstQuestioner: first.name,
      secondsLeft: secs,
      clockText: formatClock(secs),
      showGuessModal: false,
      showAccuseModal: false,
    });
  },

  onTapRevealCard() {
    if (!this.data.cardFlipped) {
      vibrate('medium');
      this.setData({ cardFlipped: true });
      return;
    }
    vibrate('light');
    const nextIdx = this.data.revealIndex + 1;
    if (nextIdx >= this.data.players.length) {
      this.setData({ phase: 'play', cardFlipped: false });
      this.startTimer();
    } else {
      this.setData({
        revealIndex: nextIdx,
        currentPlayer: this.data.players[nextIdx],
        cardFlipped: false,
      });
    }
  },

  onToggleTimer() {
    vibrate();
    if (this.data.timerRunning) this.stopTimer();
    else this.startTimer();
  },

  onCrossLocation(e) {
    vibrate();
    const id = e.currentTarget.dataset.id;
    const locations = this.data.locations.map((l) =>
      l.id === id ? { ...l, crossed: !l.crossed } : l,
    );
    this.setData({ locations });
  },

  onOpenSpyGuess() {
    vibrate();
    this.setData({ showGuessModal: true });
  },

  onOpenAccuse() {
    vibrate();
    this.setData({ showAccuseModal: true });
  },

  onCloseModals() {
    this.setData({ showGuessModal: false, showAccuseModal: false });
  },

  onSubmitSpyGuess(e) {
    const { id, name } = e.currentTarget.dataset;
    this.stopTimer();
    vibrate('heavy');
    const right = id === this.data.location.id;
    this.setData({
      phase: 'result',
      showGuessModal: false,
      winner: right ? 'spy' : 'civilian',
      winTitle: right ? '间谍猜中地点，翻盘获胜！' : '间谍猜错了，平民阵营获胜！',
      winReason: right
        ? `间谍精准反推出秘密地点就是「${this.data.location.name}」！`
        : `间谍误猜了「${name}」，真正的秘密地点是「${this.data.location.name}」。`,
    });
  },

  onConfirmAccuse(e) {
    const seat = Number(e.currentTarget.dataset.seat);
    const target = this.data.players.find((p) => p.seat === seat);
    if (!target) return;
    this.stopTimer();
    vibrate('heavy');
    const caught = target.isSpy;
    this.setData({
      phase: 'result',
      showAccuseModal: false,
      winner: caught ? 'civilian' : 'spy',
      winTitle: caught ? '成功抓出间谍，平民获胜！' : '指认错误，间谍逃脱获胜！',
      winReason: caught
        ? `大家准确识破了 ${target.name} 的间谍身份！`
        : `${target.name} 其实是无辜的「${target.role}」，真间谍成功逃脱！`,
    });
  },

  onBackSetup() {
    this.stopTimer();
    this.setData({ phase: 'setup' });
  },
});
