const { getCategorySummary, getCandidatePairs } = require('../../utils/wordbank');
const {
  PLAYER_AVATARS,
  createGameSession,
  getRecommendedDistribution,
  validateConfig,
} = require('../../utils/engine');
const {
  loadConfig,
  saveConfig,
  loadProfile,
  saveProfile,
  loadCustomPairs,
  loadUsedPairs,
  addUsedPair,
  clearUsedPairs,
  vibrate,
} = require('../../utils/storage');
const { callRoomAction, stashPendingRoom } = require('../../utils/cloud');

Page({
  data: {
    playMode: 'local', // 'local' | 'online'
    profile: { name: '玩家', avatar: '🦊' },
    avatars: PLAYER_AVATARS,
    showProfileModal: false,
    editName: '',
    editAvatar: '🦊',
    roomCodeInput: '',
    creatingRoom: false,
    joiningRoom: false,
    config: {},
    civilianCount: 4,
    validation: { valid: true, error: '' },
    categories: [],
    useAllCategories: true,
    selectedCount: 0,
    candidateCount: 450,
    previewPlayers: [],
    speakOptions: [
      { value: 0, label: '不限时' },
      { value: 30, label: '30秒' },
      { value: 45, label: '45秒' },
      { value: 60, label: '60秒' },
    ],
    showNamesModal: false,
    editingNames: [],
  },

  onLoad(options) {
    if (options && options.mode === 'online') {
      this.setData({ playMode: 'online' });
    }
  },

  onShow() {
    this.setData({ profile: loadProfile() });
    this.syncView(loadConfig());
  },

  onSwitchPlayMode(e) {
    const mode = e.currentTarget.dataset.mode;
    if (!mode || mode === this.data.playMode) return;
    vibrate();
    this.setData({ playMode: mode });
  },

  onOpenProfile() {
    vibrate();
    this.setData({
      showProfileModal: true,
      editName: this.data.profile.name,
      editAvatar: this.data.profile.avatar,
    });
  },

  onCloseProfile() {
    this.setData({ showProfileModal: false });
  },

  onEditProfileNameInput(e) {
    this.setData({ editName: e.detail.value });
  },

  onProfileNameInput(e) {
    const name = e.detail.value;
    this.setData({ 'profile.name': name });
    if (String(name || '').trim()) {
      saveProfile({ name, avatar: this.data.profile.avatar });
    }
  },

  onPickProfileAvatar(e) {
    vibrate();
    const avatar = e.currentTarget.dataset.avatar;
    this.setData({ 'profile.avatar': avatar, editAvatar: avatar });
    saveProfile({ name: this.data.profile.name, avatar });
  },

  onRandomRoomCode() {
    vibrate();
    const code = String(Math.floor(1000 + Math.random() * 9000));
    this.setData({ roomCodeInput: code });
  },

  onRoomCodeInput(e) {
    this.setData({ roomCodeInput: e.detail.value });
  },

  async enterOnlineRoomWithCode(code) {
    const saved = saveProfile({ name: this.data.profile.name, avatar: this.data.profile.avatar });
    this.setData({ profile: saved, joiningRoom: true });
    try {
      const res = await callRoomAction('joinRoom', {
        roomCode: code,
        name: saved.name,
        avatar: saved.avatar,
      });
      if (res.room) stashPendingRoom(res.room, res.openId);
      wx.navigateTo({
        url: `/pages/online-room/online-room?roomId=${res.roomId}&code=${res.roomCode}`,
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
    const saved = saveProfile({ name: this.data.profile.name, avatar: this.data.profile.avatar });
    this.setData({ profile: saved, creatingRoom: true });
    try {
      const res = await callRoomAction('createRoom', {
        roomCode: rawCode,
        name: saved.name,
        avatar: saved.avatar,
      });
      if (res.room) stashPendingRoom(res.room, res.openId);
      wx.navigateTo({
        url: `/pages/online-room/online-room?roomId=${res.roomId}&code=${res.roomCode}`,
      });
    } catch (err) {
      if (err && err.code === 'ROOM_EXISTS_LOBBY' && err.roomCode) {
        wx.showModal({
          title: `房间 ${err.roomCode} 已在等待中`,
          content: '该 4 位房间号已经有人创建了「谁是卧底」等待大厅，是否直接加入？',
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

  syncView(config) {
    saveConfig(config);
    const customPairs = loadCustomPairs();
    const selectedSet = new Set(config.selectedCategories || []);
    const useAllCategories = selectedSet.size === 0;
    const categories = getCategorySummary(customPairs).map((c) => ({
      ...c,
      selected: !useAllCategories && selectedSet.has(c.id),
    }));
    const candidateCount = getCandidatePairs(config.selectedCategories, customPairs).length;
    const validation = validateConfig(config);
    const civilianCount = Math.max(0, config.playerCount - config.undercoverCount - config.blankCount);
    const previewPlayers = Array.from({ length: config.playerCount }, (_, i) => ({
      seat: i + 1,
      avatar: PLAYER_AVATARS[i % PLAYER_AVATARS.length],
      name: (config.playerNames[i] || `${i + 1}号玩家`).trim(),
    }));

    this.setData({
      config,
      civilianCount,
      validation,
      categories,
      useAllCategories,
      selectedCount: selectedSet.size,
      candidateCount,
      previewPlayers,
    });
  },

  onApplyRecommend() {
    vibrate();
    const rec = getRecommendedDistribution(this.data.config.playerCount);
    this.syncView({
      ...this.data.config,
      undercoverCount: rec.undercoverCount,
      blankCount: rec.blankCount,
    });
    wx.showToast({
      title: `已设为 ${rec.civilianCount}平 ${rec.undercoverCount}卧 ${rec.blankCount}白`,
      icon: 'none',
    });
  },

  onChangePlayerCount(e) {
    const delta = Number(e.currentTarget.dataset.delta);
    const next = Math.max(3, Math.min(16, this.data.config.playerCount + delta));
    if (next === this.data.config.playerCount) return;
    vibrate();
    const rec = getRecommendedDistribution(next);
    this.syncView({
      ...this.data.config,
      playerCount: next,
      undercoverCount: rec.undercoverCount,
      blankCount: rec.blankCount,
    });
  },

  onAdjustRole(e) {
    const { field, delta } = e.currentTarget.dataset;
    const nextVal = this.data.config[field] + Number(delta);
    if (nextVal < 0) return;
    const candidate = { ...this.data.config, [field]: nextVal };
    const check = validateConfig(candidate);
    if (!check.valid) {
      wx.showToast({ title: check.error, icon: 'none' });
      return;
    }
    vibrate();
    this.syncView(candidate);
  },

  onGoWordbank() {
    vibrate();
    wx.navigateTo({ url: '/pages/wordbank/wordbank' });
  },

  onSelectAllCategories() {
    vibrate();
    this.syncView({ ...this.data.config, selectedCategories: [] });
  },

  onToggleCategory(e) {
    vibrate();
    const id = e.currentTarget.dataset.id;
    const set = new Set(this.data.config.selectedCategories || []);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    this.syncView({ ...this.data.config, selectedCategories: Array.from(set) });
  },

  onSetRoleMode(e) {
    vibrate();
    const showRoleOnCard = e.currentTarget.dataset.open === '1';
    this.syncView({ ...this.data.config, showRoleOnCard });
  },

  onSetSpeakSeconds(e) {
    vibrate();
    const speakSeconds = Number(e.currentTarget.dataset.sec);
    this.syncView({ ...this.data.config, speakSeconds });
  },

  onSwitchChange(e) {
    vibrate();
    const key = e.currentTarget.dataset.key;
    this.syncView({ ...this.data.config, [key]: Boolean(e.detail.value) });
  },

  onOpenNamesModal() {
    vibrate();
    const editingNames = Array.from({ length: this.data.config.playerCount }, (_, i) => ({
      avatar: PLAYER_AVATARS[i % PLAYER_AVATARS.length],
      name: this.data.config.playerNames[i] || `${i + 1}号玩家`,
    }));
    this.setData({ showNamesModal: true, editingNames });
  },

  onCloseNamesModal() {
    this.setData({ showNamesModal: false });
  },

  onEditNameItem(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const key = `editingNames[${idx}].name`;
    this.setData({ [key]: e.detail.value });
  },

  onResetNames() {
    const editingNames = this.data.editingNames.map((item, idx) => ({
      ...item,
      name: `${idx + 1}号玩家`,
    }));
    this.setData({ editingNames });
  },

  onSaveNames() {
    const nextNames = [...this.data.config.playerNames];
    this.data.editingNames.forEach((item, idx) => {
      nextNames[idx] = String(item.name || '').trim() || `${idx + 1}号玩家`;
    });
    this.setData({ showNamesModal: false });
    this.syncView({ ...this.data.config, playerNames: nextNames });
    wx.showToast({ title: '昵称已保存', icon: 'success' });
  },

  onStartGame() {
    if (!this.data.validation.valid || this.data.candidateCount === 0) {
      wx.showToast({ title: this.data.validation.error || '请检查配置', icon: 'none' });
      return;
    }
    vibrate('medium');
    try {
      const customPairs = loadCustomPairs();
      const usedPairs = loadUsedPairs();
      const session = createGameSession(this.data.config, customPairs, usedPairs);
      if (session.wordInfo.poolReset) {
        clearUsedPairs();
        wx.showToast({ title: '词库已全部玩完，自动重洗', icon: 'none' });
      }
      addUsedPair(session.wordInfo.key);
      const app = getApp();
      app.globalData.localSession = session;
      wx.navigateTo({ url: '/pages/local-reveal/local-reveal' });
    } catch (err) {
      wx.showToast({ title: err.message || '发牌失败', icon: 'none' });
    }
  },
});
