/**
 * 阿达西一起玩 · 微信小游戏 Neo-Pop Canvas 2D 渲染与交互引擎
 * 特性：
 * - Retina DPR 高清渲染 + 微信右上角胶囊/安全区精准避让
 * - 惯性平滑垂直滚动 + 吸顶导航栏 + 精准命中检测（tap / hold）
 * - 统一 Neo-Pop 粗黑描边硬阴影组件库（卡片、按钮、分段开关、芯片流、步进器、内置数字键盘弹窗、Toast）
 */

const FONT_FAMILY = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

const PALETTE = {
  cream: '#FFF9EE',
  ink: '#111111',
  muted: '#52525B',
  white: '#FFFFFF',
  orange: '#FF6A1A',
  blue: '#3FA9F5',
  purple: '#A77BFF',
  green: '#00D084',
  yellow: '#F7E018',
  pink: '#FF5492',
  cyan: '#4FE3F5',
  amber: '#FF9F1C',
  lime: '#B8F24D',
  coral: '#FF7A59',
  violet: '#C084FC',
  sky: '#56C2FF',
  softYellow: '#FFF3D6',
  redText: '#E11D48',
};

function createUI(canvas) {
  let winInfo = null;
  try {
    winInfo = typeof wx !== 'undefined' && wx.getWindowInfo ? wx.getWindowInfo() : (typeof wx !== 'undefined' && wx.getSystemInfoSync ? wx.getSystemInfoSync() : null);
  } catch (e) {
    winInfo = null;
  }
  const W = (winInfo && winInfo.windowWidth) || 375;
  const H = (winInfo && winInfo.windowHeight) || 667;
  const dpr = Math.min((winInfo && winInfo.pixelRatio) || 2, 3);

  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  let safeTop = (winInfo && winInfo.safeArea && winInfo.safeArea.top) || (winInfo && winInfo.statusBarHeight) || 24;
  let safeBottom = 20;
  try {
    if (winInfo && winInfo.safeArea && winInfo.safeArea.bottom) {
      safeBottom = Math.max(16, H - winInfo.safeArea.bottom + 10);
    }
    if (typeof wx !== 'undefined' && wx.getMenuButtonBoundingClientRect) {
      const cap = wx.getMenuButtonBoundingClientRect();
      if (cap && cap.bottom > 0) {
        safeTop = Math.max(safeTop, cap.bottom + 10);
      }
    }
  } catch (e) {}

  const state = {
    W,
    H,
    dpr,
    safeTop,
    safeBottom,
    padX: 13,
    scrollY: 0,
    maxScroll: 0,
    velocityY: 0,
    hits: [],
    fixedHits: [],
    toasts: [],
    icons: {},
    dirty: true,
    pressedId: null,
    holdAction: null,
    // 内置数字键盘弹窗（用于 6/8 位房间码输入，0 延迟无键盘跳动）
    numpad: null, // { title, maxLen, value, onSubmit }
  };

  function vib(type) {
    try {
      if (typeof wx === 'undefined') return;
      if (type === 'long' && wx.vibrateLong) wx.vibrateLong();
      else if (wx.vibrateShort) wx.vibrateShort({ type: type === 'heavy' ? 'heavy' : type === 'light' ? 'light' : 'medium' });
    } catch (e) {}
  }

  function toast(msg) {
    state.toasts.push({ msg: String(msg), until: Date.now() + 2100 });
    if (state.toasts.length > 3) state.toasts.shift();
    state.dirty = true;
  }

  function loadIcons(ids, onLoad) {
    ids.forEach((id) => {
      try {
        const img = typeof wx !== 'undefined' && wx.createImage ? wx.createImage() : null;
        if (!img) return;
        img.onload = () => {
          state.icons[id] = img;
          state.dirty = true;
          if (onLoad) onLoad();
        };
        img.src = `assets/icons/${id}.png`;
      } catch (e) {}
    });
  }

  function font(size, weight) {
    return `${weight || 700} ${size}px ${FONT_FAMILY}`;
  }

  function roundRectPath(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawBox(x, y, w, h, opts) {
    const o = opts || {};
    const r = o.r != null ? o.r : 16;
    const sw = o.strokeWidth != null ? o.strokeWidth : 2.5;
    const sx = o.shadowX != null ? o.shadowX : 3;
    const sy = o.shadowY != null ? o.shadowY : 4;
    if (sx || sy) {
      ctx.fillStyle = o.shadowColor || PALETTE.ink;
      roundRectPath(x + sx, y + sy, w, h, r);
      ctx.fill();
    }
    ctx.fillStyle = o.fill || PALETTE.white;
    roundRectPath(x, y, w, h, r);
    ctx.fill();
    if (sw > 0) {
      ctx.strokeStyle = o.stroke || PALETTE.ink;
      ctx.lineWidth = sw;
      ctx.stroke();
    }
  }

  function cleanCanvasText(text) {
    return String(text == null ? '' : text).replace(/\uFE0F/g, '');
  }

  function wrapLines(text, maxW, fnt) {
    ctx.font = fnt;
    const paragraphs = cleanCanvasText(text).split('\n');
    const lines = [];
    paragraphs.forEach((p) => {
      if (!p) {
        lines.push('');
        return;
      }
      let cur = '';
      for (let i = 0; i < p.length; i += 1) {
        const ch = p[i];
        const next = cur + ch;
        if (ctx.measureText(next).width > maxW && cur.length > 0) {
          lines.push(cur);
          cur = ch;
        } else {
          cur = next;
        }
      }
      if (cur) lines.push(cur);
    });
    return lines;
  }

  function drawText(text, x, y, opts) {
    const o = opts || {};
    ctx.font = font(o.size || 14, o.weight || 700);
    ctx.fillStyle = o.color || PALETTE.ink;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.baseline || 'top';
    let s = cleanCanvasText(text);
    const orig = s;
    if (o.maxW && !o.wrap) {
      while (s.length > 1 && ctx.measureText(s).width > o.maxW) {
        s = s.slice(0, -1);
      }
      if (s.length < orig.length) s = s.slice(0, -1) + '…';
      ctx.fillText(s, x, y);
      return (o.size || 14) * 1.3;
    }
    if (o.maxW && o.wrap) {
      const lh = o.lineHeight || Math.round((o.size || 14) * 1.45);
      const lines = wrapLines(s, o.maxW, ctx.font);
      lines.forEach((ln, idx) => ctx.fillText(ln, x, y + idx * lh));
      return lines.length * lh;
    }
    ctx.fillText(s, x, y);
    return (o.size || 14) * 1.3;
  }

  function measureWrapHeight(text, maxW, size, weight, lineHeight) {
    const f = font(size || 14, weight || 700);
    const lh = lineHeight || Math.round((size || 14) * 1.45);
    return wrapLines(text, maxW, f).length * lh;
  }

  function drawPill(x, y, text, opts) {
    const o = opts || {};
    const sz = o.size || 11;
    const px = o.px != null ? o.px : 8;
    const h = o.h || 22;
    ctx.font = font(sz, 800);
    const tw = ctx.measureText(String(text)).width;
    const w = Math.ceil(tw + px * 2);
    drawBox(x, y, w, h, {
      r: o.r != null ? o.r : h / 2,
      fill: o.fill || PALETTE.ink,
      stroke: o.stroke || PALETTE.ink,
      strokeWidth: o.strokeWidth != null ? o.strokeWidth : 0,
      shadowX: 0,
      shadowY: 0,
    });
    drawText(text, x + w / 2, y + h / 2, {
      size: sz,
      weight: 800,
      color: o.color || PALETTE.white,
      align: 'center',
      baseline: 'middle',
    });
    return w;
  }

  function regHit(rect, onTap, opts) {
    const target = opts && opts.fixed ? state.fixedHits : state.hits;
    target.push({
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      onTap,
      onHoldStart: opts && opts.onHoldStart,
      onHoldEnd: opts && opts.onHoldEnd,
      id: opts && opts.id,
      disabled: Boolean(opts && opts.disabled),
    });
  }

  function drawBtn(x, y, w, h, label, variant, onTap, opts) {
    const o = opts || {};
    const styles = {
      main: { fill: PALETTE.orange, color: PALETTE.white },
      ok: { fill: PALETTE.green, color: PALETTE.ink },
      danger: { fill: PALETTE.pink, color: PALETTE.white },
      warn: { fill: PALETTE.yellow, color: PALETTE.ink },
      blue: { fill: PALETTE.blue, color: PALETTE.ink },
      sec: { fill: PALETTE.white, color: PALETTE.ink },
      dark: { fill: PALETTE.ink, color: PALETTE.yellow },
    };
    const st = styles[variant || 'main'] || styles.main;
    ctx.save();
    if (o.disabled) ctx.globalAlpha = 0.42;
    drawBox(x, y, w, h, {
      r: o.r != null ? o.r : 14,
      fill: o.fill || st.fill,
      strokeWidth: o.strokeWidth != null ? o.strokeWidth : 2.5,
      shadowX: o.shadowX != null ? o.shadowX : 3,
      shadowY: o.shadowY != null ? o.shadowY : 4,
    });
    drawText(label, x + w / 2, y + h / 2, {
      size: o.size || 15,
      weight: 900,
      color: o.color || st.color,
      align: 'center',
      baseline: 'middle',
      maxW: w - 16,
    });
    ctx.restore();
    if (!o.disabled && (onTap || o.onHoldStart)) {
      regHit({ x, y, w, h }, onTap, o);
    }
    return y + h;
  }

  function drawSeg(x, y, w, h, options, activeVal, onSelect) {
    drawBox(x, y, w, h, { r: 13, fill: PALETTE.softYellow, strokeWidth: 2, shadowX: 0, shadowY: 0 });
    const pad = 4;
    const gap = 5;
    const itemW = (w - pad * 2 - gap * (options.length - 1)) / options.length;
    options.forEach((opt, i) => {
      const ix = x + pad + i * (itemW + gap);
      const iy = y + pad;
      const ih = h - pad * 2;
      const isOn = opt.value === activeVal;
      if (isOn) {
        drawBox(ix, iy, itemW, ih, { r: 9, fill: PALETTE.ink, strokeWidth: 0, shadowX: 0, shadowY: 0 });
      }
      drawText(opt.label, ix + itemW / 2, iy + ih / 2, {
        size: 12.5,
        weight: 800,
        color: isOn ? PALETTE.yellow : PALETTE.muted,
        align: 'center',
        baseline: 'middle',
        maxW: itemW - 8,
      });
      regHit({ x: ix, y: iy, w: itemW, h: ih }, () => {
        vib('light');
        onSelect(opt.value);
      });
    });
    return y + h;
  }

  function drawChipFlow(x, y, maxW, items, onTap) {
    let cx = x;
    let cy = y;
    const ch = 30;
    const gapX = 7;
    const gapY = 7;
    items.forEach((it) => {
      ctx.font = font(12, 800);
      const w = Math.min(maxW, Math.ceil(ctx.measureText(it.label).width + 22));
      if (cx > x && cx + w > x + maxW) {
        cx = x;
        cy += ch + gapY;
      }
      ctx.save();
      if (it.crossed) ctx.globalAlpha = 0.35;
      drawBox(cx, cy, w, ch, {
        r: 15,
        fill: it.active ? PALETTE.orange : PALETTE.cream,
        strokeWidth: 2,
        shadowX: 0,
        shadowY: 0,
      });
      drawText(it.label, cx + w / 2, cy + ch / 2, {
        size: 12,
        weight: 800,
        color: it.active ? PALETTE.white : PALETTE.ink,
        align: 'center',
        baseline: 'middle',
        maxW: w - 12,
      });
      if (it.crossed) {
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx + 8, cy + ch / 2);
        ctx.lineTo(cx + w - 8, cy + ch / 2);
        ctx.stroke();
      }
      ctx.restore();
      regHit({ x: cx, y: cy, w, h: ch }, () => {
        vib('light');
        onTap(it);
      });
      cx += w + gapX;
    });
    return cy + ch;
  }

  function drawPolkaBg() {
    ctx.fillStyle = PALETTE.cream;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(17, 17, 17, 0.085)';
    const step = 14;
    const offY = -(state.scrollY % step);
    for (let py = offY; py < H; py += step) {
      for (let px = 7; px < W; px += step) {
        ctx.beginPath();
        ctx.arc(px, py, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /* 吸顶导航栏（绘制在非滚动层，遮盖上方滚过的内容） */
  function drawStickyTopBar(title, onBack, rightBtn) {
    const barH = 48;
    const topY = state.safeTop;
    // 顶部暖白渐变遮罩，让滚动内容自然滑入导航栏下方
    ctx.fillStyle = PALETTE.cream;
    ctx.fillRect(0, 0, W, topY + barH + 8);
    const bx = state.padX;
    const bw = W - state.padX * 2;
    drawBox(bx, topY, bw, barH, { r: 16, fill: PALETTE.cream, strokeWidth: 2.5, shadowX: 3, shadowY: 4 });

    // 返回按钮
    drawBox(bx + 8, topY + 9, 68, 30, { r: 15, fill: PALETTE.yellow, strokeWidth: 2, shadowX: 0, shadowY: 0 });
    drawText('← 大厅', bx + 8 + 34, topY + 24, { size: 12, weight: 900, align: 'center', baseline: 'middle' });
    regHit({ x: bx + 8, y: topY + 9, w: 68, h: 30 }, () => {
      vib('light');
      onBack();
    }, { fixed: true });

    let rightW = 0;
    if (rightBtn) {
      ctx.font = font(12, 900);
      rightW = Math.max(60, Math.ceil(ctx.measureText(rightBtn.label).width + 20));
      const rx = bx + bw - 8 - rightW;
      drawBox(rx, topY + 9, rightW, 30, { r: 10, fill: rightBtn.fill || PALETTE.white, strokeWidth: 2, shadowX: 2, shadowY: 2 });
      drawText(rightBtn.label, rx + rightW / 2, topY + 24, { size: 12, weight: 900, align: 'center', baseline: 'middle' });
      if (rightBtn.onTap) {
        regHit({ x: rx, y: topY + 9, w: rightW, h: 30 }, () => {
          vib('light');
          rightBtn.onTap();
        }, { fixed: true });
      }
    }

    const titleLeft = bx + 82;
    const titleRight = bx + bw - 12 - (rightW ? rightW + 6 : 68);
    drawText(title, (titleLeft + titleRight) / 2, topY + 24, {
      size: 15,
      weight: 900,
      align: 'center',
      baseline: 'middle',
      maxW: Math.max(80, titleRight - titleLeft),
    });

    return topY + barH + 14;
  }

  /* 内置数字键盘弹窗（6/8 位房间码极速输入，免切原生键盘） */
  function openNumpad(title, maxLen, initial, onSubmit) {
    state.numpad = {
      title,
      maxLen,
      value: String(initial || '').replace(/[^0-9]/g, '').slice(0, maxLen),
      onSubmit,
    };
    state.dirty = true;
  }

  function drawNumpadOverlay() {
    const np = state.numpad;
    if (!np) return;
    ctx.fillStyle = 'rgba(17, 17, 17, 0.52)';
    ctx.fillRect(0, 0, W, H);
    // 点遮罩关闭
    regHit({ x: 0, y: 0, w: W, h: H }, () => {
      state.numpad = null;
      state.dirty = true;
    }, { fixed: true });

    const mw = Math.min(340, W - 28);
    const mh = 368;
    const mx = (W - mw) / 2;
    const my = Math.max(state.safeTop + 10, (H - mh) / 2);
    drawBox(mx, my, mw, mh, { r: 22, fill: PALETTE.cream, strokeWidth: 3, shadowX: 5, shadowY: 6 });
    // 拦截弹窗内部点击穿透
    regHit({ x: mx, y: my, w: mw, h: mh }, () => {}, { fixed: true });

    drawText(np.title, mx + 18, my + 18, { size: 15, weight: 900 });
    drawBtn(mx + mw - 50, my + 12, 34, 30, '×', 'sec', () => {
      state.numpad = null;
      state.dirty = true;
    }, { fixed: true, size: 18, r: 10, shadowX: 1, shadowY: 2 });

    // 号码显示框
    const disp = np.value ? (np.maxLen === 8 && np.value.length > 4 ? np.value.slice(0, 4) + ' ' + np.value.slice(4) : np.maxLen === 6 && np.value.length > 3 ? np.value.slice(0, 3) + ' ' + np.value.slice(3) : np.value) : `请输入 ${np.maxLen} 位数字`;
    drawBox(mx + 16, my + 52, mw - 32, 48, { r: 14, fill: PALETTE.yellow, strokeWidth: 2.5, shadowX: 0, shadowY: 0 });
    drawText(disp, mx + mw / 2, my + 76, {
      size: np.value ? 24 : 15,
      weight: 900,
      color: np.value ? PALETTE.ink : PALETTE.muted,
      align: 'center',
      baseline: 'middle',
    });

    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '加入'];
    const gap = 8;
    const kw = (mw - 32 - gap * 2) / 3;
    const kh = 52;
    const ky0 = my + 114;
    keys.forEach((k, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const kx = mx + 16 + col * (kw + gap);
      const ky = ky0 + row * (kh + gap);
      drawBtn(kx, ky, kw, kh, k, k === '加入' ? 'ok' : 'sec', () => {
        vib('light');
        if (k === '⌫') {
          np.value = np.value.slice(0, -1);
          state.dirty = true;
        } else if (k === '加入') {
          const val = np.value;
          const cb = np.onSubmit;
          state.numpad = null;
          state.dirty = true;
          if (cb) cb(val);
        } else if (np.value.length < np.maxLen) {
          np.value += k;
          state.dirty = true;
        }
      }, { fixed: true, size: k === '加入' ? 16 : 20, shadowX: 2, shadowY: 3 });
    });
  }

  /* 微信原生文本键盘（用于自定义大转盘选项等自由文本输入） */
  function openNativeTextInput(placeholder, maxLen, onConfirm) {
    if (typeof wx === 'undefined' || !wx.showKeyboard) {
      toast('请在真机微信中点击输入自定义文字');
      return;
    }
    let latest = '';
    const onInput = (res) => { latest = (res && res.value) || ''; };
    const cleanup = () => {
      try { wx.offKeyboardInput(onInput); } catch (e) {}
      try { wx.offKeyboardConfirm(onDone); } catch (e) {}
      try { wx.offKeyboardComplete(onEnd); } catch (e) {}
    };
    const onDone = (res) => {
      const val = ((res && res.value) || latest || '').trim();
      cleanup();
      try { wx.hideKeyboard(); } catch (e) {}
      if (val && onConfirm) onConfirm(val);
    };
    const onEnd = () => { cleanup(); };
    wx.onKeyboardInput(onInput);
    wx.onKeyboardConfirm(onDone);
    wx.onKeyboardComplete(onEnd);
    wx.showKeyboard({
      defaultValue: '',
      maxLength: maxLen || 12,
      multiple: false,
      confirmHold: false,
      confirmType: 'done',
    });
    toast(placeholder || '请输入内容后点完成');
  }

  function drawToasts() {
    const now = Date.now();
    state.toasts = state.toasts.filter((t) => t.until > now);
    if (state.toasts.length === 0) return;
    let ty = state.safeTop + 56;
    state.toasts.forEach((t) => {
      ctx.font = font(13, 900);
      const tw = Math.min(W - 40, Math.ceil(ctx.measureText(t.msg).width + 30));
      const tx = (W - tw) / 2;
      drawBox(tx, ty, tw, 34, {
        r: 17,
        fill: PALETTE.ink,
        stroke: PALETTE.yellow,
        strokeWidth: 2,
        shadowX: 2,
        shadowY: 3,
        shadowColor: PALETTE.orange,
      });
      drawText(t.msg, W / 2, ty + 17, {
        size: 13,
        weight: 900,
        color: PALETTE.yellow,
        align: 'center',
        baseline: 'middle',
        maxW: tw - 20,
      });
      ty += 40;
    });
    state.dirty = true;
  }

  function resetFrame() {
    state.hits = [];
    state.fixedHits = [];
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPolkaBg();
  }

  function finishContent(totalHeight) {
    state.maxScroll = Math.max(0, Math.ceil(totalHeight - H + state.safeBottom));
    if (state.scrollY > state.maxScroll) state.scrollY = state.maxScroll;
    if (state.scrollY < 0) state.scrollY = 0;
  }

  /* 触摸与滚动派发（优先检查固定层固定按钮/弹窗，再检查滚动内容层） */
  let touchStartY = 0;
  let touchLastY = 0;
  let touchMoved = false;
  let activeHold = null;

  function findHit(x, y) {
    for (let i = state.fixedHits.length - 1; i >= 0; i -= 1) {
      const r = state.fixedHits[i];
      if (!r.disabled && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    const sy = y + state.scrollY;
    for (let i = state.hits.length - 1; i >= 0; i -= 1) {
      const r = state.hits[i];
      if (!r.disabled && x >= r.x && x <= r.x + r.w && sy >= r.y && sy <= r.y + r.h) return r;
    }
    return null;
  }

  function handleTouchStart(e) {
    const t = e.touches && e.touches[0];
    if (!t) return;
    state.velocityY = 0;
    touchStartY = t.clientY;
    touchLastY = t.clientY;
    touchMoved = false;
    const hit = findHit(t.clientX, t.clientY);
    if (hit && hit.onHoldStart) {
      activeHold = hit;
      hit.onHoldStart();
      state.dirty = true;
    }
  }

  function handleTouchMove(e) {
    const t = e.touches && e.touches[0];
    if (!t) return;
    const dy = t.clientY - touchLastY;
    if (Math.abs(t.clientY - touchStartY) > 8) touchMoved = true;
    if (!state.numpad && !activeHold && state.maxScroll > 0) {
      state.scrollY = Math.max(0, Math.min(state.maxScroll, state.scrollY - dy));
      state.velocityY = -dy;
      state.dirty = true;
    }
    touchLastY = t.clientY;
  }

  function handleTouchEnd(e) {
    if (activeHold) {
      const h = activeHold;
      activeHold = null;
      if (h.onHoldEnd) h.onHoldEnd();
      state.dirty = true;
      return;
    }
    const t = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
    if (!t || touchMoved) return;
    const hit = findHit(t.clientX, t.clientY);
    if (hit && hit.onTap) {
      hit.onTap();
      state.dirty = true;
    }
  }

  function stepScroll() {
    if (Math.abs(state.velocityY) > 0.35 && !state.numpad && state.maxScroll > 0) {
      state.scrollY = Math.max(0, Math.min(state.maxScroll, state.scrollY + state.velocityY));
      state.velocityY *= 0.91;
      if (state.scrollY <= 0 || state.scrollY >= state.maxScroll) state.velocityY = 0;
      state.dirty = true;
    }
  }

  return {
    ctx,
    state,
    PALETTE,
    font,
    vib,
    toast,
    loadIcons,
    roundRectPath,
    drawBox,
    drawText,
    wrapLines,
    measureWrapHeight,
    drawPill,
    drawBtn,
    drawSeg,
    drawChipFlow,
    drawStickyTopBar,
    drawNumpadOverlay,
    drawToasts,
    openNumpad,
    openNativeTextInput,
    regHit,
    resetFrame,
    finishContent,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    stepScroll,
  };
}

module.exports = { createUI, PALETTE };
