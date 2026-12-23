/**
 * 阿达西一起玩 · 微信小游戏主入口（Canvas 2D Neo-Pop Bento）
 * 严格遵循视觉验收定稿：
 * - 首页无顶部标题栏、无随机按钮、无底部设置项，直接展示 12 款多巴胺糖果 Bento 卡片
 * - 12 款透明底 Pop 风格 PNG 图标（无白底方块）
 * - 4 款推理游戏内置「📱 同屏传玩」+「🔢 离线房间码」，且「创建房间号」在「加入房间」正下方
 * - 全量接入微信 We分析核心行为埋点（game_enter / game_start / game_finish / room_action）
 */

const { createUI, PALETTE } = require('./src/ui');
const data = require('./src/data');
const codec = require('./src/room-codec');
const cloudRoom = require('./src/cloud-room');
const analytics = require('./src/analytics');
const { createDeductionGames } = require('./src/games-deduction');
const { createIcebreakerGames } = require('./src/games-icebreaker');
const { createToolkitGames } = require('./src/games-toolkit');

const HOME_CARDS = [
  {
    id: 'undercover',
    full: true,
    fill: PALETTE.orange,
    pill: '🔥 聚会王牌 · 18类450词',
    title: '谁是卧底',
    desc: '单屏传玩 / 线上联机房间 · 词库管理',
    tags: ['3–16人', '单屏/联机'],
    textDark: true,
  },
  { id: 'spyfall', fill: PALETTE.blue, pill: '推理', title: '间谍危机', desc: '30地点·互问抓间谍', tags: ['3–12人'] },
  { id: 'werewolf', fill: PALETTE.purple, pill: '法官助手', title: '狼人杀', desc: '天黑闭眼分步引导', tags: ['6–12人'] },
  {
    id: 'poker',
    full: true,
    fill: PALETTE.green,
    pill: '🃏 聚会必备 · 随机抽牌 / 洗牌',
    title: '聚会抽牌',
    desc: '随机翻出一张牌 · 一键洗牌 · 附 A–K 趣味玩法',
    tags: ['54张含王', '不放回/无限'],
    textDark: true,
  },
  { id: 'avalon', fill: PALETTE.yellow, pill: '不淘汰', title: '阿瓦隆', desc: '自动分发夜晚视野', tags: ['5–8人'] },
  { id: 'truth', fill: PALETTE.pink, pill: '160题', title: '真心话大冒险', desc: '4大场景防重复抽题', tags: ['破冰'] },
  { id: 'charades', fill: PALETTE.cyan, pill: '900词', title: '疯狂猜词', desc: '你比划我猜计时赛', tags: ['爆笑'] },
  { id: 'bomb', fill: PALETTE.amber, pill: '扫雷', title: '数字炸弹', desc: '缩圈踩雷随机挑战', tags: ['秒开'] },
  { id: 'dice', fill: PALETTE.lime, pill: '点按摇骰', title: '大话骰盅', desc: '摇骰+按住掀盅偷看', tags: ['1–6颗'] },
  { id: 'taboo', fill: PALETTE.coral, pill: 'Taboo', title: '禁忌词挑战', desc: '禁说4词·红蓝队PK', tags: ['50组词'] },
  { id: 'wheel', fill: PALETTE.violet, pill: '自定义', title: '聚会大转盘', desc: '3套预设·自由增删', tags: ['60fps'] },
  { id: 'finger', fill: PALETTE.sky, pill: '多指触控', title: '按手指', desc: '多人同屏3秒锁定', tags: ['天选之人'] },
];

