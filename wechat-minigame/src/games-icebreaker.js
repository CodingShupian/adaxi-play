/**
 * 破冰与爆笑互动专区（4 款游戏）
 * 1. 疯狂猜词（900 词库你比划我猜计时赛）
 * 2. 真心话大冒险（4 大场景 160 题防重复抽题）
 * 3. 数字炸弹（内置大键盘极速报数 + 趣味挑战惩罚）
 * 4. 禁忌词挑战（Taboo 50 组词红蓝队 60 秒 PK）
 */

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

function createIcebreakerGames(ui, data, analytics) {
  const P = ui.PALETTE;

  /* =========================================================
   * 1. 疯狂猜词
   * ========================================================= */
  const ch = {
    phase: 'setup', // setup | play | result
    duration: 90,
    catId: '',
    pool: [],
    idx: 0,
    secLeft: 90,
    lastTick: 0,
    hits: [],
    skips: [],
  };

  function chStart() {
    const words = [];
    data.WORD_CATEGORIES.forEach((c) => {
      if (!ch.catId || c.id === ch.catId) {
        c.pairs.forEach((p) => { words.push(p[0]); words.push(p[1]); });
      }
    });
    ch.pool = shuffle(words);
    ch.idx = 0;
    ch.secLeft = ch.duration;
    ch.lastTick = Date.now();
    ch.hits = [];
    ch.skips = [];
    ch.phase = 'play';
    ui.state.scrollY = 0;
    analytics.trackStart('charades', 'local', 2);
  }

  const charades = {
    title: '疯狂猜词',
    reset() { ch.phase = 'setup'; },
    rightBtn() {
      return ch.phase === 'setup' ? null : { label: '重开', fill: P.white, onTap: () => { ch.phase = 'setup'; ui.state.scrollY = 0; } };
    },
    tick(now) {
      if (ch.phase === 'play' && ch.secLeft > 0) {
        if (!ch.lastTick) ch.lastTick = now;
        if (now - ch.lastTick >= 1000) {
          ch.secLeft = Math.max(0, ch.secLeft - Math.floor((now - ch.lastTick) / 1000));
          ch.lastTick = now;
          ui.state.dirty = true;
          if (ch.secLeft === 0) {
            ui.vib('long');
            ch.phase = 'result';
            analytics.trackFinish('charades', 'local');
            ui.state.scrollY = 0;
          }
        }
      }
    },
    render(y, x, w) {
      if (ch.phase === 'setup') {
        ui.drawBox(x, y, w, 108, { r: 18, fill: P.cyan, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText('📣 你比划我猜 · 极速计时赛', x + 14, y + 14, { size: 17, weight: 900 });
        ui.drawText('一人看屏幕用动作或语言描述（不能说出词里的字），队友疯狂抢答！', x + 14, y + 44, { size: 12.5, weight: 800, maxW: w - 28, wrap: true });
        y += 122;

        ui.drawText('⏱️ 单轮时长', x + 2, y, { size: 14, weight: 900 });
        y += 24;
        y = ui.drawSeg(x, y, w, 42, [
          { value: 60, label: '60 秒' },
          { value: 90, label: '90 秒' },
          { value: 120, label: '120 秒' },
        ], ch.duration, (v) => { ch.duration = v; }) + 16;

        ui.drawText('📦 词库范围（全量 900 词）', x + 2, y, { size: 14, weight: 900 });
        y += 24;
        const cats = [{ id: '', label: '🎲 全部 900 词', active: ch.catId === '' }].concat(
          data.WORD_CATEGORIES.map((c) => ({ id: c.id, label: `${c.icon} ${c.name}`, active: ch.catId === c.id }))
        );
        y = ui.drawChipFlow(x, y, w, cats, (it) => { ch.catId = it.id; }) + 18;

        return ui.drawBtn(x, y, w, 54, '🚀 开始倒计时！', 'main', () => { ui.vib('medium'); chStart(); }, { size: 18 }) + 16;
      }

      if (ch.phase === 'play') {
        const curWord = ch.pool[ch.idx % ch.pool.length] || '火锅';
        ui.drawBox(x, y, w, 72, { r: 16, fill: ch.secLeft <= 10 ? P.pink : P.yellow, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`⏱️ ${ch.secLeft}s`, x + 18, y + 36, { size: 28, weight: 900, color: ch.secLeft <= 10 ? P.white : P.ink, baseline: 'middle' });
        ui.drawText(`✅ 已猜对 ${ch.hits.length} 题`, x + w - 18, y + 36, { size: 17, weight: 900, color: ch.secLeft <= 10 ? P.yellow : P.ink, align: 'right', baseline: 'middle' });
        y += 88;

        ui.drawBox(x, y, w, 210, { r: 22, fill: P.white, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        ui.drawText('当前题目', x + w / 2, y + 32, { size: 13, weight: 800, color: P.muted, align: 'center' });
        ui.drawText(curWord, x + w / 2, y + 112, { size: 42, weight: 900, align: 'center', baseline: 'middle', maxW: w - 32 });
        ui.drawText('请用动作或语言提示队友', x + w / 2, y + 178, { size: 12.5, weight: 700, color: P.muted, align: 'center' });
        y += 228;

        const halfW = (w - 12) / 2;
        ui.drawBtn(x, y, halfW, 64, '⏭️ 跳过', 'sec', () => {
          ui.vib('light');
          ch.skips.push(curWord);
          ch.idx += 1;
        }, { size: 18 });
        ui.drawBtn(x + halfW + 12, y, halfW, 64, '✅ 猜对了！', 'ok', () => {
          ui.vib('medium');
          ch.hits.push(curWord);
          ch.idx += 1;
        }, { size: 18 });
        return y + 80;
      }

      // result
      ui.drawBox(x, y, w, 126, { r: 20, fill: P.green, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText('🏁 计时结束！本轮战绩', x + w / 2, y + 32, { size: 18, weight: 900, align: 'center', baseline: 'middle' });
      ui.drawText(`✅ 猜对 ${ch.hits.length} 题    ·    ⏭️ 跳过 ${ch.skips.length} 题`, x + w / 2, y + 80, { size: 17, weight: 900, color: P.white, align: 'center', baseline: 'middle' });
      y += 142;

      if (ch.hits.length > 0) {
        ui.drawText('✅ 猜对清单', x + 2, y, { size: 14, weight: 900 });
        y += 24;
        y = ui.drawChipFlow(x, y, w, ch.hits.map((t) => ({ label: t, active: true })), () => {}) + 14;
      }
      if (ch.skips.length > 0) {
        ui.drawText('⏭️ 跳过清单', x + 2, y, { size: 14, weight: 900 });
        y += 24;
        y = ui.drawChipFlow(x, y, w, ch.skips.map((t) => ({ label: t })), () => {}) + 14;
      }
      return ui.drawBtn(x, y, w, 52, '🔄 再来一轮', 'main', () => { chStart(); }) + 16;
    },
  };

  /* =========================================================
   * 2. 真心话大冒险
   * ========================================================= */
  const td = {
    deckIdx: 0,
    pools: {},
    current: null, // { type: 'truth'|'dare', text, remain }
  };

  function tdDraw(type) {
    const deck = data.TRUTH_DARE_DECKS[td.deckIdx] || data.TRUTH_DARE_DECKS[0];
    const actualType = type === 'random' ? (Math.random() < 0.5 ? 'truth' : 'dare') : type;
    const key = `${deck.id}_${actualType}`;
    if (!td.pools[key] || td.pools[key].length === 0) {
      td.pools[key] = shuffle(actualType === 'truth' ? deck.truths : deck.dares);
    }
    const text = td.pools[key].pop();
    td.current = { type: actualType, text, remain: td.pools[key].length, deckName: `${deck.icon} ${deck.name}` };
    analytics.trackStart('truth', actualType, 1);
  }

  const truth = {
    title: '真心话大冒险',
    reset() { td.current = null; },
    rightBtn() {
      return {
        label: '重置题库',
        fill: P.white,
        onTap: () => {
          td.pools = {};
          td.current = null;
          ui.toast('已重置全部 160 题不重复池');
        },
      };
    },
    render(y, x, w) {
      const chips = data.TRUTH_DARE_DECKS.map((d, idx) => ({ id: idx, label: `${d.icon} ${d.name}`, active: td.deckIdx === idx }));
      y = ui.drawChipFlow(x, y, w, chips, (it) => { td.deckIdx = it.id; td.current = null; }) + 14;

      const deck = data.TRUTH_DARE_DECKS[td.deckIdx];
      const cardH = 236;
      const fill = !td.current ? P.white : (td.current.type === 'truth' ? P.blue : P.pink);
      ui.drawBox(x, y, w, cardH, { r: 22, fill, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      if (!td.current) {
        ui.drawText(`${deck.icon} ${deck.name}题库`, x + w / 2, y + 66, { size: 22, weight: 900, align: 'center', baseline: 'middle' });
        ui.drawText(deck.desc, x + w / 2, y + 114, { size: 13.5, weight: 800, color: P.muted, align: 'center', maxW: w - 40, wrap: true });
        ui.drawText('点击下方按钮抽取一题（自动防重复）', x + w / 2, y + 178, { size: 13, weight: 800, color: P.orange, align: 'center' });
      } else {
        const badge = td.current.type === 'truth' ? '💬 真心话' : '⚡ 大冒险';
        ui.drawPill(x + 16, y + 16, badge, { fill: P.ink, color: P.yellow, h: 26, size: 12.5, px: 12 });
        ui.drawText(`剩余不重复 ${td.current.remain} 题`, x + w - 16, y + 22, { size: 12, weight: 800, color: P.white, align: 'right' });
        ui.drawText(td.current.text, x + 22, y + 74, { size: 20, weight: 900, color: P.white, maxW: w - 44, wrap: true, lineHeight: 30 });
      }
      y += cardH + 18;

      const halfW = (w - 10) / 2;
      ui.drawBtn(x, y, halfW, 52, '💬 抽真心话', 'blue', () => { ui.vib('medium'); tdDraw('truth'); }, { size: 16 });
      ui.drawBtn(x + halfW + 10, y, halfW, 52, '⚡ 抽大冒险', 'danger', () => { ui.vib('medium'); tdDraw('dare'); }, { size: 16 });
      y += 64;
      return ui.drawBtn(x, y, w, 48, '🎲 随机盲抽一题', 'warn', () => { ui.vib('medium'); tdDraw('random'); }, { size: 15 }) + 16;
    },
  };

  /* =========================================================
   * 3. 数字炸弹
   * ========================================================= */
  const bm = {
    maxLimit: 100,
    min: 1,
    max: 100,
    secret: 42,
    input: '',
    boom: false,
    punishment: '',
    turns: 0,
  };

  function bmReset(limit) {
    if (limit) bm.maxLimit = limit;
    bm.min = 1;
    bm.max = bm.maxLimit;
    bm.secret = Math.floor(Math.random() * (bm.max - bm.min - 1)) + bm.min + 1;
    bm.input = '';
    bm.boom = false;
    bm.punishment = '';
    bm.turns = 0;
    analytics.trackStart('bomb', 'local', 2);
  }
  bmReset(100);

  function bmSubmit() {
    const val = parseInt(bm.input, 10);
    bm.input = '';
    if (isNaN(val) || val <= bm.min || val >= bm.max) {
      ui.toast(`请输入 ${bm.min} 到 ${bm.max} 之间的数字`);
      return;
    }
    bm.turns += 1;
    if (val === bm.secret) {
      bm.boom = true;
      bm.punishment = data.BOMB_PUNISHMENTS[Math.floor(Math.random() * data.BOMB_PUNISHMENTS.length)];
      ui.vib('long');
      analytics.trackFinish('bomb', 'local');
    } else {
      ui.vib('light');
      if (val < bm.secret) bm.min = val;
      else bm.max = val;
      ui.toast(`安全！范围缩小到 ${bm.min} ~ ${bm.max}`);
    }
  }

  const bomb = {
    title: '数字炸弹',
    reset() { bmReset(bm.maxLimit); },
    rightBtn() {
      return { label: '换新雷', fill: P.yellow, onTap: () => { bmReset(bm.maxLimit); ui.toast('已重新埋雷！'); } };
    },
    render(y, x, w) {
      y = ui.drawSeg(x, y, w, 38, [
        { value: 100, label: '1~100' },
        { value: 200, label: '1~200' },
        { value: 500, label: '1~500' },
        { value: 1000, label: '1~1000' },
      ], bm.maxLimit, (v) => { bmReset(v); }) + 14;

      if (bm.boom) {
        ui.drawBox(x, y, w, 240, { r: 22, fill: P.pink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        ui.drawText('💥 BOOM! 踩中炸弹啦！', x + w / 2, y + 42, { size: 24, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
        ui.drawText(`炸弹数字：${bm.secret}（共撑过 ${bm.turns} 轮）`, x + w / 2, y + 84, { size: 15, weight: 900, color: P.white, align: 'center', baseline: 'middle' });
        ui.drawBox(x + 18, y + 112, w - 36, 106, { r: 16, fill: P.white, strokeWidth: 2.5, shadowX: 0, shadowY: 0 });
        ui.drawText('🎯 本轮趣味惩罚', x + w / 2, y + 132, { size: 12.5, weight: 900, color: P.orange, align: 'center' });
        ui.drawText(bm.punishment, x + 30, y + 158, { size: 16, weight: 900, color: P.ink, maxW: w - 60, wrap: true, lineHeight: 24 });
        y += 258;
        return ui.drawBtn(x, y, w, 54, '🔄 再埋一颗新炸弹', 'main', () => { ui.vib('medium'); bmReset(bm.maxLimit); }, { size: 17 }) + 16;
      }

      // 安全范围可视化
      ui.drawBox(x, y, w, 128, { r: 20, fill: P.amber, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
      ui.drawText('当前安全区（不含边界）', x + w / 2, y + 20, { size: 12.5, weight: 900, align: 'center' });
      ui.drawText(`${bm.min}  ~  ${bm.max}`, x + w / 2, y + 60, { size: 36, weight: 900, color: P.white, align: 'center', baseline: 'middle' });
      // 进度条
      const trackX = x + 18;
      const trackW = w - 36;
      ui.drawBox(trackX, y + 96, trackW, 14, { r: 7, fill: P.white, strokeWidth: 2, shadowX: 0, shadowY: 0 });
      const leftRatio = bm.min / bm.maxLimit;
      const rightRatio = bm.max / bm.maxLimit;
      ui.drawBox(trackX + trackW * leftRatio, y + 96, Math.max(8, trackW * (rightRatio - leftRatio)), 14, { r: 7, fill: P.ink, strokeWidth: 0, shadowX: 0, shadowY: 0 });
      y += 140;

      // 输入框 + 内置 3x4 大键盘
      ui.drawBox(x, y, w, 52, { r: 16, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
      ui.drawText(bm.input || `输入 ${bm.min + 1} ~ ${bm.max - 1} 的整数`, x + w / 2, y + 26, {
        size: bm.input ? 26 : 15,
        weight: 900,
        color: bm.input ? P.ink : P.muted,
        align: 'center',
        baseline: 'middle',
      });
      y += 64;

      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '确认'];
      const gap = 8;
      const kw = (w - gap * 2) / 3;
      const kh = 52;
      keys.forEach((k, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        ui.drawBtn(x + col * (kw + gap), y + row * (kh + gap), kw, kh, k, k === '确认' ? 'ok' : 'sec', () => {
          if (k === '⌫') { ui.vib('light'); bm.input = bm.input.slice(0, -1); }
          else if (k === '确认') { bmSubmit(); }
          else if (bm.input.length < 4) { ui.vib('light'); bm.input += k; }
        }, { size: k === '确认' ? 16 : 21 });
      });
      return y + 4 * (kh + gap) + 12;
    },
  };

  /* =========================================================
   * 4. 禁忌词挑战（Taboo）
   * ========================================================= */
  const tb = {
    phase: 'ready', // ready | play | turn_end
    team: 'red', // red | blue
    redScore: 0,
    blueScore: 0,
    round: 1,
    secLeft: 60,
    lastTick: 0,
    pool: shuffle(data.TABOO_CARDS),
    idx: 0,
  };

  function tbStartTurn() {
    tb.secLeft = 60;
    tb.lastTick = Date.now();
    tb.phase = 'play';
    analytics.trackStart('taboo', tb.team, 2);
  }

  const taboo = {
    title: '禁忌词挑战',
    reset() {
      tb.phase = 'ready';
      tb.team = 'red';
      tb.redScore = 0;
      tb.blueScore = 0;
      tb.round = 1;
      tb.pool = shuffle(data.TABOO_CARDS);
      tb.idx = 0;
    },
    rightBtn() {
      return { label: '清零重来', fill: P.white, onTap: () => { taboo.reset(); ui.toast('比分已清零'); } };
    },
    tick(now) {
      if (tb.phase === 'play' && tb.secLeft > 0) {
        if (!tb.lastTick) tb.lastTick = now;
        if (now - tb.lastTick >= 1000) {
          tb.secLeft = Math.max(0, tb.secLeft - Math.floor((now - tb.lastTick) / 1000));
          tb.lastTick = now;
          ui.state.dirty = true;
          if (tb.secLeft === 0) {
            ui.vib('long');
            tb.phase = 'turn_end';
            analytics.trackFinish('taboo', tb.team);
          }
        }
      }
    },
    render(y, x, w) {
      // 红蓝比分板
      const halfW = (w - 10) / 2;
      ui.drawBox(x, y, halfW, 74, { r: 16, fill: P.coral, strokeWidth: tb.team === 'red' ? 3.5 : 2, shadowX: 3, shadowY: 4 });
      ui.drawText('🔴 红队', x + halfW / 2, y + 22, { size: 13, weight: 900, color: P.white, align: 'center', baseline: 'middle' });
      ui.drawText(String(tb.redScore), x + halfW / 2, y + 50, { size: 28, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });

      ui.drawBox(x + halfW + 10, y, halfW, 74, { r: 16, fill: P.blue, strokeWidth: tb.team === 'blue' ? 3.5 : 2, shadowX: 3, shadowY: 4 });
      ui.drawText('🔵 蓝队', x + halfW + 10 + halfW / 2, y + 22, { size: 13, weight: 900, color: P.white, align: 'center', baseline: 'middle' });
      ui.drawText(String(tb.blueScore), x + halfW + 10 + halfW / 2, y + 50, { size: 28, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
      y += 88;

      if (tb.phase === 'ready' || tb.phase === 'turn_end') {
        const isRed = tb.team === 'red';
        ui.drawBox(x, y, w, 194, { r: 22, fill: P.white, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        ui.drawText(tb.phase === 'turn_end' ? '⏰ 本回合结束！' : `第 ${tb.round} 回合准备`, x + w / 2, y + 40, { size: 18, weight: 900, align: 'center', baseline: 'middle' });
        const nextTeam = tb.phase === 'turn_end' ? (isRed ? '🔵 蓝队' : '🔴 红队') : (isRed ? '🔴 红队' : '🔵 蓝队');
        ui.drawText(`下一棒出战：${nextTeam}`, x + w / 2, y + 84, { size: 22, weight: 900, color: nextTeam.indexOf('红') >= 0 ? P.redText : P.blue, align: 'center', baseline: 'middle' });
        ui.drawText('规则：向队友描述目标词，但不能说出下方 4 个禁忌词！敌队负责监督。', x + w / 2, y + 130, { size: 12.5, weight: 800, color: P.muted, align: 'center', maxW: w - 40, wrap: true });
        y += 210;
        return ui.drawBtn(x, y, w, 54, `🚀 ${nextTeam} 开始 60 秒挑战`, 'main', () => {
          ui.vib('medium');
          if (tb.phase === 'turn_end') {
            tb.team = tb.team === 'red' ? 'blue' : 'red';
            if (tb.team === 'red') tb.round += 1;
          }
          tbStartTurn();
        }, { size: 17 }) + 16;
      }

      // play
      const card = tb.pool[tb.idx % tb.pool.length];
      ui.drawBox(x, y, w, 46, { r: 14, fill: tb.secLeft <= 10 ? P.pink : P.yellow, strokeWidth: 2, shadowX: 2, shadowY: 3 });
      ui.drawText(`${tb.team === 'red' ? '🔴 红队描述中' : '🔵 蓝队描述中'}   ·   ⏱️ ${tb.secLeft}s`, x + w / 2, y + 23, { size: 16, weight: 900, color: tb.secLeft <= 10 ? P.white : P.ink, align: 'center', baseline: 'middle' });
      y += 58;

      ui.drawBox(x, y, w, 232, { r: 22, fill: P.white, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText('🎯 目标词', x + w / 2, y + 26, { size: 12.5, weight: 800, color: P.muted, align: 'center' });
      ui.drawText(card.word, x + w / 2, y + 66, { size: 34, weight: 900, align: 'center', baseline: 'middle' });
      ui.drawText('🚫 绝对禁止说出以下 4 个词：', x + w / 2, y + 114, { size: 12.5, weight: 900, color: P.redText, align: 'center' });
      const tw = (w - 44) / 2;
      card.taboo.forEach((word, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const bx = x + 16 + col * (tw + 12);
        const by = y + 138 + row * 40;
        ui.drawBox(bx, by, tw, 32, { r: 10, fill: '#FFE4E6', stroke: P.redText, strokeWidth: 1.8, shadowX: 0, shadowY: 0 });
        ui.drawText(word, bx + tw / 2, by + 16, { size: 14, weight: 900, color: P.redText, align: 'center', baseline: 'middle' });
      });
      y += 248;

      const bw = (w - 16) / 3;
      const addScore = (delta) => {
        if (tb.team === 'red') tb.redScore += delta;
        else tb.blueScore += delta;
        tb.idx += 1;
      };
      ui.drawBtn(x, y, bw, 56, '⏭️ 跳过', 'sec', () => { ui.vib('light'); tb.idx += 1; }, { size: 14 });
      ui.drawBtn(x + bw + 8, y, bw, 56, '🚫 犯规 -1', 'danger', () => { ui.vib('heavy'); addScore(-1); }, { size: 14 });
      ui.drawBtn(x + (bw + 8) * 2, y, bw, 56, '✅ 猜对 +1', 'ok', () => { ui.vib('medium'); addScore(1); }, { size: 14 });
      return y + 72;
    },
  };

  return { charades, truth, bomb, taboo };
}

module.exports = { createIcebreakerGames };
