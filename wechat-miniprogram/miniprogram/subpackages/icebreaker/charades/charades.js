const { WORD_CATEGORIES } = require('../../../utils/wordbank');
const { shuffleArray } = require('../../../utils/engine');
const { vibrate } = require('../../../utils/storage');

Page({
  data: {
    phase: 'setup', // setup | playing | result
    categories: WORD_CATEGORIES.map((c) => ({ id: c.id, name: c.name, icon: c.icon })),
    selectedCatId: '', // 空表示全18分类随机
    duration: 60,
    durationOptions: [
      { value: 60, label: '60 秒' },
      { value: 90, label: '90 秒' },
      { value: 120, label: '120 秒' },
    ],
    useMotion: false,
    secondsLeft: 60,
    currentWord: '',
    currentCategory: '',
    correctCount: 0,
    skipCount: 0,
    flashState: '',
    history: [],
  },

  wordPool: [],
  wordCursor: 0,
  timerId: null,
  motionLock: false,

  onUnload() {
    this.cleanupRound();
  },

  onHide() {
    this.cleanupRound();
  },

  cleanupRound() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.stopMotion();
  },

  stopMotion() {
    try {
      wx.stopDeviceMotionListening();
      wx.offDeviceMotionChange();
    } catch (e) {
      // 忽略模拟器异常
    }
  },

  startMotion() {
    if (!this.data.useMotion) return;
    this.motionLock = false;
    try {
      wx.startDeviceMotionListening({ interval: 'ui' });
      wx.onDeviceMotionChange((res) => {
        if (this.data.phase !== 'playing') return;
        const beta = Number(res.beta || 0);
        // 回归水平中位解除锁
        if (Math.abs(beta) < 25) {
          this.motionLock = false;
          return;
        }
        if (this.motionLock) return;
        if (beta > 50) {
          this.motionLock = true;
          this.onCorrectWord();
        } else if (beta < -50) {
          this.motionLock = true;
          this.onSkipWord();
        }
      });
    } catch (e) {
      // 忽略不支持陀螺仪的设备
    }
  },

  onPickDuration(e) {
    vibrate();
    this.setData({ duration: Number(e.currentTarget.dataset.sec) });
  },

  onToggleMotion(e) {
    vibrate();
    this.setData({ useMotion: Boolean(e.detail.value) });
  },

  onSelectAllCat() {
    vibrate();
    this.setData({ selectedCatId: '' });
  },

  onPickCat(e) {
    vibrate();
    const id = e.currentTarget.dataset.id;
    this.setData({ selectedCatId: this.data.selectedCatId === id ? '' : id });
  },

  buildWordPool() {
    const chosenId = this.data.selectedCatId;
    const pool = [];
    const seen = new Set();
    WORD_CATEGORIES.forEach((cat) => {
      if (chosenId && cat.id !== chosenId) return;
      cat.pairs.forEach(([a, b]) => {
        [a, b].forEach((w) => {
          if (!seen.has(w)) {
            seen.add(w);
            pool.push({ word: w, category: `${cat.icon} ${cat.name}` });
          }
        });
      });
    });
    return shuffleArray(pool);
  },

  onStartRound() {
    this.cleanupRound();
    vibrate('medium');
    this.wordPool = this.buildWordPool();
    this.wordCursor = 0;

    const first = this.wordPool[0] || { word: '煎饼果子', category: '🍜 美食小吃' };
    this.setData({
      phase: 'playing',
      secondsLeft: this.data.duration,
      currentWord: first.word,
      currentCategory: first.category,
      correctCount: 0,
      skipCount: 0,
      history: [],
      flashState: '',
    });

    this.startMotion();
    this.timerId = setInterval(() => {
      const next = Math.max(0, this.data.secondsLeft - 1);
      this.setData({ secondsLeft: next });
      if (next <= 5 && next > 0) vibrate('light');
      if (next === 0) {
        vibrate('heavy');
        this.finishRound();
      }
    }, 1000);
  },

  advanceWord(ok) {
    if (this.data.phase !== 'playing') return;
    vibrate(ok ? 'medium' : 'light');
    const history = [...this.data.history, { word: this.data.currentWord, ok }];
    this.wordCursor = (this.wordCursor + 1) % this.wordPool.length;
    const nextItem = this.wordPool[this.wordCursor];

    this.setData({
      history,
      correctCount: this.data.correctCount + (ok ? 1 : 0),
      skipCount: this.data.skipCount + (ok ? 0 : 1),
      currentWord: nextItem.word,
      currentCategory: nextItem.category,
      flashState: ok ? 'flash-ok' : 'flash-skip',
    });

    setTimeout(() => {
      if (this.data.phase === 'playing') {
        this.setData({ flashState: '' });
      }
    }, 220);
  },

  onCorrectWord() {
    this.advanceWord(true);
  },

  onSkipWord() {
    this.advanceWord(false);
  },

  onFinishEarly() {
    this.finishRound();
  },

  finishRound() {
    this.cleanupRound();
    this.setData({ phase: 'result' });
  },

  onBackSetup() {
    this.cleanupRound();
    this.setData({ phase: 'setup' });
  },
});