function boot() {
  const canvas = wx.createCanvas();
  const ui = createUI(canvas);
  const ctx = ui.ctx;

  const games = Object.assign(
    {},
    createDeductionGames(ui, data, codec, cloudRoom, analytics),
    createIcebreakerGames(ui, data, analytics),
    createToolkitGames(ui, data, analytics)
  );

  // 加载 12 张透明底 Pop 风格 PNG 图标
  ui.loadIcons(HOME_CARDS.map((c) => c.id));

  let currentView = 'home';

  function openGame(id) {
    if (!games[id]) return;
    currentView = id;
    ui.state.scrollY = 0;
    ui.state.velocityY = 0;
    ui.state.numpad = null;
    ui.state.dirty = true;
    analytics.trackEnter(id);
  }

  function backHome() {
    if (games[currentView] && games[currentView].reset) {
      games[currentView].reset();
    }
    currentView = 'home';
    ui.state.scrollY = 0;
    ui.state.velocityY = 0;
    ui.state.numpad = null;
    ui.state.dirty = true;
  }

  /* 首页 Bento 卡片网格（无顶部标题栏，直接进卡片，精准避让顶部胶囊） */
  function renderHome() {
    const padX = ui.state.padX;
    const W = ui.state.W;
    const contentW = W - padX * 2;
    const gap = 11;
    const halfW = (contentW - gap) / 2;
    let y = ui.state.safeTop + 4;

    let halfCol = 0;
    let rowTop = y;

    HOME_CARDS.forEach((card) => {
      if (card.full) {
        if (halfCol === 1) {
          y = rowTop + 144 + gap;
          halfCol = 0;
        }
        const h = 136;
        ui.drawBox(padX, y, contentW, h, { r: 20, fill: card.fill, strokeWidth: 2.8, shadowX: 3.5, shadowY: 4.5 });
        ui.drawPill(padX + 14, y + 14, card.pill, { fill: PALETTE.ink, color: PALETTE.yellow, h: 22, size: 11 });
        ui.drawText(card.title, padX + 14, y + 44, { size: 22, weight: 900, maxW: contentW - 110 });
        ui.drawText(card.desc, padX + 14, y + 74, { size: 12, weight: 800, color: 'rgba(17,17,17,0.78)', maxW: contentW - 112 });

        let tx = padX + 14;
        card.tags.forEach((tg, i) => {
          const tw = ui.drawPill(tx, y + 100, tg, {
            fill: i === 0 ? PALETTE.white : PALETTE.yellow,
            color: PALETTE.ink,
            stroke: PALETTE.ink,
            strokeWidth: 1.8,
            h: 22,
            size: 11,
          });
          tx += tw + 7;
        });

        // 透明底 Pop PNG 图标（无白底方块）
        const icon = ui.state.icons[card.id];
        if (icon) {
          ctx.drawImage(icon, padX + contentW - 86, y + 28, 74, 74);
        }

        ui.regHit({ x: padX, y, w: contentW, h }, () => {
          ui.vib('light');
          openGame(card.id);
        });

        y += h + gap;
        rowTop = y;
      } else {
        if (halfCol === 0) rowTop = y;
        const cx = padX + halfCol * (halfW + gap);
        const h = 144;
        ui.drawBox(cx, rowTop, halfW, h, { r: 18, fill: card.fill, strokeWidth: 2.6, shadowX: 3, shadowY: 4 });
        ui.drawPill(cx + 12, rowTop + 12, card.pill, { fill: PALETTE.ink, color: PALETTE.white, h: 20, size: 10.5 });
        ui.drawText(card.title, cx + 12, rowTop + 40, { size: 17.5, weight: 900, maxW: halfW - 22 });
        ui.drawText(card.desc, cx + 12, rowTop + 65, { size: 11.5, weight: 800, color: 'rgba(17,17,17,0.78)', maxW: halfW - 22 });

        if (card.tags[0]) {
          ui.drawPill(cx + 12, rowTop + h - 32, card.tags[0], {
            fill: PALETTE.white,
            color: PALETTE.ink,
            stroke: PALETTE.ink,
            strokeWidth: 1.8,
            h: 22,
            size: 10.5,
          });
        }

        const icon = ui.state.icons[card.id];
        if (icon) {
          ctx.drawImage(icon, cx + halfW - 64, rowTop + h - 64, 56, 56);
        }

        ui.regHit({ x: cx, y: rowTop, w: halfW, h }, () => {
          ui.vib('light');
          openGame(card.id);
        });

        halfCol += 1;
        if (halfCol === 2) {
          y = rowTop + h + gap;
          halfCol = 0;
        }
      }
    });

    if (halfCol === 1) y = rowTop + 144 + gap;
    return y + 16;
  }

  function render() {
    ui.resetFrame();
    const padX = ui.state.padX;
    const contentW = ui.state.W - padX * 2;

    if (currentView === 'home') {
      ctx.save();
      ctx.translate(0, -ui.state.scrollY);
      const endY = renderHome();
      ctx.restore();
      ui.finishContent(endY);
    } else {
      const game = games[currentView];
      const topStart = ui.state.safeTop + 62;
      ctx.save();
      ctx.translate(0, -ui.state.scrollY);
      const endY = game.render(topStart, padX, contentW);
      ctx.restore();
      ui.finishContent(endY);
      // 吸顶导航栏盖在滚动内容上方
      ui.drawStickyTopBar(game.title, backHome, game.rightBtn ? game.rightBtn() : null);
    }

    ui.drawNumpadOverlay();
    ui.drawToasts();
    ui.state.dirty = false;
  }

  /* 触控事件绑定（按手指轮盘启用原生多点触控） */
  wx.onTouchStart((e) => {
    if (currentView === 'finger' && !ui.state.numpad && games.finger.onRawTouch(e.touches)) return;
    ui.handleTouchStart(e);
  });
  wx.onTouchMove((e) => {
    if (currentView === 'finger' && !ui.state.numpad && games.finger.onRawTouch(e.touches)) return;
    ui.handleTouchMove(e);
  });
  wx.onTouchEnd((e) => {
    if (currentView === 'finger' && !ui.state.numpad && games.finger.onRawTouch(e.touches)) return;
    ui.handleTouchEnd(e);
  });
  wx.onTouchCancel((e) => {
    if (currentView === 'finger' && !ui.state.numpad && games.finger.onRawTouch([])) return;
    ui.handleTouchEnd(e);
  });

  /* 微信转发分享配置 */
  try {
    if (wx.showShareMenu) wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] });
    if (wx.onShareAppMessage) {
      wx.onShareAppMessage(() => ({
        title: '阿达西一起玩：12款离线聚会小游戏，朋友聚会不冷场！',
      }));
    }
  } catch (e) {}

  /* 60fps 主循环 */
  function loop() {
    const now = Date.now();
    ui.stepScroll();
    if (currentView !== 'home' && games[currentView] && games[currentView].tick) {
      games[currentView].tick(now);
    }
    if (ui.state.dirty || ui.state.toasts.length > 0) {
      render();
    }
    requestAnimationFrame(loop);
  }

  render();
  requestAnimationFrame(loop);

  // 首屏渲染完毕后静默预热微信云开发，消除首次创建房间冷启动超时
  setTimeout(() => {
    if (cloudRoom && cloudRoom.warmupCloud) cloudRoom.warmupCloud();
  }, 80);

  return { ui, games, openGame, backHome, render, getCurrentView: () => currentView };
}

const app = boot();
if (typeof module !== 'undefined' && module.exports) {
  module.exports = app;
}
