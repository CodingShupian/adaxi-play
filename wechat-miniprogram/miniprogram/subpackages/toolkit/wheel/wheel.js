const { vibrate } = require('../../../utils/storage');

const WHEEL_COLORS = [
  '#F97316', '#3B82F6', '#EC4899', '#10B981',
  '#8B5CF6', '#F59E0B', '#06B6D4', '#EF4444',
  '#6366F1', '#14B8A6', '#D946EF', '#84CC16',
];

const WHEEL_PRESETS = [
  {
    id: 'punish',
    name: '酒桌惩罚',
    icon: '🍺',
    items: ['干一杯', '喝半杯', '指定下家喝', '免罚一次', '真心话一题', '大冒险一题', '全场干杯', '左邻右舍陪喝'],
  },
  {
    id: 'food',
    name: '今晚吃啥',
    icon: '🍜',
    items: ['火锅', '烧烤', '日料', '烤肉', '湘菜川菜', '披萨汉堡', '小龙虾', '粤菜茶点'],
  },
  {
    id: 'pay',
    name: '谁来买单',
    icon: '💸',
    items: ['1号买单', '2号买单', '3号买单', '4号买单', 'AA制', '石头剪刀布'],
  },
  {
    id: 'cups',
    name: '喝几杯',
    icon: '🥃',
    items: ['抿一口', '半杯', '满杯', '两杯', '喝水免酒', '指定一人替喝'],
  },
  {
    id: 'game',
    name: '玩什么游戏',
    icon: '🎮',
    items: ['谁是卧底', '间谍危机', '狼人杀', '阿瓦隆', '疯狂猜词', '真心话大冒险', '数字炸弹', '大话骰'],
  },
];

const CUSTOM_WHEEL_KEY = 'whoru_mp_wheel_custom_v1';

Page({
  data: {
    presets: WHEEL_PRESETS,
    activePresetId: 'punish',
    items: [...WHEEL_PRESETS[0].items],
    spinning: false,
    resultText: '',
    newItemInput: '',
  },

  canvasNode: null,
  ctx: null,
  canvasSize: 300,
  currentAngle: 0, // 弧度

  onReady() {
    this.initCanvas();
  },

  onResize() {
    this.initCanvas();
  },

  initCanvas() {
    const query = wx.createSelectorQuery();
    query
      .select('#wheelCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node) return;
        const canvas = res[0].node;
        const size = res[0].width || 300;
        const dpr = wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : 2;
        canvas.width = size * dpr;
        canvas.height = size * dpr;
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        this.canvasNode = canvas;
        this.ctx = ctx;
        this.canvasSize = size;
        this.drawWheel(this.currentAngle);
      });
  },

  drawWheel(angleOffset) {
    const ctx = this.ctx;
    if (!ctx) return;
    const items = this.data.items;
    const count = items.length;
    if (count === 0) return;

    const size = this.canvasSize;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 8;
    const slice = (Math.PI * 2) / count;

    ctx.clearRect(0, 0, size, size);

    // 外圈金边
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 5, 0, Math.PI * 2);
    ctx.fillStyle = '#1d2233';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(252, 211, 77, 0.55)';
    ctx.stroke();

    for (let i = 0; i < count; i += 1) {
      const start = angleOffset + i * slice;
      const end = start + slice;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length];
      ctx.fill();

      ctx.lineWidth = 2;
      ctx.strokeStyle = '#0f111a';
      ctx.stroke();

      // 扇区文字
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + slice / 2);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = count > 8 ? 'bold 12px sans-serif' : 'bold 14px sans-serif';
      const label = items[i].length > 7 ? items[i].slice(0, 6) + '…' : items[i];
      ctx.fillText(label, radius - 14, 0);
      ctx.restore();
    }
  },

  onPickPreset(e) {
    if (this.data.spinning) return;
    vibrate();
    const id = e.currentTarget.dataset.id;
    const p = WHEEL_PRESETS.find((x) => x.id === id);
    if (!p) return;
    this.setData({ activePresetId: id, items: [...p.items], resultText: '' }, () => {
      this.drawWheel(this.currentAngle);
    });
  },

  onNewItemInput(e) {
    this.setData({ newItemInput: e.detail.value });
  },

  onAddItem() {
    if (this.data.spinning) return;
    const text = String(this.data.newItemInput || '').trim();
    if (!text) return;
    if (this.data.items.length >= 12) {
      wx.showToast({ title: '最多支持 12 个选项', icon: 'none' });
      return;
    }
    vibrate();
    const items = [...this.data.items, text];
    this.setData({ items, newItemInput: '', activePresetId: '' }, () => {
      this.drawWheel(this.currentAngle);
    });
    try {
      wx.setStorageSync(CUSTOM_WHEEL_KEY, items);
    } catch (e) {}
  },

  onRemoveItem(e) {
    if (this.data.spinning) return;
    if (this.data.items.length <= 2) {
      wx.showToast({ title: '至少保留 2 个选项', icon: 'none' });
      return;
    }
    vibrate();
    const idx = Number(e.currentTarget.dataset.idx);
    const items = this.data.items.filter((_, i) => i !== idx);
    this.setData({ items, activePresetId: '' }, () => {
      this.drawWheel(this.currentAngle);
    });
  },

  onSpin() {
    if (this.data.spinning || this.data.items.length < 2) return;
    vibrate('medium');
    this.setData({ spinning: true, resultText: '' });

    const startAngle = this.currentAngle;
    const extraTurns = (5 + Math.random() * 3) * Math.PI * 2;
    const randomOffset = Math.random() * Math.PI * 2;
    const totalDelta = extraTurns + randomOffset;
    const duration = 3600;
    const startTs = Date.now();

    const raf = (fn) => {
      if (this.canvasNode && typeof this.canvasNode.requestAnimationFrame === 'function') {
        this.canvasNode.requestAnimationFrame(fn);
      } else {
        setTimeout(fn, 16);
      }
    };

    const tick = () => {
      const elapsed = Date.now() - startTs;
      const t = Math.min(1, elapsed / duration);
      // Cubic ease-out 顺滑减速
      const eased = 1 - Math.pow(1 - t, 3);
      const angle = startAngle + totalDelta * eased;
      this.currentAngle = angle;
      this.drawWheel(angle);

      if (t < 1) {
        raf(tick);
      } else {
        this.finishSpin(angle);
      }
    };

    raf(tick);
  },

  finishSpin(finalAngle) {
    const items = this.data.items;
    const count = items.length;
    const slice = (Math.PI * 2) / count;
    // 指针位于顶部（-Math.PI / 2 方向）
    const pointerAngle = (-Math.PI / 2 - finalAngle) % (Math.PI * 2);
    const normalized = (pointerAngle + Math.PI * 2) % (Math.PI * 2);
    const winIdx = Math.floor(normalized / slice) % count;
    const winner = items[winIdx];

    vibrate('heavy');
    this.setData({
      spinning: false,
      resultText: winner,
    });
  },
});
