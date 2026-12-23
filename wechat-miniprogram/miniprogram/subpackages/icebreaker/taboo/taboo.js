const { TABOO_CARDS } = require('../data/icebreaker-data');
const { shuffleArray } = require('../../../utils/engine');
const { vibrate } = require('../../../utils/storage');

Page({
  data: {
    phase: 'ready', // ready | playing | summary
    activeTeam: 'red',
    redScore: 0,
    blueScore: 0,
    secondsLeft: 60,
    currentCard: null,
    roundOk: 0,
    roundBuzz: 0,
    roundSkip: 0,
    roundDelta: 0,
  },

  deck: [],
  cursor: 0,
  timerId: null,

  onLoad() {
    this.deck = shuffleArray(TABOO_CARDS);
    this.cursor = 0;
  },

  onUnload() {
    this.stopTimer();
  },

  stopTimer() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  },

  nextCard() {
    if (this.cursor >= this.deck.length) {
      this.deck = shuffleArray(TABOO_CARDS);
      this.cursor = 0;
    }
    const card = this.deck[this.cursor];
    this.cursor += 1;
    return card;
  },

  onStartTurn() {
    this.stopTimer();
    vibrate('medium');
    this.setData({
      phase: 'playing',
      secondsLeft: 60,
      currentCard: this.nextCard(),
      roundOk: 0,
      roundBuzz: 0,
      roundSkip: 0,
      roundDelta: 0,
    });

    this.timerId = setInterval(() => {
      const next = Math.max(0, this.data.secondsLeft - 1);
      this.setData({ secondsLeft: next });
      if (next <= 5 && next > 0) vibrate('light');
      if (next === 0) {
        this.stopTimer();
        vibrate('heavy');
        this.setData({ phase: 'summary' });
      }
    }, 1000);
  },

  applyDelta(delta, field) {
    const isRed = this.data.activeTeam === 'red';
    this.setData({
      [field]: this.data[field] + 1,
      roundDelta: this.data.roundDelta + delta,
      redScore: isRed ? this.data.redScore + delta : this.data.redScore,
      blueScore: !isRed ? this.data.blueScore + delta : this.data.blueScore,
      currentCard: this.nextCard(),
    });
  },

  onCorrect() {
    vibrate('medium');
    this.applyDelta(1, 'roundOk');
  },

  onBuzz() {
    vibrate('heavy');
    wx.showToast({ title: '🚨 踩禁词 −1 分！', icon: 'none', duration: 900 });
    this.applyDelta(-1, 'roundBuzz');
  },

  onSkip() {
    vibrate('light');
    this.applyDelta(0, 'roundSkip');
  },

  onSwitchNextTeam() {
    vibrate();
    this.setData({
      activeTeam: this.data.activeTeam === 'red' ? 'blue' : 'red',
      phase: 'ready',
    });
  },

  onResetScores() {
    vibrate();
    this.setData({ redScore: 0, blueScore: 0, activeTeam: 'red', phase: 'ready' });
  },
});
