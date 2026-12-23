/**
 * 阿达西一起玩 · 小红书离线 H5 小工具（12 款朋友聚会游戏完整版）
 * 兼容基线：ES2017 / Chrome 61（零 import/export、零对象展开、零行内事件、零联网请求）
 */
(function (global) {
  'use strict';

  var Bridge = global.AdaxiBridge || {
    init: function () {},
    vibrate: function () {},
    setKeepScreenOn: function () {},
    getStorageData: function () { return Promise.resolve(null); },
    setStorageData: function () { return Promise.resolve(false); },
    onVisibilityChange: function () {}
  };

  var DATA = global.ADAXI_DATA || {
    WORD_CATEGORIES: [],
    SPYFALL_LOCATIONS: [],
    TRUTH_DARE_DECKS: [],
    TABOO_CARDS: [],
    BOMB_PUNISHMENTS: []
  };

  var WORD_CATEGORIES = DATA.WORD_CATEGORIES;
  var SPYFALL_LOCATIONS = DATA.SPYFALL_LOCATIONS;
  var TRUTH_DARE_DECKS = DATA.TRUTH_DARE_DECKS;
  var TABOO_CARDS = DATA.TABOO_CARDS;
  var BOMB_PUNISHMENTS = DATA.BOMB_PUNISHMENTS;
  var RoomCodec = global.AdaxiRoomCodec || null;

  var AVATARS = ['🦊', '🐱', '🐶', '🐼', '🐨', '🐯', '🦁', '🐸', '🐵', '🐰', '🐻', '🦄', '🐙', '🐳', '🦉', '🐧'];
  var COLORS = ['#FF6A1A', '#3FA9F5', '#FF5492', '#00D084', '#A77BFF', '#F7E018', '#4FE3F5', '#FF7A59', '#B8F24D', '#C084FC', '#56C2FF', '#FF9F1C'];

  var CUSTOM_WORDS_KEY = 'adaxi_custom_words_v1';
  var customPairs = [];

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function toast(msg) {
    var root = document.getElementById('toast-root');
    if (!root) return;
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 2100);
  }

  function vib(level) {
    Bridge.vibrate(level || 'light');
  }

  function formatClock(sec) {
    var s = Math.max(0, sec | 0);
    var m = Math.floor(s / 60);
    var r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function onClick(id, fn) {
    var el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
  }

  function onAll(root, selector, fn) {
    var list = root.querySelectorAll(selector);
    for (var i = 0; i < list.length; i += 1) {
      (function (node) {
        node.addEventListener('click', function (e) {
          fn(node, e);
        });
      }(list[i]));
    }
  }

  var activeCleanup = null;
  var activePauseOnHide = null;
  function setCleanup(fn, pauseFn) {
    if (activeCleanup) {
      try { activeCleanup(); } catch (err) {}
    }
    activeCleanup = fn || null;
    activePauseOnHide = pauseFn || null;
  }

  Bridge.onVisibilityChange(function (hidden) {
    if (hidden && activePauseOnHide) {
      try { activePauseOnHide(); } catch (err) {}
    }
  });

  var app = {
    view: 'home'
  };

  function homeEl() { return document.getElementById('home-view'); }
  function gameEl() { return document.getElementById('game-view'); }

  function renderTopBar(title, extraHtml) {
    return (
      '<div class="topbar">' +
        '<button type="button" class="back-btn" id="btn-go-home">← 大厅</button>' +
        '<div class="topbar-title">' + esc(title) + '</div>' +
        '<div class="topbar-right">' + (extraHtml || '') + '</div>' +
      '</div>'
    );
  }

  function bindHomeBtn() {
    onClick('btn-go-home', function () {
      vib('light');
      app.view = 'home';
      render();
    });
  }

  function showHome() {
    setCleanup(null, null);
    Bridge.setKeepScreenOn(false);
    var h = homeEl();
    var g = gameEl();
    if (g) {
      g.hidden = true;
      g.innerHTML = '';
    }
    if (h) h.hidden = false;
    try { global.scrollTo(0, 0); } catch (err) {}
  }

  function enterGameView(html) {
    var h = homeEl();
    var g = gameEl();
    if (h) h.hidden = true;
    if (g) {
      g.hidden = false;
      g.innerHTML = html;
    }
  }

  function getAllUcCategories() {
    if (customPairs.length === 0) return WORD_CATEGORIES;
    var list = WORD_CATEGORIES.slice();
    list.unshift({
      id: '__custom__',
      name: '我的自定义',
      icon: '✨',
      pairs: customPairs
    });
    return list;
  }

  /* ===== 离线房间码公共视图组件（适用于 4 款推理游戏） ===== */
  function renderModeSwitch(prefix, mode) {
    return (
      '<div class="card">' +
        '<div class="seg">' +
          '<button type="button" class="seg-b ' + (mode === 'local' ? 'is-on' : '') + '" id="' + prefix + '-m-local">📱 同屏传玩</button>' +
          '<button type="button" class="seg-b ' + (mode === 'room' ? 'is-on' : '') + '" id="' + prefix + '-m-room">🔢 离线房间码</button>' +
        '</div>' +
      '</div>'
    );
  }

  function renderJoinBox(prefix, digits, desc) {
    return (
      '<div class="card">' +
        '<div class="lbl">🔑 加入好友房间（离线免联网）</div>' +
        '<div class="sub mt-8 mb-8">' + esc(desc) + '</div>' +
        '<input class="code-inp" id="' + prefix + '-join-inp" type="tel" inputmode="numeric" maxlength="10" placeholder="输入 ' + digits + ' 位数字房间码" />' +
        '<button type="button" class="btn-ok mt-10" id="' + prefix + '-join-btn">🚀 加入房间</button>' +
      '</div>'
    );
  }

  function renderOfflineRoom(opts) {
    var s = opts.state;
    var players = s.players || [];
    var chosen = s.mySeat ? players.find(function (x) { return x.seat === s.mySeat; }) : null;
    var cardSpec = chosen ? opts.buildCard(chosen) : null;

    enterGameView(
      renderTopBar(opts.title, '<button type="button" class="mini-btn" id="rm-exit">重设</button>') +
      '<div class="room-code-box">' +
        '<div class="sub" style="color:#111111;font-weight:900;">🔢 离线房间码（念给朋友输入，每人用自己手机看牌）</div>' +
        '<div class="room-code-num">' + esc(s.roomFormatted) + '</div>' +
        '<div class="pill">' + esc(opts.summary) + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="row-between mb-8">' +
          '<div class="lbl">' + (s.seatLocked ? '🔒 已锁定为 ' + s.mySeat + '号位' : '🪑 请选择你的座位号') + '</div>' +
          (s.mySeat ? '<button type="button" class="mini-btn ' + (s.seatLocked ? 'is-on' : '') + '" id="rm-lock">' + (s.seatLocked ? '🔓 解锁换座' : '🔒 锁定本机座位') + '</button>' : '') +
        '</div>' +
        '<div class="seat-grid">' +
          players.map(function (pl) {
            var isMine = s.mySeat === pl.seat;
            var dim = s.seatLocked && !isMine;
            return (
              '<button type="button" class="seat-btn ' + (isMine ? 'is-mine ' : '') + (dim ? 'is-locked-other' : '') + '" data-rmseat="' + pl.seat + '">' +
                '<span>' + pl.avatar + ' ' + pl.seat + '号</span>' +
                '<span class="seat-sub">' + (isMine ? (s.seatLocked ? '已锁定' : '已选') : '点选') + '</span>' +
              '</button>'
            );
          }).join('') +
        '</div>' +
      '</div>' +
      (chosen && cardSpec
        ? '<div class="flip-box ' + (s.cardOpen ? 'is-open ' : '') + (s.cardOpen && cardSpec.extraClass ? cardSpec.extraClass : '') + '" id="rm-card">' +
            (!s.cardOpen
              ? '<div class="pill">' + chosen.seat + '号位 · 防偷看已隐藏</div><div class="giant-av">' + chosen.avatar + '</div><div class="cta-txt">👆 点击翻开我的身份牌</div>'
              : cardSpec.openHtml
            ) +
          '</div>' +
          '<button type="button" class="btn-warn" id="rm-toggle-card">' + (s.cardOpen ? '🔒 点击隐藏我的牌面' : '👆 翻开我的身份牌') + '</button>'
        : '<div class="card center-col"><div class="sub">👆 先在上方点选你自己的座位号（1号~' + players.length + '号），再翻看本机专属牌面</div></div>'
      ) +
      (opts.helperLabel ? '<button type="button" class="btn-blue" id="rm-helper">' + esc(opts.helperLabel) + '</button>' : '') +
      (s.roomIsHost ? '<button type="button" class="btn-main" id="rm-reroll">🔄 换一局新房间码</button>' : '')
    );

    bindHomeBtn();
    onClick('rm-exit', function () {
      s.phase = 'setup';
      s.roomCode = '';
      s.roomFormatted = '';
      s.mySeat = 0;
      s.seatLocked = false;
      s.cardOpen = false;
      opts.rerender();
    });
    onClick('rm-lock', function () {
      vib('light');
      s.seatLocked = !s.seatLocked;
      toast(s.seatLocked ? '已锁定为 ' + s.mySeat + '号位，防止误触别人牌面' : '已解锁，可重新选择座位');
      opts.rerender();
    });
    onAll(gameEl(), '[data-rmseat]', function (b) {
      var seat = Number(b.getAttribute('data-rmseat'));
      if (s.seatLocked && seat !== s.mySeat) {
        toast('已锁定为 ' + s.mySeat + '号，点「解锁换座」可切换');
        return;
      }
      vib('light');
      s.mySeat = seat;
      s.cardOpen = false;
      opts.rerender();
    });
    var toggleCard = function () {
      vib('light');
      s.cardOpen = !s.cardOpen;
      opts.rerender();
    };
    onClick('rm-card', toggleCard);
    onClick('rm-toggle-card', toggleCard);
    if (opts.onHelper) {
      onClick('rm-helper', function () { vib('medium'); opts.onHelper(); });
    }
    if (s.roomIsHost && opts.onReroll) {
      onClick('rm-reroll', function () { vib('medium'); opts.onReroll(); });
    }
  }

  /* ==================== 1. 谁是卧底（同屏传玩 + 离线房间码 + 词库管理） ==================== */
  var ucState = {
    mode: 'local',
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
    wbCatId: '',
    roomCode: '',
    roomFormatted: '',
    roomIsHost: false,
    mySeat: 0,
    seatLocked: false,
    cardOpen: false
  };

  function createUcRoom(s) {
    if (!RoomCodec) return;
    var deal = RoomCodec.encodeUndercover({
      playerCount: s.playerCount,
      ucCount: s.ucCount,
      blCount: s.blCount,
      catId: s.catId,
      showRole: s.showRole
    }, WORD_CATEGORIES);
    s.roomCode = deal.code;
    s.roomFormatted = deal.formatted;
    s.roomIsHost = true;
    s.wordInfo = deal.wordInfo;
    s.players = deal.players;
    s.round = 1;
    s.mySeat = 0;
    s.seatLocked = false;
    s.cardOpen = false;
    s.phase = 'room';
    Bridge.setKeepScreenOn(true);
  }

  function renderUndercover() {
    var s = ucState;
    var allCats = getAllUcCategories();

    if (s.phase === 'wordbank') {
      Bridge.setKeepScreenOn(false);
      var activeCatId = s.wbCatId || (allCats[0] ? allCats[0].id : '');
      var activeCat = allCats.find(function (c) { return c.id === activeCatId; }) || allCats[0];
      var totalPairs = allCats.reduce(function (acc, c) { return acc + c.pairs.length; }, 0);

      enterGameView(
        renderTopBar('📚 谁是卧底 · 词库管理', '<button type="button" class="mini-btn" id="uc-wb-back">返回组局</button>') +
        '<div class="card">' +
          '<div class="lbl">✨ 添加自定义词对（共 ' + totalPairs + ' 组可用）</div>' +
          '<div class="sub mt-8">自定义词对会自动加入「我的自定义」分类（单屏传玩可用）；在小红书 9.46+ 客户端支持本地保存。</div>' +
          '<div class="row-gap mt-10">' +
            '<input class="inp flex-1" id="wb-w1" maxlength="10" placeholder="词A（如：奶茶）" />' +
            '<input class="inp flex-1" id="wb-w2" maxlength="10" placeholder="词B（如：果茶）" />' +
          '</div>' +
          '<button type="button" class="btn-main mt-10" id="wb-add">＋ 添加到自定义词库</button>' +
        '</div>' +
        '<div class="card">' +
          '<div class="lbl mb-8">按分类浏览词对</div>' +
          '<div class="chips-wrap">' +
            allCats.map(function (c) {
              return '<button type="button" class="chip ' + (activeCat && activeCat.id === c.id ? 'is-on' : '') + '" data-wbc="' + esc(c.id) + '">' + c.icon + ' ' + esc(c.name) + ' (' + c.pairs.length + ')</button>';
            }).join('') +
          '</div>' +
          '<div class="wb-list list-col mt-12">' +
            (activeCat ? activeCat.pairs.map(function (pair, idx) {
              var delBtn = activeCat.id === '__custom__' ? '<button type="button" class="mini-btn" data-wbdel="' + idx + '">删除</button>' : '';
              return '<div class="wb-item"><span>' + esc(pair[0]) + ' ⇄ ' + esc(pair[1]) + '</span>' + delBtn + '</div>';
            }).join('') : '') +
          '</div>' +
        '</div>'
      );
      bindHomeBtn();
      onClick('uc-wb-back', function () { s.phase = 'setup'; renderUndercover(); });
      onAll(gameEl(), '[data-wbc]', function (b) {
        s.wbCatId = b.getAttribute('data-wbc');
        renderUndercover();
      });
      onClick('wb-add', function () {
        var i1 = document.getElementById('wb-w1');
        var i2 = document.getElementById('wb-w2');
        var w1 = (i1 && i1.value ? i1.value : '').trim();
        var w2 = (i2 && i2.value ? i2.value : '').trim();
        if (!w1 || !w2) { toast('请填全词A和词B'); return; }
        if (w1 === w2) { toast('两个词不能完全相同'); return; }
        customPairs.unshift([w1, w2]);
        s.wbCatId = '__custom__';
        Bridge.setStorageData(CUSTOM_WORDS_KEY, customPairs);
        vib('light');
        toast('已添加：' + w1 + ' ⇄ ' + w2);
        renderUndercover();
      });
      onAll(gameEl(), '[data-wbdel]', function (b) {
        var idx = Number(b.getAttribute('data-wbdel'));
        if (idx >= 0 && idx < customPairs.length) {
          customPairs.splice(idx, 1);
          Bridge.setStorageData(CUSTOM_WORDS_KEY, customPairs);
          if (customPairs.length === 0 && s.catId === '__custom__') s.catId = '';
          if (customPairs.length === 0) s.wbCatId = '';
          renderUndercover();
        }
      });
      return;
    }

    if (s.phase === 'room') {
      var civCount = s.playerCount - s.ucCount - s.blCount;
      renderOfflineRoom({
        title: '🕵️ 谁是卧底 · 房间',
        state: s,
        summary: s.playerCount + '人局 · ' + civCount + '民 ' + s.ucCount + '卧 ' + s.blCount + '白 · ' + s.wordInfo.cat,
        buildCard: function (pl) {
          var isBlank = pl.role === 'blank';
          var roleBadge = isBlank ? '🃏 白板' : s.showRole ? (pl.role === 'undercover' ? '🕵️ 卧底' : '🛡️ 平民') : '🤫 神秘身份（暗牌）';
          return {
            extraClass: isBlank ? 'is-gold' : '',
            openHtml:
              '<div class="pill">' + esc(s.wordInfo.cat) + '</div>' +
              '<div class="pill pill-hl">' + roleBadge + '</div>' +
              '<div class="giant-word">' + (isBlank ? '白 板' : esc(pl.word)) + '</div>' +
              '<div class="sub">' + (isBlank ? '无词语，听大家描述伪装自己！' : '记住你的词，再次点击即可隐藏防偷看') + '</div>'
          };
        },
        helperLabel: '🗳️ 打开记票淘汰 / 亮牌复盘',
        onHelper: function () { s.phase = 'play'; renderUndercover(); },
        onReroll: function () {
          createUcRoom(s);
          toast('已换新房间码：' + s.roomFormatted);
          renderUndercover();
        },
        rerender: renderUndercover
      });
      return;
    }

    if (s.phase === 'setup') {
      Bridge.setKeepScreenOn(false);
      var civ = s.playerCount - s.ucCount - s.blCount;
      var catsToShow = s.mode === 'room' ? WORD_CATEGORIES : allCats;
      var totalCount = catsToShow.reduce(function (acc, c) { return acc + c.pairs.length; }, 0);
      enterGameView(
        renderTopBar('🕵️ 谁是卧底', '<button type="button" class="mini-btn" id="uc-open-wb">📚 词库</button>') +
        renderModeSwitch('uc', s.mode) +
        (s.mode === 'room' ? renderJoinBox('uc', 8, '输入房主屏幕上的 8 位数字房间码，即可自选座位用自己手机看词（无需联网）') : '') +
        '<div class="card">' +
          (s.mode === 'room' ? '<div class="lbl mb-8">👑 我是房主 · 设置本局人数与身份</div>' : '') +
          '<div class="row-between">' +
            '<div><div class="lbl">总人数（3–16人）</div><div class="sub">平民 ' + civ + ' · 卧底 ' + s.ucCount + ' · 白板 ' + s.blCount + '</div></div>' +
            '<div class="stepper">' +
              '<button type="button" class="sbtn" id="uc-pm">−</button><span class="sval">' + s.playerCount + '</span><button type="button" class="sbtn" id="uc-pp">+</button>' +
            '</div>' +
          '</div>' +
          '<div class="role-trio">' +
            '<div class="rbox r-civ"><div>🛡️ 平民</div><strong>' + civ + '</strong></div>' +
            '<div class="rbox r-uc">' +
              '<div>🕵️ 卧底</div><strong>' + s.ucCount + '</strong>' +
              '<div class="mini-st"><button type="button" class="mbtn" id="uc-um">−</button><button type="button" class="mbtn" id="uc-up">+</button></div>' +
            '</div>' +
            '<div class="rbox r-bl">' +
              '<div>🃏 白板</div><strong>' + s.blCount + '</strong>' +
              '<div class="mini-st"><button type="button" class="mbtn" id="uc-bm">−</button><button type="button" class="mbtn" id="uc-bp">+</button></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="lbl mb-8">🗂️ 词库分类（共 ' + totalCount + ' 组词对）</div>' +
          '<div class="chips-wrap">' +
            '<button type="button" class="chip ' + (s.catId === '' ? 'is-on' : '') + '" data-cid="">🎲 全部分类随机</button>' +
            catsToShow.map(function (c) {
              return '<button type="button" class="chip ' + (s.catId === c.id ? 'is-on' : '') + '" data-cid="' + esc(c.id) + '">' + c.icon + ' ' + esc(c.name) + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="seg">' +
            '<button type="button" class="seg-b ' + (!s.showRole ? 'is-on' : '') + '" id="uc-blind">经典暗牌（推荐）</button>' +
            '<button type="button" class="seg-b ' + (s.showRole ? 'is-on' : '') + '" id="uc-open">明身份模式</button>' +
          '</div>' +
        '</div>' +
        (s.mode === 'room'
          ? '<button type="button" class="btn-main" id="uc-create-room">🔢 创建房间号</button>'
          : '<button type="button" class="btn-main" id="uc-start">🃏 开始发牌（' + s.playerCount + '人局）</button>'
        )
      );
      bindHomeBtn();
      onClick('uc-open-wb', function () { s.phase = 'wordbank'; renderUndercover(); });
      onClick('uc-m-local', function () { s.mode = 'local'; renderUndercover(); });
      onClick('uc-m-room', function () {
        s.mode = 'room';
        if (s.catId === '__custom__') s.catId = '';
        renderUndercover();
      });
      onClick('uc-pm', function () {
        if (s.playerCount > 3) {
          s.playerCount -= 1;
          if (s.playerCount - s.ucCount - s.blCount < s.ucCount + s.blCount) {
            s.ucCount = 1;
            s.blCount = s.playerCount >= 5 ? 1 : 0;
          }
          renderUndercover();
        }
      });
      onClick('uc-pp', function () { if (s.playerCount < 16) { s.playerCount += 1; renderUndercover(); } });
      onClick('uc-um', function () { if (s.ucCount > 0 && s.ucCount + s.blCount > 1) { s.ucCount -= 1; renderUndercover(); } });
      onClick('uc-up', function () {
        if (s.playerCount - (s.ucCount + 1) - s.blCount >= s.ucCount + 1 + s.blCount) { s.ucCount += 1; renderUndercover(); }
        else toast('平民不能少于卧底+白板');
      });
      onClick('uc-bm', function () { if (s.blCount > 0 && s.ucCount + s.blCount > 1) { s.blCount -= 1; renderUndercover(); } });
      onClick('uc-bp', function () {
        if (s.playerCount - s.ucCount - (s.blCount + 1) >= s.ucCount + s.blCount + 1) { s.blCount += 1; renderUndercover(); }
        else toast('平民不能少于卧底+白板');
      });
      onAll(gameEl(), '[data-cid]', function (b) {
        s.catId = b.getAttribute('data-cid');
        renderUndercover();
      });
      onClick('uc-blind', function () { s.showRole = false; renderUndercover(); });
      onClick('uc-open', function () { s.showRole = true; renderUndercover(); });
      onClick('uc-create-room', function () {
        vib('medium');
        createUcRoom(s);
        renderUndercover();
      });
      onClick('uc-join-btn', function () {
        if (!RoomCodec) return;
        var inp = document.getElementById('uc-join-inp');
        var res = RoomCodec.decodeUndercover(inp ? inp.value : '', WORD_CATEGORIES);
        if (!res.ok) { toast(res.error); return; }
        vib('medium');
        s.roomCode = res.code;
        s.roomFormatted = res.formatted;
        s.roomIsHost = false;
        s.playerCount = res.playerCount;
        s.ucCount = res.ucCount;
        s.blCount = res.blCount;
        s.showRole = res.showRole;
        s.wordInfo = res.wordInfo;
        s.players = res.players;
        s.round = 1;
        s.mySeat = 0;
        s.seatLocked = false;
        s.cardOpen = false;
        s.phase = 'room';
        Bridge.setKeepScreenOn(true);
        renderUndercover();
      });
      onClick('uc-start', function () {
        vib('medium');
        s.roomCode = '';
        var cats = s.catId ? allCats.filter(function (c) { return c.id === s.catId; }) : allCats;
        if (cats.length === 0) cats = WORD_CATEGORIES;
        var cat = cats[Math.floor(Math.random() * cats.length)];
        var pair = cat.pairs[Math.floor(Math.random() * cat.pairs.length)];
        var flip = Math.random() < 0.5;
        s.wordInfo = {
          cat: cat.icon + ' ' + cat.name,
          civWord: flip ? pair[1] : pair[0],
          ucWord: flip ? pair[0] : pair[1]
        };
        var roles = [];
        for (var i = 0; i < s.playerCount - s.ucCount - s.blCount; i += 1) roles.push('civilian');
        for (var u = 0; u < s.ucCount; u += 1) roles.push('undercover');
        for (var b = 0; b < s.blCount; b += 1) roles.push('blank');
        s.players = shuffle(roles).map(function (role, idx) {
          return {
            seat: idx + 1,
            name: (idx + 1) + '号玩家',
            avatar: AVATARS[idx % AVATARS.length],
            role: role,
            word: role === 'civilian' ? s.wordInfo.civWord : role === 'undercover' ? s.wordInfo.ucWord : '',
            alive: true
          };
        });
        s.revealIdx = 0;
        s.flipped = false;
        s.round = 1;
        s.phase = 'reveal';
        Bridge.setKeepScreenOn(true);
        renderUndercover();
      });
      return;
    }

    if (s.phase === 'reveal') {
      var p = s.players[s.revealIdx];
      var isBlank = p.role === 'blank';
      var roleBadge = isBlank ? '🃏 白板' : s.showRole ? (p.role === 'undercover' ? '🕵️ 卧底' : '🛡️ 平民') : '🤫 神秘身份（暗牌）';
      enterGameView(
        renderTopBar('看牌 (' + (s.revealIdx + 1) + '/' + s.players.length + ')', '<button type="button" class="mini-btn" id="uc-reset">重设</button>') +
        '<div class="center-col">' +
          '<div class="sub">请把手机交给</div>' +
          '<div class="big-name">' + p.avatar + ' ' + esc(p.name) + '</div>' +
          '<div class="flip-box ' + (s.flipped ? 'is-open ' : '') + (s.flipped && isBlank ? 'is-gold' : '') + '" id="uc-card">' +
            (!s.flipped
              ? '<div class="pill">' + p.seat + '号位 · 防偷看锁定</div><div class="giant-av">' + p.avatar + '</div><div class="cta-txt">👆 点击翻开身份牌</div>'
              : '<div class="pill">' + esc(s.wordInfo.cat) + '</div><div class="pill pill-hl">' + roleBadge + '</div><div class="giant-word">' + (isBlank ? '白 板' : esc(p.word)) + '</div><div class="sub">' + (isBlank ? '无词语，听大家描述伪装自己！' : '记住你的词，点击隐藏并传给下一位') + '</div>'
            ) +
          '</div>' +
          '<button type="button" class="btn-main" id="uc-next">' + (s.flipped ? (s.revealIdx === s.players.length - 1 ? '✅ 全员看完，开始发言！' : '🔒 隐藏并交给下一位') : '👆 翻开我的身份牌') + '</button>' +
        '</div>'
      );
      bindHomeBtn();
      onClick('uc-reset', function () { s.phase = 'setup'; renderUndercover(); });
      var act = function () {
        vib('light');
        if (!s.flipped) { s.flipped = true; renderUndercover(); return; }
        s.flipped = false;
        if (s.revealIdx + 1 < s.players.length) { s.revealIdx += 1; renderUndercover(); }
        else { s.phase = 'play'; renderUndercover(); }
      };
      onClick('uc-card', act);
      onClick('uc-next', act);
      return;
    }

    function checkUcWin() {
      var civ = s.players.filter(function (x) { return x.alive && x.role === 'civilian'; }).length;
      var uc = s.players.filter(function (x) { return x.alive && x.role === 'undercover'; }).length;
      var bl = s.players.filter(function (x) { return x.alive && x.role === 'blank'; }).length;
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

    if (s.phase === 'white_guess') {
      var wp = s.whitePlayer;
      enterGameView(
        renderTopBar('🃏 白板绝地翻盘') +
        '<div class="hero-win is-gold">' +
          '<div class="hw-em">🃏</div>' +
          '<div class="hw-t">' + esc(wp.name) + ' 是白板！</div>' +
          '<div class="hw-s">获得 1 次猜平民词机会！猜中直接翻盘获胜！</div>' +
        '</div>' +
        '<div class="card center-col">' +
          '<div class="sub">主持人按住核对平民词（松手隐藏）</div>' +
          '<div class="hold-word" id="uc-hold-word">' + esc(s.wordInfo.civWord) + '</div>' +
        '</div>' +
        '<button type="button" class="btn-ok" id="wg-yes">🎉 猜对了！白板获胜</button>' +
        '<button type="button" class="btn-danger" id="wg-no">❌ 猜错了，继续游戏</button>'
      );
      bindHomeBtn();
      var hw = document.getElementById('uc-hold-word');
      if (hw) {
        var showHw = function () { hw.classList.add('is-show'); };
        var hideHw = function () { hw.classList.remove('is-show'); };
        hw.addEventListener('pointerdown', showHw);
        hw.addEventListener('pointerup', hideHw);
        hw.addEventListener('pointerleave', hideHw);
        hw.addEventListener('pointercancel', hideHw);
      }
      onClick('wg-yes', function () {
        vib('heavy');
        s.phase = 'result'; s.winner = 'blank'; s.winTitle = '白板猜词翻盘获胜！';
        s.winReason = wp.name + ' 精准猜中平民词「' + s.wordInfo.civWord + '」！';
        renderUndercover();
      });
      onClick('wg-no', function () {
        if (!checkUcWin()) { s.round += 1; s.phase = 'play'; }
        renderUndercover();
      });
      return;
    }

    if (s.phase === 'play') {
      var bad = s.players.filter(function (x) { return x.alive && x.role !== 'civilian'; }).length;
      var aliveCount = s.players.filter(function (x) { return x.alive; }).length;
      var ucExtra = (s.roomCode ? '<button type="button" class="mini-btn" id="uc-back-room">🔢 房间</button>' : '') + '<button type="button" class="mini-btn" id="uc-reveal-all">提前亮牌</button>';
      enterGameView(
        renderTopBar('第 ' + s.round + ' 轮 · 发言与投票', ucExtra) +
        '<div class="stat-bar">' +
          '<span>👥 存活 ' + aliveCount + '/' + s.players.length + '</span>' +
          '<span>🕵️ 尚存卧底/白板 ' + bad + '</span>' +
          '<span>' + esc(s.wordInfo.cat) + '</span>' +
        '</div>' +
        '<div class="sub">点击存活玩家将其投票淘汰（忘词可点卡片右上角小眼睛安全查看）：</div>' +
        '<div class="pgrid">' +
          s.players.map(function (pl) {
            return (
              '<div class="ptile ' + (!pl.alive ? 'is-out' : '') + '" data-elim="' + pl.seat + '">' +
                '<div class="pt-top"><span>' + pl.avatar + ' ' + esc(pl.name) + '</span>' + (pl.alive ? '<button type="button" class="eye-btn" data-peek="' + pl.seat + '">👁️</button>' : '') + '</div>' +
                '<div class="pt-sub">' + (pl.alive ? '● 存活 · 点此淘汰' : '已出局（' + (pl.role === 'civilian' ? '平民' : pl.role === 'undercover' ? '卧底' : '白板') + '）') + '</div>' +
              '</div>'
            );
          }).join('') +
        '</div>'
      );
      bindHomeBtn();
      onClick('uc-back-room', function () { s.phase = 'room'; renderUndercover(); });
      onClick('uc-reveal-all', function () {
        s.phase = 'result'; s.winner = 'civilian'; s.winTitle = '🔓 本局已提前亮牌'; s.winReason = '全员身份与词语复盘如下';
        renderUndercover();
      });
      onAll(gameEl(), '[data-peek]', function (b, e) {
        e.stopPropagation();
        var seat = Number(b.getAttribute('data-peek'));
        var pl = s.players.find(function (x) { return x.seat === seat; });
        if (pl) toast(pl.name + ' 的词：' + (pl.role === 'blank' ? '白板（无词）' : pl.word));
      });
      onAll(gameEl(), '[data-elim]', function (tile) {
        var seat = Number(tile.getAttribute('data-elim'));
        var pl = s.players.find(function (x) { return x.seat === seat; });
        if (!pl || !pl.alive) return;
        vib('medium');
        pl.alive = false;
        if (pl.role === 'blank' && s.allowWhiteGuess) {
          s.whitePlayer = pl;
          s.phase = 'white_guess';
          renderUndercover();
          return;
        }
        if (!checkUcWin()) {
          toast(pl.name + ' 出局（' + (pl.role === 'civilian' ? '平民' : '卧底') + '），进入第 ' + (s.round + 1) + ' 轮');
          s.round += 1;
        }
        renderUndercover();
      });
      return;
    }

    Bridge.setKeepScreenOn(false);
    enterGameView(
      renderTopBar('🏆 谁是卧底 · 复盘') +
      '<div class="hero-win"><div class="hw-t">' + esc(s.winTitle) + '</div><div class="hw-s">' + esc(s.winReason) + '</div></div>' +
      '<div class="card cmp-row">' +
        '<div class="cmp-box r-civ"><div class="sub">🛡️ 平民词</div><strong>' + esc(s.wordInfo.civWord) + '</strong></div>' +
        '<div class="cmp-box r-uc"><div class="sub">🕵️ 卧底词</div><strong>' + esc(s.wordInfo.ucWord) + '</strong></div>' +
      '</div>' +
      '<div class="card list-col">' +
        s.players.map(function (pl) {
          return '<div class="row-between"><span>' + pl.avatar + ' ' + esc(pl.name) + '（' + (pl.role === 'blank' ? '白板' : esc(pl.word)) + '）</span><span class="pill">' + (pl.role === 'civilian' ? '🛡️ 平民' : pl.role === 'undercover' ? '🕵️ 卧底' : '🃏 白板') + '</span></div>';
        }).join('') +
      '</div>' +
      '<button type="button" class="btn-main" id="uc-again">🔄 再来一局</button>'
    );
    bindHomeBtn();
    onClick('uc-again', function () { s.phase = 'setup'; renderUndercover(); });
  }

  /* ==================== 2. 间谍危机 Spyfall（同屏传玩 + 离线房间码） ==================== */
  var spyState = {
    mode: 'local', phase: 'setup', count: 6, loc: null, players: [], idx: 0, flipped: false,
    crossed: {}, secs: 480, winTitle: '', winReason: '',
    roomCode: '', roomFormatted: '', roomIsHost: false, mySeat: 0, seatLocked: false, cardOpen: false
  };
  function createSpyRoom(s) {
    if (!RoomCodec) return;
    var deal = RoomCodec.encodeSpyfall(s.count, SPYFALL_LOCATIONS);
    s.roomCode = deal.code; s.roomFormatted = deal.formatted; s.roomIsHost = true;
    s.count = deal.count; s.loc = deal.loc; s.players = deal.players;
    s.crossed = {}; s.secs = 480; s.mySeat = 0; s.seatLocked = false; s.cardOpen = false;
    s.phase = 'room';
    Bridge.setKeepScreenOn(true);
  }
  function renderSpyfall() {
    var s = spyState;
    setCleanup(null, null);

    if (s.phase === 'room') {
      renderOfflineRoom({
        title: '🗺️ 间谍危机 · 房间',
        state: s,
        summary: s.count + '人局 · 1名间谍 · 30个秘密地点随机',
        buildCard: function (pl) {
          return {
            extraClass: pl.isSpy ? 'is-red' : '',
            openHtml: pl.isSpy
              ? '<div class="pill pill-hl">🕵️ 你是间谍！</div><div class="giant-word">未知地点</div><div class="sub">伪装自己并从别人问答中反推秘密地点！</div>'
              : '<div class="pill">📍 秘密地点</div><div class="giant-word">' + s.loc.icon + ' ' + esc(s.loc.name) + '</div><div class="pill pill-hl">职业：' + esc(pl.role) + '</div>'
          };
        },
        helperLabel: '⏱️ 打开倒计时 & 30地点排除表',
        onHelper: function () { s.phase = 'play'; renderSpyfall(); },
        onReroll: function () {
          createSpyRoom(s);
          toast('已换新房间码：' + s.roomFormatted);
          renderSpyfall();
        },
        rerender: renderSpyfall
      });
      return;
    }

    if (s.phase === 'setup') {
      Bridge.setKeepScreenOn(false);
      enterGameView(
        renderTopBar('🗺️ 间谍危机 · Spyfall') +
        renderModeSwitch('sp', s.mode) +
        (s.mode === 'room' ? renderJoinBox('sp', 6, '输入房主屏幕上的 6 位数字房间码，自选座位查看秘密地点与职业（无需联网）') : '') +
        '<div class="card">' +
          '<div class="lbl">' + (s.mode === 'room' ? '👑 我是房主 · 设置人数' : '30 大秘密地点 × 180 个专属职业') + '</div>' +
          '<div class="sub mt-8">除间谍外，所有人拿到同一个秘密地点和各自职业。轮流互问，平民揪出间谍，间谍伺机猜出地点！</div>' +
          '<div class="row-between mt-12">' +
            '<span class="lbl">玩家人数（3–12人）</span>' +
            '<div class="stepper"><button type="button" class="sbtn" id="sp-m">−</button><span class="sval">' + s.count + '</span><button type="button" class="sbtn" id="sp-p">+</button></div>' +
          '</div>' +
        '</div>' +
        (s.mode === 'room'
          ? '<button type="button" class="btn-main" id="sp-create-room">🔢 创建房间号</button>'
          : '<button type="button" class="btn-main" id="sp-go">🗺️ 发牌开始（' + s.count + '人局）</button>'
        )
      );
      bindHomeBtn();
      onClick('sp-m-local', function () { s.mode = 'local'; renderSpyfall(); });
      onClick('sp-m-room', function () { s.mode = 'room'; renderSpyfall(); });
      onClick('sp-m', function () { if (s.count > 3) { s.count -= 1; renderSpyfall(); } });
      onClick('sp-p', function () { if (s.count < 12) { s.count += 1; renderSpyfall(); } });
      onClick('sp-create-room', function () { vib('medium'); createSpyRoom(s); renderSpyfall(); });
      onClick('sp-join-btn', function () {
        if (!RoomCodec) return;
        var inp = document.getElementById('sp-join-inp');
        var res = RoomCodec.decodeSpyfall(inp ? inp.value : '', SPYFALL_LOCATIONS);
        if (!res.ok) { toast(res.error); return; }
        vib('medium');
        s.roomCode = res.code; s.roomFormatted = res.formatted; s.roomIsHost = false;
        s.count = res.count; s.loc = res.loc; s.players = res.players;
        s.crossed = {}; s.secs = 480; s.mySeat = 0; s.seatLocked = false; s.cardOpen = false;
        s.phase = 'room';
        Bridge.setKeepScreenOn(true);
        renderSpyfall();
      });
      onClick('sp-go', function () {
        vib('medium');
        s.roomCode = '';
        var loc = SPYFALL_LOCATIONS[Math.floor(Math.random() * SPYFALL_LOCATIONS.length)];
        var spySeat = Math.floor(Math.random() * s.count) + 1;
        var roles = shuffle(loc.roles);
        s.loc = loc;
        s.players = [];
        for (var i = 0; i < s.count; i += 1) {
          s.players.push({
            seat: i + 1,
            avatar: AVATARS[i % AVATARS.length],
            isSpy: i + 1 === spySeat,
            role: i + 1 === spySeat ? '间谍' : roles[i % roles.length]
          });
        }
        s.idx = 0; s.flipped = false; s.crossed = {}; s.secs = 480; s.phase = 'reveal';
        Bridge.setKeepScreenOn(true);
        renderSpyfall();
      });
      return;
    }

    if (s.phase === 'reveal') {
      var p = s.players[s.idx];
      enterGameView(
        renderTopBar('间谍危机看牌 (' + (s.idx + 1) + '/' + s.players.length + ')') +
        '<div class="center-col">' +
          '<div class="big-name">请交给 ' + p.avatar + ' ' + p.seat + '号玩家</div>' +
          '<div class="flip-box ' + (s.flipped ? 'is-open ' : '') + (s.flipped && p.isSpy ? 'is-red' : '') + '" id="sp-card">' +
            (!s.flipped
              ? '<div class="giant-av">' + p.avatar + '</div><div class="cta-txt">👆 点击翻开你的秘密地点</div>'
              : p.isSpy
                ? '<div class="pill pill-hl">🕵️ 你是间谍！</div><div class="giant-word">未知地点</div><div class="sub">伪装自己并从别人问答中反推秘密地点！</div>'
                : '<div class="pill">📍 秘密地点</div><div class="giant-word">' + s.loc.icon + ' ' + esc(s.loc.name) + '</div><div class="pill pill-hl">职业：' + esc(p.role) + '</div>'
            ) +
          '</div>' +
          '<button type="button" class="btn-main" id="sp-next">' + (s.flipped ? (s.idx === s.players.length - 1 ? '✅ 开始倒计时问答' : '🔒 隐藏交给下一位') : '👆 翻开卡片') + '</button>' +
        '</div>'
      );
      bindHomeBtn();
      var act = function () {
        vib('light');
        if (!s.flipped) { s.flipped = true; renderSpyfall(); return; }
        s.flipped = false;
        if (s.idx + 1 < s.players.length) { s.idx += 1; renderSpyfall(); }
        else { s.phase = 'play'; renderSpyfall(); }
      };
      onClick('sp-card', act);
      onClick('sp-next', act);
      return;
    }

    if (s.phase === 'play') {
      enterGameView(
        renderTopBar('🗺️ 问答推理中', s.roomCode ? '<button type="button" class="mini-btn" id="sp-back-room">🔢 房间</button>' : '') +
        '<div class="card row-between">' +
          '<div><div class="sub">⏱️ 倒计时</div><div class="clock-big" id="sp-clk">' + formatClock(s.secs) + '</div></div>' +
          '<div class="row-gap"><button type="button" class="mini-btn" id="sp-guess">🕵️ 抢猜</button><button type="button" class="mini-btn" id="sp-accuse">🚨 指认</button></div>' +
        '</div>' +
        '<div class="card">' +
          '<div class="lbl mb-8">📍 30 个候选地点（点击可划掉排除）</div>' +
          '<div class="chips-wrap">' +
            SPYFALL_LOCATIONS.map(function (l) {
              return '<button type="button" class="chip ' + (s.crossed[l.id] ? 'is-crossed' : '') + '" data-lid="' + esc(l.id) + '">' + l.icon + ' ' + esc(l.name) + '</button>';
            }).join('') +
          '</div>' +
        '</div>'
      );
      bindHomeBtn();
      onClick('sp-back-room', function () { s.phase = 'room'; renderSpyfall(); });
      var iv = setInterval(function () {
        if (document.hidden) return;
        if (s.secs > 0) {
          s.secs -= 1;
          var el = document.getElementById('sp-clk');
          if (el) el.textContent = formatClock(s.secs);
        }
      }, 1000);
      setCleanup(function () { clearInterval(iv); }, null);
      onAll(gameEl(), '[data-lid]', function (b) {
        var id = b.getAttribute('data-lid');
        s.crossed[id] = !s.crossed[id];
        b.classList.toggle('is-crossed');
      });
      onClick('sp-guess', function () { s.phase = 'guess'; renderSpyfall(); });
      onClick('sp-accuse', function () { s.phase = 'accuse'; renderSpyfall(); });
      return;
    }

    if (s.phase === 'guess') {
      enterGameView(
        renderTopBar('🕵️ 间谍抢猜秘密地点') +
        '<div class="card"><div class="chips-wrap">' +
          SPYFALL_LOCATIONS.map(function (l) {
            return '<button type="button" class="chip" data-gid="' + esc(l.id) + '">' + l.icon + ' ' + esc(l.name) + '</button>';
          }).join('') +
        '</div></div>'
      );
      bindHomeBtn();
      onAll(gameEl(), '[data-gid]', function (b) {
        var ok = b.getAttribute('data-gid') === s.loc.id;
        vib('heavy');
        s.winTitle = ok ? '🕵️ 间谍猜中地点，翻盘获胜！' : '🏆 间谍猜错，平民获胜！';
        s.winReason = '秘密地点是「' + s.loc.icon + ' ' + s.loc.name + '」';
        s.phase = 'result';
        renderSpyfall();
      });
      return;
    }

    if (s.phase === 'accuse') {
      enterGameView(
        renderTopBar('🚨 投票指认间谍') +
        '<div class="pgrid">' +
          s.players.map(function (pl) {
            return '<button type="button" class="ptile" data-as="' + pl.seat + '"><div class="pt-top">' + pl.avatar + ' ' + pl.seat + '号玩家</div><div class="pt-sub">点此指认</div></button>';
          }).join('') +
        '</div>'
      );
      bindHomeBtn();
      onAll(gameEl(), '[data-as]', function (b) {
        var seat = Number(b.getAttribute('data-as'));
        var pl = s.players.find(function (x) { return x.seat === seat; });
        vib('heavy');
        s.winTitle = pl.isSpy ? '🏆 成功抓出间谍，平民获胜！' : '🕵️ 指认错误，间谍逃脱获胜！';
        s.winReason = pl.seat + '号其实是「' + pl.role + '」，秘密地点为「' + s.loc.name + '」';
        s.phase = 'result';
        renderSpyfall();
      });
      return;
    }

    Bridge.setKeepScreenOn(false);
    enterGameView(
      renderTopBar('🗺️ 间谍危机 · 复盘') +
      '<div class="hero-win"><div class="hw-t">' + esc(s.winTitle) + '</div><div class="hw-s">' + esc(s.winReason) + '</div></div>' +
      '<div class="card list-col">' +
        s.players.map(function (pl) {
          return '<div class="row-between"><span>' + pl.avatar + ' ' + pl.seat + '号玩家</span><span class="pill">' + (pl.isSpy ? '🕵️ 间谍' : esc(pl.role)) + '</span></div>';
        }).join('') +
      '</div>' +
      '<button type="button" class="btn-main" id="sp-re">🔄 再来一局</button>'
    );
    bindHomeBtn();
    onClick('sp-re', function () { s.phase = 'setup'; renderSpyfall(); });
  }

  /* ==================== 3. 狼人杀法官助手 ==================== */
  var wwPresets = [
    { id: 'p6', name: '6人速推(2狼2民预女)', roles: ['wolf', 'wolf', 'villager', 'villager', 'seer', 'witch'] },
    { id: 'p9', name: '9人预女猎(3狼3民预女猎)', roles: ['wolf', 'wolf', 'wolf', 'villager', 'villager', 'villager', 'seer', 'witch', 'hunter'] },
    { id: 'p12', name: '12人预女猎守(4狼4民)', roles: ['wolf', 'wolf', 'wolf', 'wolf', 'villager', 'villager', 'villager', 'villager', 'seer', 'witch', 'hunter', 'guard'] }
  ];
  var wwMeta = {
    wolf: { name: '狼人', icon: '🐺', camp: 'wolf' },
    villager: { name: '平民', icon: '🛡️', camp: 'good' },
    seer: { name: '预言家', icon: '🔮', camp: 'god' },
    witch: { name: '女巫', icon: '🧪', camp: 'god' },
    hunter: { name: '猎人', icon: '🔫', camp: 'god' },
    guard: { name: '守卫', icon: '🛡️', camp: 'god' }
  };
  var wwState = {
    mode: 'local', phase: 'setup', presetId: 'p9', presetName: '', players: [], idx: 0, flipped: false,
    day: 1, step: 'wolf', kill: 0, guard: 0, saveUsed: false, poisonUsed: false, dawnMsg: '', judgeOpen: false, winTitle: '',
    roomCode: '', roomFormatted: '', roomIsHost: false, mySeat: 0, seatLocked: false, cardOpen: false
  };

  function createWwRoom(s) {
    if (!RoomCodec) return;
    var pIdx = wwPresets.findIndex(function (x) { return x.id === s.presetId; });
    if (pIdx < 0) pIdx = 0;
    var deal = RoomCodec.encodeWerewolf(pIdx, wwPresets, wwMeta);
    s.roomCode = deal.code; s.roomFormatted = deal.formatted; s.roomIsHost = true;
    s.presetId = deal.presetId; s.presetName = deal.presetName; s.players = deal.players;
    s.day = 1; s.step = 'wolf'; s.kill = 0; s.saveUsed = false; s.poisonUsed = false; s.judgeOpen = false;
    s.mySeat = 0; s.seatLocked = false; s.cardOpen = false;
    s.phase = 'room';
    Bridge.setKeepScreenOn(true);
  }

  function renderWerewolf() {
    var s = wwState;

    if (s.phase === 'room') {
      renderOfflineRoom({
        title: '🐺 狼人杀 · 房间',
        state: s,
        summary: s.presetName || (s.players.length + '人局'),
        buildCard: function (pl) {
          return {
            extraClass: pl.camp === 'wolf' ? 'is-red' : '',
            openHtml:
              '<div class="giant-av">' + pl.icon + '</div>' +
              '<div class="giant-word">' + esc(pl.name) + '</div>' +
              '<div class="pill">' + (pl.camp === 'wolf' ? '🐺 狼人阵营' : '✨ 好人阵营') + '</div>'
          };
        },
        helperLabel: '🌙 打开法官主持台（天黑闭眼流程）',
        onHelper: function () { s.step = 'wolf'; s.kill = 0; s.phase = 'night'; renderWerewolf(); },
        onReroll: function () {
          createWwRoom(s);
          toast('已换新房间码：' + s.roomFormatted);
          renderWerewolf();
        },
        rerender: renderWerewolf
      });
      return;
    }

    if (s.phase === 'setup') {
      Bridge.setKeepScreenOn(false);
      enterGameView(
        renderTopBar('🐺 狼人杀 · 法官助手') +
        renderModeSwitch('ww', s.mode) +
        (s.mode === 'room' ? renderJoinBox('ww', 6, '输入房主屏幕上的 6 位数字房间码，自选座位用自己手机看身份牌（无需联网）') : '') +
        '<div class="card">' +
          '<div class="lbl mb-8">' + (s.mode === 'room' ? '👑 我是房主 · 选择面杀板子' : '选择经典面杀板子') + '</div>' +
          '<div class="list-col">' +
            wwPresets.map(function (p) {
              return '<button type="button" class="chip ' + (s.presetId === p.id ? 'is-on' : '') + '" data-wp="' + p.id + '">' + esc(p.name) + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        (s.mode === 'room'
          ? '<button type="button" class="btn-main" id="ww-create-room">🔢 创建房间号</button>'
          : '<button type="button" class="btn-main" id="ww-start">🐺 开始发身份牌</button>'
        )
      );
      bindHomeBtn();
      onClick('ww-m-local', function () { s.mode = 'local'; renderWerewolf(); });
      onClick('ww-m-room', function () { s.mode = 'room'; renderWerewolf(); });
      onAll(gameEl(), '[data-wp]', function (b) { s.presetId = b.getAttribute('data-wp'); renderWerewolf(); });
      onClick('ww-create-room', function () { vib('medium'); createWwRoom(s); renderWerewolf(); });
      onClick('ww-join-btn', function () {
        if (!RoomCodec) return;
        var inp = document.getElementById('ww-join-inp');
        var res = RoomCodec.decodeWerewolf(inp ? inp.value : '', wwPresets, wwMeta);
        if (!res.ok) { toast(res.error); return; }
        vib('medium');
        s.roomCode = res.code; s.roomFormatted = res.formatted; s.roomIsHost = false;
        s.presetId = res.presetId; s.presetName = res.presetName; s.players = res.players;
        s.day = 1; s.step = 'wolf'; s.kill = 0; s.saveUsed = false; s.poisonUsed = false; s.judgeOpen = false;
        s.mySeat = 0; s.seatLocked = false; s.cardOpen = false;
        s.phase = 'room';
        Bridge.setKeepScreenOn(true);
        renderWerewolf();
      });
      onClick('ww-start', function () {
        vib('medium');
        s.roomCode = '';
        var pre = wwPresets.find(function (x) { return x.id === s.presetId; }) || wwPresets[0];
        s.players = shuffle(pre.roles).map(function (rid, i) {
          return Object.assign({ seat: i + 1, avatar: AVATARS[i % AVATARS.length], rid: rid, alive: true }, wwMeta[rid]);
        });
        s.idx = 0; s.flipped = false; s.day = 1; s.saveUsed = false; s.poisonUsed = false; s.judgeOpen = false; s.phase = 'reveal';
        Bridge.setKeepScreenOn(true);
        renderWerewolf();
      });
      return;
    }

    if (s.phase === 'reveal') {
      var p = s.players[s.idx];
      enterGameView(
        renderTopBar('发牌 (' + (s.idx + 1) + '/' + s.players.length + ')') +
        '<div class="center-col">' +
          '<div class="big-name">请交给 ' + p.seat + ' 号玩家</div>' +
          '<div class="flip-box ' + (s.flipped ? 'is-open ' : '') + (s.flipped && p.camp === 'wolf' ? 'is-red' : '') + '" id="ww-c">' +
            (!s.flipped
              ? '<div class="giant-av">' + p.avatar + '</div><div class="cta-txt">👆 点击翻看身份</div>'
              : '<div class="giant-av">' + p.icon + '</div><div class="giant-word">' + esc(p.name) + '</div><div class="pill">' + (p.camp === 'wolf' ? '🐺 狼人阵营' : '✨ 好人阵营') + '</div>'
            ) +
          '</div>' +
          '<button type="button" class="btn-main" id="ww-n">' + (s.flipped ? (s.idx === s.players.length - 1 ? '🌙 进入第 1 夜' : '🔒 隐藏交给下一位') : '👆 翻开身份') + '</button>' +
        '</div>'
      );
      bindHomeBtn();
      var act = function () {
        vib('light');
        if (!s.flipped) { s.flipped = true; renderWerewolf(); return; }
        s.flipped = false;
        if (s.idx + 1 < s.players.length) { s.idx += 1; renderWerewolf(); }
        else { s.step = 'wolf'; s.kill = 0; s.guard = 0; s.phase = 'night'; renderWerewolf(); }
      };
      onClick('ww-c', act);
      onClick('ww-n', act);
      return;
    }

    function checkWwWin() {
      var w = s.players.filter(function (x) { return x.alive && x.camp === 'wolf'; }).length;
      var v = s.players.filter(function (x) { return x.alive && x.camp === 'good'; }).length;
      var g = s.players.filter(function (x) { return x.alive && x.camp === 'god'; }).length;
      if (w === 0) { s.winTitle = '🏆 好人阵营获胜（狼人全灭）！'; s.phase = 'result'; return true; }
      if (v === 0 || g === 0) { s.winTitle = '🐺 狼人达成屠边获胜！'; s.phase = 'result'; return true; }
      return false;
    }

    if (s.phase === 'night') {
      var titleMap = {
        wolf: '🐺 狼人请睁眼，点选今晚袭击座位',
        witch: '🧪 女巫请睁眼（昨晚 ' + (s.kill || '无') + '号 被袭）',
        seer: '🔮 预言家请睁眼，点选查验座位'
      };
      enterGameView(
        renderTopBar('🌙 第 ' + s.day + ' 夜 · 法官台', s.roomCode ? '<button type="button" class="mini-btn" id="ww-back-room">🔢 房间</button>' : '') +
        '<div class="card">' +
          '<div class="lbl">' + titleMap[s.step] + '</div>' +
          (s.step === 'witch' ? '<div class="row-gap mt-10"><button type="button" class="mini-btn" id="ww-save" ' + (s.saveUsed || !s.kill ? 'disabled' : '') + '>💚 解药救 ' + s.kill + '号</button><button type="button" class="mini-btn" id="ww-skip">⏭️ 不用药继续</button></div>' : '') +
        '</div>' +
        '<div class="pgrid">' +
          s.players.map(function (pl) {
            return '<button type="button" class="ptile ' + (!pl.alive ? 'is-out' : '') + '" data-ns="' + pl.seat + '"><div class="pt-top">' + pl.avatar + ' ' + pl.seat + '号</div><div class="pt-sub">' + (pl.alive ? '点击选择' : '已出局') + '</div></button>';
          }).join('') +
        '</div>'
      );
      bindHomeBtn();
      onClick('ww-back-room', function () { s.phase = 'room'; renderWerewolf(); });
      if (s.step === 'witch') {
        onClick('ww-save', function () { s.saveUsed = true; s.kill = 0; s.step = 'seer'; renderWerewolf(); });
        onClick('ww-skip', function () { s.step = 'seer'; renderWerewolf(); });
      }
      onAll(gameEl(), '[data-ns]', function (b) {
        var seat = Number(b.getAttribute('data-ns'));
        var target = s.players.find(function (x) { return x.seat === seat; });
        if (!target || !target.alive) return;
        vib('light');
        if (s.step === 'wolf') { s.kill = seat; s.step = 'witch'; renderWerewolf(); }
        else if (s.step === 'witch') {
          if (!s.poisonUsed) { s.poisonUsed = true; target.alive = false; toast('已毒杀 ' + seat + '号'); }
          s.step = 'seer'; renderWerewolf();
        } else {
          toast('🔮 ' + seat + '号查验结果：' + (target.camp === 'wolf' ? '🐺 狼人' : '👍 好人'));
          if (s.kill) {
            var kp = s.players.find(function (x) { return x.seat === s.kill; });
            if (kp) kp.alive = false;
            s.dawnMsg = '昨晚 ' + s.kill + ' 号玩家倒牌！';
          } else { s.dawnMsg = '昨晚是平安夜，无人倒牌！'; }
          if (!checkWwWin()) s.phase = 'day';
          renderWerewolf();
        }
      });
      return;
    }

    if (s.phase === 'day') {
      enterGameView(
        renderTopBar('☀️ 第 ' + s.day + ' 天白天', '<button type="button" class="mini-btn" id="ww-jo">' + (s.judgeOpen ? '隐藏底牌' : '法官看牌') + '</button>') +
        '<div class="hero-win is-gold"><div class="hw-t">' + esc(s.dawnMsg) + '</div><div class="hw-s">点击下方存活玩家执行白天投票放逐</div></div>' +
        '<div class="pgrid">' +
          s.players.map(function (pl) {
            return '<button type="button" class="ptile ' + (!pl.alive ? 'is-out' : '') + '" data-ds="' + pl.seat + '"><div class="pt-top">' + pl.avatar + ' ' + pl.seat + '号</div><div class="pt-sub">' + (s.judgeOpen || !pl.alive ? (pl.icon + ' ' + pl.name) : '● 存活 · 点此放逐') + '</div></button>';
          }).join('') +
        '</div>' +
        '<button type="button" class="btn-main" id="ww-next-night">🌙 平安/平票，进入第 ' + (s.day + 1) + ' 夜</button>'
      );
      bindHomeBtn();
      onClick('ww-jo', function () { s.judgeOpen = !s.judgeOpen; renderWerewolf(); });
      onClick('ww-next-night', function () { s.day += 1; s.step = 'wolf'; s.kill = 0; s.phase = 'night'; renderWerewolf(); });
      onAll(gameEl(), '[data-ds]', function (b) {
        var seat = Number(b.getAttribute('data-ds'));
        var pl = s.players.find(function (x) { return x.seat === seat; });
        if (!pl || !pl.alive) return;
        vib('medium');
        pl.alive = false;
        toast(pl.seat + '号已放逐');
        if (!checkWwWin()) { s.day += 1; s.step = 'wolf'; s.kill = 0; s.phase = 'night'; }
        renderWerewolf();
      });
      return;
    }

    Bridge.setKeepScreenOn(false);
    enterGameView(
      renderTopBar('🐺 狼人杀 · 复盘') +
      '<div class="hero-win"><div class="hw-t">' + esc(s.winTitle) + '</div></div>' +
      '<div class="card list-col">' +
        s.players.map(function (pl) {
          return '<div class="row-between"><span>' + pl.avatar + ' ' + pl.seat + '号</span><span class="pill">' + pl.icon + ' ' + pl.name + '</span></div>';
        }).join('') +
      '</div>' +
      '<button type="button" class="btn-main" id="ww-re">🔄 再来一局</button>'
    );
    bindHomeBtn();
    onClick('ww-re', function () { s.phase = 'setup'; renderWerewolf(); });
  }

  /* ==================== 4. 阿瓦隆 Avalon ==================== */
  var avRolesMap = {
    merlin: ['梅林', '🧙', 'good'],
    percival: ['派西维尔', '🛡️', 'good'],
    servant: ['忠臣', '⚔️', 'good'],
    morgana: ['莫甘娜', '🔮', 'evil'],
    assassin: ['刺客', '🗡️', 'evil'],
    minion: ['爪牙', '🦇', 'evil']
  };
  var avPresets = {
    5: { roles: ['merlin', 'percival', 'servant', 'morgana', 'assassin'], quests: [2, 3, 2, 3, 3] },
    6: { roles: ['merlin', 'percival', 'servant', 'servant', 'morgana', 'assassin'], quests: [2, 3, 4, 3, 4] },
    7: { roles: ['merlin', 'percival', 'servant', 'servant', 'morgana', 'assassin', 'minion'], quests: [2, 3, 3, 4, 4] },
    8: { roles: ['merlin', 'percival', 'servant', 'servant', 'servant', 'morgana', 'assassin', 'minion'], quests: [3, 4, 4, 5, 5] }
  };
  var avState = {
    mode: 'local', phase: 'setup', count: 6, players: [], idx: 0, flipped: false,
    quests: [], qIdx: 0, goodW: 0, evilW: 0, team: [], voteIdx: 0, fails: 0, winTitle: '',
    roomCode: '', roomFormatted: '', roomIsHost: false, mySeat: 0, seatLocked: false, cardOpen: false
  };

  function createAvRoom(s) {
    if (!RoomCodec) return;
    var deal = RoomCodec.encodeAvalon(s.count, avPresets, avRolesMap);
    s.roomCode = deal.code; s.roomFormatted = deal.formatted; s.roomIsHost = true;
    s.count = deal.count; s.players = deal.players; s.quests = deal.quests;
    s.qIdx = 0; s.goodW = 0; s.evilW = 0; s.team = [];
    s.mySeat = 0; s.seatLocked = false; s.cardOpen = false;
    s.phase = 'room';
    Bridge.setKeepScreenOn(true);
  }

  function renderAvalon() {
    var s = avState;

    if (s.phase === 'room') {
      renderOfflineRoom({
        title: '⚔️ 阿瓦隆 · 房间',
        state: s,
        summary: s.count + '人局 · 自动分发梅林/派西维尔/红方视野',
        buildCard: function (pl) {
          return {
            extraClass: pl.camp === 'evil' ? 'is-red' : '',
            openHtml:
              '<div class="giant-av">' + pl.icon + '</div>' +
              '<div class="giant-word">' + esc(pl.name) + '</div>' +
              '<div class="pill">' + (pl.camp === 'good' ? '🛡️ 蓝方好人' : '🗡️ 红方坏人') + '</div>' +
              '<div class="sub" style="color:#111111;font-weight:900;">👁️ ' + esc(pl.vis) + '</div>'
          };
        },
        helperLabel: '⚔️ 打开 5 轮任务发车计分板',
        onHelper: function () { s.phase = 'team'; renderAvalon(); },
        onReroll: function () {
          createAvRoom(s);
          toast('已换新房间码：' + s.roomFormatted);
          renderAvalon();
        },
        rerender: renderAvalon
      });
      return;
    }

    if (s.phase === 'setup') {
      Bridge.setKeepScreenOn(false);
      enterGameView(
        renderTopBar('⚔️ 阿瓦隆 · Avalon') +
        renderModeSwitch('av', s.mode) +
        (s.mode === 'room' ? renderJoinBox('av', 6, '输入房主屏幕上的 6 位数字房间码，自选座位直接在自己手机看身份与夜晚视野（无需联网）') : '') +
        '<div class="card">' +
          '<div class="lbl">' + (s.mode === 'room' ? '👑 我是房主 · 选择人数' : '全员不淘汰 · 自动分发夜晚视野') + '</div>' +
          '<div class="sub mt-8 mb-8">无需闭眼竖大拇指！看牌自动显示梅林/派西维尔/红方视野，5 轮秘密暗投任务。</div>' +
          '<div class="chips-wrap">' +
            [5, 6, 7, 8].map(function (n) {
              return '<button type="button" class="chip ' + (s.count === n ? 'is-on' : '') + '" data-an="' + n + '">' + n + ' 人局</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        (s.mode === 'room'
          ? '<button type="button" class="btn-main" id="av-create-room">🔢 创建房间号</button>'
          : '<button type="button" class="btn-main" id="av-go">⚔️ 发牌并分发视野（' + s.count + '人）</button>'
        )
      );
      bindHomeBtn();
      onClick('av-m-local', function () { s.mode = 'local'; renderAvalon(); });
      onClick('av-m-room', function () { s.mode = 'room'; renderAvalon(); });
      onAll(gameEl(), '[data-an]', function (b) { s.count = Number(b.getAttribute('data-an')); renderAvalon(); });
      onClick('av-create-room', function () { vib('medium'); createAvRoom(s); renderAvalon(); });
      onClick('av-join-btn', function () {
        if (!RoomCodec) return;
        var inp = document.getElementById('av-join-inp');
        var res = RoomCodec.decodeAvalon(inp ? inp.value : '', avPresets, avRolesMap);
        if (!res.ok) { toast(res.error); return; }
        vib('medium');
        s.roomCode = res.code; s.roomFormatted = res.formatted; s.roomIsHost = false;
        s.count = res.count; s.players = res.players; s.quests = res.quests;
        s.qIdx = 0; s.goodW = 0; s.evilW = 0; s.team = [];
        s.mySeat = 0; s.seatLocked = false; s.cardOpen = false;
        s.phase = 'room';
        Bridge.setKeepScreenOn(true);
        renderAvalon();
      });
      onClick('av-go', function () {
        vib('medium');
        s.roomCode = '';
        var pre = avPresets[s.count];
        var raw = shuffle(pre.roles).map(function (rid, i) {
          return {
            seat: i + 1,
            avatar: AVATARS[i % AVATARS.length],
            rid: rid,
            name: avRolesMap[rid][0],
            icon: avRolesMap[rid][1],
            camp: avRolesMap[rid][2]
          };
        });
        s.players = raw.map(function (p) {
          var vis = '你是忠臣，靠逻辑与投票找出可靠队友！';
          if (p.rid === 'merlin') {
            vis = '看到的红方坏人：' + raw.filter(function (x) { return x.camp === 'evil'; }).map(function (x) { return x.seat + '号'; }).join('、');
          } else if (p.rid === 'percival') {
            vis = '梅林与莫甘娜是：' + raw.filter(function (x) { return x.rid === 'merlin' || x.rid === 'morgana'; }).map(function (x) { return x.seat + '号'; }).join('、');
          } else if (p.camp === 'evil') {
            vis = '你的红方队友：' + raw.filter(function (x) { return x.camp === 'evil' && x.seat !== p.seat; }).map(function (x) { return x.seat + '号'; }).join('、');
          }
          return Object.assign({}, p, { vis: vis });
        });
        s.quests = pre.quests.map(function (sz) { return { sz: sz, st: 'pending' }; });
        s.idx = 0; s.flipped = false; s.qIdx = 0; s.goodW = 0; s.evilW = 0; s.team = []; s.phase = 'reveal';
        Bridge.setKeepScreenOn(true);
        renderAvalon();
      });
      return;
    }

    if (s.phase === 'reveal') {
      var p = s.players[s.idx];
      enterGameView(
        renderTopBar('阿瓦隆看视野 (' + (s.idx + 1) + '/' + s.players.length + ')') +
        '<div class="center-col">' +
          '<div class="big-name">请交给 ' + p.seat + ' 号玩家</div>' +
          '<div class="flip-box ' + (s.flipped ? 'is-open ' : '') + (s.flipped && p.camp === 'evil' ? 'is-red' : '') + '" id="av-c">' +
            (!s.flipped
              ? '<div class="giant-av">' + p.avatar + '</div><div class="cta-txt">👆 点击翻看身份与视野</div>'
              : '<div class="giant-av">' + p.icon + '</div><div class="giant-word">' + esc(p.name) + '</div><div class="pill">' + (p.camp === 'good' ? '🛡️ 蓝方好人' : '🗡️ 红方坏人') + '</div><div class="sub" style="color:#111111;font-weight:900;">👁️ ' + esc(p.vis) + '</div>'
            ) +
          '</div>' +
          '<button type="button" class="btn-main" id="av-n">' + (s.flipped ? (s.idx === s.players.length - 1 ? '⚔️ 进入第 1 轮任务' : '🔒 隐藏交给下一位') : '👆 翻开视野') + '</button>' +
        '</div>'
      );
      bindHomeBtn();
      var act = function () {
        vib('light');
        if (!s.flipped) { s.flipped = true; renderAvalon(); return; }
        s.flipped = false;
        if (s.idx + 1 < s.players.length) { s.idx += 1; renderAvalon(); }
        else { s.phase = 'team'; renderAvalon(); }
      };
      onClick('av-c', act);
      onClick('av-n', act);
      return;
    }

    if (s.phase === 'team') {
      var need = s.quests[s.qIdx].sz;
      enterGameView(
        renderTopBar('第 ' + (s.qIdx + 1) + '/5 轮 · 蓝 ' + s.goodW + ':' + s.evilW + ' 红', s.roomCode ? '<button type="button" class="mini-btn" id="av-back-room">🔢 房间</button>' : '') +
        '<div class="card">' +
          '<div class="lbl">选出 ' + need + ' 名队员出征任务（已选 ' + s.team.length + '/' + need + '）</div>' +
          '<div class="pgrid mt-10">' +
            s.players.map(function (pl) {
              var picked = s.team.includes(pl.seat);
              return '<button type="button" class="ptile ' + (picked ? 'is-picked' : '') + '" data-ts="' + pl.seat + '"><div class="pt-top">' + pl.avatar + ' ' + pl.seat + '号</div><div class="pt-sub">' + (picked ? '✓ 已入选' : '点此选择') + '</div></button>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn-main" id="av-launch" ' + (s.team.length !== need ? 'disabled' : '') + '>🚀 发车！传手机暗投任务</button>'
      );
      bindHomeBtn();
      onClick('av-back-room', function () { s.phase = 'room'; renderAvalon(); });
      onAll(gameEl(), '[data-ts]', function (b) {
        var seat = Number(b.getAttribute('data-ts'));
        if (s.team.includes(seat)) s.team = s.team.filter(function (x) { return x !== seat; });
        else if (s.team.length < need) s.team.push(seat);
        renderAvalon();
      });
      onClick('av-launch', function () { s.voteIdx = 0; s.fails = 0; s.phase = 'vote'; renderAvalon(); });
      return;
    }

    if (s.phase === 'vote') {
      var voter = s.players.find(function (x) { return x.seat === s.team[s.voteIdx]; });
      enterGameView(
        renderTopBar('秘密暗投 (' + (s.voteIdx + 1) + '/' + s.team.length + ')') +
        '<div class="card center-col">' +
          '<div class="big-name">请交给 ' + voter.seat + ' 号玩家秘密投票</div>' +
          '<div class="sub">' + (voter.camp === 'good' ? '🛡️ 蓝方好人只能投任务成功' : '🗡️ 红方坏人可选择破坏任务') + '</div>' +
          '<button type="button" class="btn-ok" id="av-ok">✅ 投「任务成功」</button>' +
          '<button type="button" class="btn-danger" id="av-fail" ' + (voter.camp === 'good' ? 'disabled' : '') + '>❌ 投「任务失败」</button>' +
        '</div>'
      );
      bindHomeBtn();
      var cast = function (fail) {
        vib('medium');
        if (fail) s.fails += 1;
        if (s.voteIdx + 1 < s.team.length) { s.voteIdx += 1; renderAvalon(); return; }
        var needFail = s.count >= 7 && s.qIdx === 3 ? 2 : 1;
        var failed = s.fails >= needFail;
        toast(failed ? '❌ 任务失败（出现 ' + s.fails + ' 张失败票）' : '✅ 任务成功（0 破坏）');
        if (failed) s.evilW += 1; else s.goodW += 1;
        if (s.evilW >= 3) { s.winTitle = '🗡️ 红方破坏 3 轮，邪恶获胜！'; s.phase = 'result'; }
        else if (s.goodW >= 3) { s.phase = 'assassinate'; }
        else { s.qIdx += 1; s.team = []; s.phase = 'team'; }
        renderAvalon();
      };
      onClick('av-ok', function () { cast(false); });
      onClick('av-fail', function () { cast(true); });
      return;
    }

    if (s.phase === 'assassinate') {
      enterGameView(
        renderTopBar('🗡️ 刺客刺杀梅林') +
        '<div class="hero-win is-red"><div class="hw-t">蓝方已赢 3 轮！</div><div class="hw-s">红方刺客选出谁是真梅林，猜中直接翻盘！</div></div>' +
        '<div class="pgrid">' +
          s.players.filter(function (x) { return x.camp === 'good'; }).map(function (pl) {
            return '<button type="button" class="ptile" data-as="' + pl.seat + '"><div class="pt-top">' + pl.avatar + ' ' + pl.seat + '号</div><div class="pt-sub">点此刺杀</div></button>';
          }).join('') +
        '</div>'
      );
      bindHomeBtn();
      onAll(gameEl(), '[data-as]', function (b) {
        var seat = Number(b.getAttribute('data-as'));
        var pl = s.players.find(function (x) { return x.seat === seat; });
        vib('heavy');
        s.winTitle = pl.rid === 'merlin' ? '🗡️ 刺杀梅林成功，红方翻盘！' : '🏆 刺杀落空，蓝方正义获胜！';
        s.phase = 'result';
        renderAvalon();
      });
      return;
    }

    Bridge.setKeepScreenOn(false);
    enterGameView(
      renderTopBar('⚔️ 阿瓦隆 · 复盘') +
      '<div class="hero-win"><div class="hw-t">' + esc(s.winTitle) + '</div></div>' +
      '<div class="card list-col">' +
        s.players.map(function (pl) {
          return '<div class="row-between"><span>' + pl.avatar + ' ' + pl.seat + '号</span><span class="pill">' + pl.icon + ' ' + pl.name + '</span></div>';
        }).join('') +
      '</div>' +
      '<button type="button" class="btn-main" id="av-re">🔄 再来一局</button>'
    );
    bindHomeBtn();
    onClick('av-re', function () { s.phase = 'setup'; renderAvalon(); });
  }

  /* ==================== 5. 疯狂猜词 Charades ==================== */
  var chState = { phase: 'setup', dur: 60, pool: [], idx: 0, secs: 60, ok: 0, skip: 0, hist: [] };
  function renderCharades() {
    var s = chState;
    setCleanup(null, null);

    if (s.phase === 'setup') {
      Bridge.setKeepScreenOn(false);
      enterGameView(
        renderTopBar('🤸 疯狂猜词 · 你比划我猜') +
        '<div class="card">' +
          '<div class="lbl">复用 18 大分类 900+ 词库</div>' +
          '<div class="sub mt-8 mb-8">一人举手机面向队友，队友比划或描述（不能说原字），猜中点「猜对了」，过不去点「跳过」！</div>' +
          '<div class="seg">' +
            [60, 90, 120].map(function (sec) {
              return '<button type="button" class="seg-b ' + (s.dur === sec ? 'is-on' : '') + '" data-cd="' + sec + '">' + sec + ' 秒</button>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<button type="button" class="btn-main" id="ch-go">🚀 开始挑战（' + s.dur + '秒）</button>'
      );
      bindHomeBtn();
      onAll(gameEl(), '[data-cd]', function (b) { s.dur = Number(b.getAttribute('data-cd')); renderCharades(); });
      onClick('ch-go', function () {
        var words = [];
        WORD_CATEGORIES.forEach(function (c) {
          c.pairs.forEach(function (pair) {
            words.push({ w: pair[0], c: c.icon + ' ' + c.name });
            words.push({ w: pair[1], c: c.icon + ' ' + c.name });
          });
        });
        s.pool = shuffle(words); s.idx = 0; s.secs = s.dur; s.ok = 0; s.skip = 0; s.hist = []; s.phase = 'play';
        Bridge.setKeepScreenOn(true);
        renderCharades();
      });
      return;
    }

    if (s.phase === 'play') {
      var cur = s.pool[s.idx % s.pool.length];
      enterGameView(
        renderTopBar('🤸 疯狂猜词实战', '<span class="clock-sm" id="ch-clk">⏱️ ' + s.secs + 's</span>') +
        '<div class="flip-box is-open">' +
          '<div class="pill">' + esc(cur.c) + '</div>' +
          '<div class="giant-word">' + esc(cur.w) + '</div>' +
          '<div class="sub">✅ ' + s.ok + ' · ⏭️ ' + s.skip + '</div>' +
        '</div>' +
        '<div class="row-gap">' +
          '<button type="button" class="btn-warn flex-1" id="ch-skip">⏭️ 跳过</button>' +
          '<button type="button" class="btn-ok flex-1" id="ch-ok">✅ 猜对了！</button>' +
        '</div>'
      );
      bindHomeBtn();
      var iv = setInterval(function () {
        if (document.hidden) return;
        s.secs -= 1;
        var el = document.getElementById('ch-clk');
        if (el) el.textContent = '⏱️ ' + s.secs + 's';
        if (s.secs <= 0) {
          clearInterval(iv);
          vib('long');
          s.phase = 'result';
          renderCharades();
        }
      }, 1000);
      setCleanup(function () { clearInterval(iv); }, null);
      var next = function (ok) {
        vib(ok ? 'medium' : 'light');
        s.hist.push({ w: cur.w, ok: ok });
        if (ok) s.ok += 1; else s.skip += 1;
        s.idx += 1;
        renderCharades();
      };
      onClick('ch-ok', function () { next(true); });
      onClick('ch-skip', function () { next(false); });
      return;
    }

    Bridge.setKeepScreenOn(false);
    enterGameView(
      renderTopBar('🤸 本轮得分复盘') +
      '<div class="hero-win"><div class="hw-t">✅ 答对 ' + s.ok + ' 题</div><div class="hw-s">跳过 ' + s.skip + ' 题</div></div>' +
      '<div class="card list-col">' +
        s.hist.map(function (h) {
          return '<div class="row-between"><span>' + esc(h.w) + '</span><span>' + (h.ok ? '✅ 猜对' : '⏭️ 跳过') + '</span></div>';
        }).join('') +
      '</div>' +
      '<button type="button" class="btn-main" id="ch-re">🔄 再来一轮</button>'
    );
    bindHomeBtn();
    onClick('ch-re', function () { s.phase = 'setup'; renderCharades(); });
  }

  /* ==================== 6. 真心话大冒险 ==================== */
  var tdState = { deckId: 'normal', type: '', text: '', used: {} };
  function renderTruthDare() {
    var s = tdState;
    Bridge.setKeepScreenOn(false);
    var deck = TRUTH_DARE_DECKS.find(function (d) { return d.id === s.deckId; }) || TRUTH_DARE_DECKS[0];
    enterGameView(
      renderTopBar('💘 真心话大冒险') +
      '<div class="chips-wrap">' +
        TRUTH_DARE_DECKS.map(function (d) {
          return '<button type="button" class="chip ' + (s.deckId === d.id ? 'is-on' : '') + '" data-did="' + esc(d.id) + '">' + d.icon + ' ' + esc(d.name) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="flip-box ' + (s.text ? 'is-open ' : '') + (s.type === 'dare' ? 'is-red' : '') + '">' +
        (s.text
          ? '<div class="pill pill-hl">' + (s.type === 'truth' ? '💬 真心话' : '⚡ 大冒险') + ' · ' + esc(deck.name) + '</div><div class="td-big">' + esc(s.text) + '</div><div class="sub">不敢做就乖乖受罚吧 😈</div>'
          : '<div class="giant-av">💘</div><div class="sub">' + esc(deck.desc) + '<br/>点击下方抽取一道题！</div>'
        ) +
      '</div>' +
      '<div class="row-gap">' +
        '<button type="button" class="btn-blue flex-1" id="td-t">💬 真心话</button>' +
        '<button type="button" class="btn-danger flex-1" id="td-d">⚡ 大冒险</button>' +
      '</div>' +
      '<button type="button" class="btn-main" id="td-r">🎲 随机盲盒</button>'
    );
    bindHomeBtn();
    onAll(gameEl(), '[data-did]', function (b) { s.deckId = b.getAttribute('data-did'); s.text = ''; renderTruthDare(); });
    var draw = function (req) {
      vib('medium');
      var t = req === 'random' ? (Math.random() < 0.5 ? 'truth' : 'dare') : req;
      var pool = t === 'truth' ? deck.truths : deck.dares;
      var avail = pool.filter(function (x) { return !s.used[s.deckId + t + x]; });
      if (avail.length === 0) {
        pool.forEach(function (x) { delete s.used[s.deckId + t + x]; });
        avail = pool;
      }
      var picked = avail[Math.floor(Math.random() * avail.length)];
      s.used[s.deckId + t + picked] = true;
      s.type = t; s.text = picked;
      renderTruthDare();
    };
    onClick('td-t', function () { draw('truth'); });
    onClick('td-d', function () { draw('dare'); });
    onClick('td-r', function () { draw('random'); });
  }

  /* ==================== 7. 数字炸弹 ==================== */
  var bmState = { max: 100, lo: 1, hi: 100, bomb: 50, input: '', boom: false, punish: '' };
  function initBomb(max) {
    bmState.max = max; bmState.lo = 1; bmState.hi = max;
    bmState.bomb = Math.floor(Math.random() * (max - 2)) + 2;
    bmState.input = ''; bmState.boom = false; bmState.punish = '';
  }
  initBomb(100);

  function renderBomb() {
    var s = bmState;
    Bridge.setKeepScreenOn(false);
    var leftPct = (((s.lo - 1) / (s.max - 1)) * 100).toFixed(1);
    var widthPct = Math.max(3, (((s.hi - s.lo) / (s.max - 1)) * 100)).toFixed(1);
    enterGameView(
      renderTopBar('💣 数字炸弹') +
      '<div class="seg">' +
        [100, 200, 500, 1000].map(function (m) {
          return '<button type="button" class="seg-b ' + (s.max === m ? 'is-on' : '') + '" data-bm="' + m + '">1–' + m + '</button>';
        }).join('') +
      '</div>' +
      '<div class="card center-col ' + (s.boom ? 'is-red-bg' : '') + '">' +
        (!s.boom
          ? '<div class="sub">当前安全区间（不含边界）</div><div class="giant-word">' + s.lo + ' ～ ' + s.hi + '</div><div class="btrack"><div class="bsafe" style="left:' + leftPct + '%;width:' + widthPct + '%;"></div></div><div class="kdisplay">' + (s.input || '点下方输入数字') + '</div>'
          : '<div class="giant-av">💥</div><div class="big-name">BOOM！踩中炸弹 ' + s.bomb + '！</div><div class="pill pill-hl">🎯 惩罚：' + esc(s.punish) + '</div><button type="button" class="btn-main" id="bm-re">🔄 再来一局</button>'
        ) +
      '</div>' +
      (!s.boom
        ? '<div class="keypad">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '确认'].map(function (k) {
            return '<button type="button" class="kbtn ' + (k === '确认' ? 'k-ok' : '') + '" data-k="' + k + '">' + k + '</button>';
          }).join('') + '</div>'
        : ''
      )
    );
    bindHomeBtn();
    onAll(gameEl(), '[data-bm]', function (b) { initBomb(Number(b.getAttribute('data-bm'))); renderBomb(); });
    if (s.boom) {
      onClick('bm-re', function () { initBomb(s.max); renderBomb(); });
      return;
    }
    onAll(gameEl(), '[data-k]', function (b) {
      var k = b.getAttribute('data-k');
      vib('light');
      if (k === '⌫') { s.input = s.input.slice(0, -1); renderBomb(); return; }
      if (k === '确认') {
        var v = Number(s.input);
        if (!s.input || v <= s.lo || v >= s.hi) { toast('请输入 ' + (s.lo + 1) + ' ~ ' + (s.hi - 1)); s.input = ''; renderBomb(); return; }
        if (v === s.bomb) {
          vib('long');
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
    });
  }

  /* ==================== 8. 禁忌词挑战 Taboo ==================== */
  var tbState = { phase: 'ready', team: 'red', red: 0, blue: 0, secs: 60, deck: shuffle(TABOO_CARDS), idx: 0 };
  function renderTaboo() {
    var s = tbState;
    setCleanup(null, null);
    var cur = s.deck[s.idx % s.deck.length];
    enterGameView(
      renderTopBar('🚫 禁忌词挑战 · Taboo') +
      '<div class="cmp-row">' +
        '<div class="cmp-box r-uc ' + (s.team === 'red' ? 'is-ring' : '') + '"><div class="sub">🔴 红队</div><strong>' + s.red + '</strong></div>' +
        '<div class="cmp-box r-civ ' + (s.team === 'blue' ? 'is-ring' : '') + '"><div class="sub">🔵 蓝队</div><strong>' + s.blue + '</strong></div>' +
      '</div>' +
      (s.phase === 'ready'
        ? '<div class="card center-col"><div class="giant-av">🚫</div><div class="big-name">轮到 ' + (s.team === 'red' ? '🔴 红队' : '🔵 蓝队') + '</div><div class="sub">描述目标词但不能说出 4 个禁忌词，对手盯屏抓违规！</div><button type="button" class="btn-main" id="tb-go">🚀 开始 60 秒挑战</button></div>'
        : '<div class="card center-col"><div class="pill" id="tb-clk">⏱️ ' + s.secs + 's</div><div class="giant-word">' + esc(cur.word) + '</div><div class="sub" style="color:#e11d48;font-weight:800;">🚫 绝对禁止说出：</div><div class="list-col w-full">' + cur.taboo.map(function (w) { return '<div class="forbid-pill">' + esc(w) + '</div>'; }).join('') + '</div></div>' +
          '<div class="row-gap"><button type="button" class="btn-sec flex-1" id="tb-s">⏭️ 跳过</button><button type="button" class="btn-danger flex-1" id="tb-b">🚨 违规-1</button><button type="button" class="btn-ok flex-1" id="tb-o">✅ 猜中+1</button></div>'
      )
    );
    bindHomeBtn();
    if (s.phase === 'ready') {
      Bridge.setKeepScreenOn(false);
      onClick('tb-go', function () { s.secs = 60; s.phase = 'play'; Bridge.setKeepScreenOn(true); renderTaboo(); });
      return;
    }
    var iv = setInterval(function () {
      if (document.hidden) return;
      s.secs -= 1;
      var el = document.getElementById('tb-clk');
      if (el) el.textContent = '⏱️ ' + s.secs + 's';
      if (s.secs <= 0) {
        clearInterval(iv);
        vib('long');
        s.team = s.team === 'red' ? 'blue' : 'red';
        s.phase = 'ready';
        toast('时间到！换队上场');
        renderTaboo();
      }
    }, 1000);
    setCleanup(function () { clearInterval(iv); }, null);
    var act = function (delta) {
      vib(delta < 0 ? 'heavy' : 'light');
      if (s.team === 'red') s.red += delta; else s.blue += delta;
      s.idx += 1;
      renderTaboo();
    };
    onClick('tb-s', function () { act(0); });
    onClick('tb-b', function () { act(-1); });
    onClick('tb-o', function () { act(1); });
  }

  /* ==================== 9. 聚会扑克牌 Poker ==================== */
  var pkRules = {
    A: '指定牌：指定任意 1 位朋友喝一口！',
    2: '陪酒牌：在下次有人抽到 2 前，谁喝你陪半口！',
    3: '逛三园：词语接龙，卡壳受罚！',
    4: '照相机：喊「定」全员静止 5 秒！',
    5: '摸鼻子：偷偷摸鼻子，最后跟着摸的人受罚！',
    6: '同花顺：说出 6 个同类词，说不出受罚！',
    7: '逢 7 过：逢 7 或 7 的倍数拍手跳过！',
    8: '免死/厕所牌：获得一次离席或免罚特权！',
    9: '独饮牌：自己乖乖喝一口！',
    10: '神经病：别人叫你名字不能答应！',
    J: '左边朋友喝一口！',
    Q: '右边朋友喝一口！',
    K: '国王牌：给公杯倒酒或定一条新规矩！',
    SJ: '小王：指定两人猜拳，输者受罚！',
    BJ: '大王：全场干杯同乐！'
  };
  function makePokerDeck(jokers) {
    var suits = [['♠', false, '黑桃'], ['♥', true, '红桃'], ['♣', false, '梅花'], ['♦', true, '方块']];
    var ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    var arr = [];
    suits.forEach(function (st) {
      ranks.forEach(function (r) {
        arr.push({ r: r, sym: st[0], red: st[1], full: st[2] + ' ' + r, rule: pkRules[r], art: st[0] });
      });
    });
    if (jokers) {
      arr.push({ r: '王', sym: '🃏', red: false, full: '小王 JOKER', rule: pkRules.SJ, art: '🃏' });
      arr.push({ r: '王', sym: '👑', red: true, full: '大王 JOKER', rule: pkRules.BJ, art: '👑' });
    }
    return shuffle(arr);
  }
  var pkState = { jokers: true, mode: 'deck', deck: makePokerDeck(true), cur: null, hist: [], showRule: true, shaking: false };

  function renderPoker() {
    var s = pkState;
    Bridge.setKeepScreenOn(false);
    var total = s.jokers ? 54 : 52;
    enterGameView(
      renderTopBar('🃏 聚会扑克牌') +
      '<div class="card row-between">' +
        '<div><div class="lbl">' + (s.mode === 'deck' ? '剩余 ' + s.deck.length + '/' + total + ' 张' : '无限随机抽牌') + '</div><div class="sub">已抽 ' + s.hist.length + ' 张 · 点牌面即可抽牌</div></div>' +
        '<div class="row-gap">' +
          '<button type="button" class="mini-btn ' + (s.jokers ? 'is-on' : '') + '" id="pk-jk">' + (s.jokers ? '54张' : '52张') + '</button>' +
          '<button type="button" class="mini-btn ' + (s.mode === 'deck' ? 'is-on' : '') + '" id="pk-md">' + (s.mode === 'deck' ? '不放回' : '无限抽') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="center-col">' +
        '<div class="poker-card ' + (s.cur ? 'is-face ' : 'is-back ') + (s.cur && s.cur.red ? 'is-red ' : '') + (s.shaking ? 'is-shake' : '') + '" id="pk-card">' +
          (!s.cur
            ? '<div class="pk-back-in"><div class="pk-em">🂠</div><div class="pk-bt">轻点随机抽一张牌</div></div>'
            : '<div class="pk-c pk-tl"><b>' + s.cur.r + '</b><span>' + s.cur.sym + '</span></div>' +
              '<div class="pk-mid"><div class="pk-art">' + s.cur.art + '</div><div class="pk-fn">' + esc(s.cur.full) + '</div></div>' +
              '<div class="pk-c pk-br"><b>' + s.cur.r + '</b><span>' + s.cur.sym + '</span></div>'
          ) +
        '</div>' +
      '</div>' +
      (s.showRule && s.cur ? '<div class="card" style="background:#fff9e6;border-color:#111111;"><div class="sub" style="color:#b45309;font-weight:900;">🍺 酒桌抽牌参考规则</div><div style="font-weight:800;margin-top:4px;color:#111111;">' + esc(s.cur.rule) + '</div></div>' : '') +
      '<div class="row-gap">' +
        '<button type="button" class="btn-sec" style="width:110px;flex-shrink:0;" id="pk-shuf">🔀 洗牌</button>' +
        '<button type="button" class="btn-main flex-1" id="pk-draw">' + (s.mode === 'deck' && s.deck.length === 0 ? '🔀 牌堆已空，重新洗牌' : '🃏 随机抽一张牌') + '</button>' +
      '</div>' +
      (s.hist.length > 0 ? '<div class="card"><div class="sub mb-8">📜 已抽记录</div><div class="chips-wrap">' + s.hist.slice(0, 18).map(function (c) { return '<span class="pk-hist ' + (c.red ? 'is-red' : '') + '">' + c.sym + c.r + '</span>'; }).join('') + '</div></div>' : '')
    );
    bindHomeBtn();
    var doShuffle = function () {
      vib('medium');
      s.deck = makePokerDeck(s.jokers); s.cur = null; s.hist = []; s.shaking = true;
      renderPoker();
      setTimeout(function () { s.shaking = false; if (app.view === 'poker') renderPoker(); }, 350);
    };
    var doDraw = function () {
      if (s.mode === 'deck' && s.deck.length === 0) { doShuffle(); return; }
      vib('light');
      var card = s.mode === 'deck' ? s.deck.pop() : makePokerDeck(s.jokers)[0];
      s.cur = card; s.hist.unshift(card);
      renderPoker();
    };
    onClick('pk-jk', function () { s.jokers = !s.jokers; doShuffle(); });
    onClick('pk-md', function () { s.mode = s.mode === 'deck' ? 'inf' : 'deck'; renderPoker(); });
    onClick('pk-shuf', doShuffle);
    onClick('pk-draw', doDraw);
    onClick('pk-card', doDraw);
  }

  /* ==================== 10. 大话骰盅 Dice（无传感器，纯触控顺滑按住偷看） ==================== */
  var pipMap = {
    1: [0, 0, 0, 0, 1, 0, 0, 0, 0],
    2: [1, 0, 0, 0, 0, 0, 0, 0, 1],
    3: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    4: [1, 0, 1, 0, 0, 0, 1, 0, 1],
    5: [1, 0, 1, 0, 1, 0, 1, 0, 1],
    6: [1, 0, 1, 1, 0, 1, 1, 0, 1]
  };
  var dcState = { count: 5, vals: [1, 3, 4, 5, 6], lid: 'open', shaking: false };

  function renderDice() {
    var s = dcState;
    Bridge.setKeepScreenOn(false);
    var sum = s.vals.reduce(function (a, b) { return a + b; }, 0);
    enterGameView(
      renderTopBar('🎲 大话骰盅') +
      '<div class="card row-between">' +
        '<div class="lbl">骰子颗数（' + s.count + ' 颗）</div>' +
        '<div class="stepper"><button type="button" class="sbtn" id="dc-m">−</button><span class="sval">' + s.count + '</span><button type="button" class="sbtn" id="dc-p">+</button></div>' +
      '</div>' +
      '<div class="dice-cup ' + (s.shaking ? 'is-shake' : '') + '">' +
        '<div class="dice-tray">' +
          s.vals.map(function (v) {
            return '<div class="die">' + pipMap[v].map(function (on) {
              return '<span class="pip ' + (on ? 'on ' : '') + (v === 1 || v === 4 ? 'red' : '') + '"></span>';
            }).join('') + '</div>';
          }).join('') +
        '</div>' +
        '<div class="cup-lid lid-' + s.lid + '" id="dc-cup-lid">' +
          '<div style="font-size:44px;">🍺</div>' +
          '<div style="font-weight:900;color:#c2410c;">骰盅已扣紧 · 防偷看</div>' +
          '<div class="sub">按住下方「偷看」半掀查看点数</div>' +
        '</div>' +
      '</div>' +
      '<div class="card row-between">' +
        '<span id="dc-sum-txt">' + (s.lid === 'closed' ? '🔒 骰盅盖紧中' : '总点数：' + sum + ' 点') + '</span>' +
        '<span class="sub" id="dc-detail-txt">' + (s.lid === 'closed' ? '防偷看' : s.vals.join(' · ')) + '</span>' +
      '</div>' +
      '<div class="row-gap">' +
        '<button type="button" class="btn-sec flex-1" id="dc-peek">👀 按住偷看</button>' +
        '<button type="button" class="btn-sec flex-1" id="dc-lid">' + (s.lid === 'open' ? '🔒 扣上骰盅' : '🔓 全员开盅') + '</button>' +
      '</div>' +
      '<button type="button" class="btn-main" id="dc-roll">🎲 点按摇骰</button>'
    );
    bindHomeBtn();
    var roll = function (close) {
      s.vals = [];
      for (var i = 0; i < s.count; i += 1) s.vals.push(Math.floor(Math.random() * 6) + 1);
      s.lid = close ? 'closed' : 'open';
      s.shaking = close;
      if (close) vib('heavy');
      renderDice();
      if (close) {
        setTimeout(function () { s.shaking = false; if (app.view === 'dice') renderDice(); }, 380);
      }
    };
    onClick('dc-m', function () { if (s.count > 1) { s.count -= 1; roll(false); } });
    onClick('dc-p', function () { if (s.count < 6) { s.count += 1; roll(false); } });
    onClick('dc-roll', function () { roll(true); });
    onClick('dc-lid', function () { vib('light'); s.lid = s.lid === 'open' ? 'closed' : 'open'; renderDice(); });

    /* 直接操作 class 实现按住偷看，不销毁按钮 DOM，避免移动端松手失效 */
    var pk = document.getElementById('dc-peek');
    var lidEl = document.getElementById('dc-cup-lid');
    var sumEl = document.getElementById('dc-sum-txt');
    var detEl = document.getElementById('dc-detail-txt');
    if (pk && lidEl) {
      var startPeek = function (e) {
        if (e && e.preventDefault) e.preventDefault();
        if (s.lid !== 'open') {
          vib('light');
          s.lid = 'peek';
          lidEl.className = 'cup-lid lid-peek';
          if (sumEl) sumEl.textContent = '总点数：' + sum + ' 点';
          if (detEl) detEl.textContent = s.vals.join(' · ');
        }
      };
      var endPeek = function () {
        if (s.lid === 'peek') {
          s.lid = 'closed';
          lidEl.className = 'cup-lid lid-closed';
          if (sumEl) sumEl.textContent = '🔒 骰盅盖紧中';
          if (detEl) detEl.textContent = '防偷看';
        }
      };
      pk.addEventListener('pointerdown', startPeek);
      pk.addEventListener('pointerup', endPeek);
      pk.addEventListener('pointerleave', endPeek);
      pk.addEventListener('pointercancel', endPeek);
    }
  }

  /* ==================== 11. 聚会大转盘 Wheel ==================== */
  var whPresets = [
    { id: 'punish', name: '🍺 酒桌惩罚', items: ['干一杯', '喝半杯', '指定下家喝', '免罚一次', '真心话一题', '大冒险一题', '全场干杯', '左右陪喝'] },
    { id: 'food', name: '🍜 今晚吃啥', items: ['火锅', '烧烤', '日料', '烤肉', '川湘菜', '披萨汉堡', '小龙虾', '粤菜茶点'] },
    { id: 'pay', name: '💸 谁来买单', items: ['1号买单', '2号买单', '3号买单', '4号买单', 'AA制', '猜拳决定'] }
  ];
  var whState = { presetId: 'punish', items: whPresets[0].items.slice(), angle: 0, spinning: false, result: '' };

  function renderWheel() {
    var s = whState;
    setCleanup(null, null);
    Bridge.setKeepScreenOn(false);
    enterGameView(
      renderTopBar('🎡 聚会大转盘') +
      '<div class="chips-wrap">' +
        whPresets.map(function (p) {
          return '<button type="button" class="chip ' + (s.presetId === p.id ? 'is-on' : '') + '" data-whp="' + p.id + '">' + p.name + '</button>';
        }).join('') +
      '</div>' +
      '<div class="wheel-wrap">' +
        '<div class="wheel-ptr">▼</div>' +
        '<canvas id="wh-cvs" class="wheel-cvs" width="280" height="280"></canvas>' +
        '<button type="button" class="wheel-go" id="wh-go">' + (s.spinning ? '...' : 'GO!') + '</button>' +
      '</div>' +
      (s.result ? '<div class="hero-win"><div class="hw-t">🎉 ' + esc(s.result) + '</div></div>' : '') +
      '<div class="card">' +
        '<div class="row-gap">' +
          '<input class="inp flex-1" id="wh-inp" maxlength="12" placeholder="输入自定义选项..." />' +
          '<button type="button" class="mini-btn" id="wh-add">＋ 添加</button>' +
        '</div>' +
        '<div class="chips-wrap mt-10">' +
          s.items.map(function (it, i) {
            return '<span class="chip">' + esc(it) + ' <button type="button" data-wdel="' + i + '" style="color:#e11d48;font-weight:900;margin-left:4px;">×</button></span>';
          }).join('') +
        '</div>' +
      '</div>'
    );
    bindHomeBtn();
    var cvs = document.getElementById('wh-cvs');
    var ctx = cvs && cvs.getContext ? cvs.getContext('2d') : null;
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    if (cvs && ctx) {
      cvs.width = Math.round(280 * dpr);
      cvs.height = Math.round(280 * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    var draw = function (ang) {
      if (!ctx) return;
      var n = s.items.length;
      var r = 132;
      var cx = 140;
      var cy = 140;
      var sl = (Math.PI * 2) / n;
      ctx.clearRect(0, 0, 280, 280);
      for (var i = 0; i < n; i += 1) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, ang + i * sl, ang + (i + 1) * sl);
        ctx.closePath();
        ctx.fillStyle = COLORS[i % COLORS.length];
        ctx.fill();
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang + (i + 0.5) * sl);
        ctx.fillStyle = '#111111';
        ctx.font = 'bold 12.5px sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.items[i].slice(0, 6), r - 12, 0);
        ctx.restore();
      }
    };
    draw(s.angle);

    onAll(gameEl(), '[data-whp]', function (b) {
      if (s.spinning) return;
      var pid = b.getAttribute('data-whp');
      var p = whPresets.find(function (x) { return x.id === pid; });
      if (p) { s.presetId = p.id; s.items = p.items.slice(); s.result = ''; renderWheel(); }
    });
    onClick('wh-add', function () {
      var inp = document.getElementById('wh-inp');
      var v = (inp && inp.value ? inp.value : '').trim();
      if (v && s.items.length < 12) { s.items.push(v); s.presetId = ''; renderWheel(); }
      else if (s.items.length >= 12) toast('最多添加 12 个选项');
    });
    onAll(gameEl(), '[data-wdel]', function (b) {
      if (s.items.length <= 2) { toast('至少保留 2 个选项'); return; }
      s.items.splice(Number(b.getAttribute('data-wdel')), 1);
      renderWheel();
    });
    onClick('wh-go', function () {
      if (s.spinning) return;
      vib('medium');
      s.spinning = true; s.result = '';
      var goBtn = document.getElementById('wh-go');
      if (goBtn) goBtn.textContent = '...';
      var start = s.angle;
      var delta = (5 + Math.random() * 3) * Math.PI * 2 + Math.random() * Math.PI * 2;
      var dur = 3200;
      var t0 = performance.now();
      var rafId = 0;
      var stopSpin = function () {
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        s.spinning = false;
      };
      var step = function (now) {
        var t = Math.min(1, (now - t0) / dur);
        var ang = start + delta * (1 - Math.pow(1 - t, 3));
        s.angle = ang;
        draw(ang);
        if (t < 1) {
          rafId = requestAnimationFrame(step);
        } else {
          s.spinning = false;
          rafId = 0;
          var sl = (Math.PI * 2) / s.items.length;
          var norm = (((-Math.PI / 2 - ang) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          s.result = s.items[Math.floor(norm / sl) % s.items.length];
          vib('heavy');
          renderWheel();
        }
      };
      rafId = requestAnimationFrame(step);
      setCleanup(stopSpin, stopSpin);
    });
  }

  /* ==================== 12. 手指轮盘 Finger Roulette ==================== */
  function renderFinger() {
    setCleanup(null, null);
    Bridge.setKeepScreenOn(true);
    enterGameView(
      renderTopBar('👆 手指轮盘 · 天选之人', '<button type="button" class="mini-btn" id="fg-demo">✨ 模拟 4 人</button>') +
      '<div class="finger-arena" id="fg-arena">' +
        '<div class="fg-hud" id="fg-hud">🖐️ 请 2 位以上朋友同时用手指按住这里<br/><span class="sub">（单人预览也可点右上角「模拟 4 人」）</span></div>' +
      '</div>'
    );
    bindHomeBtn();
    var arena = document.getElementById('fg-arena');
    var hud = document.getElementById('fg-hud');
    var touches = [];
    var cdTimer = null;
    var locked = false;

    var clearT = function () { if (cdTimer) { clearInterval(cdTimer); cdTimer = null; } };
    setCleanup(clearT, clearT);

    var drawRings = function (winId) {
      var old = arena.querySelectorAll('.f-ring');
      for (var k = 0; k < old.length; k += 1) {
        if (old[k].parentNode) old[k].parentNode.removeChild(old[k]);
      }
      touches.forEach(function (t, i) {
        var div = document.createElement('div');
        div.className = 'f-ring' + (winId != null ? (t.id === winId ? ' is-win' : ' is-lose') : '');
        var c = COLORS[i % COLORS.length];
        div.style.left = t.x + 'px';
        div.style.top = t.y + 'px';
        div.style.borderColor = c;
        div.style.boxShadow = '0 0 22px ' + c;
        div.textContent = winId === t.id ? '👑' : String(i + 1);
        arena.appendChild(div);
      });
    };

    var startCd = function () {
      clearT();
      var left = 3;
      hud.innerHTML = '<div class="clock-big">' + left + '</div><div class="sub">保持手指不要松开！</div>';
      cdTimer = setInterval(function () {
        left -= 1;
        if (left > 0) {
          vib('light');
          hud.innerHTML = '<div class="clock-big">' + left + '</div><div class="sub">保持手指不要松开！</div>';
        } else {
          clearT();
          if (touches.length < 2) return;
          var win = touches[Math.floor(Math.random() * touches.length)];
          locked = true;
          vib('long');
          drawRings(win.id);
          hud.innerHTML = '<div class="big-name" style="color:#065f46;">👑 天选之人已锁定！</div><div class="sub">松开手指可开始下一轮</div>';
        }
      }, 850);
    };

    var onTouch = function (e) {
      e.preventDefault();
      var rect = arena.getBoundingClientRect();
      var raw = Array.prototype.slice.call(e.touches || []);
      if (raw.length === 0) {
        clearT(); locked = false; touches = [];
        drawRings(null);
        hud.innerHTML = '🖐️ 请 2 位以上朋友同时用手指按住这里';
        return;
      }
      var prevLen = touches.length;
      touches = raw.map(function (t) {
        return { id: t.identifier, x: t.clientX - rect.left, y: t.clientY - rect.top };
      });
      if (!locked) {
        drawRings(null);
        if (touches.length !== prevLen) {
          if (touches.length >= 2) startCd();
          else { clearT(); hud.innerHTML = '当前 ' + touches.length + ' 根手指（需至少 2 根）'; }
        }
      }
    };
    arena.addEventListener('touchstart', onTouch, { passive: false });
    arena.addEventListener('touchmove', onTouch, { passive: false });
    arena.addEventListener('touchend', onTouch, { passive: false });
    arena.addEventListener('touchcancel', onTouch, { passive: false });

    onClick('fg-demo', function () {
      clearT(); locked = false;
      var w = arena.clientWidth || 320;
      var h = arena.clientHeight || 340;
      touches = [
        { id: 1, x: w * 0.28, y: h * 0.32 },
        { id: 2, x: w * 0.72, y: h * 0.32 },
        { id: 3, x: w * 0.28, y: h * 0.72 },
        { id: 4, x: w * 0.72, y: h * 0.72 }
      ];
      drawRings(null);
      startCd();
    });
  }

  function render() {
    setCleanup(null, null);
    if (app.view === 'home') {
      showHome();
      return;
    }
    var map = {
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
      finger: renderFinger
    };
    var fn = map[app.view];
    if (fn) {
      fn();
      try { global.scrollTo(0, 0); } catch (err) {}
    } else {
      showHome();
    }
  }

  async function boot() {
    Bridge.init();
    var grid = document.getElementById('home-grid');
    if (grid) {
      grid.addEventListener('click', function (e) {
        var node = e.target;
        while (node && node !== grid) {
          if (node.getAttribute && node.getAttribute('data-game')) {
            vib('light');
            app.view = node.getAttribute('data-game');
            render();
            return;
          }
          node = node.parentNode;
        }
      });
    }
    var statusEl = document.getElementById('boot-status');
    if (statusEl) {
      statusEl.textContent = '12 款离线聚会游戏已就绪 · 点击任意卡片开玩';
    }
    var saved = await Bridge.getStorageData(CUSTOM_WORDS_KEY);
    if (Array.isArray(saved)) {
      customPairs = saved.filter(function (p) {
        return Array.isArray(p) && p.length === 2 && typeof p[0] === 'string' && typeof p[1] === 'string';
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}(window));
