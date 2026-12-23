const { vibrate } = require('../../../utils/storage');

// 3x3 宫格骰子点数映射
const PIP_PATTERNS = {
  1: [0, 0, 0, 0, 1, 0, 0, 0, 0],
  2: [1, 0, 0, 0, 0, 0, 0, 0, 1],
  3: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  4: [1, 0, 1, 0, 0, 0, 1, 0, 1],
  5: [1, 0, 1, 0, 1, 0, 1, 0, 1],
  6: [1, 0, 1, 1, 0, 1, 1, 0, 1],
};

Page({
  data: {
    diceCount: 5,
    diceList: [],
    totalPoints: 0,
    pointsSummary: '',
    lidState: 'open', // closed | peek | open
    isShaking: false,
  },

  lastShakeTs: 0,

  onLoad() {
    this.rollInternal(5, false);
  },

  onShow() {
    this.startShakeListen();
  },

  onHide() {
    this.stopShakeListen();
  },

  onUnload() {
    this.stopShakeListen();
  },

  startShakeListen() {
    try {
      wx.startAccelerometer({ interval: 'ui' });
      wx.onAccelerometerChange((res) => {
        const mag = Math.abs(res.x) + Math.abs(res.y) + Math.abs(res.z);
        const now = Date.now();
        if (mag > 2.6 && now - this.lastShakeTs > 1100) {
          this.lastShakeTs = now;
          this.onRollDice();
        }
      });
    } catch (e) {
      // 忽略模拟器不支持加速度计
    }
  },

  stopShakeListen() {
    try {
      wx.stopAccelerometer();
      wx.offAccelerometerChange();
    } catch (e) {}
  },

  rollInternal(count, closeLid = true) {
    const diceList = [];
    const freq = {};
    let total = 0;

    for (let i = 0; i < count; i += 1) {
      const val = Math.floor(Math.random() * 6) + 1;
      total += val;
      freq[val] = (freq[val] || 0) + 1;
      diceList.push({
        idx: i,
        val,
        pips: PIP_PATTERNS[val],
      });
    }

    const summary = Object.keys(freq)
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => `${k}点×${freq[k]}`)
      .join(' · ');

    this.setData({
      diceCount: count,
      diceList,
      totalPoints: total,
      pointsSummary: summary,
      lidState: closeLid ? 'closed' : 'open',
      isShaking: closeLid,
    });

    if (closeLid) {
      vibrate('heavy');
      setTimeout(() => {
        this.setData({ isShaking: false });
      }, 450);
    }
  },

  onChangeCount(e) {
    const next = Math.max(1, Math.min(6, this.data.diceCount + Number(e.currentTarget.dataset.delta)));
    if (next === this.data.diceCount) return;
    vibrate();
    this.rollInternal(next, false);
  },

  onRollDice() {
    if (this.data.isShaking) return;
    this.rollInternal(this.data.diceCount, true);
  },

  onPeekStart() {
    if (this.data.lidState === 'open') return;
    vibrate('light');
    this.setData({ lidState: 'peek' });
  },

  onPeekEnd() {
    if (this.data.lidState === 'peek') {
      this.setData({ lidState: 'closed' });
    }
  },

  onToggleLid() {
    vibrate('medium');
    this.setData({
      lidState: this.data.lidState === 'open' ? 'closed' : 'open',
    });
  },
});
