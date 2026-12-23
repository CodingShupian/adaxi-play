/**
 * 推理与阵营专区（4 款游戏）
 * 1. 谁是卧底（含 18 分类 450 词内部词库浏览 + 同屏传玩 + 8 位离线房间码）
 * 2. 间谍危机（30 地点排查 + 8 分钟倒计时 + 同屏传玩 + 6 位离线房间码）
 * 3. 狼人杀法官助手（6/9/12 人板子 + 夜间分步引导 + 同屏传玩 + 6 位离线房间码）
 * 4. 阿瓦隆（5-8 人自动视野 + 5 轮任务投票 + 刺杀梅林 + 同屏传玩 + 6 位离线房间码）
 *
 * 统一交互规范：所有含联机房间码的页面，均将「🔢 创建房间号」统一放置在「🚀 加入房间」按钮正下方，单行不换行。
 */

const WW_PRESETS = [
  { id: '6p', name: '6人速战局', desc: '2狼 · 1预 · 1女 · 2民', roles: ['wolf', 'wolf', 'seer', 'witch', 'villager', 'villager'] },
  { id: '9p', name: '9人经典局', desc: '3狼 · 1预 · 1女 · 1猎 · 3民', roles: ['wolf', 'wolf', 'wolf', 'seer', 'witch', 'hunter', 'villager', 'villager', 'villager'] },
  { id: '12p', name: '12人标准局', desc: '4狼 · 1预 · 1女 · 1猎 · 1白 · 4民', roles: ['wolf', 'wolf', 'wolf', 'wolf', 'seer', 'witch', 'hunter', 'idiot', 'villager', 'villager', 'villager', 'villager'] },
];

const WW_META = {
  wolf: { name: '狼人', icon: '🐺', camp: 'evil', desc: '每晚与队友商议袭击一名玩家，白天伪装好人。' },
  seer: { name: '预言家', icon: '🔮', camp: 'good', desc: '每晚查验一名玩家的阵营（好人 / 狼人）。' },
  witch: { name: '女巫', icon: '🧪', camp: 'good', desc: '拥有一瓶解药与一瓶毒药，全场各限用一次。' },
  hunter: { name: '猎人', icon: '🔫', camp: 'good', desc: '被淘汰时（非毒杀）可开枪带走一名玩家。' },
  idiot: { name: '白痴', icon: '🃏', camp: 'good', desc: '白天被投票放逐时可亮牌免死，失去投票权。' },
  villager: { name: '平民', icon: '🧑', camp: 'good', desc: '没有特殊技能，依靠发言与投票找出狼人。' },
};

const AV_PRESETS = {
  5: { roles: ['merlin', 'percival', 'loyal', 'morgana', 'assassin'], quests: [2, 3, 2, 3, 3], desc: '3蓝(梅林/派西/忠臣) · 2红(莫甘娜/刺客)' },
  6: { roles: ['merlin', 'percival', 'loyal', 'loyal', 'morgana', 'assassin'], quests: [2, 3, 4, 3, 4], desc: '4蓝(梅林/派西/2忠) · 2红(莫甘娜/刺客)' },
  7: { roles: ['merlin', 'percival', 'loyal', 'loyal', 'morgana', 'assassin', 'minion'], quests: [2, 3, 3, 4, 4], desc: '4蓝 · 3红(莫甘娜/刺客/爪牙)' },
  8: { roles: ['merlin', 'percival', 'loyal', 'loyal', 'loyal', 'morgana', 'assassin', 'minion'], quests: [3, 4, 4, 5, 5], desc: '5蓝 · 3红(莫甘娜/刺客/爪牙)' },
};

const AV_ROLES = {
  merlin: ['梅林', '🧙', 'good'],
  percival: ['派西维尔', '🛡️', 'good'],
  loyal: ['亚瑟忠臣', '⚔️', 'good'],
  morgana: ['莫甘娜', '🦹', 'evil'],
  assassin: ['刺客', '🗡️', 'evil'],
  minion: ['红方爪牙', '😈', 'evil'],
};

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

