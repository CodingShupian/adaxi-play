const { shuffleArray } = require('../../../utils/engine');
const { vibrate } = require('../../../utils/storage');

const FINGER_COLORS = ['#FF6B4A', '#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#A855F7', '#06B6D4', '#84CC16'];

Page({
  data: {
    winnerCount: 1,
    minRequired: 2,
    fingers: [],
    countdown: 0,
    locked: false,
    statusText: '当前触控：0 根手指',
  },

  timerId: null,
  colorMap: {},
  colorCursor: 0,
  winnerIds: [],

  onUnload() {
    this.clearCountdown();
  },

  noop() {},

  clearCountdown() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  },

  onPickWinnerCount(e) {
    vibrate();
    const n = Number(e.currentTarget.dataset.n);
    this.clearCountdown();
    this.winnerIds = [];
    this.setData({
      winnerCount: n,
      minRequired: n + 1,
      countdown: 0,
      locked: false,
    });
  },

  getColorForId(id) {
    if (!this.colorMap[id]) {
      this.colorMap[id] = FINGER_COLORS[this.colorCursor % FINGER_COLORS.length];
      this.colorCursor += 1;
    }
    return this.colorMap[id];
  },

  onTouchUpdate(e) {
    const rawTouches = Array.isArray(e.touches) ? e.touches : [];
    const { minRequired, locked } = this.data;

    // 所有手指松开后，重置状态准备下一轮
    if (rawTouches.length === 0) {
      this.clearCountdown();
      this.winnerIds = [];
      this.setData({
        fingers: [],
        countdown: 0,
        locked: false,
        statusText: '当前触控：0 根手指',
      });
      return;
    }

    const winSet = new Set(this.winnerIds);
    const fingers = rawTouches.map((t) => ({
      id: t.identifier,
      x: t.clientX,
      y: t.clientY,
      color: this.getColorForId(t.identifier),
      isWinner: locked && winSet.has(t.identifier),
    }));

    if (locked) {
      this.setData({ fingers });
      return;
    }

    const prevCount = this.data.fingers.length;
    this.setData({
      fingers,
      statusText: `当前触控：${fingers.length} 根手指（需至少 ${minRequired} 根）`,
    });

    // 手指数量变化时重新触发/取消 3 秒倒计时
    if (fingers.length !== prevCount) {
      this.clearCountdown();
      if (fingers.length >= minRequired) {
        this.startCountdown();
      } else {
        this.setData({ countdown: 0 });
      }
    }
  },

  startCountdown() {
    this.clearCountdown();
    vibrate('light');
    this.setData({ countdown: 3 });

    this.timerId = setInterval(() => {
      const next = this.data.countdown - 1;
      if (next > 0) {
        vibrate('medium');
        this.setData({ countdown: next });
        return;
      }

      // 倒计时归零，锁定天选之人！
      this.clearCountdown();
      const current = this.data.fingers;
      if (current.length < this.data.minRequired) {
        this.setData({ countdown: 0 });
        return;
      }

      const picked = shuffleArray(current).slice(0, this.data.winnerCount);
      const winIds = picked.map((f) => f.id);
      this.winnerIds = winIds;
      const winSet = new Set(winIds);

      vibrate('heavy');
      this.setData({
        countdown: 0,
        locked: true,
        statusText: `已从 ${current.length} 人中随机锁定 ${winIds.length} 位天选之人！`,
        fingers: current.map((f) => ({ ...f, isWinner: winSet.has(f.id) })),
      });
    }, 900);
  },
});
