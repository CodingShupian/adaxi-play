/**
 * 聚会万能工具箱（4 款工具）
 * 1. 聚会抽牌（54 张扑克随机抽牌 / 一键洗牌 + 健康聚会趣味规则）
 * 2. 大话骰盅（1–6 颗实体红点骰子 + 按住掀盅偷看 + 摇骰动画）
 * 3. 聚会大转盘（60fps Canvas 顺滑旋转 + 3 套健康预设 + 自定义选项）
 * 4. 按手指（微信原生多点触控手指轮盘 + 4 人模拟演示）
 */

const SUITS = [
  { sym: '♠', red: false, name: '黑桃' },
  { sym: '♥', red: true, name: '红桃' },
  { sym: '♣', red: false, name: '梅花' },
  { sym: '♦', red: true, name: '方块' },
];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

// 健康无酒精、符合微信休闲小游戏审核规范的聚会 A-K 挑战规则
const POKER_RULES = {
  A: '指定卡：指定在座任意一人回答 1 个真心话！',
  2: '接龙卡：全场从你开始成语接龙，卡壳者表演才艺！',
  3: '抢答卡：说一个品类，轮流说名词，重复者受趣味惩罚！',
  4: '夸夸卡：认真夸奖你对面的人 15 秒不能停！',
  5: '照相机：所有人立刻定格 5 秒，先动的人做 5 个深蹲！',
  6: '模仿秀：模仿一个动物或表情包，让大家猜！',
  7: '逢七过：全场报数逢 7 或 7 的倍数拍手，错者表演！',
  8: '茶歇卡：获得一次「随时暂停休息 1 分钟」特权！',
  9: '冷笑话：现场讲一个冷笑话，没人笑就再讲一个！',
  10: '话题王：定一个「我从来没有做过」话题，做过的举手！',
  J: '左边接招：你左手边的人完成一次大冒险！',
  Q: '右边接招：你右手边的人完成一次大冒险！',
  K: '国王卡：全场向你鼓掌 3 秒，并由你定下一轮规则！',
  '大王': '万能王牌：获得 1 张免罚金牌，或指定两人猜拳！',
  '小王': '幸运王牌：让全场每人送你一句彩虹屁！',
};

const WHEEL_TEMPLATES = [
  { id: 'party', name: '🎉 聚会挑战', items: ['做 5 个深蹲', '清唱 2 句歌', '夸右边的人', '讲冷笑话', '学猫叫一声', '安全豁免!', '真心话 1 题', '模仿表情包'] },
  { id: 'food', name: '🍜 今晚吃啥', items: ['火锅', '烧烤', '日料', '麻辣烫', '汉堡披萨', '粤菜茶点', '川湘菜', '奶茶甜品'] },
  { id: 'who', name: '💸 谁来买单', items: ['1号买单', '2号买单', '3号买单', '4号买单', 'AA 平摊', '猜拳决胜'] },
];

const WHEEL_COLORS = ['#FF6A1A', '#F7E018', '#3FA9F5', '#00D084', '#FF5492', '#A77BFF', '#4FE3F5', '#B8F24D', '#FF9F1C', '#FF7A59'];
const FINGER_COLORS = ['#FF6A1A', '#3FA9F5', '#00D084', '#FF5492', '#A77BFF', '#F7E018', '#4FE3F5', '#B8F24D'];

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

function buildDeck(withJokers) {
  const deck = [];
  SUITS.forEach((s) => {
    RANKS.forEach((r) => {
      deck.push({ rank: r, suit: s.sym, red: s.red, label: `${s.sym}${r}` });
    });
  });
  if (withJokers) {
    deck.push({ rank: '大王', suit: '★', red: true, label: '大王', joker: true });
    deck.push({ rank: '小王', suit: '☆', red: false, label: '小王', joker: true });
  }
  return shuffle(deck);
}