function fmtSec(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function createDeductionGames(ui, data, codec, analytics) {
  const P = ui.PALETTE;

  /* 公共：模式切换（单屏传玩 / 离线房间码） */
  function drawModeSwitch(y, x, w, mode, onChange) {
    ui.drawBox(x, y, w, 52, { r: 16, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
    ui.drawSeg(x + 8, y + 8, w - 16, 36, [
      { value: 'local', label: '📱 同屏传玩' },
      { value: 'room', label: '🔢 离线房间码' },
    ], mode, onChange);
    return y + 64;
  }

  /* 公共：加入房间 + 创建房间号（严格遵守「创建房间号在加入房间正下方」） */
  function drawJoinAndCreateCard(y, x, w, opts) {
    const digits = opts.digits || 6;
    const h = 232;
    ui.drawBox(x, y, w, h, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
    ui.drawText('🔑 加入好友房间（离线免联网）', x + 14, y + 14, { size: 15, weight: 900 });
    ui.drawText(`输入房主屏幕上的 ${digits} 位数字码，各自手机看身份`, x + 14, y + 36, { size: 12, weight: 700, color: P.muted, maxW: w - 28 });

    // 数字码输入框（点击弹内置大键盘）
    const boxY = y + 60;
    const raw = opts.codeVal || '';
    const disp = raw
      ? (digits === 8 && raw.length > 4 ? raw.slice(0, 4) + ' ' + raw.slice(4) : digits === 6 && raw.length > 3 ? raw.slice(0, 3) + ' ' + raw.slice(3) : raw)
      : `点击输入 ${digits} 位数字房间码`;
    ui.drawBox(x + 14, boxY, w - 28, 46, { r: 13, fill: P.cream, strokeWidth: 2, shadowX: 0, shadowY: 0 });
    ui.drawText(disp, x + w / 2, boxY + 23, {
      size: raw ? 21 : 14,
      weight: 900,
      color: raw ? P.ink : P.muted,
      align: 'center',
      baseline: 'middle',
    });
    ui.regHit({ x: x + 14, y: boxY, w: w - 28, h: 46 }, () => {
      ui.vib('light');
      ui.openNumpad(`输入 ${digits} 位房间码`, digits, raw, (val) => {
        opts.onCodeChange(val);
        if (val.length === digits) opts.onJoin(val);
      });
    });

    // 1) 加入房间按钮
    ui.drawBtn(x + 14, boxY + 56, w - 28, 46, '🚀 加入房间', 'ok', () => {
      ui.vib('medium');
      if (!opts.codeVal || opts.codeVal.length < digits) {
        ui.openNumpad(`输入 ${digits} 位房间码`, digits, opts.codeVal || '', (val) => {
          opts.onCodeChange(val);
          if (val.length === digits) opts.onJoin(val);
          else ui.toast(`请输入完整的 ${digits} 位数字房间码`);
        });
      } else {
        opts.onJoin(opts.codeVal);
      }
    }, { size: 15 });

    // 2) 创建房间号按钮（紧贴加入房间正下方，单行不换行）
    ui.drawBtn(x + 14, boxY + 112, w - 28, 46, '🔢 创建房间号', 'main', () => {
      ui.vib('medium');
      opts.onCreate();
    }, { size: 15 });

    return y + h + 14;
  }

  /* 公共：离线房间看牌主界面 */
  function drawOfflineRoom(y, x, w, room, opts) {
    // 顶部房间号展示卡片
    ui.drawBox(x, y, w, 120, { r: 18, fill: P.yellow, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
    ui.drawPill(x + 14, y + 12, '离线同种子房间码', { fill: P.ink, color: P.yellow });
    if (opts.badgeText) {
      ui.drawText(opts.badgeText, x + w - 14, y + 16, { size: 12, weight: 800, align: 'right' });
    }
    ui.drawText(room.formatted, x + w / 2, y + 66, { size: 32, weight: 900, align: 'center', baseline: 'middle' });
    ui.drawText('把这串数字报给朋友，输入后点自己座位号看牌', x + w / 2, y + 100, { size: 11.5, weight: 800, color: P.muted, align: 'center', baseline: 'middle', maxW: w - 24 });
    y += 132;

    // 座位选择区
    const count = room.players.length;
    const cols = count <= 6 ? 3 : 4;
    const rows = Math.ceil(count / cols);
    const cellH = 44;
    const gap = 8;
    const seatBoxH = 52 + rows * (cellH + gap) + 46;
    ui.drawBox(x, y, w, seatBoxH, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
    ui.drawText('🪑 选择你的座位号', x + 14, y + 14, { size: 15, weight: 900 });
    ui.drawText(room.lockedSeat ? `已锁定 ${room.lockedSeat}号` : '点击座位号切换', x + w - 14, y + 16, { size: 12, weight: 800, color: room.lockedSeat ? P.redText : P.muted, align: 'right' });

    const cw = (w - 28 - gap * (cols - 1)) / cols;
    const sy0 = y + 46;
    for (let i = 0; i < count; i += 1) {
      const p = room.players[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = x + 14 + col * (cw + gap);
      const cy = sy0 + row * (cellH + gap);
      const isSelected = room.mySeat === p.seat;
      const isDisabled = room.lockedSeat && room.lockedSeat !== p.seat;
      ui.drawBtn(cx, cy, cw, cellH, `${p.avatar} ${p.seat}号`, isSelected ? 'dark' : 'sec', () => {
        ui.vib('light');
        room.mySeat = p.seat;
        room.revealed = false;
      }, { size: 13, r: 11, shadowX: isSelected ? 2 : 1, shadowY: isSelected ? 3 : 2, disabled: isDisabled });
    }

    const lockY = sy0 + rows * (cellH + gap) + 4;
    ui.drawBtn(
      x + 14,
      lockY,
      w - 28,
      36,
      room.lockedSeat ? `🔓 已防误触锁定 ${room.lockedSeat}号（点此解锁）` : `🔒 锁定 ${room.mySeat}号（防止误点偷看别人）`,
      room.lockedSeat ? 'warn' : 'sec',
      () => {
        ui.vib('light');
        room.lockedSeat = room.lockedSeat ? null : room.mySeat;
      },
      { size: 12.5, r: 11, shadowX: 1, shadowY: 2 }
    );
    y += seatBoxH + 12;

    // 翻牌查看区
    const curPlayer = room.players[room.mySeat - 1] || room.players[0];
    const cardH = 196;
    ui.drawBox(x, y, w, cardH, { r: 20, fill: room.revealed ? P.softYellow : P.ink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
    if (!room.revealed) {
      ui.drawText(`${curPlayer.avatar} ${curPlayer.seat}号玩家的底牌`, x + w / 2, y + 54, { size: 17, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
      ui.drawText('确认周围没人偷看后，点击卡片翻开', x + w / 2, y + 96, { size: 13, weight: 700, color: P.white, align: 'center', baseline: 'middle' });
      ui.drawPill(x + w / 2 - 58, y + 132, '👀 点击翻开看牌', { fill: P.orange, color: P.white, h: 32, size: 13, px: 16 });
    } else {
      opts.drawSecret(curPlayer, x + 16, y + 16, w - 32, cardH - 32);
    }
    ui.regHit({ x, y, w, h: cardH }, () => {
      ui.vib('medium');
      room.revealed = !room.revealed;
    });
    y += cardH + 14;

    // 底部操作按钮组
    if (opts.helperLabel && opts.onHelper) {
      y = ui.drawBtn(x, y, w, 46, opts.helperLabel, 'blue', () => {
        ui.vib('medium');
        opts.onHelper();
      }) + 10;
    }
    const halfW = (w - 10) / 2;
    ui.drawBtn(x, y, halfW, 44, '🎲 换新房间码', 'warn', () => {
      ui.vib('medium');
      opts.onReroll();
    }, { size: 13.5 });
    ui.drawBtn(x + halfW + 10, y, halfW, 44, '↩ 返回设置', 'sec', () => {
      ui.vib('light');
      opts.onExitRoom();
    }, { size: 13.5 });
    return y + 58;
  }

  /* 公共：步进器卡片行 */
  function drawStepperRow(x, y, w, label, sub, val, min, max, onChange) {
    ui.drawText(label, x, y + 2, { size: 14, weight: 900 });
    if (sub) ui.drawText(sub, x, y + 22, { size: 11.5, weight: 700, color: P.muted });
    const bx = x + w - 118;
    ui.drawBtn(bx, y + 2, 34, 34, '−', 'warn', () => {
      if (val > min) { ui.vib('light'); onChange(val - 1); }
    }, { size: 18, r: 10, shadowX: 1, shadowY: 2, disabled: val <= min });
    ui.drawText(String(val), bx + 59, y + 19, { size: 18, weight: 900, align: 'center', baseline: 'middle' });
    ui.drawBtn(bx + 84, y + 2, 34, 34, '+', 'warn', () => {
      if (val < max) { ui.vib('light'); onChange(val + 1); }
    }, { size: 18, r: 10, shadowX: 1, shadowY: 2, disabled: val >= max });
    return y + 48;
  }

  /* =========================================================
   * 1. 谁是卧底
   * ========================================================= */
  const uc = {
    mode: 'local',
    phase: 'setup', // setup | wordbank | room | reveal | play | white_guess | result
    playerCount: 6,
    ucCount: 1,
    blCount: 1,
    catId: '',
    showRole: false,
    joinCode: '',
    room: null,
    // 单屏对局状态
    players: [],
    wordInfo: null,
    revealIdx: 0,
    revealed: false,
    round: 1,
    winner: '',
    winDesc: '',
    peekWord: false,
    wbCatIdx: 0,
  };

  function ucClampCounts() {
    const maxSpecial = Math.max(1, Math.floor((uc.playerCount - 1) / 2));
    if (uc.ucCount + uc.blCount > maxSpecial) {
      uc.blCount = Math.max(0, maxSpecial - uc.ucCount);
      if (uc.ucCount + uc.blCount > maxSpecial) uc.ucCount = Math.max(1, maxSpecial);
    }
    if (uc.ucCount + uc.blCount < 1) uc.ucCount = 1;
  }

  function ucStartLocal() {
    ucClampCounts();
    const res = codec.encodeUndercover({
      playerCount: uc.playerCount,
      ucCount: uc.ucCount,
      blCount: uc.blCount,
      catId: uc.catId,
      showRole: uc.showRole,
    }, data.WORD_CATEGORIES);
    uc.players = res.players;
    uc.wordInfo = res.wordInfo;
    uc.revealIdx = 0;
    uc.revealed = false;
    uc.round = 1;
    uc.winner = '';
    uc.phase = 'reveal';
    ui.state.scrollY = 0;
    analytics.trackStart('undercover', 'local', uc.playerCount);
  }

  function ucCreateRoom() {
    ucClampCounts();
    const res = codec.encodeUndercover({
      playerCount: uc.playerCount,
      ucCount: uc.ucCount,
      blCount: uc.blCount,
      catId: uc.catId,
      showRole: uc.showRole,
    }, data.WORD_CATEGORIES);
    uc.room = Object.assign({ mySeat: 1, lockedSeat: null, revealed: false }, res);
    uc.phase = 'room';
    ui.state.scrollY = 0;
    analytics.trackRoom('undercover', 'create');
    analytics.trackStart('undercover', 'room', uc.playerCount);
  }

  function ucJoinRoom(codeStr) {
    const res = codec.decodeUndercover(codeStr, data.WORD_CATEGORIES);
    if (!res.ok) {
      ui.toast(res.error);
      return;
    }
    uc.room = Object.assign({ mySeat: 1, lockedSeat: null, revealed: false }, res);
    uc.phase = 'room';
    ui.state.scrollY = 0;
    analytics.trackRoom('undercover', 'join');
    analytics.trackStart('undercover', 'room', res.playerCount);
    ui.toast('已进入离线房间，请选择座位看词');
  }

  function ucCheckWinner() {
    const alive = uc.players.filter((p) => p.alive);
    const civ = alive.filter((p) => p.role === 'civilian').length;
    const bad = alive.filter((p) => p.role !== 'civilian').length;
    if (bad === 0) {
      uc.winner = '🎉 平民阵营胜利！';
      uc.winDesc = '所有卧底与白板已被成功投出。';
      uc.phase = 'result';
      analytics.trackFinish('undercover', uc.mode);
      return true;
    }
    if (bad >= civ) {
      uc.winner = '🕵️ 卧底 / 白板阵营胜利！';
      uc.winDesc = '卧底人数已不少于平民，卧底成功潜伏到底！';
      uc.phase = 'result';
      analytics.trackFinish('undercover', uc.mode);
      return true;
    }
    return false;
  }

  const undercover = {
    title: '谁是卧底',
    reset() {
      uc.phase = 'setup';
      uc.room = null;
      uc.peekWord = false;
    },
    rightBtn() {
      if (uc.phase === 'setup') {
        return { label: '📚 词库', fill: P.yellow, onTap: () => { uc.phase = 'wordbank'; ui.state.scrollY = 0; } };
      }
      if (uc.phase === 'wordbank') {
        return { label: '← 返回', fill: P.white, onTap: () => { uc.phase = 'setup'; ui.state.scrollY = 0; } };
      }
      return { label: '重开', fill: P.white, onTap: () => { uc.phase = 'setup'; ui.state.scrollY = 0; } };
    },
    render(y, x, w) {
      if (uc.phase === 'wordbank') {
        // 内部 18 分类词库浏览器
        const cats = data.WORD_CATEGORIES;
        ui.drawBox(x, y, w, 64, { r: 16, fill: P.orange, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText('📚 谁是卧底精选词库', x + 14, y + 12, { size: 16, weight: 900, color: P.white });
        ui.drawText(`18 大主题分类 · 共 450 组高质量词对`, x + 14, y + 36, { size: 12, weight: 800, color: P.yellow });
        y += 76;

        const chips = cats.map((c, idx) => ({ id: idx, label: `${c.icon} ${c.name}`, active: uc.wbCatIdx === idx }));
        const endChipY = ui.drawChipFlow(x, y, w, chips, (it) => { uc.wbCatIdx = it.id; });
        y = endChipY + 14;

        const curCat = cats[uc.wbCatIdx] || cats[0];
        const rowH = 38;
        const boxH = 44 + curCat.pairs.length * rowH + 10;
        ui.drawBox(x, y, w, boxH, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`${curCat.icon} ${curCat.name}（${curCat.pairs.length}组）`, x + 14, y + 14, { size: 15, weight: 900 });
        let ry = y + 44;
        curCat.pairs.forEach((pair, idx) => {
          ui.drawBox(x + 12, ry, w - 24, 32, { r: 10, fill: idx % 2 === 0 ? P.cream : P.white, strokeWidth: 1.5, shadowX: 0, shadowY: 0 });
          ui.drawText(`${idx + 1}.  ${pair[0]}   VS   ${pair[1]}`, x + 22, ry + 16, { size: 13, weight: 800, baseline: 'middle', maxW: w - 44 });
          ry += rowH;
        });
        return y + boxH + 20;
      }

      if (uc.phase === 'setup') {
        y = drawModeSwitch(y, x, w, uc.mode, (val) => { uc.mode = val; });
        if (uc.mode === 'room') {
          y = drawJoinAndCreateCard(y, x, w, {
            digits: 8,
            codeVal: uc.joinCode,
            onCodeChange: (v) => { uc.joinCode = v; },
            onJoin: (v) => ucJoinRoom(v),
            onCreate: () => ucCreateRoom(),
          });
        }

        // 人数与身份设置卡片
        const civCount = uc.playerCount - uc.ucCount - uc.blCount;
        ui.drawBox(x, y, w, 198, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(uc.mode === 'room' ? '👑 房主开局配置（建房前可调）' : '👥 人数与身份配置', x + 14, y + 14, { size: 15, weight: 900 });
        let sy = y + 46;
        sy = drawStepperRow(x + 14, sy, w - 28, '总人数 (3–16人)', `平民 ${civCount} · 卧底 ${uc.ucCount} · 白板 ${uc.blCount}`, uc.playerCount, 3, 16, (v) => { uc.playerCount = v; ucClampCounts(); });
        sy = drawStepperRow(x + 14, sy, w - 28, '🕵️ 卧底人数', '至少 1 名卧底或白板', uc.ucCount, 0, Math.floor((uc.playerCount - 1) / 2), (v) => { uc.ucCount = v; ucClampCounts(); });
        drawStepperRow(x + 14, sy, w - 28, '👻 白板人数', '无词语，被投出可猜平民词翻盘', uc.blCount, 0, Math.floor((uc.playerCount - 1) / 2), (v) => { uc.blCount = v; ucClampCounts(); });
        y += 210;

        // 词库分类选择
        const catItems = [{ id: '', label: '🎲 全部分类随机', active: uc.catId === '' }].concat(
          data.WORD_CATEGORIES.map((c) => ({ id: c.id, label: `${c.icon} ${c.name}`, active: uc.catId === c.id }))
        );
        ui.drawText('📦 词库分类（共 450 组词对）', x + 4, y, { size: 14, weight: 900 });
        y += 26;
        y = ui.drawChipFlow(x, y, w, catItems, (it) => { uc.catId = it.id; }) + 14;

        // 明暗牌切换
        ui.drawBox(x, y, w, 52, { r: 16, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawSeg(x + 8, y + 8, w - 16, 36, [
          { value: false, label: '经典暗牌（推荐）' },
          { value: true, label: '明身份模式' },
        ], uc.showRole, (v) => { uc.showRole = v; });
        y += 66;

        if (uc.mode === 'local') {
          y = ui.drawBtn(x, y, w, 52, '🚀 开始发牌', 'main', () => {
            ui.vib('medium');
            ucStartLocal();
          }, { size: 17 }) + 16;
        }
        return y;
      }

      if (uc.phase === 'room' && uc.room) {
        return drawOfflineRoom(y, x, w, uc.room, {
          badgeText: `${uc.room.playerCount}人 · ${uc.room.ucCount}卧${uc.room.blCount}白`,
          drawSecret(p, sx, sy, sw, sh) {
            ui.drawText(`${p.avatar} ${p.seat}号玩家的词语`, sx + sw / 2, sy + 18, { size: 14, weight: 800, color: P.muted, align: 'center' });
            const mainWord = p.role === 'blank' ? '【你是白板】' : p.word;
            ui.drawText(mainWord, sx + sw / 2, sy + 72, { size: 34, weight: 900, color: p.role === 'blank' ? P.redText : P.ink, align: 'center', baseline: 'middle', maxW: sw });
            const roleText = p.role === 'blank'
              ? '你没有词语，听大家发言猜出平民词！'
              : uc.room.showRole
                ? `身份：${p.role === 'undercover' ? '🕵️ 卧底' : '🛡️ 平民'} · 分类：${uc.room.wordInfo.cat}`
                : `暗牌模式（隐藏身份） · 分类：${uc.room.wordInfo.cat}`;
            ui.drawText(roleText, sx + sw / 2, sy + 122, { size: 12.5, weight: 800, color: P.muted, align: 'center', maxW: sw });
            ui.drawText('🙈 记好后点击卡片隐藏', sx + sw / 2, sy + sh - 16, { size: 12, weight: 900, color: P.orange, align: 'center', baseline: 'middle' });
          },
          helperLabel: '📋 进入本局投票与法官台',
          onHelper() {
            uc.players = uc.room.players.map((p) => Object.assign({}, p, { alive: true }));
            uc.wordInfo = uc.room.wordInfo;
            uc.round = 1;
            uc.phase = 'play';
            ui.state.scrollY = 0;
          },
          onReroll() { ucCreateRoom(); },
          onExitRoom() { uc.phase = 'setup'; ui.state.scrollY = 0; },
        });
      }

      if (uc.phase === 'reveal') {
        const cur = uc.players[uc.revealIdx];
        ui.drawBox(x, y, w, 54, { r: 16, fill: P.yellow, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`传递看词进度：${uc.revealIdx + 1} / ${uc.players.length}`, x + w / 2, y + 27, { size: 16, weight: 900, align: 'center', baseline: 'middle' });
        y += 68;

        const cardH = 240;
        ui.drawBox(x, y, w, cardH, { r: 22, fill: uc.revealed ? P.white : P.ink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        if (!uc.revealed) {
          ui.drawText(`${cur.avatar} 请交给 ${cur.seat}号玩家`, x + w / 2, y + 72, { size: 22, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
          ui.drawText('其他人请回避屏幕，点击下方按钮看词', x + w / 2, y + 120, { size: 13.5, weight: 700, color: P.white, align: 'center', baseline: 'middle' });
          ui.drawBtn(x + 30, y + 162, w - 60, 50, '👀 查看我的词语', 'main', () => {
            ui.vib('medium');
            uc.revealed = true;
          });
        } else {
          ui.drawText(`${cur.avatar} ${cur.seat}号玩家的词语`, x + w / 2, y + 32, { size: 14, weight: 800, color: P.muted, align: 'center' });
          ui.drawText(cur.role === 'blank' ? '【你是白板】' : cur.word, x + w / 2, y + 96, { size: 36, weight: 900, color: cur.role === 'blank' ? P.redText : P.ink, align: 'center', baseline: 'middle', maxW: w - 32 });
          const hint = cur.role === 'blank' ? '听发言假装自己有词，别露馅！' : (uc.showRole ? `身份：${cur.role === 'undercover' ? '卧底' : '平民'}` : `分类：${uc.wordInfo.cat}`);
          ui.drawText(hint, x + w / 2, y + 142, { size: 13, weight: 800, color: P.muted, align: 'center' });
          const nextLabel = uc.revealIdx + 1 < uc.players.length ? `✅ 记住了，传给 ${uc.revealIdx + 2}号` : '🎉 全员看完，开始发言！';
          ui.drawBtn(x + 24, y + 172, w - 48, 48, nextLabel, 'ok', () => {
            ui.vib('medium');
            uc.revealed = false;
            if (uc.revealIdx + 1 < uc.players.length) {
              uc.revealIdx += 1;
            } else {
              uc.phase = 'play';
              ui.state.scrollY = 0;
            }
          });
        }
        return y + cardH + 20;
      }

      if (uc.phase === 'play') {
        ui.drawBox(x, y, w, 74, { r: 16, fill: P.orange, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`🗣️ 第 ${uc.round} 轮发言与投票`, x + 14, y + 14, { size: 17, weight: 900, color: P.white });
        ui.drawText('轮流描述词语后，点击得票最高者将其淘汰', x + 14, y + 42, { size: 12.5, weight: 800, color: P.yellow });
        y += 88;

        const cols = 3;
        const gap = 8;
        const cw = (w - gap * (cols - 1)) / cols;
        const ch = 76;
        uc.players.forEach((p, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const cx = x + col * (cw + gap);
          const cy = y + row * (ch + gap);
          ui.drawBox(cx, cy, cw, ch, {
            r: 14,
            fill: p.alive ? P.white : '#E5E7EB',
            strokeWidth: 2.2,
            shadowX: p.alive ? 2 : 0,
            shadowY: p.alive ? 3 : 0,
          });
          ui.drawText(`${p.avatar} ${p.seat}号`, cx + cw / 2, cy + 24, { size: 15, weight: 900, color: p.alive ? P.ink : P.muted, align: 'center', baseline: 'middle' });
          const st = p.alive ? '点击淘汰' : (p.role === 'undercover' ? '已出局·卧底' : p.role === 'blank' ? '已出局·白板' : '已出局·平民');
          ui.drawText(st, cx + cw / 2, cy + 52, { size: 11.5, weight: 800, color: p.alive ? P.orange : P.redText, align: 'center', baseline: 'middle' });
          if (p.alive) {
            ui.regHit({ x: cx, y: cy, w: cw, h: ch }, () => {
              ui.vib('heavy');
              p.alive = false;
              uc.round += 1;
              if (p.role === 'blank') {
                uc.phase = 'white_guess';
                uc.peekWord = false;
                ui.state.scrollY = 0;
              } else {
                ui.toast(`${p.seat}号出局（${p.role === 'undercover' ? '卧底' : '平民'}）`);
                ucCheckWinner();
              }
            });
          }
        });
        y += Math.ceil(uc.players.length / cols) * (ch + gap) + 14;

        const halfW = (w - 10) / 2;
        ui.drawBtn(x, y, halfW, 46, '🏆 提前揭晓答案', 'warn', () => {
          uc.winner = '📢 本局答案揭晓';
          uc.winDesc = '全体身份与词语已公开。';
          uc.phase = 'result';
          analytics.trackFinish('undercover', uc.mode);
          ui.state.scrollY = 0;
        }, { size: 14 });
        ui.drawBtn(x + halfW + 10, y, halfW, 46, '🔄 再来一局', 'sec', () => {
          uc.phase = 'setup';
          ui.state.scrollY = 0;
        }, { size: 14 });
        return y + 60;
      }

      if (uc.phase === 'white_guess') {
        ui.drawBox(x, y, w, 240, { r: 20, fill: P.yellow, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        ui.drawText('👻 白板出局 · 绝地猜词时刻！', x + w / 2, y + 34, { size: 18, weight: 900, align: 'center', baseline: 'middle' });
        ui.drawText('如果白板能大声说出「平民词」，白板直接反杀获胜！', x + w / 2, y + 74, { size: 13, weight: 800, color: P.muted, align: 'center', maxW: w - 32, wrap: true });
        ui.drawBtn(x + 24, y + 116, w - 48, 46, uc.peekWord ? `平民词：${uc.wordInfo.civWord}` : '👀 按住偷看平民词（裁判核对）', 'dark', null, {
          size: 14,
          onHoldStart: () => { uc.peekWord = true; },
          onHoldEnd: () => { uc.peekWord = false; },
        });
        const halfW = (w - 56) / 2;
        ui.drawBtn(x + 24, y + 176, halfW, 46, '✅ 猜对了！', 'ok', () => {
          uc.winner = '👻 白板绝地翻盘胜利！';
          uc.winDesc = `白板成功猜出平民词「${uc.wordInfo.civWord}」！`;
          uc.phase = 'result';
          analytics.trackFinish('undercover', uc.mode);
        });
        ui.drawBtn(x + 32 + halfW, y + 176, halfW, 46, '❌ 没猜中', 'danger', () => {
          uc.phase = 'play';
          ucCheckWinner();
        });
        return y + 256;
      }

      // result
      ui.drawBox(x, y, w, 134, { r: 20, fill: P.green, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText(uc.winner || '本局结束', x + w / 2, y + 32, { size: 20, weight: 900, align: 'center', baseline: 'middle' });
      ui.drawText(uc.winDesc || '', x + w / 2, y + 62, { size: 13, weight: 800, align: 'center', maxW: w - 30 });
      if (uc.wordInfo) {
        ui.drawText(`平民词：${uc.wordInfo.civWord}   |   卧底词：${uc.wordInfo.ucWord}`, x + w / 2, y + 100, { size: 15, weight: 900, color: P.white, align: 'center', baseline: 'middle', maxW: w - 24 });
      }
      y += 148;

      const boxH = 44 + uc.players.length * 36 + 10;
      ui.drawBox(x, y, w, boxH, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
      ui.drawText('📋 全体玩家复盘', x + 14, y + 14, { size: 15, weight: 900 });
      let ry = y + 44;
      uc.players.forEach((p) => {
        const tag = p.role === 'undercover' ? '🕵️ 卧底' : p.role === 'blank' ? '👻 白板' : '🛡️ 平民';
        ui.drawText(`${p.avatar} ${p.seat}号 · ${tag}`, x + 16, ry + 14, { size: 13.5, weight: 800, baseline: 'middle' });
        ui.drawText(p.word || '（无词）', x + w - 16, ry + 14, { size: 13.5, weight: 900, color: P.orange, align: 'right', baseline: 'middle' });
        ry += 36;
      });
      y += boxH + 14;
      return ui.drawBtn(x, y, w, 50, '🔄 再来一局', 'main', () => { uc.phase = 'setup'; ui.state.scrollY = 0; }) + 16;
    },
  };

  /* =========================================================
   * 2. 间谍危机
   * ========================================================= */
  const sp = {
    mode: 'local',
    phase: 'setup', // setup | room | reveal | play | result
    count: 6,
    joinCode: '',
    room: null,
    loc: null,
    players: [],
    revealIdx: 0,
    revealed: false,
    secLeft: 480,
    running: false,
    lastTick: 0,
    crossed: {},
    subPanel: 'board', // board | guess | accuse
    resultTitle: '',
    resultDesc: '',
  };

  function spStartLocal() {
    const res = codec.encodeSpyfall(sp.count, data.SPYFALL_LOCATIONS);
    sp.loc = res.loc;
    sp.players = res.players;
    sp.revealIdx = 0;
    sp.revealed = false;
    sp.secLeft = 480;
    sp.running = true;
    sp.lastTick = Date.now();
    sp.crossed = {};
    sp.subPanel = 'board';
    sp.phase = 'reveal';
    ui.state.scrollY = 0;
    analytics.trackStart('spyfall', 'local', sp.count);
  }

  function spCreateRoom() {
    const res = codec.encodeSpyfall(sp.count, data.SPYFALL_LOCATIONS);
    sp.room = Object.assign({ mySeat: 1, lockedSeat: null, revealed: false }, res);
    sp.phase = 'room';
    ui.state.scrollY = 0;
    analytics.trackRoom('spyfall', 'create');
    analytics.trackStart('spyfall', 'room', sp.count);
  }

  function spJoinRoom(codeStr) {
    const res = codec.decodeSpyfall(codeStr, data.SPYFALL_LOCATIONS);
    if (!res.ok) { ui.toast(res.error); return; }
    sp.room = Object.assign({ mySeat: 1, lockedSeat: null, revealed: false }, res);
    sp.phase = 'room';
    ui.state.scrollY = 0;
    analytics.trackRoom('spyfall', 'join');
    analytics.trackStart('spyfall', 'room', res.count);
    ui.toast('已进入间谍危机房间');
  }

  const spyfall = {
    title: '间谍危机',
    reset() { sp.phase = 'setup'; sp.running = false; sp.room = null; },
    rightBtn() {
      return sp.phase === 'setup' ? null : { label: '重开', fill: P.white, onTap: () => { sp.phase = 'setup'; sp.running = false; ui.state.scrollY = 0; } };
    },
    tick(now) {
      if (sp.phase === 'play' && sp.running && sp.secLeft > 0) {
        if (!sp.lastTick) sp.lastTick = now;
        if (now - sp.lastTick >= 1000) {
          sp.secLeft = Math.max(0, sp.secLeft - Math.floor((now - sp.lastTick) / 1000));
          sp.lastTick = now;
          ui.state.dirty = true;
          if (sp.secLeft === 0) {
            sp.running = false;
            ui.vib('long');
            ui.toast('⏰ 8 分钟到！请立刻指认间谍！');
          }
        }
      }
    },
    render(y, x, w) {
      if (sp.phase === 'setup') {
        y = drawModeSwitch(y, x, w, sp.mode, (v) => { sp.mode = v; });
        if (sp.mode === 'room') {
          y = drawJoinAndCreateCard(y, x, w, {
            digits: 6,
            codeVal: sp.joinCode,
            onCodeChange: (v) => { sp.joinCode = v; },
            onJoin: (v) => spJoinRoom(v),
            onCreate: () => spCreateRoom(),
          });
        }
        ui.drawBox(x, y, w, 140, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText('🗺️ 30 个精选地点 · 互问抓间谍', x + 14, y + 14, { size: 15, weight: 900 });
        drawStepperRow(x + 14, y + 48, w - 28, '参与人数 (3–12人)', '1 名未知地点的间谍 + 其余本地职员', sp.count, 3, 12, (v) => { sp.count = v; });
        ui.drawText('规则：好人互问找出间谍，间谍猜出地点即可反杀！', x + 14, y + 108, { size: 12, weight: 700, color: P.muted, maxW: w - 28 });
        y += 154;
        if (sp.mode === 'local') {
          y = ui.drawBtn(x, y, w, 52, '🚀 开始发身份', 'main', () => { ui.vib('medium'); spStartLocal(); }, { size: 17 }) + 16;
        }
        return y;
      }

      if (sp.phase === 'room' && sp.room) {
        return drawOfflineRoom(y, x, w, sp.room, {
          badgeText: `${sp.room.count}人局`,
          drawSecret(p, sx, sy, sw, sh) {
            ui.drawText(`${p.avatar} ${p.seat}号的身份`, sx + sw / 2, sy + 18, { size: 14, weight: 800, color: P.muted, align: 'center' });
            if (p.isSpy) {
              ui.drawText('🕵️ 你是间谍！', sx + sw / 2, sy + 72, { size: 30, weight: 900, color: P.redText, align: 'center', baseline: 'middle' });
              ui.drawText('你不知道当前地点，套出线索并猜中地点即可获胜', sx + sw / 2, sy + 120, { size: 12.5, weight: 800, color: P.muted, align: 'center', maxW: sw });
            } else {
              ui.drawText(`${sp.room.loc.icon} ${sp.room.loc.name}`, sx + sw / 2, sy + 68, { size: 30, weight: 900, color: P.ink, align: 'center', baseline: 'middle' });
              ui.drawText(`你的职业身份：${p.role}`, sx + sw / 2, sy + 118, { size: 16, weight: 900, color: P.blue, align: 'center' });
            }
            ui.drawText('🙈 记好后点击卡片隐藏', sx + sw / 2, sy + sh - 16, { size: 12, weight: 900, color: P.orange, align: 'center', baseline: 'middle' });
          },
          helperLabel: '🧭 打开 30 地点排查表与 8 分钟计时',
          onHelper() {
            sp.loc = sp.room.loc;
            sp.players = sp.room.players;
            sp.secLeft = 480;
            sp.running = true;
            sp.lastTick = Date.now();
            sp.crossed = {};
            sp.subPanel = 'board';
            sp.phase = 'play';
            ui.state.scrollY = 0;
          },
          onReroll() { spCreateRoom(); },
          onExitRoom() { sp.phase = 'setup'; ui.state.scrollY = 0; },
        });
      }

      if (sp.phase === 'reveal') {
        const cur = sp.players[sp.revealIdx];
        ui.drawBox(x, y, w, 54, { r: 16, fill: P.blue, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`查看身份：${sp.revealIdx + 1} / ${sp.players.length}`, x + w / 2, y + 27, { size: 16, weight: 900, color: P.white, align: 'center', baseline: 'middle' });
        y += 68;
        const cardH = 240;
        ui.drawBox(x, y, w, cardH, { r: 22, fill: sp.revealed ? P.white : P.ink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        if (!sp.revealed) {
          ui.drawText(`${cur.avatar} 请交给 ${cur.seat}号玩家`, x + w / 2, y + 78, { size: 22, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
          ui.drawBtn(x + 30, y + 158, w - 60, 50, '👀 查看地点与职业', 'main', () => { ui.vib('medium'); sp.revealed = true; });
        } else {
          if (cur.isSpy) {
            ui.drawText('🕵️ 你是间谍！', x + w / 2, y + 72, { size: 32, weight: 900, color: P.redText, align: 'center', baseline: 'middle' });
            ui.drawText('你不知道当前地点，小心伪装！', x + w / 2, y + 124, { size: 14, weight: 800, color: P.muted, align: 'center' });
          } else {
            ui.drawText(`${sp.loc.icon} ${sp.loc.name}`, x + w / 2, y + 66, { size: 32, weight: 900, align: 'center', baseline: 'middle' });
            ui.drawText(`职业：${cur.role}`, x + w / 2, y + 120, { size: 17, weight: 900, color: P.blue, align: 'center' });
          }
          const lbl = sp.revealIdx + 1 < sp.players.length ? `✅ 记住了，传给 ${sp.revealIdx + 2}号` : '⏱️ 开始 8 分钟互问！';
          ui.drawBtn(x + 24, y + 170, w - 48, 48, lbl, 'ok', () => {
            ui.vib('medium');
            sp.revealed = false;
            if (sp.revealIdx + 1 < sp.players.length) sp.revealIdx += 1;
            else { sp.phase = 'play'; sp.running = true; sp.lastTick = Date.now(); ui.state.scrollY = 0; }
          });
        }
        return y + cardH + 20;
      }

      if (sp.phase === 'play') {
        ui.drawBox(x, y, w, 92, { r: 18, fill: P.blue, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(fmtSec(sp.secLeft), x + 20, y + 46, { size: 34, weight: 900, color: P.white, baseline: 'middle' });
        ui.drawBtn(x + w - 114, y + 24, 100, 44, sp.running ? '⏸ 暂停' : '▶ 继续', 'warn', () => {
          sp.running = !sp.running;
          sp.lastTick = Date.now();
        }, { size: 14 });
        y += 106;

        ui.drawSeg(x, y, w, 40, [
          { value: 'board', label: '🗺️ 排查地点' },
          { value: 'guess', label: '🕵️ 间谍猜地' },
          { value: 'accuse', label: '🗳️ 指认间谍' },
        ], sp.subPanel, (v) => { sp.subPanel = v; });
        y += 52;

        if (sp.subPanel === 'board') {
          ui.drawText('点击地点可划掉排除（所有玩家均可公开查看）', x + 2, y, { size: 12, weight: 700, color: P.muted });
          y += 22;
          const items = data.SPYFALL_LOCATIONS.map((l) => ({
            id: l.name,
            label: `${l.icon} ${l.name}`,
            crossed: Boolean(sp.crossed[l.name]),
          }));
          y = ui.drawChipFlow(x, y, w, items, (it) => { sp.crossed[it.id] = !sp.crossed[it.id]; }) + 16;
        } else if (sp.subPanel === 'guess') {
          ui.drawText('🕵️ 间谍公开亮身份并指认当前地点（一次机会）：', x + 2, y, { size: 13, weight: 900, color: P.redText });
          y += 24;
          const items = data.SPYFALL_LOCATIONS.map((l) => ({ id: l.name, label: `${l.icon} ${l.name}` }));
          y = ui.drawChipFlow(x, y, w, items, (it) => {
            sp.running = false;
            const win = it.id === sp.loc.name;
            sp.resultTitle = win ? '🕵️ 间谍猜中地点，反杀胜利！' : '🎉 间谍猜错了，好人阵营胜利！';
            sp.resultDesc = `间谍猜测「${it.id}」，正确地点是「${sp.loc.icon} ${sp.loc.name}」。`;
            sp.phase = 'result';
            analytics.trackFinish('spyfall', sp.mode);
            ui.state.scrollY = 0;
          }) + 16;
        } else {
          ui.drawText('🗳️ 全员讨论后，点击你认为是间谍的座位号：', x + 2, y, { size: 13, weight: 900 });
          y += 26;
          const cols = 3;
          const gap = 8;
          const cw = (w - gap * 2) / 3;
          sp.players.forEach((p, idx) => {
            const col = idx % 3;
            const row = Math.floor(idx / 3);
            ui.drawBtn(x + col * (cw + gap), y + row * 56, cw, 48, `${p.avatar} ${p.seat}号`, 'sec', () => {
              sp.running = false;
              sp.resultTitle = p.isSpy ? '🎉 抓到间谍！好人阵营胜利！' : '🕵️ 投错好人！间谍潜伏胜利！';
              const realSpy = sp.players.find((k) => k.isSpy);
              sp.resultDesc = `真正的间谍是 ${realSpy.seat}号，地点是「${sp.loc.icon} ${sp.loc.name}」。`;
              sp.phase = 'result';
              analytics.trackFinish('spyfall', sp.mode);
              ui.state.scrollY = 0;
            }, { size: 14 });
          });
          y += Math.ceil(sp.players.length / 3) * 56 + 16;
        }
        return y;
      }

      // result
      ui.drawBox(x, y, w, 148, { r: 20, fill: P.green, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText(sp.resultTitle, x + w / 2, y + 36, { size: 18, weight: 900, align: 'center', baseline: 'middle', maxW: w - 24 });
      ui.drawText(sp.resultDesc, x + w / 2, y + 86, { size: 14, weight: 800, color: P.white, align: 'center', maxW: w - 32, wrap: true });
      y += 164;
      return ui.drawBtn(x, y, w, 50, '🔄 再来一局', 'main', () => { sp.phase = 'setup'; ui.state.scrollY = 0; }) + 16;
    },
  };

  /* =========================================================
   * 3. 狼人杀法官助手
   * ========================================================= */
  const ww = {
    mode: 'local',
    phase: 'setup', // setup | room | reveal | night | day | result
    presetIdx: 1,
    joinCode: '',
    room: null,
    players: [],
    revealIdx: 0,
    revealed: false,
    nightNum: 1,
    wolfTarget: null,
    witchSaveUsed: false,
    witchPoisonUsed: false,
    witchSavedThisNight: false,
    witchPoisonTarget: null,
    seerCheckSeat: null,
    lastDeaths: [],
    judgePeek: false,
    winner: '',
  };

  function wwStartLocal() {
    const res = codec.encodeWerewolf(ww.presetIdx, WW_PRESETS, WW_META);
    ww.players = res.players;
    ww.revealIdx = 0;
    ww.revealed = false;
    ww.nightNum = 1;
    ww.witchSaveUsed = false;
    ww.witchPoisonUsed = false;
    ww.wolfTarget = null;
    ww.witchSavedThisNight = false;
    ww.witchPoisonTarget = null;
    ww.seerCheckSeat = null;
    ww.lastDeaths = [];
    ww.judgePeek = false;
    ww.phase = 'reveal';
    ui.state.scrollY = 0;
    analytics.trackStart('werewolf', 'local', ww.players.length);
  }

  function wwCreateRoom() {
    const res = codec.encodeWerewolf(ww.presetIdx, WW_PRESETS, WW_META);
    ww.room = Object.assign({ mySeat: 1, lockedSeat: null, revealed: false }, res);
    ww.phase = 'room';
    ui.state.scrollY = 0;
    analytics.trackRoom('werewolf', 'create');
    analytics.trackStart('werewolf', 'room', res.players.length);
  }

  function wwJoinRoom(codeStr) {
    const res = codec.decodeWerewolf(codeStr, WW_PRESETS, WW_META);
    if (!res.ok) { ui.toast(res.error); return; }
    ww.room = Object.assign({ mySeat: 1, lockedSeat: null, revealed: false }, res);
    ww.phase = 'room';
    ui.state.scrollY = 0;
    analytics.trackRoom('werewolf', 'join');
    analytics.trackStart('werewolf', 'room', res.players.length);
    ui.toast('已进入狼人杀房间');
  }

  function wwCheckWin() {
    const alive = ww.players.filter((p) => p.alive);
    const wolves = alive.filter((p) => p.camp === 'evil').length;
    const goods = alive.length - wolves;
    if (wolves === 0) {
      ww.winner = '🎉 好人阵营胜利！所有狼人已出局！';
      ww.phase = 'result';
      analytics.trackFinish('werewolf', ww.mode);
      return true;
    }
    if (wolves >= goods) {
      ww.winner = '🐺 狼人阵营胜利！狼人数量已达屠边条件！';
      ww.phase = 'result';
      analytics.trackFinish('werewolf', ww.mode);
      return true;
    }
    return false;
  }

  const werewolf = {
    title: '狼人杀法官助手',
    reset() { ww.phase = 'setup'; ww.room = null; },
    rightBtn() {
      return ww.phase === 'setup' ? null : { label: '重开', fill: P.white, onTap: () => { ww.phase = 'setup'; ui.state.scrollY = 0; } };
    },
    render(y, x, w) {
      if (ww.phase === 'setup') {
        y = drawModeSwitch(y, x, w, ww.mode, (v) => { ww.mode = v; });
        if (ww.mode === 'room') {
          y = drawJoinAndCreateCard(y, x, w, {
            digits: 6,
            codeVal: ww.joinCode,
            onCodeChange: (v) => { ww.joinCode = v; },
            onJoin: (v) => wwJoinRoom(v),
            onCreate: () => wwCreateRoom(),
          });
        }
        ui.drawText('🐺 选择板子配置', x + 4, y, { size: 15, weight: 900 });
        y += 26;
        WW_PRESETS.forEach((pre, idx) => {
          const on = ww.presetIdx === idx;
          ui.drawBox(x, y, w, 66, { r: 16, fill: on ? P.purple : P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
          ui.drawText(pre.name, x + 16, y + 14, { size: 16, weight: 900, color: on ? P.white : P.ink });
          ui.drawText(pre.desc, x + 16, y + 38, { size: 12.5, weight: 800, color: on ? P.yellow : P.muted });
          if (on) ui.drawPill(x + w - 72, y + 20, '已选', { fill: P.ink, color: P.yellow });
          ui.regHit({ x, y, w, h: 66 }, () => { ui.vib('light'); ww.presetIdx = idx; });
          y += 78;
        });
        if (ww.mode === 'local') {
          y = ui.drawBtn(x, y, w, 52, '🚀 开始发身份', 'main', () => { ui.vib('medium'); wwStartLocal(); }, { size: 17 }) + 16;
        }
        return y;
      }

      if (ww.phase === 'room' && ww.room) {
        return drawOfflineRoom(y, x, w, ww.room, {
          badgeText: ww.room.presetName,
          drawSecret(p, sx, sy, sw, sh) {
            ui.drawText(`${p.avatar} ${p.seat}号身份牌`, sx + sw / 2, sy + 18, { size: 14, weight: 800, color: P.muted, align: 'center' });
            ui.drawText(`${p.icon} ${p.name}`, sx + sw / 2, sy + 68, { size: 32, weight: 900, color: p.camp === 'evil' ? P.redText : P.ink, align: 'center', baseline: 'middle' });
            ui.drawText(p.desc, sx + sw / 2, sy + 114, { size: 12.5, weight: 800, color: P.muted, align: 'center', maxW: sw - 8, wrap: true });
            ui.drawText('🙈 记好后点击卡片隐藏', sx + sw / 2, sy + sh - 16, { size: 12, weight: 900, color: P.orange, align: 'center', baseline: 'middle' });
          },
          helperLabel: '🌙 进入法官黑夜分步流程台',
          onHelper() {
            ww.players = ww.room.players.map((p) => Object.assign({}, p, { alive: true }));
            ww.nightNum = 1;
            ww.witchSaveUsed = false;
            ww.witchPoisonUsed = false;
            ww.wolfTarget = null;
            ww.witchSavedThisNight = false;
            ww.witchPoisonTarget = null;
            ww.seerCheckSeat = null;
            ww.phase = 'night';
            ui.state.scrollY = 0;
          },
          onReroll() { wwCreateRoom(); },
          onExitRoom() { ww.phase = 'setup'; ui.state.scrollY = 0; },
        });
      }

      if (ww.phase === 'reveal') {
        const cur = ww.players[ww.revealIdx];
        ui.drawBox(x, y, w, 54, { r: 16, fill: P.purple, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`传递看牌：${ww.revealIdx + 1} / ${ww.players.length}`, x + w / 2, y + 27, { size: 16, weight: 900, color: P.white, align: 'center', baseline: 'middle' });
        y += 68;
        const cardH = 240;
        ui.drawBox(x, y, w, cardH, { r: 22, fill: ww.revealed ? P.white : P.ink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        if (!ww.revealed) {
          ui.drawText(`${cur.avatar} 请交给 ${cur.seat}号玩家`, x + w / 2, y + 78, { size: 22, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
          ui.drawBtn(x + 30, y + 158, w - 60, 50, '👀 查看身份牌', 'main', () => { ui.vib('medium'); ww.revealed = true; });
        } else {
          ui.drawText(`${cur.icon} ${cur.name}`, x + w / 2, y + 66, { size: 32, weight: 900, color: cur.camp === 'evil' ? P.redText : P.ink, align: 'center', baseline: 'middle' });
          ui.drawText(cur.desc, x + w / 2, y + 114, { size: 13, weight: 800, color: P.muted, align: 'center', maxW: w - 40, wrap: true });
          const lbl = ww.revealIdx + 1 < ww.players.length ? `✅ 传给 ${ww.revealIdx + 2}号` : '🌙 天黑请闭眼（交法官）';
          ui.drawBtn(x + 24, y + 170, w - 48, 48, lbl, 'ok', () => {
            ui.vib('medium');
            ww.revealed = false;
            if (ww.revealIdx + 1 < ww.players.length) ww.revealIdx += 1;
            else { ww.phase = 'night'; ui.state.scrollY = 0; }
          });
        }
        return y + cardH + 20;
      }

      if (ww.phase === 'night') {
        const alive = ww.players.filter((p) => p.alive);
        ui.drawBox(x, y, w, 66, { r: 16, fill: P.ink, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`🌙 第 ${ww.nightNum} 夜 · 法官控制台`, x + 14, y + 12, { size: 16, weight: 900, color: P.yellow });
        ui.drawText('按步骤口播引导，点选各角色夜间行动', x + 14, y + 38, { size: 12, weight: 700, color: P.white });
        y += 78;

        // 步骤 1：狼人刀人
        ui.drawText(`1. 🐺 狼人睁眼（当前目标：${ww.wolfTarget ? ww.wolfTarget + '号' : '空刀'}）`, x + 2, y, { size: 13.5, weight: 900 });
        y += 24;
        y = ui.drawChipFlow(x, y, w, alive.map((p) => ({ id: p.seat, label: `${p.seat}号`, active: ww.wolfTarget === p.seat })), (it) => {
          ww.wolfTarget = ww.wolfTarget === it.id ? null : it.id;
        }) + 14;

        // 步骤 2：女巫用药
        ui.drawText(`2. 🧪 女巫睁眼（解药${ww.witchSaveUsed ? '已用' : '可用'} · 毒药${ww.witchPoisonUsed ? '已用' : '可用'}）`, x + 2, y, { size: 13.5, weight: 900 });
        y += 24;
        if (!ww.witchSaveUsed && ww.wolfTarget) {
          y = ui.drawBtn(x, y, w, 40, ww.witchSavedThisNight ? `✅ 已用解药救 ${ww.wolfTarget}号（点此取消）` : `💚 使用解药救活 ${ww.wolfTarget}号`, ww.witchSavedThisNight ? 'ok' : 'sec', () => {
            ww.witchSavedThisNight = !ww.witchSavedThisNight;
          }, { size: 13 }) + 10;
        }
        if (!ww.witchPoisonUsed) {
          ui.drawText(`毒药目标：${ww.witchPoisonTarget ? ww.witchPoisonTarget + '号' : '不使用'}`, x + 2, y, { size: 12, weight: 800, color: P.muted });
          y += 20;
          y = ui.drawChipFlow(x, y, w, alive.map((p) => ({ id: p.seat, label: `毒${p.seat}号`, active: ww.witchPoisonTarget === p.seat })), (it) => {
            ww.witchPoisonTarget = ww.witchPoisonTarget === it.id ? null : it.id;
          }) + 14;
        }

        // 步骤 3：预言家查验
        ui.drawText('3. 🔮 预言家查验（点选查看阵营）：', x + 2, y, { size: 13.5, weight: 900 });
        y += 24;
        y = ui.drawChipFlow(x, y, w, alive.map((p) => ({ id: p.seat, label: `验${p.seat}号`, active: ww.seerCheckSeat === p.seat })), (it) => {
          ww.seerCheckSeat = it.id;
        }) + 8;
        if (ww.seerCheckSeat) {
          const target = ww.players.find((p) => p.seat === ww.seerCheckSeat);
          ui.drawBox(x, y, w, 38, { r: 12, fill: target && target.camp === 'evil' ? P.pink : P.green, strokeWidth: 2, shadowX: 0, shadowY: 0 });
          ui.drawText(`查验结果：${ww.seerCheckSeat}号 是 ${target && target.camp === 'evil' ? '🐺 狼人阵营' : '🛡️ 好人阵营'}`, x + w / 2, y + 19, { size: 13.5, weight: 900, color: target && target.camp === 'evil' ? P.white : P.ink, align: 'center', baseline: 'middle' });
          y += 48;
        }

        return ui.drawBtn(x, y + 4, w, 50, '☀️ 天亮了 · 结算昨夜', 'main', () => {
          ui.vib('heavy');
          const dead = [];
          if (ww.wolfTarget && !ww.witchSavedThisNight) dead.push(ww.wolfTarget);
          if (ww.witchSavedThisNight) ww.witchSaveUsed = true;
          if (ww.witchPoisonTarget) {
            ww.witchPoisonUsed = true;
            if (dead.indexOf(ww.witchPoisonTarget) < 0) dead.push(ww.witchPoisonTarget);
          }
          dead.forEach((seat) => {
            const pl = ww.players.find((p) => p.seat === seat);
            if (pl) pl.alive = false;
          });
          ww.lastDeaths = dead;
          ww.wolfTarget = null;
          ww.witchSavedThisNight = false;
          ww.witchPoisonTarget = null;
          ww.seerCheckSeat = null;
          if (!wwCheckWin()) {
            ww.phase = 'day';
            ui.state.scrollY = 0;
          }
        }, { size: 16 }) + 16;
      }

      if (ww.phase === 'day') {
        const msg = ww.lastDeaths.length ? `☠️ 昨夜出局：${ww.lastDeaths.map((s) => s + '号').join('、')}` : '🕊️ 昨夜是平安夜，无人出局！';
        ui.drawBox(x, y, w, 68, { r: 16, fill: P.yellow, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`☀️ 第 ${ww.nightNum} 天 · 发言与放逐`, x + 14, y + 12, { size: 16, weight: 900 });
        ui.drawText(msg, x + 14, y + 38, { size: 13, weight: 800, color: P.redText });
        y += 82;

        const cols = 3;
        const gap = 8;
        const cw = (w - gap * 2) / 3;
        const ch = 72;
        ww.players.forEach((p, idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          const cx = x + col * (cw + gap);
          const cy = y + row * (ch + gap);
          ui.drawBox(cx, cy, cw, ch, { r: 14, fill: p.alive ? P.white : '#E5E7EB', strokeWidth: 2, shadowX: p.alive ? 2 : 0, shadowY: p.alive ? 3 : 0 });
          ui.drawText(`${p.avatar} ${p.seat}号`, cx + cw / 2, cy + 22, { size: 14, weight: 900, color: p.alive ? P.ink : P.muted, align: 'center', baseline: 'middle' });
          const sub = ww.judgePeek ? `${p.icon}${p.name}` : (p.alive ? '点此放逐' : '已出局');
          ui.drawText(sub, cx + cw / 2, cy + 48, { size: 11.5, weight: 800, color: p.alive ? P.orange : P.muted, align: 'center', baseline: 'middle' });
          if (p.alive) {
            ui.regHit({ x: cx, y: cy, w: cw, h: ch }, () => {
              ui.vib('heavy');
              p.alive = false;
              ui.toast(`${p.seat}号被投票放逐`);
              wwCheckWin();
            });
          }
        });
        y += Math.ceil(ww.players.length / 3) * (ch + gap) + 14;

        const halfW = (w - 10) / 2;
        ui.drawBtn(x, y, halfW, 46, ww.judgePeek ? '🙈 隐藏底牌' : '👁️ 法官看底牌', 'sec', () => { ww.judgePeek = !ww.judgePeek; }, { size: 13.5 });
        ui.drawBtn(x + halfW + 10, y, halfW, 46, '🌙 进入下一夜', 'dark', () => { ww.nightNum += 1; ww.phase = 'night'; ui.state.scrollY = 0; }, { size: 13.5 });
        return y + 60;
      }

      // result
      ui.drawBox(x, y, w, 92, { r: 20, fill: P.green, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText(ww.winner, x + w / 2, y + 46, { size: 17, weight: 900, align: 'center', baseline: 'middle', maxW: w - 24, wrap: true });
      y += 108;
      const boxH = 44 + ww.players.length * 34 + 10;
      ui.drawBox(x, y, w, boxH, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
      ui.drawText('📋 全体底牌复盘', x + 14, y + 14, { size: 15, weight: 900 });
      ww.players.forEach((p, idx) => {
        const ry = y + 44 + idx * 34;
        ui.drawText(`${p.avatar} ${p.seat}号 · ${p.icon} ${p.name}`, x + 16, ry + 14, { size: 13.5, weight: 800, baseline: 'middle' });
        ui.drawText(p.alive ? '存活' : '出局', x + w - 16, ry + 14, { size: 12.5, weight: 800, color: p.alive ? P.green : P.muted, align: 'right', baseline: 'middle' });
      });
      y += boxH + 14;
      return ui.drawBtn(x, y, w, 50, '🔄 再来一局', 'main', () => { ww.phase = 'setup'; ui.state.scrollY = 0; }) + 16;
    },
  };

  /* =========================================================
   * 4. 阿瓦隆
   * ========================================================= */
  const av = {
    mode: 'local',
    phase: 'setup', // setup | room | reveal | quest | vote | assassinate | result
    count: 6,
    joinCode: '',
    room: null,
    players: [],
    quests: [],
    qIdx: 0,
    revealIdx: 0,
    revealed: false,
    team: [],
    voteIdx: 0,
    fails: 0,
    winner: '',
    winDesc: '',
  };

  function avStartLocal() {
    const res = codec.encodeAvalon(av.count, AV_PRESETS, AV_ROLES);
    av.players = res.players;
    av.quests = res.quests;
    av.qIdx = 0;
    av.revealIdx = 0;
    av.revealed = false;
    av.team = [];
    av.phase = 'reveal';
    ui.state.scrollY = 0;
    analytics.trackStart('avalon', 'local', av.count);
  }

  function avCreateRoom() {
    const res = codec.encodeAvalon(av.count, AV_PRESETS, AV_ROLES);
    av.room = Object.assign({ mySeat: 1, lockedSeat: null, revealed: false }, res);
    av.phase = 'room';
    ui.state.scrollY = 0;
    analytics.trackRoom('avalon', 'create');
    analytics.trackStart('avalon', 'room', av.count);
  }

  function avJoinRoom(codeStr) {
    const res = codec.decodeAvalon(codeStr, AV_PRESETS, AV_ROLES);
    if (!res.ok) { ui.toast(res.error); return; }
    av.room = Object.assign({ mySeat: 1, lockedSeat: null, revealed: false }, res);
    av.phase = 'room';
    ui.state.scrollY = 0;
    analytics.trackRoom('avalon', 'join');
    analytics.trackStart('avalon', 'room', res.count);
    ui.toast('已进入阿瓦隆房间');
  }

  const avalon = {
    title: '阿瓦隆',
    reset() { av.phase = 'setup'; av.room = null; },
    rightBtn() {
      return av.phase === 'setup' ? null : { label: '重开', fill: P.white, onTap: () => { av.phase = 'setup'; ui.state.scrollY = 0; } };
    },
    render(y, x, w) {
      if (av.phase === 'setup') {
        y = drawModeSwitch(y, x, w, av.mode, (v) => { av.mode = v; });
        if (av.mode === 'room') {
          y = drawJoinAndCreateCard(y, x, w, {
            digits: 6,
            codeVal: av.joinCode,
            onCodeChange: (v) => { av.joinCode = v; },
            onJoin: (v) => avJoinRoom(v),
            onCreate: () => avCreateRoom(),
          });
        }
        const pre = AV_PRESETS[av.count];
        ui.drawBox(x, y, w, 148, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText('🛡️ 自动分配夜晚视野 · 全员不淘汰', x + 14, y + 14, { size: 15, weight: 900 });
        drawStepperRow(x + 14, y + 48, w - 28, '参与人数 (5–8人)', pre.desc, av.count, 5, 8, (v) => { av.count = v; });
        ui.drawText(`5 轮发车人数：${pre.quests.join(' - ')}`, x + 14, y + 114, { size: 12.5, weight: 800, color: P.blue });
        y += 162;
        if (av.mode === 'local') {
          y = ui.drawBtn(x, y, w, 52, '🚀 开始发身份与视野', 'main', () => { ui.vib('medium'); avStartLocal(); }, { size: 17 }) + 16;
        }
        return y;
      }

      if (av.phase === 'room' && av.room) {
        return drawOfflineRoom(y, x, w, av.room, {
          badgeText: `${av.room.count}人局`,
          drawSecret(p, sx, sy, sw, sh) {
            ui.drawText(`${p.avatar} ${p.seat}号的身份与夜晚视野`, sx + sw / 2, sy + 18, { size: 13.5, weight: 800, color: P.muted, align: 'center' });
            ui.drawText(`${p.icon} ${p.name}`, sx + sw / 2, sy + 64, { size: 30, weight: 900, color: p.camp === 'evil' ? P.redText : P.blue, align: 'center', baseline: 'middle' });
            ui.drawText(p.vis, sx + sw / 2, sy + 108, { size: 13, weight: 900, color: P.ink, align: 'center', maxW: sw - 8, wrap: true });
            ui.drawText('🙈 记好后点击卡片隐藏', sx + sw / 2, sy + sh - 16, { size: 12, weight: 900, color: P.orange, align: 'center', baseline: 'middle' });
          },
          helperLabel: '🛡️ 进入 5 轮任务发车与秘密投票台',
          onHelper() {
            av.players = av.room.players;
            av.quests = av.room.quests.map((q) => Object.assign({}, q, { st: 'pending' }));
            av.qIdx = 0;
            av.team = [];
            av.phase = 'quest';
            ui.state.scrollY = 0;
          },
          onReroll() { avCreateRoom(); },
          onExitRoom() { av.phase = 'setup'; ui.state.scrollY = 0; },
        });
      }

      if (av.phase === 'reveal') {
        const cur = av.players[av.revealIdx];
        ui.drawBox(x, y, w, 54, { r: 16, fill: P.yellow, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`传递看牌：${av.revealIdx + 1} / ${av.players.length}`, x + w / 2, y + 27, { size: 16, weight: 900, align: 'center', baseline: 'middle' });
        y += 68;
        const cardH = 246;
        ui.drawBox(x, y, w, cardH, { r: 22, fill: av.revealed ? P.white : P.ink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        if (!av.revealed) {
          ui.drawText(`${cur.avatar} 请交给 ${cur.seat}号玩家`, x + w / 2, y + 80, { size: 22, weight: 900, color: P.yellow, align: 'center', baseline: 'middle' });
          ui.drawBtn(x + 30, y + 160, w - 60, 50, '👀 查看身份与视野', 'main', () => { ui.vib('medium'); av.revealed = true; });
        } else {
          ui.drawText(`${cur.icon} ${cur.name}`, x + w / 2, y + 60, { size: 30, weight: 900, color: cur.camp === 'evil' ? P.redText : P.blue, align: 'center', baseline: 'middle' });
          ui.drawText(cur.vis, x + w / 2, y + 108, { size: 13.5, weight: 900, align: 'center', maxW: w - 40, wrap: true });
          const lbl = av.revealIdx + 1 < av.players.length ? `✅ 传给 ${av.revealIdx + 2}号` : '🛡️ 开始 5 轮任务！';
          ui.drawBtn(x + 24, y + 174, w - 48, 48, lbl, 'ok', () => {
            ui.vib('medium');
            av.revealed = false;
            if (av.revealIdx + 1 < av.players.length) av.revealIdx += 1;
            else { av.phase = 'quest'; ui.state.scrollY = 0; }
          });
        }
        return y + cardH + 20;
      }

      if (av.phase === 'quest') {
        const curQ = av.quests[av.qIdx];
        // 5 轮战绩球
        ui.drawBox(x, y, w, 86, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
        ui.drawText(`🛡️ 第 ${av.qIdx + 1} 轮任务（需选派 ${curQ.sz} 人出征）`, x + 14, y + 12, { size: 14.5, weight: 900 });
        const qw = (w - 28 - 32) / 5;
        av.quests.forEach((q, i) => {
          const qx = x + 14 + i * (qw + 8);
          const fill = q.st === 'good' ? P.blue : q.st === 'evil' ? P.pink : (i === av.qIdx ? P.yellow : P.cream);
          ui.drawBox(qx, y + 40, qw, 34, { r: 10, fill, strokeWidth: 2, shadowX: 0, shadowY: 0 });
          ui.drawText(q.st === 'good' ? '蓝胜' : q.st === 'evil' ? '红胜' : `${q.sz}人`, qx + qw / 2, y + 57, {
            size: 12,
            weight: 900,
            color: q.st === 'pending' ? P.ink : P.white,
            align: 'center',
            baseline: 'middle',
          });
        });
        y += 100;

        ui.drawText(`点选本轮出征队员（已选 ${av.team.length} / ${curQ.sz}）：`, x + 2, y, { size: 13.5, weight: 900 });
        y += 26;
        const cols = 3;
        const gap = 8;
        const cw = (w - gap * 2) / 3;
        av.players.forEach((p, idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          const on = av.team.indexOf(p.seat) >= 0;
          ui.drawBtn(x + col * (cw + gap), y + row * 56, cw, 48, `${p.avatar} ${p.seat}号`, on ? 'blue' : 'sec', () => {
            ui.vib('light');
            const pos = av.team.indexOf(p.seat);
            if (pos >= 0) av.team.splice(pos, 1);
            else if (av.team.length < curQ.sz) av.team.push(p.seat);
          }, { size: 14 });
        });
        y += Math.ceil(av.players.length / 3) * 56 + 14;

        return ui.drawBtn(x, y, w, 50, '🚀 确认车队 · 开始秘密投票', 'main', () => {
          av.voteIdx = 0;
          av.fails = 0;
          av.phase = 'vote';
          ui.state.scrollY = 0;
        }, { disabled: av.team.length !== curQ.sz }) + 16;
      }

      if (av.phase === 'vote') {
        const seat = av.team[av.voteIdx];
        ui.drawBox(x, y, w, 224, { r: 22, fill: P.ink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        ui.drawText(`🗳️ 秘密任务投票（${av.voteIdx + 1} / ${av.team.length}）`, x + w / 2, y + 34, { size: 15, weight: 900, color: P.yellow, align: 'center' });
        ui.drawText(`请把手机交给 ${seat}号 出征队员`, x + w / 2, y + 76, { size: 20, weight: 900, color: P.white, align: 'center', baseline: 'middle' });
        ui.drawText('好人必须投「任务成功」，坏人可秘密投破坏', x + w / 2, y + 114, { size: 12, weight: 700, color: '#D4D4D8', align: 'center' });
        const halfW = (w - 52) / 2;
        const submitVote = (isFail) => {
          ui.vib('medium');
          if (isFail) av.fails += 1;
          if (av.voteIdx + 1 < av.team.length) {
            av.voteIdx += 1;
          } else {
            const needTwo = av.count >= 7 && av.qIdx === 3;
            const passed = av.fails < (needTwo ? 2 : 1);
            av.quests[av.qIdx].st = passed ? 'good' : 'evil';
            ui.toast(`本轮结果：${passed ? '🔵 任务成功！' : `🔴 任务失败（${av.fails}张破坏）`}`);
            const goods = av.quests.filter((q) => q.st === 'good').length;
            const evils = av.quests.filter((q) => q.st === 'evil').length;
            if (goods >= 3) {
              av.phase = 'assassinate';
            } else if (evils >= 3) {
              av.winner = '😈 红方坏人阵营获胜！';
              av.winDesc = '成功破坏 3 轮任务，红方赢下本局！';
              av.phase = 'result';
              analytics.trackFinish('avalon', av.mode);
            } else {
              av.qIdx += 1;
              av.team = [];
              av.phase = 'quest';
            }
            ui.state.scrollY = 0;
          }
        };
        ui.drawBtn(x + 20, y + 150, halfW, 50, '🔵 任务成功', 'ok', () => submitVote(false));
        ui.drawBtn(x + 32 + halfW, y + 150, halfW, 50, '🔴 破坏任务', 'danger', () => submitVote(true));
        return y + 240;
      }

      if (av.phase === 'assassinate') {
        ui.drawBox(x, y, w, 96, { r: 18, fill: P.pink, strokeWidth: 3, shadowX: 4, shadowY: 5 });
        ui.drawText('🗡️ 蓝方达成 3 胜 · 刺客行刺时刻！', x + w / 2, y + 32, { size: 17, weight: 900, color: P.white, align: 'center', baseline: 'middle' });
        ui.drawText('红方讨论后，点击指认谁是「梅林」：', x + w / 2, y + 66, { size: 13, weight: 800, color: P.yellow, align: 'center', baseline: 'middle' });
        y += 110;
        const cols = 3;
        const gap = 8;
        const cw = (w - gap * 2) / 3;
        av.players.forEach((p, idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          ui.drawBtn(x + col * (cw + gap), y + row * 56, cw, 48, `${p.avatar} ${p.seat}号`, 'sec', () => {
            ui.vib('heavy');
            if (p.rid === 'merlin') {
              av.winner = '🗡️ 刺杀成功！红方逆转获胜！';
              av.winDesc = `刺客精准找出 ${p.seat}号 就是梅林！`;
            } else {
              const m = av.players.find((k) => k.rid === 'merlin');
              av.winner = '🛡️ 刺杀失败！蓝方好人阵营胜利！';
              av.winDesc = `刺客误刺 ${p.seat}号，真正的梅林是 ${m.seat}号！`;
            }
            av.phase = 'result';
            analytics.trackFinish('avalon', av.mode);
            ui.state.scrollY = 0;
          }, { size: 14 });
        });
        return y + Math.ceil(av.players.length / 3) * 56 + 16;
      }

      // result
      ui.drawBox(x, y, w, 120, { r: 20, fill: P.green, strokeWidth: 3, shadowX: 4, shadowY: 5 });
      ui.drawText(av.winner, x + w / 2, y + 38, { size: 18, weight: 900, align: 'center', baseline: 'middle', maxW: w - 24 });
      ui.drawText(av.winDesc, x + w / 2, y + 80, { size: 13.5, weight: 800, color: P.white, align: 'center', maxW: w - 28 });
      y += 136;
      const boxH = 44 + av.players.length * 34 + 10;
      ui.drawBox(x, y, w, boxH, { r: 18, fill: P.white, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });
      ui.drawText('📋 全体角色复盘', x + 14, y + 14, { size: 15, weight: 900 });
      av.players.forEach((p, idx) => {
        const ry = y + 44 + idx * 34;
        ui.drawText(`${p.avatar} ${p.seat}号 · ${p.icon} ${p.name}`, x + 16, ry + 14, { size: 13.5, weight: 800, baseline: 'middle' });
        ui.drawText(p.camp === 'evil' ? '红方' : '蓝方', x + w - 16, ry + 14, { size: 12.5, weight: 900, color: p.camp === 'evil' ? P.redText : P.blue, align: 'right', baseline: 'middle' });
      });
      y += boxH + 14;
      return ui.drawBtn(x, y, w, 50, '🔄 再来一局', 'main', () => { av.phase = 'setup'; ui.state.scrollY = 0; }) + 16;
    },
  };

  return { undercover, spyfall, werewolf, avalon };
}

module.exports = { createDeductionGames };
