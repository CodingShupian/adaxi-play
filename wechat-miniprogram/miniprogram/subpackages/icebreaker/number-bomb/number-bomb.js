const { BOMB_PUNISHMENTS } = require('../data/icebreaker-data');
const { vibrate } = require('../../../utils/storage');

Page({
  data: {
    rangeOptions: [{ max: 100 }, { max: 200 }, { max: 500 }, { max: 1000 }],
    maxLimit: 100,
    minBound: 1,
    maxBound: 100,
    safeLeftPct: 0,
    safeWidthPct: 100,
    bombNumber: 50,
    inputVal: '',
    turns: 0,
    exploded: false,
    punishment: '',
  },

  onLoad() {
    this.initGame(100);
  },

  initGame(maxLimit) {
    // 炸弹严格落在 (1, maxLimit) 之间
    const bomb = Math.floor(Math.random() * (maxLimit - 2)) + 2;
    this.setData({
      maxLimit,
      minBound: 1,
      maxBound: maxLimit,
      safeLeftPct: 0,
      safeWidthPct: 100,
      bombNumber: bomb,
      inputVal: '',
      turns: 0,
      exploded: false,
      punishment: '',
    });
  },

  onPickRange(e) {
    vibrate();
    this.initGame(Number(e.currentTarget.dataset.max));
  },

  onKey(e) {
    const k = String(e.currentTarget.dataset.k);
    if (this.data.inputVal.length >= 4) return;
    vibrate('light');
    const next = this.data.inputVal === '0' ? k : this.data.inputVal + k;
    this.setData({ inputVal: next });
  },

  onBackspace() {
    vibrate('light');
    this.setData({ inputVal: this.data.inputVal.slice(0, -1) });
  },

  onSubmitGuess() {
    const val = Number(this.data.inputVal);
    const { minBound, maxBound, bombNumber, maxLimit, turns } = this.data;
    if (!this.data.inputVal || Number.isNaN(val)) {
      wx.showToast({ title: '请先输入数字', icon: 'none' });
      return;
    }
    if (val <= minBound || val >= maxBound) {
      wx.showToast({ title: `请输入 ${minBound + 1} 到 ${maxBound - 1} 之间的数字`, icon: 'none' });
      this.setData({ inputVal: '' });
      return;
    }

    if (val === bombNumber) {
      vibrate('heavy');
      const p = BOMB_PUNISHMENTS[Math.floor(Math.random() * BOMB_PUNISHMENTS.length)];
      this.setData({
        exploded: true,
        turns: turns + 1,
        punishment: p,
        inputVal: '',
      });
      return;
    }

    vibrate('medium');
    const nextMin = val < bombNumber ? val : minBound;
    const nextMax = val > bombNumber ? val : maxBound;
    const leftPct = ((nextMin - 1) / (maxLimit - 1)) * 100;
    const widthPct = Math.max(3, ((nextMax - nextMin) / (maxLimit - 1)) * 100);

    // 若区间只剩唯一炸弹数字，下一位必爆
    this.setData({
      minBound: nextMin,
      maxBound: nextMax,
      safeLeftPct: leftPct.toFixed(1),
      safeWidthPct: widthPct.toFixed(1),
      turns: turns + 1,
      inputVal: '',
    });
  },

  onRollPunishment() {
    vibrate();
    const p = BOMB_PUNISHMENTS[Math.floor(Math.random() * BOMB_PUNISHMENTS.length)];
    this.setData({ punishment: p });
  },

  onRestart() {
    vibrate('medium');
    this.initGame(this.data.maxLimit);
  },
});