function createToolkitGames(ui, data, analytics) {
  const P = ui.PALETTE;
  const ctx = ui.ctx;

  /* =========================================================
   * 1. 聚会抽牌（54 张扑克）
   * ========================================================= */
  const pk = {
    withJokers: true,
    noReplace: true,
    deck: buildDeck(true),
    current: null,
    history: [],
    showRules: false,
    wobbleUntil: 0,
  };

  function pkShuffle() {
    pk.deck = buildDeck(pk.withJokers);
    pk.current = null;
    pk.history = [];
    pk.wobbleUntil = Date.now() + 340;
    ui.vib('medium');
    ui.toast(`已重新洗牌（共 ${pk.deck.length} 张）`);
  }

  function pkDraw() {
    if (pk.noReplace) {
      if (pk.deck.length === 0) {
        ui.toast('整副牌抽完啦！已自动为你重新洗牌');
        pk.deck = buildDeck(pk.withJokers);
        pk.history = [];
      }
      pk.current = pk.deck.pop();
    } else {
      const full = buildDeck(pk.withJokers);
      pk.current = full[Math.floor(Math.random() * full.length)];
    }
    pk.history.unshift(pk.current.label);
    if (pk.history.length > 12) pk.history.pop();
    ui.vib('medium');
    analytics.trackStart('poker', pk.noReplace ? 'deck' : 'infinite', 1);
  }

  const poker = {
    title: '聚会抽牌',
    reset() { pk.showRules = false; },
    rightBtn() {
      return { label: pk.showRules ? '返回抽牌' : '📜 规则', fill: P.yellow, onTap: () => { pk.showRules = !pk.showRules; ui.state.scrollY = 0; } };
    },
    tick(now) {
      if (pk.wobbleUntil > now) ui.state.dirty = true;
    },
    render(y, x, w) {
      if (pk.showRules) {
        const keys = Object.keys(POKER_RULES);
        const h = 44 + keys.length * 40 + 12;
        ui.drawBox(x, y, w, h, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText('📜 聚会抽牌 A–K 趣味挑战规则', x + 14, y + 14, { size: 15, weight: 900 });
        keys.forEach((k, i) => {
          const ry = y + 46 + i * 40;
          ui.drawPill(x + 14, ry, k, { fill: k === '大王' || k === 'A' ? P.orange : P.ink, color: P.white, h: 24, size: 11.5 });
          ui.drawText(POKER_RULES[k], x + 66, ry + 12, { size: 12.5, weight: 800, baseline: 'middle', maxW: w - 80 });
        });
        return y + h + 18;
      }

      const halfW = (w - 8) / 2;
      ui.drawSeg(x, y, halfW, 38, [
        { value: true, label: '54含王' },
        { value: false, label: '52无王' },
      ], pk.withJokers, (v) => { pk.withJokers = v; pkShuffle(); });
      ui.drawSeg(x + halfW + 8, y, halfW, 38, [
        { value: true, label: '不放回' },
        { value: false, label: '无限抽' },
      ], pk.noReplace, (v) => { pk.noReplace = v; });
      y += 52;

      // 扑克牌主体（带洗牌轻微抖动动效）
      const now = Date.now();
      const wobbleX = pk.wobbleUntil > now ? Math.sin(now * 0.08) * 6 : 0;
      const cw = Math.min(220, w - 70);
      const ch = 278;
      const cx = x + (w - cw) / 2 + wobbleX;
      if (!pk.current) {
        ui.drawBox(cx, y, cw, ch, { r: 22, fill: P.green, strokeWidth: 3.5, shadowX: 5, shadowY: 6 });
        ui.drawBox(cx + 12, y + 12, cw - 24, ch - 24, { r: 16, fill: P.ink, stroke: P.yellow, strokeWidth: 2, shadowX: 0, shadowY: 0 });
        ui.drawText('🃏', cx + cw / 2, y + 108, { size: 54, weight: 900, align: 'center', baseline: 'middle' });
        ui.drawText('点击抽一张牌', cx + cw / 2, y + 178, { size: 17, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
        ui.drawText(pk.noReplace ? `剩余 ${pk.deck.length} 张` : '无限随机模式', cx + cw / 2, y + 210, { size: 12.5, weight: 800, color: P.white, align: 'center', baseline: 'middle' });
      } else {
        const c = pk.current;
        const col = c.red ? P.redText : P.ink;
        ui.drawBox(cx, y, cw, ch, { r: 22, fill: P.white, strokeWidth: 3.5, shadowX: 5, shadowY: 6 });
        ui.drawText(c.rank, cx + 18, y + 16, { size: c.joker ? 18 : 26, weight: 900, color: col });
        ui.drawText(c.suit, cx + 20, y + 46, { size: 22, weight: 900, color: col });
        ui.drawText(c.joker ? (c.red ? '👑' : '🃏') : c.suit, cx + cw / 2, y + ch / 2 - 4, { size: 78, weight: 900, color: col, align: 'center', baseline: 'middle' });
        ui.drawText(c.rank, cx + cw - 18, y + ch - 44, { size: c.joker ? 16 : 24, weight: 900, color: col, align: 'right' });
        ui.drawText(c.suit, cx + cw - 20, y + ch - 22, { size: 18, weight: 900, color: col, align: 'right', baseline: 'middle' });
      }
      ui.regHit({ x: cx, y, w: cw, h: ch }, () => pkDraw());
      y += ch + 14;

      if (pk.current) {
        ui.drawBox(x, y, w, 64, { r: 16, fill: P.yellow, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`✨ ${pk.current.label} 聚会玩法`, x + 14, y + 12, { size: 13, weight: 900 });
        ui.drawText(POKER_RULES[pk.current.rank] || '自由发挥趣味挑战！', x + 14, y + 36, { size: 13, weight: 800, maxW: w - 28 });
        y += 76;
      }

      const bw = (w - 10) / 2;
      ui.drawBtn(x, y, bw, 52, pk.noReplace ? `🃏 抽牌 (${pk.deck.length})` : '🃏 抽一张牌', 'main', () => pkDraw(), { size: 16 });
      ui.drawBtn(x + bw + 10, y, bw, 52, '🔀 重新洗牌', 'sec', () => pkShuffle(), { size: 16 });
      y += 66;

      if (pk.history.length > 0) {
        ui.drawText('最近已抽：', x + 2, y, { size: 12.5, weight: 800, color: P.muted });
        y += 22;
        y = ui.drawChipFlow(x, y, w, pk.history.map((h) => ({ label: h })), () => {}) + 14;
      }
      return y;
    },
  };

  /* =========================================================
   * 2. 大话骰盅
   * ========================================================= */
  const dc = {
    count: 5,
    vals: [1, 3, 4, 5, 6],
    covered: false,
    peeking: false,
    rollUntil: 0,
  };

  function dcRoll() {
    dc.rollUntil = Date.now() + 420;
    dc.covered = true;
    dc.peeking = false;
    dc.vals = Array.from({ length: dc.count }, () => Math.floor(Math.random() * 6) + 1);
    ui.vib('heavy');
    analytics.trackStart('dice', 'local', dc.count);
  }

  function drawDieFace(x, y, size, val) {
    ui.drawBox(x, y, size, size, { r: 14, fill: P.white, strokeWidth: 2.5, shadowX: 2, shadowY: 3 });
    const pipMap = {
      1: [[0.5, 0.5]],
      2: [[0.28, 0.28], [0.72, 0.72]],
      3: [[0.26, 0.26], [0.5, 0.5], [0.74, 0.74]],
      4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
      5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
      6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.5], [0.72, 0.5], [0.28, 0.76], [0.72, 0.76]],
    };
    const isRed = val === 1 || val === 4;
    const rad = val === 1 ? size * 0.14 : size * 0.095;
    (pipMap[val] || pipMap[1]).forEach(([px, py]) => {
      ctx.fillStyle = isRed ? P.redText : P.ink;
      ctx.beginPath();
      ctx.arc(x + size * px, y + size * py, rad, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  const dice = {
    title: '大话骰盅',
    reset() { dc.peeking = false; },
    rightBtn() { return null; },
    tick(now) {
      if (dc.rollUntil > now) {
        dc.vals = Array.from({ length: dc.count }, () => Math.floor(Math.random() * 6) + 1);
        ui.state.dirty = true;
      }
    },
    render(y, x, w) {
      // 骰子数量选择
      ui.drawBox(x, y, w, 54, { r: 16, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
      ui.drawText(`🎲 骰子数量：${dc.count} 颗`, x + 14, y + 27, { size: 15, weight: 900, baseline: 'middle' });
      ui.drawBtn(x + w - 98, y + 10, 38, 34, '−', 'warn', () => {
        if (dc.count > 1) { dc.count -= 1; dc.vals = dc.vals.slice(0, dc.count); ui.vib('light'); }
      }, { size: 18, r: 10, shadowX: 1, shadowY: 2, disabled: dc.count <= 1 });
      ui.drawBtn(x + w - 50, y + 10, 38, 34, '+', 'warn', () => {
        if (dc.count < 6) { dc.count += 1; dc.vals.push(Math.floor(Math.random() * 6) + 1); ui.vib('light'); }
      }, { size: 18, r: 10, shadowX: 1, shadowY: 2, disabled: dc.count >= 6 });
      y += 68;

      // 骰盅盘面
      const now = Date.now();
      const shaking = dc.rollUntil > now;
      const trayH = 248;
      const shakeX = shaking ? Math.sin(now * 0.09) * 8 : 0;
      ui.drawBox(x + shakeX, y, w, trayH, { r: 22, fill: P.lime, strokeWidth: 3, shadowX: 4, shadowY: 5 });

      if (dc.covered && !dc.peeking) {
        ui.drawBox(x + 28 + shakeX, y + 26, w - 56, trayH - 52, { r: 26, fill: P.ink, stroke: P.yellow, strokeWidth: 3, shadowX: 0, shadowY: 0 });
        ui.drawText('🎩 骰盅已盖紧', x + w / 2 + shakeX, y + 104, { size: 22, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
        ui.drawText(shaking ? '正在哗啦啦摇骰中…' : '按住下方按钮可偷偷掀盅看点数', x + w / 2 + shakeX, y + 146, { size: 13, weight: 800, color: P.white, align: 'center', baseline: 'middle' });
      } else {
        const cols = Math.min(3, dc.count);
        const rows = Math.ceil(dc.count / 3);
        const sz = 66;
        const gap = 16;
        const totalW = cols * sz + (cols - 1) * gap;
        const totalH = rows * sz + (rows - 1) * gap;
        const sx = x + (w - totalW) / 2;
        const sy = y + (trayH - totalH) / 2 - 10;
        dc.vals.forEach((v, idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          drawDieFace(sx + col * (sz + gap), sy + row * (sz + gap), sz, v);
        });
        const sum = dc.vals.reduce((a, b) => a + b, 0);
        ui.drawPill(x + w / 2 - 58, y + trayH - 36, `总点数：${sum} 点`, { fill: P.ink, color: P.yellow, h: 26, size: 12.5 });
      }
      y += trayH + 16;

      y = ui.drawBtn(x, y, w, 54, '🎲 摇一摇骰子（自动盖盅）', 'main', () => dcRoll(), { size: 17 }) + 12;

      const halfW = (w - 10) / 2;
      ui.drawBtn(x, y, halfW, 50, dc.peeking ? '👀 偷看中（松手盖回）' : '👀 按住掀盅偷看', 'dark', null, {
        size: 13.5,
        onHoldStart: () => { ui.vib('light'); dc.peeking = true; },
        onHoldEnd: () => { dc.peeking = false; },
      });
      ui.drawBtn(x + halfW + 10, y, halfW, 50, dc.covered ? '🔓 公开开盅' : '🔒 盖上骰盅', 'sec', () => {
        ui.vib('medium');
        dc.covered = !dc.covered;
        dc.peeking = false;
      }, { size: 14 });
      return y + 66;
    },
  };

  /* =========================================================
   * 3. 聚会大转盘（60fps Canvas 顺滑旋转）
   * ========================================================= */
  const wh = {
    tplId: 'party',
    items: WHEEL_TEMPLATES[0].items.slice(),
    angle: 0,
    spinning: false,
    startAngle: 0,
    targetAngle: 0,
    spinStart: 0,
    spinDur: 3400,
    result: '',
  };

  function whSpin() {
    if (wh.spinning || wh.items.length < 2) return;
    wh.spinning = true;
    wh.result = '';
    wh.startAngle = wh.angle;
    wh.targetAngle = wh.angle + Math.PI * 2 * (5 + Math.random() * 3) + Math.random() * Math.PI * 2;
    wh.spinStart = Date.now();
    ui.vib('medium');
    analytics.trackStart('wheel', wh.tplId, wh.items.length);
  }

  const wheel = {
    title: '聚会大转盘',
    reset() { wh.spinning = false; },
    rightBtn() { return null; },
    tick(now) {
      if (!wh.spinning) return;
      const t = Math.min(1, (now - wh.spinStart) / wh.spinDur);
      const ease = 1 - Math.pow(1 - t, 3);
      wh.angle = wh.startAngle + (wh.targetAngle - wh.startAngle) * ease;
      ui.state.dirty = true;
      if (t >= 1) {
        wh.spinning = false;
        const n = wh.items.length;
        const slice = (Math.PI * 2) / n;
        // 指针在正上方（-PI/2）
        const norm = (((-Math.PI / 2 - wh.angle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const idx = Math.floor(norm / slice) % n;
        wh.result = wh.items[idx];
        ui.vib('long');
        analytics.trackFinish('wheel', wh.tplId);
      }
    },
    render(y, x, w) {
      // 3 套预设切换
      y = ui.drawSeg(x, y, w, 40, WHEEL_TEMPLATES.map((t) => ({ value: t.id, label: t.name })), wh.tplId, (id) => {
        const found = WHEEL_TEMPLATES.find((t) => t.id === id);
        if (found) {
          wh.tplId = id;
          wh.items = found.items.slice();
          wh.result = '';
          wh.spinning = false;
        }
      }) + 14;

      // 转盘画布
      const R = Math.min(138, (w - 36) / 2);
      const cx = x + w / 2;
      const cy = y + R + 22;

      // 外圈阴影与黑环
      ctx.save();
      ctx.fillStyle = P.ink;
      ctx.beginPath();
      ctx.arc(cx + 4, cy + 5, R + 5, 0, Math.PI * 2);
      ctx.fill();

      const n = wh.items.length;
      const slice = (Math.PI * 2) / n;
      for (let i = 0; i < n; i += 1) {
        const a0 = wh.angle + i * slice;
        const a1 = a0 + slice;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, R, a0, a1);
        ctx.closePath();
        ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length];
        ctx.fill();
        ctx.strokeStyle = P.ink;
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a0 + slice / 2);
        ctx.fillStyle = P.ink;
        ctx.font = ui.font(n > 8 ? 11 : 12.5, 900);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const txt = wh.items[i].length > 6 ? wh.items[i].slice(0, 5) + '…' : wh.items[i];
        ctx.fillText(txt, R - 14, 0);
        ctx.restore();
      }

      // 外圆粗黑描边
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 4;
      ctx.stroke();

      // 顶部指针三角
      ctx.beginPath();
      ctx.moveTo(cx, cy - R + 16);
      ctx.lineTo(cx - 13, cy - R - 14);
      ctx.lineTo(cx + 13, cy - R - 14);
      ctx.closePath();
      ctx.fillStyle = P.pink;
      ctx.fill();
      ctx.strokeStyle = P.ink;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // 中心 GO 按钮
      ctx.beginPath();
      ctx.arc(cx, cy, 32, 0, Math.PI * 2);
      ctx.fillStyle = P.ink;
      ctx.fill();
      ctx.strokeStyle = P.yellow;
      ctx.lineWidth = 3;
      ctx.stroke();
      ui.drawText(wh.spinning ? '…' : 'GO!', cx, cy, { size: 17, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
      ctx.restore();

      ui.regHit({ x: cx - 36, y: cy - 36, w: 72, h: 72 }, () => whSpin());
      y = cy + R + 18;

      if (wh.result) {
        ui.drawBox(x, y, w, 58, { r: 16, fill: P.yellow, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`🎯 转中结果：${wh.result}`, x + w / 2, y + 29, { size: 18, weight: 900, align: 'center', baseline: 'middle', maxW: w - 24 });
        y += 70;
      }

      y = ui.drawBtn(x, y, w, 50, wh.spinning ? '🎡 正在旋转中…' : '🎡 开始旋转大转盘', 'main', () => whSpin(), { disabled: wh.spinning, size: 16 }) + 16;

      // 选项列表 + 自定义添加
      ui.drawText('当前转盘选项（点标签删除，至少保留 2 项）：', x + 2, y, { size: 12.5, weight: 800, color: P.muted });
      y += 24;
      const chipItems = wh.items.map((t, i) => ({ id: i, label: `${t} ×` })).concat([{ id: -1, label: '＋ 自定义添加', active: true }]);
      y = ui.drawChipFlow(x, y, w, chipItems, (it) => {
        if (it.id === -1) {
          ui.openNativeTextInput('输入新选项文字后点完成', 10, (val) => {
            if (wh.items.length >= 12) { ui.toast('最多添加 12 个选项'); return; }
            wh.items.push(val);
            ui.state.dirty = true;
          });
        } else if (wh.items.length > 2) {
          wh.items.splice(it.id, 1);
        } else {
          ui.toast('至少需要保留 2 个选项哦');
        }
      }) + 16;
      return y;
    },
  };

  /* =========================================================
   * 4. 按手指（原生多点触控手指轮盘 + 4 人演示）
   * ========================================================= */
  const fg = {
    arenaRect: null,
    fingers: [], // { id, x, y, color, label }
    demoMode: false,
    countdownStart: 0,
    winnerId: null,
  };

  function fgReset() {
    fg.fingers = [];
    fg.demoMode = false;
    fg.countdownStart = 0;
    fg.winnerId = null;
  }

  function fgStartDemo() {
    const r = fg.arenaRect || { x: 20, y: 160, w: 335, h: 360 };
    fg.demoMode = true;
    fg.winnerId = null;
    fg.fingers = [
      { id: 'd1', x: r.x + r.w * 0.28, y: r.y + r.h * 0.30, color: FINGER_COLORS[0], label: '1' },
      { id: 'd2', x: r.x + r.w * 0.72, y: r.y + r.h * 0.32, color: FINGER_COLORS[1], label: '2' },
      { id: 'd3', x: r.x + r.w * 0.30, y: r.y + r.h * 0.72, color: FINGER_COLORS[2], label: '3' },
      { id: 'd4', x: r.x + r.w * 0.70, y: r.y + r.h * 0.70, color: FINGER_COLORS[3], label: '4' },
    ];
    fg.countdownStart = Date.now();
    ui.vib('medium');
    analytics.trackStart('finger', 'demo', 4);
    ui.state.dirty = true;
  }

  const finger = {
    title: '按手指轮盘',
    reset: fgReset,
    rightBtn() {
      return { label: '重置', fill: P.white, onTap: () => { fgReset(); } };
    },
    onRawTouch(touches) {
      if (fg.demoMode || fg.winnerId) return false;
      const r = fg.arenaRect;
      if (!r) return false;
      const inside = (touches || []).filter((t) => {
        const sy = t.clientY + ui.state.scrollY;
        return t.clientX >= r.x && t.clientX <= r.x + r.w && sy >= r.y && sy <= r.y + r.h;
      });
      if (inside.length === 0 && fg.fingers.length === 0) return false;
      const prevCount = fg.fingers.length;
      fg.fingers = inside.map((t, idx) => ({
        id: String(t.identifier),
        x: t.clientX,
        y: t.clientY + ui.state.scrollY,
        color: FINGER_COLORS[idx % FINGER_COLORS.length],
        label: String(idx + 1),
      }));
      if (fg.fingers.length >= 2) {
        if (fg.fingers.length !== prevCount) {
          fg.countdownStart = Date.now();
          ui.vib('light');
        }
      } else {
        fg.countdownStart = 0;
      }
      ui.state.dirty = true;
      return true;
    },
    tick(now) {
      if (fg.countdownStart && !fg.winnerId && fg.fingers.length >= 2) {
        ui.state.dirty = true;
        if (now - fg.countdownStart >= 3000) {
          const picked = fg.fingers[Math.floor(Math.random() * fg.fingers.length)];
          fg.winnerId = picked.id;
          fg.countdownStart = 0;
          ui.vib('long');
          analytics.trackStart('finger', fg.demoMode ? 'demo' : 'touch', fg.fingers.length);
          analytics.trackFinish('finger', fg.demoMode ? 'demo' : 'touch');
        }
      }
    },
    render(y, x, w) {
      const now = Date.now();
      const arenaH = Math.max(330, ui.state.H - y - 120);
      fg.arenaRect = { x, y, w, h: arenaH };
      ui.drawBox(x, y, w, arenaH, { r: 22, fill: P.ink, strokeWidth: 3, shadowX: 4, shadowY: 5 });

      if (fg.fingers.length === 0) {
        ui.drawText('👆 每人伸出 1 根手指', x + w / 2, y + arenaH / 2 - 22, { size: 22, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
        ui.drawText('同时按住黑色区域 3 秒，随机锁定天选之人！', x + w / 2, y + arenaH / 2 + 16, { size: 13.5, weight: 800, color: P.white, align: 'center', baseline: 'middle', maxW: w - 36 });
      } else {
        // 顶部状态提示
        let statusText = `已按住 ${fg.fingers.length} 根手指（需 ≥ 2 人）`;
        if (fg.winnerId) statusText = '👑 天选之人已锁定！';
        else if (fg.countdownStart) {
          const rem = Math.max(0, (3000 - (now - fg.countdownStart)) / 1000).toFixed(1);
          statusText = `⚡ 锁定倒计时 ${rem}s · 别松手！`;
        }
        ui.drawPill(x + 16, y + 14, statusText, { fill: fg.winnerId ? P.yellow : P.orange, color: fg.winnerId ? P.ink : P.white, h: 28, size: 13 });

        fg.fingers.forEach((f) => {
          const isWin = fg.winnerId && fg.winnerId === f.id;
          if (fg.winnerId && !isWin) return;
          const pulse = 1 + Math.sin(now * 0.015) * 0.12;
          const r = (isWin ? 46 : 36) * pulse;
          ctx.save();
          ctx.beginPath();
          ctx.arc(f.x, f.y, r + 10, 0, Math.PI * 2);
          ctx.strokeStyle = isWin ? P.yellow : f.color;
          ctx.lineWidth = 4;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
          ctx.fillStyle = isWin ? P.yellow : f.color;
          ctx.fill();
          ctx.strokeStyle = P.white;
          ctx.lineWidth = 3;
          ctx.stroke();
          ui.drawText(isWin ? '👑' : f.label, f.x, f.y, { size: isWin ? 30 : 22, weight: 900, color: P.ink, align: 'center', baseline: 'middle' });
          ctx.restore();
        });
      }
      y += arenaH + 14;

      const halfW = (w - 10) / 2;
      ui.drawBtn(x, y, halfW, 48, '✨ 模拟 4 人演示', 'warn', () => fgStartDemo(), { size: 14 });
      ui.drawBtn(x + halfW + 10, y, halfW, 48, '🔄 再来一局', 'sec', () => { ui.vib('light'); fgReset(); }, { size: 14 });
      return y + 64;
    },
  };

  return { poker, dice, wheel, finger };
}

module.exports = { createToolkitGames };
