/**
 * 朋友聚会游戏大厅（12 款游戏完整 H5 交互版）
 * 复用：WORD_CATEGORIES(450词对)、SPYFALL_LOCATIONS(30地点)、TRUTH_DARE_DECKS(160题)、TABOO_CARDS(50组)、BOMB_PUNISHMENTS(20条)
 */

(function () {
  'use strict';

  const AVATARS = ['🦊', '🐱', '🐶', '🐼', '🐨', '🐯', '🦁', '🐸', '🐵', '🐰', '🐻', '🦄', '🐙', '🐳', '🦉', '🐧'];
  const COLORS = ['#F97316', '#3B82F6', '#EC4899', '#10B981', '#8B5CF6', '#F59E0B', '#06B6D4', '#EF4444', '#6366F1', '#14B8A6', '#D946EF', '#84CC16'];

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function toast(msg) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.remove(), 2100);
  }

  function vib(ms) {
    try {
      if (navigator.vibrate) navigator.vibrate(ms || 15);
    } catch (e) {}
  }

  function formatClock(sec) {
    const s = Math.max(0, sec | 0);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  let activeCleanup = null;
  function setCleanup(fn) {
    if (activeCleanup) {
      try { activeCleanup(); } catch (e) {}
    }
    activeCleanup = fn;
  }

  const GAMES = [
    { id: 'undercover', span: 2, bg: 'orange', tag: '🔥 聚会王牌 · 18类450词', name: '谁是卧底', desc: '平民 / 卧底 / 白板 · 3D防偷看翻牌', badge: '3–16人', badge2: '支持联机' },
    { id: 'spyfall', span: 1, bg: 'blue', tag: '推理', name: '间谍危机', desc: '30地点·互问抓间谍', badge: '3–12人' },
    { id: 'werewolf', span: 1, bg: 'purple', tag: '法官助手', name: '狼人杀', desc: '天黑闭眼分步引导', badge: '6–12人' },
    { id: 'poker', span: 2, bg: 'green', tag: '🍺 酒桌必备 · 随机抽牌 / 洗牌', name: '聚会扑克牌', desc: '随机翻出一张牌 · 一键洗牌 · 附酒桌 A–K 规则', badge: '54张含王', badge2: '不放回/无限' },
    { id: 'avalon', span: 1, bg: 'yellow', tag: '不淘汰', name: '阿瓦隆', desc: '自动分发夜晚视野', badge: '5–10人' },
    { id: 'truth', span: 1, bg: 'pink', tag: '160题', name: '真心话大冒险', desc: '4大场景防重复抽题', badge: '破冰' },
    { id: 'charades', span: 1, bg: 'cyan', tag: '900词', name: '疯狂猜词', desc: '你比划我猜计时赛', badge: '爆笑' },
    { id: 'bomb', span: 1, bg: 'amber', tag: '扫雷', name: '数字炸弹', desc: '缩圈踩雷随机受罚', badge: '秒开' },
    { id: 'dice', span: 1, bg: 'lime', tag: '摇一摇', name: '大话骰盅', desc: '摇骰+按住掀盅偷看', badge: '1–6骰' },
    { id: 'taboo', span: 1, bg: 'coral', tag: 'Taboo', name: '禁忌词挑战', desc: '禁说4词·红蓝队PK', badge: '50组词' },
    { id: 'wheel', span: 1, bg: 'violet', tag: '决策', name: '聚会大转盘', desc: '买单/惩罚自定义转', badge: '自定义' },
    { id: 'finger', span: 1, bg: 'sky', tag: '现场裁判', name: '按手指', desc: '多指同按3秒锁天选', badge: '多指' },
  ];

  const app = {
    view: 'home',
    section: 'all',
  };

  function rootEl() {
    return document.getElementById('app');
  }

  function renderTopBar(title, extraHtml) {
    return `
      <div class="topbar">
        <button class="back-btn" id="btn-go-home">← 大厅</button>
        <div class="topbar-title">${esc(title)}</div>
        <div class="topbar-right">${extraHtml || ''}</div>
      </div>
    `;
  }

  function bindHomeBtn() {
    const b = document.getElementById('btn-go-home');
    if (b) {
      b.onclick = () => {
        vib();
        app.view = 'home';
        render();
      };
    }
  }

  /* ==================== 0. 方案 B 潮玩便当盒混排首页（全部12款一屏聚合） ==================== */
  function renderHome() {
    rootEl().innerHTML = `
      <div class="b-head">
        <div class="b-brand">🎉 阿达西一起玩</div>
        <button class="b-rand-btn" id="btn-rand-game">🎲 随机抽一款</button>
      </div>

      <div class="b-bento">
        ${GAMES.map((g) => {
          const svgHtml = (typeof POP_ICONS !== 'undefined' && POP_ICONS[g.id]) || '';
          if (g.span === 2) {
            return `
              <button class="b-card b-span-2 b-bg-${g.bg}" data-game="${g.id}">
                <div class="bw-left">
                  <span class="b-tag">${esc(g.tag)}</span>
                  <div class="b-name b-name-lg">${esc(g.name)}</div>
                  <div class="b-sub">${esc(g.desc)}</div>
                  <div class="bw-pills">
                    <span class="b-badge">${esc(g.badge)}</span>
                    ${g.badge2 ? `<span class="b-badge b-badge-y">${esc(g.badge2)}</span>` : ''}
                  </div>
                </div>
                <div class="b-big-art">${svgHtml}</div>
              </button>
            `;
          }
          return `
            <button class="b-card b-bg-${g.bg}" data-game="${g.id}">
              <span class="b-tag">${esc(g.tag)}</span>
              <div class="b-name">${esc(g.name)}</div>
              <div class="b-sub">${esc(g.desc)}</div>
              <div class="b-row-foot">
                <span class="b-badge">${esc(g.badge)}</span>
                <div class="b-mini-art">${svgHtml}</div>
              </div>
            </button>
          `;
        }).join('')}
      </div>
    `;

    const randBtn = document.getElementById('btn-rand-game');
    if (randBtn) {
      randBtn.onclick = () => {
        vib(25);
        const pick = GAMES[Math.floor(Math.random() * GAMES.length)];
        toast(`🎲 命运选中：${pick.name}！`);
        setTimeout(() => {
          app.view = pick.id;
          render();
        }, 420);
      };
    }

    rootEl().querySelectorAll('[data-game]').forEach((btn) => {
      btn.onclick = () => {
        vib();
        app.view = btn.getAttribute('data-game');
        render();
      };
    });
  }

  /* ==================== 1. 谁是卧底 ==================== */
  const ucState = {
    phase: 'setup',
    playerCount: 6,
    ucCount: 1,
    blCount: 1,
    catId: '',
    showRole: false,
    allowWhiteGuess: true,
    players: [],
    wordInfo: null,
    revealIdx: 0,
    flipped: false,
    round: 1,
    whitePlayer: null,
    winner: '',
    winTitle: '',
    winReason: '',
  };

  function renderUndercover() {
    const s = ucState;
    if (s.phase === 'setup') {
      const civ = s.playerCount - s.ucCount - s.blCount;
      rootEl().innerHTML = `
        ${renderTopBar('🕵️ 谁是卧底')}
        <div class="card">
          <div class="row-between">
            <div><div class="lbl">总人数（3–16人）</div><div class="sub">平民 ${civ} · 卧底 ${s.ucCount} · 白板 ${s.blCount}</div></div>
            <div class="stepper">
              <button class="sbtn" id="uc-pm">−</button><span class="sval">${s.playerCount}</span><button class="sbtn" id="uc-pp">+</button>
            </div>
          </div>
          <div class="role-trio">
            <div class="rbox r-civ"><div>🛡️ 平民</div><strong>${civ}</strong></div>
            <div class="rbox r-uc">
              <div>🕵️ 卧底</div><strong>${s.ucCount}</strong>
              <div class="mini-st"><button class="mbtn" id="uc-um">−</button><button class="mbtn" id="uc-up">+</button></div>
            </div>
            <div class="rbox r-bl">
              <div>🃏 白板</div><strong>${s.blCount}</strong>
              <div class="mini-st"><button class="mbtn" id="uc-bm">−</button><button class="mbtn" id="uc-bp">+</button></div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="lbl" style="margin-bottom:8px;">🗂️ 词库分类（18 类共 450 组词对）</div>
          <div class="chips-wrap">
            <button class="chip ${s.catId === '' ? 'is-on' : ''}" data-cid="">🎲 全部分类随机</button>
            ${WORD_CATEGORIES.map((c) => `<button class="chip ${s.catId === c.id ? 'is-on' : ''}" data-cid="${c.id}">${c.icon} ${esc(c.name)}</button>`).join('')}
          </div>
        </div>

        <div class="card">
          <div class="seg">
            <button class="seg-b ${!s.showRole ? 'is-on' : ''}" id="uc-blind">经典暗牌（推荐）</button>
            <button class="seg-b ${s.showRole ? 'is-on' : ''}" id="uc-open">明身份模式</button>
          </div>
        </div>

        <button class="btn-main" id="uc-start">🃏 开始发牌（${s.playerCount}人局）</button>
      `;
      bindHomeBtn();
      document.getElementById('uc-pm').onclick = () => {
        if (s.playerCount > 3) {
          s.playerCount--;
          if (s.playerCount - s.ucCount - s.blCount < s.ucCount + s.blCount) { s.ucCount = 1; s.blCount = s.playerCount >= 5 ? 1 : 0; }
          renderUndercover();
        }
      };
      document.getElementById('uc-pp').onclick = () => { if (s.playerCount < 16) { s.playerCount++; renderUndercover(); } };
      document.getElementById('uc-um').onclick = () => { if (s.ucCount > 0 && s.ucCount + s.blCount > 1) { s.ucCount--; renderUndercover(); } };
      document.getElementById('uc-up').onclick = () => { if (s.playerCount - (s.ucCount + 1) - s.blCount >= s.ucCount + 1 + s.blCount) { s.ucCount++; renderUndercover(); } else toast('平民不能少于卧底+白板'); };
      document.getElementById('uc-bm').onclick = () => { if (s.blCount > 0 && s.ucCount + s.blCount > 1) { s.blCount--; renderUndercover(); } };
      document.getElementById('uc-bp').onclick = () => { if (s.playerCount - s.ucCount - (s.blCount + 1) >= s.ucCount + s.blCount + 1) { s.blCount++; renderUndercover(); } else toast('平民不能少于卧底+白板'); };
      rootEl().querySelectorAll('[data-cid]').forEach((b) => (b.onclick = () => { s.catId = b.getAttribute('data-cid'); renderUndercover(); }));
      document.getElementById('uc-blind').onclick = () => { s.showRole = false; renderUndercover(); };
      document.getElementById('uc-open').onclick = () => { s.showRole = true; renderUndercover(); };
      document.getElementById('uc-start').onclick = () => {
        vib(20);
        const cats = s.catId ? WORD_CATEGORIES.filter((c) => c.id === s.catId) : WORD_CATEGORIES;
        const cat = cats[Math.floor(Math.random() * cats.length)];
        const pair = cat.pairs[Math.floor(Math.random() * cat.pairs.length)];
        const flip = Math.random() < 0.5;
        s.wordInfo = { cat: `${cat.icon} ${cat.name}`, civWord: flip ? pair[1] : pair[0], ucWord: flip ? pair[0] : pair[1] };
        const roles = [];
        for (let i = 0; i < s.playerCount - s.ucCount - s.blCount; i++) roles.push('civilian');
        for (let i = 0; i < s.ucCount; i++) roles.push('undercover');
        for (let i = 0; i < s.blCount; i++) roles.push('blank');
        s.players = shuffle(roles).map((role, idx) => ({
          seat: idx + 1,
          name: `${idx + 1}号玩家`,
          avatar: AVATARS[idx % AVATARS.length],
          role,
          word: role === 'civilian' ? s.wordInfo.civWord : role === 'undercover' ? s.wordInfo.ucWord : '',
          alive: true,
        }));
        s.revealIdx = 0;
        s.flipped = false;
        s.round = 1;
        s.phase = 'reveal';
        renderUndercover();
      };
      return;
    }

    if (s.phase === 'reveal') {
      const p = s.players[s.revealIdx];
      const isBlank = p.role === 'blank';
      const roleBadge = isBlank ? '🃏 白板' : s.showRole ? (p.role === 'undercover' ? '🕵️ 卧底' : '🛡️ 平民') : '🤫 神秘身份（暗牌）';
      rootEl().innerHTML = `
        ${renderTopBar(`看牌 (${s.revealIdx + 1}/${s.players.length})`, '<button class="mini-btn" id="uc-reset">重设</button>')}
        <div class="center-col">
          <div class="sub">请把手机交给</div>
          <div class="big-name">${p.avatar} ${esc(p.name)}</div>
          <div class="flip-box ${s.flipped ? 'is-open' : ''} ${s.flipped && isBlank ? 'is-gold' : ''}" id="uc-card">
            ${
              !s.flipped
                ? `<div class="pill">${p.seat}号位 · 防偷看锁定</div><div class="giant-av">${p.avatar}</div><div class="cta-txt">👆 点击翻开身份牌</div>`
                : `<div class="pill">${esc(s.wordInfo.cat)}</div><div class="pill pill-hl">${roleBadge}</div><div class="giant-word">${isBlank ? '白 板' : esc(p.word)}</div><div class="sub">${isBlank ? '无词语，听大家描述伪装自己！' : '记住你的词，点击隐藏并传给下一位'}</div>`
            }
          </div>
          <button class="btn-main" id="uc-next">${s.flipped ? (s.revealIdx === s.players.length - 1 ? '✅ 全员看完，开始发言！' : '🔒 隐藏并交给下一位') : '👆 翻开我的身份牌'}</button>
        </div>
      `;
      bindHomeBtn();
      document.getElementById('uc-reset').onclick = () => { s.phase = 'setup'; renderUndercover(); };
      const act = () => {
        vib();
        if (!s.flipped) { s.flipped = true; renderUndercover(); return; }
        s.flipped = false;
        if (s.revealIdx + 1 < s.players.length) { s.revealIdx++; renderUndercover(); }
        else { s.phase = 'play'; renderUndercover(); }
      };
      document.getElementById('uc-card').onclick = act;
      document.getElementById('uc-next').onclick = act;
      return;
    }

    if (s.phase === 'white_guess') {
      const wp = s.whitePlayer;
      rootEl().innerHTML = `
        ${renderTopBar('🃏 白板绝地翻盘')}
        <div class="hero-win is-gold">
          <div class="hw-em">🃏</div>
          <div class="hw-t">${esc(wp.name)} 是白板！</div>
          <div class="hw-s">获得 1 次猜平民词机会！猜中直接翻盘获胜！</div>
        </div>
        <div class="card center-col">
          <div class="sub">主持人按住核对平民词（松手隐藏）</div>
          <div class="hold-word" id="uc-hold-word">${esc(s.wordInfo.civWord)}</div>
        </div>
        <button class="btn-ok" id="wg-yes">🎉 猜对了！白板获胜</button>
        <button class="btn-danger" id="wg-no">❌ 猜错了，继续游戏</button>
      `;
      bindHomeBtn();
      const hw = document.getElementById('uc-hold-word');
      hw.onpointerdown = () => hw.classList.add('is-show');
      hw.onpointerup = hw.onpointerleave = hw.onpointercancel = () => hw.classList.remove('is-show');
      document.getElementById('wg-yes').onclick = () => {
        s.phase = 'result'; s.winner = 'blank'; s.winTitle = '白板猜词翻盘获胜！';
        s.winReason = `${wp.name} 精准猜中平民词「${s.wordInfo.civWord}」！`;
        renderUndercover();
      };
      document.getElementById('wg-no').onclick = () => {
        if (!checkUcWin()) { s.round++; s.phase = 'play'; }
        renderUndercover();
      };
      return;
    }

    function checkUcWin() {
      const civ = s.players.filter((p) => p.alive && p.role === 'civilian').length;
      const uc = s.players.filter((p) => p.alive && p.role === 'undercover').length;
      const bl = s.players.filter((p) => p.alive && p.role === 'blank').length;
      if (uc + bl === 0) {
        s.phase = 'result'; s.winner = 'civilian'; s.winTitle = '🏆 平民阵营获胜！'; s.winReason = '所有卧底与白板均已出局！'; return true;
      }
      if (civ <= uc + bl || civ + uc + bl <= 2) {
        s.phase = 'result'; s.winner = uc > 0 ? 'undercover' : 'blank';
        s.winTitle = uc > 0 && bl > 0 ? '🎭 卧底 & 白板联合获胜！' : uc > 0 ? '🕵️ 卧底阵营获胜！' : '🃏 白板存活获胜！';
        s.winReason = '反派成功潜伏存活至终局！';
        return true;
      }
      return false;
    }

    if (s.phase === 'play') {
      const bad = s.players.filter((p) => p.alive && p.role !== 'civilian').length;
      rootEl().innerHTML = `
        ${renderTopBar(`第 ${s.round} 轮 · 发言与投票`, '<button class="mini-btn" id="uc-reveal-all">提前亮牌</button>')}
        <div class="stat-bar">
          <span>👥 存活 ${s.players.filter((p) => p.alive).length}/${s.players.length}</span>
          <span>🕵️ 尚存卧底/白板 ${bad}</span>
          <span>${esc(s.wordInfo.cat)}</span>
        </div>
        <div class="sub" style="margin:2px 0;">点击存活玩家将其投票淘汰（忘词可点右上角卡片小眼睛安全查看）：</div>
        <div class="pgrid">
          ${s.players
            .map(
              (p) => `
            <div class="ptile ${!p.alive ? 'is-out' : ''}" data-elim="${p.seat}">
              <div class="pt-top"><span>${p.avatar} ${esc(p.name)}</span>${p.alive ? `<button class="eye-btn" data-peek="${p.seat}">👁️</button>` : ''}</div>
              <div class="pt-sub">${p.alive ? '● 存活 · 点此淘汰' : `已出局（${p.role === 'civilian' ? '平民' : p.role === 'undercover' ? '卧底' : '白板'}）`}</div>
            </div>
          `,
            )
            .join('')}
        </div>
      `;
      bindHomeBtn();
      document.getElementById('uc-reveal-all').onclick = () => {
        s.phase = 'result'; s.winner = 'civilian'; s.winTitle = '🔓 本局已提前亮牌'; s.winReason = '全员身份与词语复盘如下';
        renderUndercover();
      };
      rootEl().querySelectorAll('[data-peek]').forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          const p = s.players.find((x) => x.seat === Number(b.getAttribute('data-peek')));
          if (p) toast(`${p.name} 的词：${p.role === 'blank' ? '白板（无词）' : p.word}`);
        };
      });
      rootEl().querySelectorAll('[data-elim]').forEach((tile) => {
        tile.onclick = () => {
          const p = s.players.find((x) => x.seat === Number(tile.getAttribute('data-elim')));
          if (!p || !p.alive) return;
          vib(30);
          p.alive = false;
          if (p.role === 'blank' && s.allowWhiteGuess) {
            s.whitePlayer = p;
            s.phase = 'white_guess';
            renderUndercover();
            return;
          }
          if (!checkUcWin()) {
            toast(`${p.name} 出局（${p.role === 'civilian' ? '平民' : '卧底'}），进入第 ${s.round + 1} 轮`);
            s.round++;
          }
          renderUndercover();
        };
      });
      return;
    }

    // result
    rootEl().innerHTML = `
      ${renderTopBar('🏆 谁是卧底 · 复盘')}
      <div class="hero-win">
        <div class="hw-t">${esc(s.winTitle)}</div>
        <div class="hw-s">${esc(s.winReason)}</div>
      </div>
      <div class="card cmp-row">
        <div class="cmp-box r-civ"><div class="sub">🛡️ 平民词</div><strong>${esc(s.wordInfo.civWord)}</strong></div>
        <div class="cmp-box r-uc"><div class="sub">🕵️ 卧底词</div><strong>${esc(s.wordInfo.ucWord)}</strong></div>
      </div>
      <div class="card list-col">
        ${s.players.map((p) => `<div class="row-between"><span>${p.avatar} ${esc(p.name)}（${p.role === 'blank' ? '白板' : esc(p.word)}）</span><span class="pill">${p.role === 'civilian' ? '🛡️ 平民' : p.role === 'undercover' ? '🕵️ 卧底' : '🃏 白板'}</span></div>`).join('')}
      </div>
      <button class="btn-main" id="uc-again">🔄 再来一局</button>
    `;
    bindHomeBtn();
    document.getElementById('uc-again').onclick = () => { s.phase = 'setup'; renderUndercover(); };
  }

  /* ==================== 2. 间谍危机 Spyfall ==================== */
  const spyState = { phase: 'setup', count: 6, loc: null, players: [], idx: 0, flipped: false, crossed: {}, secs: 480, winTitle: '', winReason: '' };
  function renderSpyfall() {
    const s = spyState;
    if (s.phase === 'setup') {
      rootEl().innerHTML = `
        ${renderTopBar('🗺️ 间谍危机 · Spyfall')}
        <div class="card">
          <div class="lbl">30 大秘密地点 × 180 个专属职业</div>
          <div class="sub" style="margin-top:6px;">除间谍外，所有人拿到同一个秘密地点和各自职业。轮流互问，平民揪出间谍，间谍伺机猜出地点！</div>
          <div class="row-between" style="margin-top:14px;">
            <span class="lbl">玩家人数（3–12人）</span>
            <div class="stepper"><button class="sbtn" id="sp-m">−</button><span class="sval">${s.count}</span><button class="sbtn" id="sp-p">+</button></div>
          </div>
        </div>
        <button class="btn-main" id="sp-go">🗺️ 发牌开始（${s.count}人局）</button>
      `;
      bindHomeBtn();
      document.getElementById('sp-m').onclick = () => { if (s.count > 3) { s.count--; renderSpyfall(); } };
      document.getElementById('sp-p').onclick = () => { if (s.count < 12) { s.count++; renderSpyfall(); } };
      document.getElementById('sp-go').onclick = () => {
        vib(20);
        const loc = SPYFALL_LOCATIONS[Math.floor(Math.random() * SPYFALL_LOCATIONS.length)];
        const spySeat = Math.floor(Math.random() * s.count) + 1;
        const roles = shuffle(loc.roles);
        s.loc = loc;
        s.players = Array.from({ length: s.count }, (_, i) => ({
          seat: i + 1, avatar: AVATARS[i % AVATARS.length], isSpy: i + 1 === spySeat,
          role: i + 1 === spySeat ? '间谍' : roles[i % roles.length],
        }));
        s.idx = 0; s.flipped = false; s.crossed = {}; s.secs = 480; s.phase = 'reveal';
        renderSpyfall();
      };
      return;
    }

    if (s.phase === 'reveal') {
      const p = s.players[s.idx];
      rootEl().innerHTML = `
        ${renderTopBar(`间谍危机看牌 (${s.idx + 1}/${s.players.length})`)}
        <div class="center-col">
          <div class="big-name">请交给 ${p.avatar} ${p.seat}号玩家</div>
          <div class="flip-box ${s.flipped ? 'is-open' : ''} ${s.flipped && p.isSpy ? 'is-red' : ''}" id="sp-card">
            ${
              !s.flipped
                ? `<div class="giant-av">${p.avatar}</div><div class="cta-txt">👆 点击翻开你的秘密地点</div>`
                : p.isSpy
                  ? `<div class="pill pill-hl">🕵️ 你是间谍！</div><div class="giant-word">未知地点</div><div class="sub">伪装自己并从别人问答中反推秘密地点！</div>`
                  : `<div class="pill">📍 秘密地点</div><div class="giant-word">${s.loc.icon} ${esc(s.loc.name)}</div><div class="pill pill-hl">职业：${esc(p.role)}</div>`
            }
          </div>
          <button class="btn-main" id="sp-next">${s.flipped ? (s.idx === s.players.length - 1 ? '✅ 开始倒计时问答' : '🔒 隐藏交给下一位') : '👆 翻开卡片'}</button>
        </div>
      `;
      bindHomeBtn();
      const act = () => {
        vib();
        if (!s.flipped) { s.flipped = true; renderSpyfall(); return; }
        s.flipped = false;
        if (s.idx + 1 < s.players.length) { s.idx++; renderSpyfall(); }
        else { s.phase = 'play'; renderSpyfall(); }
      };
      document.getElementById('sp-card').onclick = act;
      document.getElementById('sp-next').onclick = act;
      return;
    }

    if (s.phase === 'play') {
      rootEl().innerHTML = `
        ${renderTopBar('🗺️ 问答推理中')}
        <div class="card row-between">
          <div><div class="sub">⏱️ 倒计时</div><div class="clock-big" id="sp-clk">${formatClock(s.secs)}</div></div>
          <button class="mini-btn" id="sp-guess">🕵️ 间谍抢猜</button>
          <button class="mini-btn" id="sp-accuse">🚨 指认间谍</button>
        </div>
        <div class="card">
          <div class="lbl" style="margin-bottom:8px;">📍 30 个候选地点（点击可划掉排除）</div>
          <div class="chips-wrap">
            ${SPYFALL_LOCATIONS.map((l) => `<button class="chip ${s.crossed[l.id] ? 'is-crossed' : ''}" data-lid="${l.id}">${l.icon} ${esc(l.name)}</button>`).join('')}
          </div>
        </div>
      `;
      bindHomeBtn();
      const iv = setInterval(() => {
        if (s.secs > 0) { s.secs--; const el = document.getElementById('sp-clk'); if (el) el.textContent = formatClock(s.secs); }
      }, 1000);
      setCleanup(() => clearInterval(iv));

      rootEl().querySelectorAll('[data-lid]').forEach((b) => {
        b.onclick = () => { const id = b.getAttribute('data-lid'); s.crossed[id] = !s.crossed[id]; b.classList.toggle('is-crossed'); };
      });
      document.getElementById('sp-guess').onclick = () => { s.phase = 'guess'; renderSpyfall(); };
      document.getElementById('sp-accuse').onclick = () => { s.phase = 'accuse'; renderSpyfall(); };
      return;
    }

    if (s.phase === 'guess') {
      rootEl().innerHTML = `
        ${renderTopBar('🕵️ 间谍抢猜秘密地点')}
        <div class="card"><div class="chips-wrap">${SPYFALL_LOCATIONS.map((l) => `<button class="chip" data-gid="${l.id}">${l.icon} ${esc(l.name)}</button>`).join('')}</div></div>
      `;
      bindHomeBtn();
      rootEl().querySelectorAll('[data-gid]').forEach((b) => {
        b.onclick = () => {
          const ok = b.getAttribute('data-gid') === s.loc.id;
          s.winTitle = ok ? '🕵️ 间谍猜中地点，翻盘获胜！' : '🏆 间谍猜错，平民获胜！';
          s.winReason = `秘密地点是「${s.loc.icon} ${s.loc.name}」`;
          s.phase = 'result'; renderSpyfall();
        };
      });
      return;
    }

    if (s.phase === 'accuse') {
      rootEl().innerHTML = `
        ${renderTopBar('🚨 投票指认间谍')}
        <div class="pgrid">${s.players.map((p) => `<button class="ptile" data-as="${p.seat}"><div class="pt-top">${p.avatar} ${p.seat}号玩家</div><div class="pt-sub">点此指认</div></button>`).join('')}</div>
      `;
      bindHomeBtn();
      rootEl().querySelectorAll('[data-as]').forEach((b) => {
        b.onclick = () => {
          const p = s.players.find((x) => x.seat === Number(b.getAttribute('data-as')));
          s.winTitle = p.isSpy ? '🏆 成功抓出间谍，平民获胜！' : '🕵️ 指认错误，间谍逃脱获胜！';
          s.winReason = `${p.seat}号其实是「${p.role}」，秘密地点为「${s.loc.name}」`;
          s.phase = 'result'; renderSpyfall();
        };
      });
      return;
    }

    rootEl().innerHTML = `
      ${renderTopBar('🗺️ 间谍危机 · 复盘')}
      <div class="hero-win"><div class="hw-t">${esc(s.winTitle)}</div><div class="hw-s">${esc(s.winReason)}</div></div>
      <div class="card list-col">${s.players.map((p) => `<div class="row-between"><span>${p.avatar} ${p.seat}号玩家</span><span class="pill">${p.isSpy ? '🕵️ 间谍' : esc(p.role)}</span></div>`).join('')}</div>
      <button class="btn-main" id="sp-re">🔄 再来一局</button>
    `;
    bindHomeBtn();
    document.getElementById('sp-re').onclick = () => { s.phase = 'setup'; renderSpyfall(); };
  }

  /* ==================== 3. 狼人杀法官助手 ==================== */
  const wwPresets = [
    { id: 'p6', name: '6人速推(2狼2民预女)', roles: ['wolf', 'wolf', 'villager', 'villager', 'seer', 'witch'] },
    { id: 'p9', name: '9人预女猎(3狼3民预女猎)', roles: ['wolf', 'wolf', 'wolf', 'villager', 'villager', 'villager', 'seer', 'witch', 'hunter'] },
    { id: 'p12', name: '12人预女猎守(4狼4民)', roles: ['wolf', 'wolf', 'wolf', 'wolf', 'villager', 'villager', 'villager', 'villager', 'seer', 'witch', 'hunter', 'guard'] },
  ];
  const wwMeta = {
    wolf: { name: '狼人', icon: '🐺', camp: 'wolf' },
    villager: { name: '平民', icon: '🛡️', camp: 'good' },
    seer: { name: '预言家', icon: '🔮', camp: 'god' },
    witch: { name: '女巫', icon: '🧪', camp: 'god' },
    hunter: { name: '猎人', icon: '🔫', camp: 'god' },
    guard: { name: '守卫', icon: '🛡️', camp: 'god' },
  };
  const wwState = { phase: 'setup', presetId: 'p9', players: [], idx: 0, flipped: false, day: 1, step: 'wolf', kill: 0, guard: 0, saveUsed: false, poisonUsed: false, dawnMsg: '', judgeOpen: false, winTitle: '' };

  function renderWerewolf() {
    const s = wwState;
    if (s.phase === 'setup') {
      rootEl().innerHTML = `
        ${renderTopBar('🐺 狼人杀 · 法官助手')}
        <div class="card">
          <div class="lbl" style="margin-bottom:10px;">选择经典面杀板子</div>
          <div class="list-col">
            ${wwPresets.map((p) => `<button class="chip ${s.presetId === p.id ? 'is-on' : ''}" data-wp="${p.id}">${esc(p.name)}</button>`).join('')}
          </div>
        </div>
        <button class="btn-main" id="ww-start">🐺 开始发身份牌</button>
      `;
      bindHomeBtn();
      rootEl().querySelectorAll('[data-wp]').forEach((b) => (b.onclick = () => { s.presetId = b.getAttribute('data-wp'); renderWerewolf(); }));
      document.getElementById('ww-start').onclick = () => {
        vib(20);
        const pre = wwPresets.find((x) => x.id === s.presetId);
        s.players = shuffle(pre.roles).map((rid, i) => ({ seat: i + 1, avatar: AVATARS[i % AVATARS.length], rid, ...wwMeta[rid], alive: true }));
        s.idx = 0; s.flipped = false; s.day = 1; s.saveUsed = false; s.poisonUsed = false; s.judgeOpen = false; s.phase = 'reveal';
        renderWerewolf();
      };
      return;
    }

    if (s.phase === 'reveal') {
      const p = s.players[s.idx];
      rootEl().innerHTML = `
        ${renderTopBar(`发牌 (${s.idx + 1}/${s.players.length})`)}
        <div class="center-col">
          <div class="big-name">请交给 ${p.seat} 号玩家</div>
          <div class="flip-box ${s.flipped ? 'is-open' : ''} ${s.flipped && p.camp === 'wolf' ? 'is-red' : ''}" id="ww-c">
            ${!s.flipped ? `<div class="giant-av">${p.avatar}</div><div class="cta-txt">👆 点击翻看身份</div>` : `<div class="giant-av">${p.icon}</div><div class="giant-word">${esc(p.name)}</div><div class="pill">${p.camp === 'wolf' ? '🐺 狼人阵营' : '✨ 好人阵营'}</div>`}
          </div>
          <button class="btn-main" id="ww-n">${s.flipped ? (s.idx === s.players.length - 1 ? '🌙 进入第 1 夜' : '🔒 隐藏交给下一位') : '👆 翻开身份'}</button>
        </div>
      `;
      bindHomeBtn();
      const act = () => {
        vib();
        if (!s.flipped) { s.flipped = true; renderWerewolf(); return; }
        s.flipped = false;
        if (s.idx + 1 < s.players.length) { s.idx++; renderWerewolf(); }
        else { s.step = 'wolf'; s.kill = 0; s.guard = 0; s.phase = 'night'; renderWerewolf(); }
      };
      document.getElementById('ww-c').onclick = act;
      document.getElementById('ww-n').onclick = act;
      return;
    }

    function checkWwWin() {
      const w = s.players.filter((p) => p.alive && p.camp === 'wolf').length;
      const v = s.players.filter((p) => p.alive && p.camp === 'good').length;
      const g = s.players.filter((p) => p.alive && p.camp === 'god').length;
      if (w === 0) { s.winTitle = '🏆 好人阵营获胜（狼人全灭）！'; s.phase = 'result'; return true; }
      if (v === 0 || g === 0) { s.winTitle = '🐺 狼人达成屠边获胜！'; s.phase = 'result'; return true; }
      return false;
    }

    if (s.phase === 'night') {
      const titleMap = { wolf: '🐺 狼人请睁眼，点选今晚袭击座位', witch: `🧪 女巫请睁眼（昨晚 ${s.kill || '无'}号 被袭）`, seer: '🔮 预言家请睁眼，点选查验座位' };
      rootEl().innerHTML = `
        ${renderTopBar(`🌙 第 ${s.day} 夜 · 法官台`)}
        <div class="card">
          <div class="lbl">${titleMap[s.step]}</div>
          ${s.step === 'witch' ? `<div class="row-gap" style="margin-top:10px;"><button class="mini-btn" id="ww-save" ${s.saveUsed || !s.kill ? 'disabled' : ''}>💚 解药救 ${s.kill}号</button><button class="mini-btn" id="ww-skip">⏭️ 不用药直接天亮</button></div>` : ''}
        </div>
        <div class="pgrid">
          ${s.players.map((p) => `<button class="ptile ${!p.alive ? 'is-out' : ''}" data-ns="${p.seat}"><div class="pt-top">${p.avatar} ${p.seat}号</div><div class="pt-sub">${p.alive ? '点击选择' : '已出局'}</div></button>`).join('')}
        </div>
      `;
      bindHomeBtn();
      if (s.step === 'witch') {
        document.getElementById('ww-save').onclick = () => { s.saveUsed = true; s.kill = 0; s.step = 'seer'; renderWerewolf(); };
        document.getElementById('ww-skip').onclick = () => { s.step = 'seer'; renderWerewolf(); };
      }
      rootEl().querySelectorAll('[data-ns]').forEach((b) => {
        b.onclick = () => {
          const seat = Number(b.getAttribute('data-ns'));
          const target = s.players.find((x) => x.seat === seat);
          if (!target || !target.alive) return;
          vib();
          if (s.step === 'wolf') { s.kill = seat; s.step = 'witch'; renderWerewolf(); }
          else if (s.step === 'witch') {
            if (!s.poisonUsed) { s.poisonUsed = true; target.alive = false; toast(`已毒杀 ${seat}号`); }
            s.step = 'seer'; renderWerewolf();
          } else {
            toast(`🔮 ${seat}号查验结果：${target.camp === 'wolf' ? '🐺 狼人' : '👍 好人'}`);
            if (s.kill) {
              const kp = s.players.find((x) => x.seat === s.kill);
              if (kp) kp.alive = false;
              s.dawnMsg = `昨晚 ${s.kill} 号玩家倒牌！`;
            } else { s.dawnMsg = '昨晚是平安夜，无人倒牌！'; }
            if (!checkWwWin()) s.phase = 'day';
            renderWerewolf();
          }
        };
      });
      return;
    }

    if (s.phase === 'day') {
      rootEl().innerHTML = `
        ${renderTopBar(`☀️ 第 ${s.day} 天白天`, `<button class="mini-btn" id="ww-jo">${s.judgeOpen ? '隐藏底牌' : '法官看底牌'}</button>`)}
        <div class="hero-win is-gold"><div class="hw-t">${esc(s.dawnMsg)}</div><div class="hw-s">点击下方存活玩家执行白天投票放逐</div></div>
        <div class="pgrid">
          ${s.players.map((p) => `<button class="ptile ${!p.alive ? 'is-out' : ''}" data-ds="${p.seat}"><div class="pt-top">${p.avatar} ${p.seat}号</div><div class="pt-sub">${s.judgeOpen || !p.alive ? `${p.icon} ${p.name}` : '● 存活 · 点此放逐'}</div></button>`).join('')}
        </div>
        <button class="btn-main" id="ww-next-night">🌙 平安/平票，进入第 ${s.day + 1} 夜</button>
      `;
      bindHomeBtn();
      document.getElementById('ww-jo').onclick = () => { s.judgeOpen = !s.judgeOpen; renderWerewolf(); };
      document.getElementById('ww-next-night').onclick = () => { s.day++; s.step = 'wolf'; s.kill = 0; s.phase = 'night'; renderWerewolf(); };
      rootEl().querySelectorAll('[data-ds]').forEach((b) => {
        b.onclick = () => {
          const p = s.players.find((x) => x.seat === Number(b.getAttribute('data-ds')));
          if (!p || !p.alive) return;
          p.alive = false;
          toast(`${p.seat}号已放逐`);
          if (!checkWwWin()) { s.day++; s.step = 'wolf'; s.kill = 0; s.phase = 'night'; }
          renderWerewolf();
        };
      });
      return;
    }

    rootEl().innerHTML = `
      ${renderTopBar('🐺 狼人杀 · 复盘')}
      <div class="hero-win"><div class="hw-t">${esc(s.winTitle)}</div></div>
      <div class="card list-col">${s.players.map((p) => `<div class="row-between"><span>${p.avatar} ${p.seat}号</span><span class="pill">${p.icon} ${p.name}</span></div>`).join('')}</div>
      <button class="btn-main" id="ww-re">🔄 再来一局</button>
    `;
    bindHomeBtn();
    document.getElementById('ww-re').onclick = () => { s.phase = 'setup'; renderWerewolf(); };
  }

  /* ==================== 4. 阿瓦隆 Avalon ==================== */
  const avRolesMap = { merlin: ['梅林', '🧙', 'good'], percival: ['派西维尔', '🛡️', 'good'], servant: ['忠臣', '⚔️', 'good'], morgana: ['莫甘娜', '🔮', 'evil'], assassin: ['刺客', '🗡️', 'evil'], minion: ['爪牙', '🦇', 'evil'] };
  const avPresets = {
    5: { roles: ['merlin', 'percival', 'servant', 'morgana', 'assassin'], quests: [2, 3, 2, 3, 3] },
    6: { roles: ['merlin', 'percival', 'servant', 'servant', 'morgana', 'assassin'], quests: [2, 3, 4, 3, 4] },
    7: { roles: ['merlin', 'percival', 'servant', 'servant', 'morgana', 'assassin', 'minion'], quests: [2, 3, 3, 4, 4] },
    8: { roles: ['merlin', 'percival', 'servant', 'servant', 'servant', 'morgana', 'assassin', 'minion'], quests: [3, 4, 4, 5, 5] },
  };
  const avState = { phase: 'setup', count: 6, players: [], idx: 0, flipped: false, quests: [], qIdx: 0, goodW: 0, evilW: 0, team: [], voteIdx: 0, fails: 0, winTitle: '' };

  function renderAvalon() {
    const s = avState;
    if (s.phase === 'setup') {
      rootEl().innerHTML = `
        ${renderTopBar('⚔️ 阿瓦隆 · Avalon')}
        <div class="card">
          <div class="lbl">全员不淘汰 · 自动分发夜晚视野</div>
          <div class="sub" style="margin:6px 0 12px;">无需闭眼竖大拇指！看牌自动显示梅林/派西维尔/红方视野，5 轮秘密暗投任务。</div>
          <div class="chips-wrap">${[5, 6, 7, 8].map((n) => `<button class="chip ${s.count === n ? 'is-on' : ''}" data-an="${n}">${n} 人局</button>`).join('')}</div>
        </div>
        <button class="btn-main" id="av-go">⚔️ 发牌并分发视野（${s.count}人）</button>
      `;
      bindHomeBtn();
      rootEl().querySelectorAll('[data-an]').forEach((b) => (b.onclick = () => { s.count = Number(b.getAttribute('data-an')); renderAvalon(); }));
      document.getElementById('av-go').onclick = () => {
        vib(20);
        const pre = avPresets[s.count];
        const raw = shuffle(pre.roles).map((rid, i) => ({ seat: i + 1, avatar: AVATARS[i % AVATARS.length], rid, name: avRolesMap[rid][0], icon: avRolesMap[rid][1], camp: avRolesMap[rid][2] }));
        s.players = raw.map((p) => {
          let vis = '你是忠臣，靠逻辑与投票找出可靠队友！';
          if (p.rid === 'merlin') vis = '看到的红方坏人：' + raw.filter((x) => x.camp === 'evil').map((x) => x.seat + '号').join('、');
          else if (p.rid === 'percival') vis = '梅林与莫甘娜是：' + raw.filter((x) => x.rid === 'merlin' || x.rid === 'morgana').map((x) => x.seat + '号').join('、');
          else if (p.camp === 'evil') vis = '你的红方队友：' + raw.filter((x) => x.camp === 'evil' && x.seat !== p.seat).map((x) => x.seat + '号').join('、');
          return { ...p, vis };
        });
        s.quests = pre.quests.map((sz) => ({ sz, st: 'pending' }));
        s.idx = 0; s.flipped = false; s.qIdx = 0; s.goodW = 0; s.evilW = 0; s.team = []; s.phase = 'reveal';
        renderAvalon();
      };
      return;
    }

    if (s.phase === 'reveal') {
      const p = s.players[s.idx];
      rootEl().innerHTML = `
        ${renderTopBar(`阿瓦隆看视野 (${s.idx + 1}/${s.players.length})`)}
        <div class="center-col">
          <div class="big-name">请交给 ${p.seat} 号玩家</div>
          <div class="flip-box ${s.flipped ? 'is-open' : ''} ${s.flipped && p.camp === 'evil' ? 'is-red' : ''}" id="av-c">
            ${!s.flipped ? `<div class="giant-av">${p.avatar}</div><div class="cta-txt">👆 点击翻看身份与视野</div>` : `<div class="giant-av">${p.icon}</div><div class="giant-word">${esc(p.name)}</div><div class="pill">${p.camp === 'good' ? '🛡️ 蓝方好人' : '🗡️ 红方坏人'}</div><div class="sub" style="color:#b45309;font-weight:800;">👁️ ${esc(p.vis)}</div>`}
          </div>
          <button class="btn-main" id="av-n">${s.flipped ? (s.idx === s.players.length - 1 ? '⚔️ 进入第 1 轮任务' : '🔒 隐藏交给下一位') : '👆 翻开视野'}</button>
        </div>
      `;
      bindHomeBtn();
      const act = () => {
        vib();
        if (!s.flipped) { s.flipped = true; renderAvalon(); return; }
        s.flipped = false;
        if (s.idx + 1 < s.players.length) { s.idx++; renderAvalon(); }
        else { s.phase = 'team'; renderAvalon(); }
      };
      document.getElementById('av-c').onclick = act;
      document.getElementById('av-n').onclick = act;
      return;
    }

    if (s.phase === 'team') {
      const need = s.quests[s.qIdx].sz;
      rootEl().innerHTML = `
        ${renderTopBar(`第 ${s.qIdx + 1}/5 轮 · 蓝 ${s.goodW}:${s.evilW} 红`)}
        <div class="card">
          <div class="lbl">选出 ${need} 名队员出征任务（已选 ${s.team.length}/${need}）</div>
          <div class="pgrid" style="margin-top:10px;">
            ${s.players.map((p) => `<button class="ptile ${s.team.includes(p.seat) ? 'is-picked' : ''}" data-ts="${p.seat}"><div class="pt-top">${p.avatar} ${p.seat}号</div><div class="pt-sub">${s.team.includes(p.seat) ? '✓ 已入选' : '点此选择'}</div></button>`).join('')}
          </div>
        </div>
        <button class="btn-main" id="av-launch" ${s.team.length !== need ? 'disabled' : ''}>🚀 发车！传手机暗投任务</button>
      `;
      bindHomeBtn();
      rootEl().querySelectorAll('[data-ts]').forEach((b) => {
        b.onclick = () => {
          const seat = Number(b.getAttribute('data-ts'));
          if (s.team.includes(seat)) s.team = s.team.filter((x) => x !== seat);
          else if (s.team.length < need) s.team.push(seat);
          renderAvalon();
        };
      });
      document.getElementById('av-launch').onclick = () => { s.voteIdx = 0; s.fails = 0; s.phase = 'vote'; renderAvalon(); };
      return;
    }

    if (s.phase === 'vote') {
      const voter = s.players.find((p) => p.seat === s.team[s.voteIdx]);
      rootEl().innerHTML = `
        ${renderTopBar(`秘密暗投 (${s.voteIdx + 1}/${s.team.length})`)}
        <div class="card center-col">
          <div class="big-name">请交给 ${voter.seat} 号玩家秘密投票</div>
          <div class="sub">${voter.camp === 'good' ? '🛡️ 蓝方好人只能投任务成功' : '🗡️ 红方坏人可选择破坏任务'}</div>
          <button class="btn-ok" id="av-ok">✅ 投「任务成功」</button>
          <button class="btn-danger" id="av-fail" ${voter.camp === 'good' ? 'disabled' : ''}>❌ 投「任务失败」</button>
        </div>
      `;
      bindHomeBtn();
      const cast = (fail) => {
        vib(20);
        if (fail) s.fails++;
        if (s.voteIdx + 1 < s.team.length) { s.voteIdx++; renderAvalon(); return; }
        const needFail = s.count >= 7 && s.qIdx === 3 ? 2 : 1;
        const failed = s.fails >= needFail;
        toast(failed ? `❌ 任务失败（出现 ${s.fails} 张失败票）` : `✅ 任务成功（0 破坏）`);
        if (failed) s.evilW++; else s.goodW++;
        if (s.evilW >= 3) { s.winTitle = '🗡️ 红方破坏 3 轮，邪恶获胜！'; s.phase = 'result'; }
        else if (s.goodW >= 3) { s.phase = 'assassinate'; }
        else { s.qIdx++; s.team = []; s.phase = 'team'; }
        renderAvalon();
      };
      document.getElementById('av-ok').onclick = () => cast(false);
      document.getElementById('av-fail').onclick = () => cast(true);
      return;
    }

    if (s.phase === 'assassinate') {
      rootEl().innerHTML = `
        ${renderTopBar('🗡️ 刺客刺杀梅林')}
        <div class="hero-win is-red"><div class="hw-t">蓝方已赢 3 轮！</div><div class="hw-s">红方刺客选出谁是真梅林，猜中直接翻盘！</div></div>
        <div class="pgrid">${s.players.filter((p) => p.camp === 'good').map((p) => `<button class="ptile" data-as="${p.seat}"><div class="pt-top">${p.avatar} ${p.seat}号</div><div class="pt-sub">点此刺杀</div></button>`).join('')}</div>
      `;
      bindHomeBtn();
      rootEl().querySelectorAll('[data-as]').forEach((b) => {
        b.onclick = () => {
          const p = s.players.find((x) => x.seat === Number(b.getAttribute('data-as')));
          s.winTitle = p.rid === 'merlin' ? '🗡️ 刺杀梅林成功，红方翻盘！' : '🏆 刺杀落空，蓝方正义获胜！';
          s.phase = 'result'; renderAvalon();
        };
      });
      return;
    }

    rootEl().innerHTML = `
      ${renderTopBar('⚔️ 阿瓦隆 · 复盘')}
      <div class="hero-win"><div class="hw-t">${esc(s.winTitle)}</div></div>
      <div class="card list-col">${s.players.map((p) => `<div class="row-between"><span>${p.avatar} ${p.seat}号</span><span class="pill">${p.icon} ${p.name}</span></div>`).join('')}</div>
      <button class="btn-main" id="av-re">🔄 再来一局</button>
    `;
    bindHomeBtn();
    document.getElementById('av-re').onclick = () => { s.phase = 'setup'; renderAvalon(); };
  }

  /* ==================== 5. 疯狂猜词 Charades ==================== */
  const chState = { phase: 'setup', dur: 60, pool: [], idx: 0, secs: 60, ok: 0, skip: 0, hist: [] };
  function renderCharades() {
    const s = chState;
    if (s.phase === 'setup') {
      rootEl().innerHTML = `
        ${renderTopBar('🤸 疯狂猜词 · 你比划我猜')}
        <div class="card">
          <div class="lbl">复用 18 大分类 900+ 词库</div>
          <div class="sub" style="margin:6px 0 14px;">一人举手机面向队友，队友比划/描述（不能说原字），猜中点右侧「猜对了」，过不去点左侧「跳过」！</div>
          <div class="seg">${[60, 90, 120].map((sec) => `<button class="seg-b ${s.dur === sec ? 'is-on' : ''}" data-cd="${sec}">${sec} 秒</button>`).join('')}</div>
        </div>
        <button class="btn-main" id="ch-go">🚀 开始挑战（${s.dur}秒）</button>
      `;
      bindHomeBtn();
      rootEl().querySelectorAll('[data-cd]').forEach((b) => (b.onclick = () => { s.dur = Number(b.getAttribute('data-cd')); renderCharades(); }));
      document.getElementById('ch-go').onclick = () => {
        const words = [];
        WORD_CATEGORIES.forEach((c) => c.pairs.forEach(([a, b]) => { words.push({ w: a, c: c.icon + ' ' + c.name }); words.push({ w: b, c: c.icon + ' ' + c.name }); }));
        s.pool = shuffle(words); s.idx = 0; s.secs = s.dur; s.ok = 0; s.skip = 0; s.hist = []; s.phase = 'play';
        renderCharades();
      };
      return;
    }

    if (s.phase === 'play') {
      const cur = s.pool[s.idx % s.pool.length];
      rootEl().innerHTML = `
        ${renderTopBar('🤸 疯狂猜词实战', `<span class="clock-sm" id="ch-clk">⏱️ ${s.secs}s</span>`)}
        <div class="flip-box is-open">
          <div class="pill">${esc(cur.c)}</div>
          <div class="giant-word">${esc(cur.w)}</div>
          <div class="sub">✅ ${s.ok} · ⏭️ ${s.skip}</div>
        </div>
        <div class="row-gap">
          <button class="btn-warn flex-1" id="ch-skip">⏭️ 跳过</button>
          <button class="btn-ok flex-1" id="ch-ok">✅ 猜对了！</button>
        </div>
      `;
      bindHomeBtn();
      const iv = setInterval(() => {
        s.secs--;
        const el = document.getElementById('ch-clk');
        if (el) el.textContent = '⏱️ ' + s.secs + 's';
        if (s.secs <= 0) { clearInterval(iv); s.phase = 'result'; renderCharades(); }
      }, 1000);
      setCleanup(() => clearInterval(iv));
      const next = (ok) => {
        vib(ok ? 25 : 10);
        s.hist.push({ w: cur.w, ok });
        if (ok) s.ok++; else s.skip++;
        s.idx++;
        renderCharades();
      };
      document.getElementById('ch-ok').onclick = () => next(true);
      document.getElementById('ch-skip').onclick = () => next(false);
      return;
    }

    rootEl().innerHTML = `
      ${renderTopBar('🤸 本轮得分复盘')}
      <div class="hero-win"><div class="hw-t">✅ 答对 ${s.ok} 题</div><div class="hw-s">跳过 ${s.skip} 题</div></div>
      <div class="card list-col">${s.hist.map((h) => `<div class="row-between"><span>${esc(h.w)}</span><span>${h.ok ? '✅ 猜对' : '⏭️ 跳过'}</span></div>`).join('')}</div>
      <button class="btn-main" id="ch-re">🔄 再来一轮</button>
    `;
    bindHomeBtn();
    document.getElementById('ch-re').onclick = () => { s.phase = 'setup'; renderCharades(); };
  }

  /* ==================== 6. 真心话大冒险 ==================== */
  const tdState = { deckId: 'normal', type: '', text: '', used: {} };
  function renderTruthDare() {
    const s = tdState;
    const deck = TRUTH_DARE_DECKS.find((d) => d.id === s.deckId) || TRUTH_DARE_DECKS[0];
    rootEl().innerHTML = `
      ${renderTopBar('💘 真心话大冒险')}
      <div class="chips-wrap">
        ${TRUTH_DARE_DECKS.map((d) => `<button class="chip ${s.deckId === d.id ? 'is-on' : ''}" data-did="${d.id}">${d.icon} ${esc(d.name)}</button>`).join('')}
      </div>
      <div class="flip-box ${s.text ? 'is-open' : ''} ${s.type === 'dare' ? 'is-red' : ''}">
        ${s.text ? `<div class="pill pill-hl">${s.type === 'truth' ? '💬 真心话' : '⚡ 大冒险'} · ${esc(deck.name)}</div><div class="td-big">${esc(s.text)}</div><div class="sub">不敢做就乖乖受罚吧 😈</div>` : `<div class="giant-av">💘</div><div class="sub">${esc(deck.desc)}<br/>点击下方抽取一道题！</div>`}
      </div>
      <div class="row-gap">
        <button class="btn-blue flex-1" id="td-t">💬 真心话</button>
        <button class="btn-danger flex-1" id="td-d">⚡ 大冒险</button>
      </div>
      <button class="btn-main" id="td-r">🎲 随机盲盒</button>
    `;
    bindHomeBtn();
    rootEl().querySelectorAll('[data-did]').forEach((b) => (b.onclick = () => { s.deckId = b.getAttribute('data-did'); s.text = ''; renderTruthDare(); }));
    const draw = (req) => {
      vib(20);
      const t = req === 'random' ? (Math.random() < 0.5 ? 'truth' : 'dare') : req;
      const pool = t === 'truth' ? deck.truths : deck.dares;
      let avail = pool.filter((x) => !s.used[s.deckId + t + x]);
      if (avail.length === 0) { pool.forEach((x) => delete s.used[s.deckId + t + x]); avail = pool; }
      const picked = avail[Math.floor(Math.random() * avail.length)];
      s.used[s.deckId + t + picked] = true;
      s.type = t; s.text = picked;
      renderTruthDare();
    };
    document.getElementById('td-t').onclick = () => draw('truth');
    document.getElementById('td-d').onclick = () => draw('dare');
    document.getElementById('td-r').onclick = () => draw('random');
  }

  /* ==================== 7. 数字炸弹 ==================== */
  const bmState = { max: 100, lo: 1, hi: 100, bomb: 50, input: '', boom: false, punish: '' };
  function initBomb(max) {
    bmState.max = max; bmState.lo = 1; bmState.hi = max;
    bmState.bomb = Math.floor(Math.random() * (max - 2)) + 2;
    bmState.input = ''; bmState.boom = false; bmState.punish = '';
  }
  initBomb(100);

  function renderBomb() {
    const s = bmState;
    const leftPct = (((s.lo - 1) / (s.max - 1)) * 100).toFixed(1);
    const widthPct = Math.max(3, (((s.hi - s.lo) / (s.max - 1)) * 100)).toFixed(1);
    rootEl().innerHTML = `
      ${renderTopBar('💣 数字炸弹')}
      <div class="seg">${[100, 200, 500, 1000].map((m) => `<button class="seg-b ${s.max === m ? 'is-on' : ''}" data-bm="${m}">1–${m}</button>`).join('')}</div>
      <div class="card center-col ${s.boom ? 'is-red-bg' : ''}">
        ${
          !s.boom
            ? `<div class="sub">当前安全区间（不含边界）</div><div class="giant-word">${s.lo} ～ ${s.hi}</div><div class="btrack"><div class="bsafe" style="left:${leftPct}%;width:${widthPct}%;"></div></div><div class="kdisplay">${s.input || '点下方输入数字'}</div>`
            : `<div class="giant-av">💥</div><div class="big-name">BOOM！踩中炸弹 ${s.bomb}！</div><div class="pill pill-hl">🎯 惩罚：${esc(s.punish)}</div><button class="btn-main" id="bm-re">🔄 再来一局</button>`
        }
      </div>
      ${
        !s.boom
          ? `<div class="keypad">${['1','2','3','4','5','6','7','8','9','⌫','0','确认'].map((k) => `<button class="kbtn ${k==='确认'?'k-ok':''}" data-k="${k}">${k}</button>`).join('')}</div>`
          : ''
      }
    `;
    bindHomeBtn();
    rootEl().querySelectorAll('[data-bm]').forEach((b) => (b.onclick = () => { initBomb(Number(b.getAttribute('data-bm'))); renderBomb(); }));
    if (s.boom) {
      document.getElementById('bm-re').onclick = () => { initBomb(s.max); renderBomb(); };
      return;
    }
    rootEl().querySelectorAll('[data-k]').forEach((b) => {
      b.onclick = () => {
        const k = b.getAttribute('data-k');
        vib(10);
        if (k === '⌫') { s.input = s.input.slice(0, -1); renderBomb(); return; }
        if (k === '确认') {
          const v = Number(s.input);
          if (!s.input || v <= s.lo || v >= s.hi) { toast(`请输入 ${s.lo + 1} ~ ${s.hi - 1}`); s.input = ''; renderBomb(); return; }
          if (v === s.bomb) {
            vib([40, 30, 80]);
            s.boom = true;
            s.punish = BOMB_PUNISHMENTS[Math.floor(Math.random() * BOMB_PUNISHMENTS.length)];
          } else {
            if (v < s.bomb) s.lo = v; else s.hi = v;
            s.input = '';
          }
          renderBomb();
          return;
        }
        if (s.input.length < 4) { s.input = s.input === '0' ? k : s.input + k; renderBomb(); }
      };
    });
  }

  /* ==================== 8. 禁忌词挑战 Taboo ==================== */
  const tbState = { phase: 'ready', team: 'red', red: 0, blue: 0, secs: 60, deck: shuffle(TABOO_CARDS), idx: 0 };
  function renderTaboo() {
    const s = tbState;
    const cur = s.deck[s.idx % s.deck.length];
    rootEl().innerHTML = `
      ${renderTopBar('🚫 禁忌词挑战 · Taboo')}
      <div class="cmp-row">
        <div class="cmp-box r-uc ${s.team === 'red' ? 'is-ring' : ''}"><div class="sub">🔴 红队</div><strong>${s.red}</strong></div>
        <div class="cmp-box r-civ ${s.team === 'blue' ? 'is-ring' : ''}"><div class="sub">🔵 蓝队</div><strong>${s.blue}</strong></div>
      </div>
      ${
        s.phase === 'ready'
          ? `<div class="card center-col"><div class="giant-av">🚫</div><div class="big-name">轮到 ${s.team === 'red' ? '🔴 红队' : '🔵 蓝队'}</div><div class="sub">描述目标词但不能说出 4 个禁忌词，对手盯屏抓违规！</div><button class="btn-main" id="tb-go">🚀 开始 60 秒挑战</button></div>`
          : `<div class="card center-col"><div class="pill" id="tb-clk">⏱️ ${s.secs}s</div><div class="giant-word">${esc(cur.word)}</div><div class="sub" style="color:#e11d48;font-weight:800;">🚫 绝对禁止说出：</div><div class="list-col" style="width:100%;">${cur.taboo.map((w) => `<div class="forbid-pill">${esc(w)}</div>`).join('')}</div></div>
             <div class="row-gap"><button class="btn-sec flex-1" id="tb-s">⏭️ 跳过</button><button class="btn-danger flex-1" id="tb-b">🚨 违规-1</button><button class="btn-ok flex-1" id="tb-o">✅ 猜中+1</button></div>`
      }
    `;
    bindHomeBtn();
    if (s.phase === 'ready') {
      document.getElementById('tb-go').onclick = () => { s.secs = 60; s.phase = 'play'; renderTaboo(); };
      return;
    }
    const iv = setInterval(() => {
      s.secs--;
      const el = document.getElementById('tb-clk');
      if (el) el.textContent = '⏱️ ' + s.secs + 's';
      if (s.secs <= 0) { clearInterval(iv); s.team = s.team === 'red' ? 'blue' : 'red'; s.phase = 'ready'; toast('时间到！换队上场'); renderTaboo(); }
    }, 1000);
    setCleanup(() => clearInterval(iv));
    const act = (delta) => {
      vib(delta < 0 ? 45 : 15);
      if (s.team === 'red') s.red += delta; else s.blue += delta;
      s.idx++; renderTaboo();
    };
    document.getElementById('tb-s').onclick = () => act(0);
    document.getElementById('tb-b').onclick = () => act(-1);
    document.getElementById('tb-o').onclick = () => act(1);
  }

  /* ==================== 9. 聚会扑克牌 Poker ==================== */
  const pkRules = {
    A: '指定牌：指定任意 1 位朋友喝一口！', 2: '陪酒牌：在下次有人抽到 2 前，谁喝你陪半口！',
    3: '逛三园：词语接龙，卡壳受罚！', 4: '照相机：喊「定」全员静止 5 秒！',
    5: '摸鼻子：偷偷摸鼻子，最后跟着摸的人受罚！', 6: '同花顺：说出 6 个同类词，说不出受罚！',
    7: '逢 7 过：逢 7 或 7 的倍数拍手跳过！', 8: '免死/厕所牌：获得一次离席或免罚特权！',
    9: '独饮牌：自己乖乖喝一口！', 10: '神经病：别人叫你名字不能答应！',
    J: '左边朋友喝一口！', Q: '右边朋友喝一口！', K: '国王牌：给公杯倒酒或定一条新规矩！',
    SJ: '小王：指定两人猜拳，输者受罚！', BJ: '大王：全场干杯同乐！',
  };
  function makePokerDeck(jokers) {
    const suits = [['♠', false, '黑桃'], ['♥', true, '红桃'], ['♣', false, '梅花'], ['♦', true, '方块']];
    const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const arr = [];
    suits.forEach(([sym, red, sn]) => ranks.forEach((r) => arr.push({ r, sym, red, full: sn + ' ' + r, rule: pkRules[r], art: sym })));
    if (jokers) {
      arr.push({ r: '王', sym: '🃏', red: false, full: '小王 JOKER', rule: pkRules.SJ, art: '🃏' });
      arr.push({ r: '王', sym: '👑', red: true, full: '大王 JOKER', rule: pkRules.BJ, art: '👑' });
    }
    return shuffle(arr);
  }
  const pkState = { jokers: true, mode: 'deck', deck: makePokerDeck(true), cur: null, hist: [], showRule: true, shaking: false };

  function renderPoker() {
    const s = pkState;
    const total = s.jokers ? 54 : 52;
    rootEl().innerHTML = `
      ${renderTopBar('🃏 聚会扑克牌')}
      <div class="card row-between">
        <div><div class="lbl">${s.mode === 'deck' ? `剩余 ${s.deck.length}/${total} 张` : '无限随机抽牌'}</div><div class="sub">已抽 ${s.hist.length} 张 · 点牌面即可抽牌</div></div>
        <div class="row-gap">
          <button class="mini-btn ${s.jokers ? 'is-on' : ''}" id="pk-jk">${s.jokers ? '54张' : '52张'}</button>
          <button class="mini-btn ${s.mode === 'deck' ? 'is-on' : ''}" id="pk-md">${s.mode === 'deck' ? '不放回' : '无限抽'}</button>
        </div>
      </div>

      <div class="center-col">
        <div class="poker-card ${s.cur ? 'is-face' : 'is-back'} ${s.cur && s.cur.red ? 'is-red' : ''} ${s.shaking ? 'is-shake' : ''}" id="pk-card">
          ${
            !s.cur
              ? `<div class="pk-back-in"><div class="pk-em">🂠</div><div class="pk-bt">轻点随机抽一张牌</div></div>`
              : `<div class="pk-c pk-tl"><b>${s.cur.r}</b><span>${s.cur.sym}</span></div>
                 <div class="pk-mid"><div class="pk-art">${s.cur.art}</div><div class="pk-fn">${esc(s.cur.full)}</div></div>
                 <div class="pk-c pk-br"><b>${s.cur.r}</b><span>${s.cur.sym}</span></div>`
          }
        </div>
      </div>

      ${s.showRule && s.cur ? `<div class="card" style="background:#fff9e6;border-color:#fde49b;"><div class="sub" style="color:#d97706;font-weight:800;">🍺 酒桌抽牌参考规则</div><div style="font-weight:800;margin-top:4px;color:#18181b;">${esc(s.cur.rule)}</div></div>` : ''}

      <div class="row-gap">
        <button class="btn-sec" style="width:110px;" id="pk-shuf">🔀 洗牌</button>
        <button class="btn-main flex-1" id="pk-draw">${s.mode === 'deck' && s.deck.length === 0 ? '🔀 牌堆已空，重新洗牌' : '🃏 随机抽一张牌'}</button>
      </div>

      ${s.hist.length > 0 ? `<div class="card"><div class="sub" style="margin-bottom:6px;">📜 已抽记录</div><div class="chips-wrap">${s.hist.slice(0, 18).map((c) => `<span class="pk-hist ${c.red ? 'is-red' : ''}">${c.sym}${c.r}</span>`).join('')}</div></div>` : ''}
    `;
    bindHomeBtn();
    const doShuffle = () => {
      vib(25);
      s.deck = makePokerDeck(s.jokers); s.cur = null; s.hist = []; s.shaking = true;
      renderPoker();
      setTimeout(() => { s.shaking = false; renderPoker(); }, 350);
    };
    const doDraw = () => {
      if (s.mode === 'deck' && s.deck.length === 0) { doShuffle(); return; }
      vib(18);
      const card = s.mode === 'deck' ? s.deck.pop() : makePokerDeck(s.jokers)[0];
      s.cur = card; s.hist.unshift(card);
      renderPoker();
    };
    document.getElementById('pk-jk').onclick = () => { s.jokers = !s.jokers; doShuffle(); };
    document.getElementById('pk-md').onclick = () => { s.mode = s.mode === 'deck' ? 'inf' : 'deck'; renderPoker(); };
    document.getElementById('pk-shuf').onclick = doShuffle;
    document.getElementById('pk-draw').onclick = doDraw;
    document.getElementById('pk-card').onclick = doDraw;
  }

  /* ==================== 10. 大话骰盅 Dice ==================== */
  const pipMap = { 1: [0,0,0,0,1,0,0,0,0], 2: [1,0,0,0,0,0,0,0,1], 3: [1,0,0,0,1,0,0,0,1], 4: [1,0,1,0,0,0,1,0,1], 5: [1,0,1,0,1,0,1,0,1], 6: [1,0,1,1,0,1,1,0,1] };
  const dcState = { count: 5, vals: [1, 3, 4, 5, 6], lid: 'open', shaking: false };

  function renderDice() {
    const s = dcState;
    const sum = s.vals.reduce((a, b) => a + b, 0);
    rootEl().innerHTML = `
      ${renderTopBar('🎲 大话骰盅')}
      <div class="card row-between">
        <div class="lbl">骰子颗数（${s.count} 颗）</div>
        <div class="stepper"><button class="sbtn" id="dc-m">−</button><span class="sval">${s.count}</span><button class="sbtn" id="dc-p">+</button></div>
      </div>

      <div class="dice-cup ${s.shaking ? 'is-shake' : ''}">
        <div class="dice-tray">
          ${s.vals.map((v) => `<div class="die">${pipMap[v].map((on) => `<span class="pip ${on ? 'on' : ''} ${v === 1 || v === 4 ? 'red' : ''}"></span>`).join('')}</div>`).join('')}
        </div>
        <div class="cup-lid lid-${s.lid}">
          <div style="font-size:44px;">🍺</div>
          <div style="font-weight:900;color:#ea580c;">骰盅已扣紧 · 防偷看</div>
          <div class="sub">按住下方「偷看」半掀查看点数</div>
        </div>
      </div>

      <div class="card row-between">
        <span>${s.lid === 'closed' ? '🔒 骰盅盖紧中' : `总点数：${sum} 点`}</span>
        <span class="sub">${s.lid === 'closed' ? '防偷看' : s.vals.join(' · ')}</span>
      </div>

      <div class="row-gap">
        <button class="btn-sec flex-1" id="dc-peek">👀 按住偷看</button>
        <button class="btn-sec flex-1" id="dc-lid">${s.lid === 'open' ? '🔒 扣上骰盅' : '🔓 全员开盅'}</button>
      </div>
      <button class="btn-main" id="dc-roll">🎲 摇一摇骰盅</button>
    `;
    bindHomeBtn();
    const roll = (close) => {
      s.vals = Array.from({ length: s.count }, () => Math.floor(Math.random() * 6) + 1);
      s.lid = close ? 'closed' : 'open';
      s.shaking = close;
      if (close) vib(35);
      renderDice();
      if (close) setTimeout(() => { s.shaking = false; renderDice(); }, 380);
    };
    document.getElementById('dc-m').onclick = () => { if (s.count > 1) { s.count--; roll(false); } };
    document.getElementById('dc-p').onclick = () => { if (s.count < 6) { s.count++; roll(false); } };
    document.getElementById('dc-roll').onclick = () => roll(true);
    document.getElementById('dc-lid').onclick = () => { vib(); s.lid = s.lid === 'open' ? 'closed' : 'open'; renderDice(); };
    const pk = document.getElementById('dc-peek');
    pk.onpointerdown = () => { if (s.lid !== 'open') { vib(10); s.lid = 'peek'; renderDice(); } };
    const endPeek = () => { if (s.lid === 'peek') { s.lid = 'closed'; renderDice(); } };
    pk.onpointerup = pk.onpointerleave = pk.onpointercancel = endPeek;
  }

  /* ==================== 11. 聚会大转盘 Wheel ==================== */
  const whPresets = [
    { id: 'punish', name: '🍺 酒桌惩罚', items: ['干一杯', '喝半杯', '指定下家喝', '免罚一次', '真心话一题', '大冒险一题', '全场干杯', '左邻右舍陪喝'] },
    { id: 'food', name: '🍜 今晚吃啥', items: ['火锅', '烧烤', '日料', '烤肉', '川湘菜', '披萨汉堡', '小龙虾', '粤菜茶点'] },
    { id: 'pay', name: '💸 谁来买单', items: ['1号买单', '2号买单', '3号买单', '4号买单', 'AA制', '猜拳决定'] },
  ];
  const whState = { presetId: 'punish', items: whPresets[0].items.slice(), angle: 0, spinning: false, result: '' };

  function renderWheel() {
    const s = whState;
    rootEl().innerHTML = `
      ${renderTopBar('🎡 聚会大转盘')}
      <div class="chips-wrap">${whPresets.map((p) => `<button class="chip ${s.presetId === p.id ? 'is-on' : ''}" data-whp="${p.id}">${p.name}</button>`).join('')}</div>
      <div class="wheel-wrap">
        <div class="wheel-ptr">▼</div>
        <canvas id="wh-cvs" width="280" height="280"></canvas>
        <button class="wheel-go" id="wh-go">${s.spinning ? '...' : 'GO!'}</button>
      </div>
      ${s.result ? `<div class="hero-win"><div class="hw-t">🎉 ${esc(s.result)}</div></div>` : ''}
      <div class="card">
        <div class="row-gap">
          <input class="inp flex-1" id="wh-inp" maxlength="12" placeholder="输入自定义选项..." />
          <button class="mini-btn" id="wh-add">＋ 添加</button>
        </div>
        <div class="chips-wrap" style="margin-top:8px;">
          ${s.items.map((it, i) => `<span class="chip">${esc(it)} <b data-wdel="${i}" style="color:#fda4af;margin-left:4px;">×</b></span>`).join('')}
        </div>
      </div>
    `;
    bindHomeBtn();
    const cvs = document.getElementById('wh-cvs');
    const ctx = cvs.getContext('2d');
    const draw = (ang) => {
      const n = s.items.length, r = 132, cx = 140, cy = 140, sl = (Math.PI * 2) / n;
      ctx.clearRect(0, 0, 280, 280);
      for (let i = 0; i < n; i++) {
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, ang + i * sl, ang + (i + 1) * sl); ctx.closePath();
        ctx.fillStyle = COLORS[i % COLORS.length]; ctx.fill(); ctx.strokeStyle = '#0f111a'; ctx.lineWidth = 2; ctx.stroke();
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang + (i + 0.5) * sl);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.fillText(s.items[i].slice(0, 6), r - 10, 0); ctx.restore();
      }
    };
    draw(s.angle);

    rootEl().querySelectorAll('[data-whp]').forEach((b) => (b.onclick = () => {
      if (s.spinning) return;
      const p = whPresets.find((x) => x.id === b.getAttribute('data-whp'));
      s.presetId = p.id; s.items = p.items.slice(); s.result = ''; renderWheel();
    }));
    document.getElementById('wh-add').onclick = () => {
      const v = (document.getElementById('wh-inp').value || '').trim();
      if (v && s.items.length < 12) { s.items.push(v); s.presetId = ''; renderWheel(); }
    };
    rootEl().querySelectorAll('[data-wdel]').forEach((b) => (b.onclick = () => {
      if (s.items.length <= 2) return;
      s.items.splice(Number(b.getAttribute('data-wdel')), 1); renderWheel();
    }));
    document.getElementById('wh-go').onclick = () => {
      if (s.spinning) return;
      vib(20);
      s.spinning = true; s.result = '';
      const start = s.angle, delta = (5 + Math.random() * 3) * Math.PI * 2 + Math.random() * Math.PI * 2, dur = 3200, t0 = performance.now();
      let rafId = 0;
      const step = (now) => {
        const t = Math.min(1, (now - t0) / dur);
        const ang = start + delta * (1 - Math.pow(1 - t, 3));
        s.angle = ang; draw(ang);
        if (t < 1) rafId = requestAnimationFrame(step);
        else {
          s.spinning = false;
          const sl = (Math.PI * 2) / s.items.length;
          const norm = (((-Math.PI / 2 - ang) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          s.result = s.items[Math.floor(norm / sl) % s.items.length];
          vib(40);
          renderWheel();
        }
      };
      rafId = requestAnimationFrame(step);
      setCleanup(() => cancelAnimationFrame(rafId));
    };
  }

  /* ==================== 12. 手指轮盘 Finger Roulette ==================== */
  function renderFinger() {
    rootEl().innerHTML = `
      ${renderTopBar('👆 手指轮盘 · 天选之人', '<button class="mini-btn" id="fg-demo">✨ 模拟 4 人抽签</button>')}
      <div class="finger-arena" id="fg-arena">
        <div class="fg-hud" id="fg-hud">🖐️ 请 2 位以上朋友同时用手指按住这里<br/><span class="sub">（单人预览也可点右上角「模拟 4 人抽签」）</span></div>
      </div>
    `;
    bindHomeBtn();
    const arena = document.getElementById('fg-arena');
    const hud = document.getElementById('fg-hud');
    let touches = [];
    let cdTimer = null;
    let locked = false;

    const clearT = () => { if (cdTimer) { clearInterval(cdTimer); cdTimer = null; } };
    setCleanup(clearT);

    const drawRings = (winId) => {
      arena.querySelectorAll('.f-ring').forEach((n) => n.remove());
      touches.forEach((t, i) => {
        const div = document.createElement('div');
        div.className = 'f-ring' + (winId != null ? (t.id === winId ? ' is-win' : ' is-lose') : '');
        const c = COLORS[i % COLORS.length];
        div.style.left = t.x + 'px'; div.style.top = t.y + 'px';
        div.style.borderColor = c; div.style.boxShadow = '0 0 22px ' + c;
        div.textContent = winId === t.id ? '👑' : String(i + 1);
        arena.appendChild(div);
      });
    };

    const startCd = () => {
      clearT();
      let left = 3;
      hud.innerHTML = `<div class="clock-big">${left}</div><div class="sub">保持手指不要松开！</div>`;
      cdTimer = setInterval(() => {
        left--;
        if (left > 0) { vib(15); hud.innerHTML = `<div class="clock-big">${left}</div><div class="sub">保持手指不要松开！</div>`; }
        else {
          clearT();
          if (touches.length < 2) return;
          const win = touches[Math.floor(Math.random() * touches.length)];
          locked = true; vib(50);
          drawRings(win.id);
          hud.innerHTML = `<div class="big-name" style="color:#059669;">👑 天选之人已锁定！</div><div class="sub">松开手指可开始下一轮</div>`;
        }
      }, 850);
    };

    const onTouch = (e) => {
      e.preventDefault();
      const rect = arena.getBoundingClientRect();
      const raw = Array.from(e.touches || []);
      if (raw.length === 0) {
        clearT(); locked = false; touches = [];
        drawRings(null);
        hud.innerHTML = '🖐️ 请 2 位以上朋友同时用手指按住这里';
        return;
      }
      const prevLen = touches.length;
      touches = raw.map((t) => ({ id: t.identifier, x: t.clientX - rect.left, y: t.clientY - rect.top }));
      if (!locked) {
        drawRings(null);
        if (touches.length !== prevLen) {
          if (touches.length >= 2) startCd();
          else { clearT(); hud.innerHTML = `当前 ${touches.length} 根手指（需至少 2 根）`; }
        }
      }
    };
    arena.addEventListener('touchstart', onTouch, { passive: false });
    arena.addEventListener('touchmove', onTouch, { passive: false });
    arena.addEventListener('touchend', onTouch, { passive: false });
    arena.addEventListener('touchcancel', onTouch, { passive: false });

    document.getElementById('fg-demo').onclick = () => {
      clearT(); locked = false;
      const w = arena.clientWidth || 340, h = arena.clientHeight || 360;
      touches = [
        { id: 1, x: w * 0.28, y: h * 0.32 },
        { id: 2, x: w * 0.72, y: h * 0.32 },
        { id: 3, x: w * 0.28, y: h * 0.72 },
        { id: 4, x: w * 0.72, y: h * 0.72 },
      ];
      drawRings(null);
      startCd();
    };
  }

  function render() {
    setCleanup(null);
    const map = {
      home: renderHome,
      undercover: renderUndercover,
      spyfall: renderSpyfall,
      werewolf: renderWerewolf,
      avalon: renderAvalon,
      charades: renderCharades,
      truth: renderTruthDare,
      bomb: renderBomb,
      taboo: renderTaboo,
      poker: renderPoker,
      dice: renderDice,
      wheel: renderWheel,
      finger: renderFinger,
    };
    (map[app.view] || renderHome)();
  }

  render();
})();
