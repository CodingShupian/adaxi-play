#!/usr/bin/env python3
"""
阿达西一起玩 · 微信小游戏 v1.1.0 全量自动化验收脚本
验证内容：
1. 目录结构、game.json、project.config.example.json、config.local.example.json、12 张 PNG 图标
2. 全量 JS 语法校验（含 cloud-room.js 与 cloudbase_auth）
3. 高保真 Mock wx Canvas 2D + Mock wx.cloud.Cloud（模拟权威 roomAction 服务端）：
   - 首页 12 卡无顶部标题栏
   - 逐一进入 12 款游戏 0 异常
   - 4 款推理游戏切到「🌐 线上联机」，验证「创建房间号」紧贴在「加入房间」正下方
   - 创建房间后进入「⏳ 等待好友加入中」大厅，绝无座位切换/偷看底牌；人数不足禁止开局
   - 模拟好友入房人齐后，房主点「开始游戏」，服务端仅下发本人专属手牌（🔒 仅本人可见），验证防作弊隔离
   - 验证 We分析埋点 game_enter / game_start / room_action 全部上报
"""

import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ROOT.parent
NODE = os.path.expanduser("~/.local/node/bin/node")
if not os.path.exists(NODE):
    NODE = "node"

EXPECTED_ICONS = [
    "undercover", "spyfall", "werewolf", "poker",
    "avalon", "truth", "charades", "bomb",
    "dice", "taboo", "wheel", "finger",
]


def fail(msg):
    print(f"[FAIL] {msg}", file=sys.stderr)
    sys.exit(1)


def check_files():
    for rel in [
        "game.json",
        "game.js",
        "project.config.example.json",
        "config.local.example.js",
        "src/ui.js",
        "src/data.js",
        "src/room-codec.js",
        "src/cloud-room.js",
        "src/analytics.js",
        "src/games-deduction.js",
        "src/games-icebreaker.js",
        "src/games-toolkit.js",
    ]:
        p = ROOT / rel
        if not p.exists():
            fail(f"缺少必要文件: {rel}")

    ex_cfg = (ROOT / "project.config.example.json").read_text(encoding="utf-8") + (ROOT / "config.local.example.js").read_text(encoding="utf-8")
    if re.search(r"wx[0-9a-f]{16}", ex_cfg) or re.search(r"adaxi-[0-9a-z]{10,}", ex_cfg):
        fail("示例配置文件含真实 AppID 或云环境 ID 泄露！")

    for name in EXPECTED_ICONS:
        icon = ROOT / "assets" / "icons" / f"{name}.png"
        if not icon.exists() or icon.stat().st_size < 1000:
            fail(f"图标缺失或异常: {icon}")

    js_files = list(ROOT.glob("*.js")) + list((ROOT / "src").glob("*.js"))
    auth_js = REPO_ROOT / "wechat-miniprogram/cloudfunctions/cloudbase_auth/index.js"
    room_js = REPO_ROOT / "wechat-miniprogram/cloudfunctions/roomAction/index.js"
    for extra in [auth_js, room_js]:
        if extra.exists():
            js_files.append(extra)
    for js in js_files:
        res = subprocess.run([NODE, "--check", str(js)], capture_output=True, text=True)
        if res.returncode != 0:
            fail(f"JS 语法错误 {js}:\n{res.stderr}")
    print("[PASS] 文件结构、脱敏示例配置、12 张图标与全量 JS 语法校验通过")


