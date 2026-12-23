/**
 * 传手机 3D 翻卡看牌视图
 * 防偷看设计：
 * 1. 每位玩家开始前均处于背面锁屏状态；
 * 2. 点击翻牌后 3D 旋转展示词与身份（遵循暗牌/明身份配置）；
 * 3. 点击“记住了，交给下一位”时先翻回背面隐藏内容，再切换到下一位玩家。
 */

import { ROLES, ROLE_META } from '../core/engine.js';
import { sound } from '../core/sound.js';
import { escapeHtml, openModal, showToast } from './dom.js';

export function renderPassRevealView(container, ctx) {
  const { session, onCompletePlayer, onRenamePlayer, onAbortToSetup, onRedeal } = ctx;
  const total = session.players.length;
  const idx = session.currentRevealIndex;
  const player = session.players[idx];
  const isLast = idx === total - 1;

  let isFlipped = false;
  let isTransitioning = false;

  const isBlank = player.role === ROLES.BLANK;
  const showRoleBadge = session.config.showRoleOnCard || isBlank;
  const roleMeta = ROLE_META[player.role];

  const frontThemeClass = isBlank
    ? 'is-blank'
    : session.config.showRoleOnCard
      ? player.role === ROLES.UNDERCOVER
        ? 'is-undercover'
        : 'is-civilian'
      : '';

  const rolePillHtml = showRoleBadge
    ? `<span class="role-pill role-pill--${player.role}">${roleMeta.icon} ${roleMeta.label}</span>`
    : `<span class="role-pill role-pill--mystery">🤫 神秘身份（暗牌模式）</span>`;

  const wordHtml = isBlank
    ? `<div class="card-word card-word--blank">白 板</div>`
    : `<div class="card-word">${escapeHtml(player.word)}</div>`;

  const tipText = isBlank
    ? roleMeta.tip
    : session.config.showRoleOnCard
      ? roleMeta.tip
      : '请记住你的词语！描述时不要直接说出原词，也别让别人轻易猜透。';

  container.innerHTML = `
    <div class="screen screen--full anim-fade-up">
      <header class="topbar">
        <div class="topbar__left">
          <button class="icon-btn" id="btn-back-setup" title="返回设置" aria-label="返回设置">←</button>
          <h2 class="topbar__title tabular">传手机看牌 (${idx + 1}/${total})</h2>
        </div>
        <div class="topbar__right">
          <button class="btn btn--ghost" id="btn-redeal">🔀 换词重发</button>
        </div>
      </header>

      <main class="reveal-stage">
        <div class="progress-dots" aria-label="看牌进度">
          ${session.players
            .map(
              (p, i) =>
                `<span class="progress-dot ${i < idx ? 'is-done' : i === idx ? 'is-current' : ''}"></span>`,
            )
            .join('')}
        </div>

        <div class="pass-banner">
          <div class="pass-banner__eyebrow">请把手机交给</div>
          <h1 class="pass-banner__name">
            <span>${player.avatar}</span>
            <span>${escapeHtml(player.name)}</span>
          </h1>
          <div>
            <button class="pass-banner__edit" id="btn-inline-rename">✏️ 修改 TA 的昵称</button>
          </div>
        </div>

        <div class="card-scene">
          <div class="flip-card" id="flip-card" role="button" tabindex="0" aria-label="点击翻开身份牌">
            <!-- 牌背（防偷看锁定） -->
            <div class="flip-card__face flip-card__back">
              <div class="card-back__seat">${player.seat} 号位 · 仅限本人查看</div>
              <div class="card-back__emblem">
                <div class="card-back__avatar pulse-soft">${player.avatar}</div>
                <div class="card-back__cta">👆 点击卡牌翻看词语</div>
              </div>
              <div class="card-back__warn">请确保周围没有其他玩家偷看屏幕</div>
            </div>

            <!-- 牌面（身份与词语） -->
            <div class="flip-card__face flip-card__front ${frontThemeClass}">
              <div class="card-front__top">
                <span>${player.seat}号 · ${escapeHtml(player.name)}</span>
                <span>${session.wordInfo.categoryIcon} ${escapeHtml(session.wordInfo.categoryName)}</span>
              </div>

              <div class="card-front__body">
                ${rolePillHtml}
                ${wordHtml}
                <p class="card-tip">${escapeHtml(tipText)}</p>
              </div>

              <div class="card-front__foot">点击卡牌或下方按钮即可重新隐藏</div>
            </div>
          </div>
        </div>

        <div style="width:min(86vw, 324px);display:flex;flex-direction:column;gap:10px;">
          <button class="btn btn--primary btn--block" id="btn-card-action">
            👆 翻开我的身份牌
          </button>
        </div>
      </main>
    </div>
  `;

  const flipCard = container.querySelector('#flip-card');
  const actionBtn = container.querySelector('#btn-card-action');

  const updateActionState = () => {
    if (!actionBtn || !flipCard) return;
    if (isFlipped) {
      flipCard.classList.add('is-flipped');
      actionBtn.textContent = isLast
        ? '✅ 全员看牌完毕，进入发言！'
        : `🔒 记住了，隐藏并交给 ${session.players[idx + 1].name}`;
    } else {
      flipCard.classList.remove('is-flipped');
      actionBtn.textContent = '👆 翻开我的身份牌';
    }
  };

  const revealCard = () => {
    if (isTransitioning || isFlipped) return;
    isFlipped = true;
    sound.flip();
    updateActionState();
  };

  const hideAndAdvance = () => {
    if (isTransitioning || !isFlipped) return;
    isTransitioning = true;
    isFlipped = false;
    sound.hide();
    flipCard?.classList.remove('is-flipped');
    if (actionBtn) {
      actionBtn.disabled = true;
      actionBtn.textContent = '正在隐藏牌面...';
    }
    // 等牌面完全翻转盖住后再切换到下一位，杜绝漏看风险
    window.setTimeout(() => {
      onCompletePlayer();
    }, 340);
  };

  flipCard?.addEventListener('click', () => {
    if (!isFlipped) {
      revealCard();
    } else {
      hideAndAdvance();
    }
  });

  actionBtn?.addEventListener('click', () => {
    if (!isFlipped) {
      revealCard();
    } else {
      hideAndAdvance();
    }
  });

  // 传手机过程中临时修改当前玩家昵称
  container.querySelector('#btn-inline-rename')?.addEventListener('click', () => {
    if (isFlipped) {
      showToast('请先盖回卡牌后再修改昵称', 'error');
      return;
    }
    sound.tap();
    openModal({
      center: true,
      html: `
        <h3 class="modal-sheet__title">修改 ${player.seat} 号玩家昵称</h3>
        <input class="input" id="inline-name-input" type="text" maxlength="12" value="${escapeHtml(player.name)}" placeholder="输入昵称" />
        <div class="modal-actions">
          <button class="btn btn--secondary" id="inline-name-cancel">取消</button>
          <button class="btn btn--primary" id="inline-name-ok">确认</button>
        </div>
      `,
      onMount(sheet, close) {
        const input = sheet.querySelector('#inline-name-input');
        input?.focus();
        input?.select();
        sheet.querySelector('#inline-name-cancel')?.addEventListener('click', close);
        sheet.querySelector('#inline-name-ok')?.addEventListener('click', () => {
          const nextName = (input?.value || '').trim() || `${player.seat}号玩家`;
          onRenamePlayer(idx, nextName);
          close();
        });
      },
    });
  });

  container.querySelector('#btn-back-setup')?.addEventListener('click', () => {
    sound.tap();
    openModal({
      center: true,
      html: `
        <h3 class="modal-sheet__title">返回开局设置？</h3>
        <p class="modal-sheet__desc">当前已发好的本局词语将被放弃，返回设置页重新调整。</p>
        <div class="modal-actions">
          <button class="btn btn--secondary" id="m-cancel">继续看牌</button>
          <button class="btn btn--danger" id="m-confirm">返回设置</button>
        </div>
      `,
      onMount(sheet, close) {
        sheet.querySelector('#m-cancel')?.addEventListener('click', close);
        sheet.querySelector('#m-confirm')?.addEventListener('click', () => {
          close();
          onAbortToSetup();
        });
      },
    });
  });

  container.querySelector('#btn-redeal')?.addEventListener('click', () => {
    sound.tap();
    openModal({
      center: true,
      html: `
        <h3 class="modal-sheet__title">换一组新词重新发牌？</h3>
        <p class="modal-sheet__desc">如果大家觉得这组词太熟或有人不小心看漏了，可以立即换词重新从 1 号开始看牌。</p>
        <div class="modal-actions">
          <button class="btn btn--secondary" id="m-cancel">取消</button>
          <button class="btn btn--primary" id="m-confirm">换词重发</button>
        </div>
      `,
      onMount(sheet, close) {
        sheet.querySelector('#m-cancel')?.addEventListener('click', close);
        sheet.querySelector('#m-confirm')?.addEventListener('click', () => {
          close();
          onRedeal();
        });
      },
    });
  });
}
