const { TRUTH_DARE_DECKS } = require('../data/icebreaker-data');
const { vibrate } = require('../../../utils/storage');

const CUSTOM_KEY = 'whoru_mp_td_custom_v1';

function loadCustomTD() {
  try {
    const val = wx.getStorageSync(CUSTOM_KEY);
    return Array.isArray(val) ? val : [];
  } catch (e) {
    return [];
  }
}

Page({
  data: {
    decks: TRUTH_DARE_DECKS.map((d) => ({ id: d.id, name: d.name, icon: d.icon, desc: d.desc })),
    activeDeckId: TRUTH_DARE_DECKS[0].id,
    activeDeckName: TRUTH_DARE_DECKS[0].name,
    activeDeckDesc: TRUTH_DARE_DECKS[0].desc,
    cardType: '',
    currentText: '',
    drawnCount: 0,
    showCustomModal: false,
    customType: 'truth',
    customInput: '',
    customCount: 0,
  },

  usedSet: null,

  onLoad() {
    this.usedSet = new Set();
    this.setData({ customCount: loadCustomTD().length });
  },

  noop() {},

  onPickDeck(e) {
    vibrate();
    const id = e.currentTarget.dataset.id;
    const deck = TRUTH_DARE_DECKS.find((d) => d.id === id);
    if (!deck) return;
    this.usedSet = new Set();
    this.setData({
      activeDeckId: deck.id,
      activeDeckName: deck.name,
      activeDeckDesc: deck.desc,
      currentText: '',
      cardType: '',
      drawnCount: 0,
    });
  },

  onDraw(e) {
    vibrate('medium');
    const reqType = e.currentTarget.dataset.type;
    const actualType =
      reqType === 'random' ? (Math.random() < 0.5 ? 'truth' : 'dare') : reqType;

    const deck = TRUTH_DARE_DECKS.find((d) => d.id === this.data.activeDeckId) || TRUTH_DARE_DECKS[0];
    const customList = loadCustomTD()
      .filter((item) => item.type === actualType)
      .map((item) => item.text);
    const pool = [...(actualType === 'truth' ? deck.truths : deck.dares), ...customList];

    let candidates = pool.filter((t) => !this.usedSet.has(`${actualType}:${t}`));
    if (candidates.length === 0) {
      // 抽完自动重置
      pool.forEach((t) => this.usedSet.delete(`${actualType}:${t}`));
      candidates = pool;
      wx.showToast({ title: '本题库已抽完，已自动重新洗牌', icon: 'none' });
    }

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    this.usedSet.add(`${actualType}:${picked}`);

    this.setData({
      cardType: actualType,
      currentText: picked,
      drawnCount: this.usedSet.size,
    });
  },

  onOpenCustom() {
    vibrate();
    this.setData({ showCustomModal: true, customCount: loadCustomTD().length });
  },

  onCloseCustom() {
    this.setData({ showCustomModal: false });
  },

  onPickCustomType(e) {
    vibrate();
    this.setData({ customType: e.currentTarget.dataset.t });
  },

  onCustomInput(e) {
    this.setData({ customInput: e.detail.value });
  },

  onSaveCustom() {
    const text = String(this.data.customInput || '').trim();
    if (!text) {
      wx.showToast({ title: '请输入题目内容', icon: 'none' });
      return;
    }
    const list = loadCustomTD();
    list.unshift({ type: this.data.customType, text, createdAt: Date.now() });
    try {
      wx.setStorageSync(CUSTOM_KEY, list);
    } catch (e) {}
    vibrate('medium');
    this.setData({ customInput: '', customCount: list.length });
    wx.showToast({ title: '添加成功！', icon: 'success' });
  },
});