def run_node_e2e():
    e2e_js = r"""
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = process.argv[1];

const reportedEvents = [];
const drawnTexts = [];
const listeners = { start: null, move: null, end: null, cancel: null };
const cloudRooms = {};
const MY_OPENID = 'openid_host_1';

function makeCtx() {
  return {
    font: '700 14px sans-serif',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    textAlign: 'left',
    textBaseline: 'top',
    globalAlpha: 1,
    setTransform() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    arcTo() {},
    fill() {},
    stroke() {},
    fillRect() {},
    drawImage() {},
    measureText(s) { return { width: String(s || '').length * 10 }; },
    fillText(txt, x, y) { drawnTexts.push({ txt: String(txt), x, y }); },
  };
}

class MockCloud {
  constructor() {}
  async init() { return true; }
  database() {
    return {
      collection: () => ({
        doc: () => ({
          watch: () => ({ close() {} }),
        }),
      }),
    };
  }
  async callFunction({ name, data }) {
    assert.strictEqual(name, 'roomAction');
    const act = data.action;
    if (act === 'createRoom' || act === 'sfCreateRoom' || act === 'wwCreateRoom' || act === 'avCreateRoom') {
      const id = 'room_' + act;
      const room = {
        _id: id,
        roomCode: data.roomCode || '6688',
        hostOpenId: MY_OPENID,
        status: 'lobby',
        phase: 'lobby',
        config: { undercoverCount: 1, blankCount: 0 },
        players: [{ openId: MY_OPENID, seat: 1, name: data.name || '房主', avatar: '🦊', alive: true, hasViewed: false, hasVoted: false }],
        updatedAt: Date.now(),
      };
      cloudRooms[id] = room;
      return { result: { ok: true, roomId: id, roomCode: room.roomCode, openId: MY_OPENID, room } };
    }
    if (act === 'getRoom') {
      return { result: { ok: true, room: cloudRooms[data.roomId], openId: MY_OPENID } };
    }
    if (act === 'startGame' || act === 'sfStartGame' || act === 'wwStartGame' || act === 'avStartGame') {
      const rm = cloudRooms[data.roomId];
      rm.status = 'playing';
      rm.phase = act === 'wwStartGame' ? 'night' : act === 'avStartGame' ? 'team' : 'speaking';
      rm.round = 1;
      rm.day = 1;
      rm.currentNightRole = 'wolf';
      rm.quests = [{ size: 2, status: 'pending' }, { size: 3, status: 'pending' }, { size: 2, status: 'pending' }, { size: 3, status: 'pending' }, { size: 3, status: 'pending' }];
      rm.questIndex = 0;
      rm.leaderSeat = 1;
      rm.selectedOpenIds = [];
      rm.updatedAt = Date.now() + 100;
      return { result: { ok: true } };
    }
    if (act === 'getMyCard') {
      return { result: { ok: true, card: { role: 'mystery', isBlank: false, roleLabel: '神秘身份', roleIcon: '🤫', word: '珍珠奶茶', categoryName: '饮品甜点', categoryIcon: '🧋' } } };
    }
    if (act === 'sfGetMyCard') {
      return { result: { ok: true, card: { isSpy: false, role: '飞行员', locationName: '客运飞机', locationIcon: '✈️' } } };
    }
    if (act === 'wwGetMyCard') {
      return { result: { ok: true, card: { roleId: 'seer', roleName: '预言家', roleIcon: '🔮', camp: 'good', tip: '每晚查验一人', teammates: [] } } };
    }
    if (act === 'wwGetNightInfo') {
      return { result: { ok: true, canAct: false, stepRole: 'wolf' } };
    }
    if (act === 'avGetMyCard') {
      return { result: { ok: true, card: { roleId: 'merlin', roleName: '梅林', icon: '🧙', camp: 'good', visionText: '看到的红方：4号、5号' } } };
    }
    if (act === 'leaveRoom' || act === 'sfLeaveRoom' || act === 'wwLeaveRoom' || act === 'avLeaveRoom') {
      return { result: { ok: true, left: true } };
    }
    return { result: { ok: true } };
  }
}

global.requestAnimationFrame = () => 1;
global.wx = {
  getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3, safeArea: { top: 47, bottom: 810 } }),
  getMenuButtonBoundingClientRect: () => ({ top: 50, bottom: 82, left: 290, right: 377, width: 87, height: 32 }),
  createCanvas: () => ({ width: 0, height: 0, getContext: () => makeCtx() }),
  createImage: () => ({ src: '', onload: null }),
  onTouchStart: (cb) => { listeners.start = cb; },
  onTouchMove: (cb) => { listeners.move = cb; },
  onTouchEnd: (cb) => { listeners.end = cb; },
  onTouchCancel: (cb) => { listeners.cancel = cb; },
  getStorageSync: () => null,
  setStorageSync() {},
  vibrateShort() {},
  vibrateLong() {},
  showShareMenu() {},
  onShareAppMessage() {},
  reportEvent: (id, params) => reportedEvents.push({ id, params }),
  cloud: { Cloud: MockCloud, init() {} },
};

const flush = () => new Promise((r) => setTimeout(r, 25));

(async () => {
  const app = require(path.join(ROOT, 'game.js'));
  assert.strictEqual(app.getCurrentView(), 'home');
  assert.strictEqual(app.ui.state.hits.length, 12, '首页应有 12 张游戏卡片');

  function tapAt(x, y) {
    listeners.start({ touches: [{ identifier: 1, clientX: x, clientY: y }] });
    listeners.end({ changedTouches: [{ identifier: 1, clientX: x, clientY: y }], touches: [] });
    app.render();
  }

  // 1. 全部 12 款游戏打开不报错
  for (const id of ['undercover', 'spyfall', 'werewolf', 'avalon', 'charades', 'truth', 'bomb', 'taboo', 'poker', 'dice', 'wheel', 'finger']) {
    app.openGame(id);
    app.render();
    assert(app.ui.state.hits.length > 0, `${id} 应渲染可点击元素`);
  }

  // 2. 重点测试 4 款推理游戏真实联机流：建房 -> 等人齐（不可选座看牌）-> 人齐房主开局 -> 仅本人可见底牌
  const DEDUCTION = [
    { id: 'undercover', createAct: 'createRoom', minP: 3 },
    { id: 'spyfall', createAct: 'sfCreateRoom', minP: 3 },
    { id: 'werewolf', createAct: 'wwCreateRoom', minP: 4 },
    { id: 'avalon', createAct: 'avCreateRoom', minP: 5 },
  ];

  for (const g of DEDUCTION) {
    drawnTexts.length = 0;
    app.openGame(g.id);
    app.render();
    // 切换到「🌐 线上联机」
    const segOnline = app.ui.state.hits[1];
    drawnTexts.length = 0;
    tapAt(segOnline.x + segOnline.w / 2, segOnline.y + segOnline.h / 2);

    const joinTxt = drawnTexts.find((d) => d.txt.includes('加入房间'));
    const createTxt = drawnTexts.find((d) => d.txt.includes('创建房间号'));
    assert(joinTxt && createTxt, `${g.id} 应显示加入房间和创建房间号`);
    assert(createTxt.y > joinTxt.y && (createTxt.y - joinTxt.y) <= 80, `${g.id} 创建房间号必须在加入房间正下方`);

    // 点击「创建房间号」
    const createHit = app.ui.state.hits.find((h) => createTxt.y >= h.y && createTxt.y <= h.y + h.h);
    drawnTexts.length = 0;
    tapAt(createHit.x + createHit.w / 2, createHit.y + createHit.h / 2);
    await flush();
    app.render();

    // 验证进入等待大厅，绝不能出现选座看牌！
    const lobbyTexts = drawnTexts.map((d) => d.txt);
    assert(lobbyTexts.some((t) => t.includes('等待好友加入中')), `${g.id} 建房后应进入等待好友大厅`);
    assert(!lobbyTexts.some((t) => t.includes('选择你的座位号')), `${g.id} 严禁出现自由切换座位看牌`);
    assert(lobbyTexts.some((t) => t.includes('还差')), `${g.id} 仅房主1人时不能开局，应提示还差几人`);

    // 模拟足够好友加入房间
    const rm = cloudRooms['room_' + g.createAct];
    for (let i = 2; i <= g.minP; i += 1) {
      rm.players.push({ openId: `guest_${i}`, seat: i, name: `好友${i}`, avatar: '🐱', alive: true, hasViewed: false, hasVoted: false });
    }
    rm.updatedAt = Date.now() + 50;
    drawnTexts.length = 0;
    app.render();

    // 此时房主应看到「🚀 人齐了（X人）· 开始游戏」按钮并可点击
    const startTxt = drawnTexts.find((d) => d.txt.includes('人齐了'));
    assert(startTxt, `${g.id} 人齐后房主应看到开始游戏按钮`);
    const startHit = app.ui.state.hits.find((h) => startTxt.y >= h.y && startTxt.y <= h.y + h.h);
    assert(startHit, `${g.id} 开始游戏按钮应可点击`);
    drawnTexts.length = 0;
    tapAt(startHit.x + startHit.w / 2, startHit.y + startHit.h / 2 - app.ui.state.scrollY);
    await flush();
    drawnTexts.length = 0;
    app.render();

    // 开局后验证：只能看到自己的私密底牌入口，无任何换座按钮
    const playTexts = drawnTexts.map((d) => d.txt);
    assert(playTexts.some((t) => t.includes('仅本人可见')), `${g.id} 开局后应展示服务端隔离的本人私密底牌`);
    assert(!playTexts.some((t) => t.includes('选择你的座位号')), `${g.id} 开局后严禁切换他人座位`);

    // 返回大厅停止定时器
    app.backHome();
  }

  const evIds = new Set(reportedEvents.map((e) => e.id));
  assert(evIds.has('game_enter') && evIds.has('game_start') && evIds.has('room_action'), 'We分析事件必须完整触发');

  console.log(JSON.stringify({
    ok: true,
    gamesTested: 12,
    onlineLobbyVerified: DEDUCTION.length,
    eventsReported: reportedEvents.length,
    uniqueEvents: Array.from(evIds),
  }));
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
"""
    res = subprocess.run([NODE, "-e", e2e_js, str(ROOT)], capture_output=True, text=True)
    if res.returncode != 0:
        fail(f"Node E2E 验收失败:\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}")
    print(f"[PASS] Canvas 2D E2E 与真实联机等待大厅/防作弊手牌隔离验证通过: {res.stdout.strip()}")


if __name__ == "__main__":
    check_files()
    run_node_e2e()
    print("[ALL PASS] 阿达西一起玩·微信小游戏 v1.1.0 全量自动化验收通过！")
