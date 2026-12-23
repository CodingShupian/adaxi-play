/**
 * 发言讨论、倒计时、安全重看词、投票淘汰与白板翻盘视图
 */

import {
  PHASES,
  ROLES,
  ROLE_META,
  getAliveCounts,
  getSpeakingOrder,
} from '../core/engine.js';
import { isSoundEnabled, setSoundEnabled, sound } from '../core/sound.js';
import { bindHoldToReveal, escapeHtml, openModal, showToast } from './dom.js';

export function renderPlayView(container, ctx) {
  const {
    session,
    uiState,
    onEliminate,
    onTallySubmit,
    onSetPk,
    onResolveWhiteGuess,
    onRevealAllNow,
    onBackToSetup,
    onRerender,
  } = ctx;

  // 若处于白板绝地猜词阶段，优先渲染白板猜词专属面板
  if (session.phase === PHASES.WHITE_GUESS && session.pendingWhiteGuess) {
    renderWhiteGuessScreen(container, ctx);
    return () => {};
  }

  const aliveCounts = getAliveCounts(session);
  const badAlive = aliveCounts.undercover + aliveCounts.blank;
  const speakingOrder = getSpeakingOrder(session);
  const pkSet = new Set(session.pkCandidateIds || []);
  const isPk = pkSet.size > 0;

  if (!uiState.voteMode) uiState.voteMode = 'quick'; // 'quick' | 'tally'
  if (!uiState.voteCounts) uiState.voteCounts = {};
  if (typeof uiState.speakerCursor !== 'number' || uiState.speakerCursor >= speakingOrder.length) {
    uiState.speakerCursor = 0;
  }

  const defaultSecs = session.config.speakSeconds || 0;
  if (typeof uiState.timerLeft !== 'number') {
    uiState.timerLeft = defaultSecs;
  }
  let timerRunning = false;
  let timerInterval = null;

  const stopTimer = () => {
    timerRunning = false;
    if (timerInterval) {
      window.clearInterval(timerInterval);
      timerInterval = null;
    }
  };

  const formatSec = (s) => {
    const mm = Math.floor(s / 60);
    const ss = s % 60;
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  };

  const currentSpeaker = speakingOrder[uiState.speakerCursor] || speakingOrder[0];
  const dirLabel = session.speakDirection === 'clockwise' ? '顺时针' : '逆时针';

  const totalVotes = Object.entries(uiState.voteCounts).reduce((sum, [idStr, v]) => {
    const id = Number(idStr);
    const p = session.players.find((x) => x.id === id);
    if (!p || !p.alive) return sum;
    if (isPk && !pkSet.has(id)) return sum;
    return sum + Number(v || 0);
  }, 0);

  container.innerHTML = `
    <div class="screen anim-fade-up">
      <header class="topbar">
        <div class="topbar__left">
          <span class="role-pill role-pill--blank">第 ${session.round} 轮</span>
          <h2 class="topbar__title">${isPk ? '平票 PK 发言' : '发言与投票'}</h2>
        </div>
        <div class="topbar__right">
          <button class="icon-btn" id="btn-play-sound" title="音效开关" aria-label="音效开关">
            ${isSoundEnabled() ? '🔊' : '🔇'}
          </button>
          <button class="icon-btn" id="btn-play-menu" title="游戏菜单" aria-label="游戏菜单">⋯</button>
        </div>
      </header>

      <main class="content">
        <!-- 存活状态摘要（不剧透具体是谁） -->
        <div class="status-bar">
          <span class="stat-pill">👥 存活 <strong>${aliveCounts.total}/${session.players.length}</strong></span>
          <span class="stat-pill">🕵️ 尚存卧底/白板 <strong>${badAlive}</strong></span>
          <span class="stat-pill">${session.wordInfo.categoryIcon} <strong>${escapeHtml(session.wordInfo.categoryName)}</strong></span>
        </div>

        <!-- 发言顺序与倒计时助手 -->
        <section class="speaker-card">
          <div class="speaker-card__top">
            <div>
              <div style="font-size:12px;color:var(--text-secondary);font-weight:700;">
                🎙️ 本轮首位发言（${dirLabel}）
              </div>
              <div style="font-size:17px;font-weight:800;margin-top:3px;display:flex;align-items:center;gap:6px;">
                <span>${currentSpeaker ? currentSpeaker.avatar : '🎙️'}</span>
                <span>${currentSpeaker ? escapeHtml(currentSpeaker.name) : '暂无'}</span>
              </div>
            </div>

            ${
              defaultSecs > 0
                ? `
              <div style="text-align:right;">
                <div class="speaker-timer tabular" id="timer-display">${formatSec(uiState.timerLeft)}</div>
                <div style="display:flex;gap:6px;margin-top:4px;justify-content:flex-end;">
                  <button class="btn btn--secondary btn--sm" id="btn-timer-toggle">▶ 开始</button>
                  <button class="btn btn--ghost btn--sm" id="btn-timer-next">下一位</button>
                </div>
              </div>
            `
                : `
              <button class="btn btn--secondary btn--sm" id="btn-timer-next">👉 下一位发言</button>
            `
            }
          </div>

          <div class="order-strip" aria-label="发言顺序">
            ${speakingOrder
              .map(
                (p, idx) => `
              <button class="order-tag ${idx === uiState.speakerCursor ? 'is-active' : ''}" data-speaker-idx="${idx}">
                ${idx + 1}. ${escapeHtml(p.name)}
              </button>
            `,
              )
              .join('')}
          </div>
        </section>

        ${
          isPk
            ? `
          <div class="pk-banner">
            <span>⚔️ 平票 PK 中：请高亮玩家加时发言后再次投票</span>
            <button class="btn btn--ghost btn--sm" id="btn-clear-pk">取消PK</button>
          </div>
        `
            : ''
        }

        <!-- 投票方式切换 -->
        <section class="panel" style="padding:12px 14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
            <span style="font-size:13.5px;font-weight:700;">🗳️ 淘汰投票方式</span>
            ${
              uiState.voteMode === 'quick'
                ? `<button class="btn btn--ghost btn--sm" id="btn-manual-pk">⚖️ 标记平票 PK</button>`
                : `<button class="btn btn--ghost btn--sm" id="btn-reset-votes">清空票数</button>`
            }
          </div>
          <div class="segmented">
            <button class="segmented__btn ${uiState.voteMode === 'quick' ? 'is-active' : ''}" data-vote-mode="quick">
              👆 快捷指认淘汰
            </button>
            <button class="segmented__btn ${uiState.voteMode === 'tally' ? 'is-active' : ''}" data-vote-mode="tally">
              🧮 手机计票统计
            </button>
          </div>
          <p class="panel__hint" style="margin:8px 0 0;">
            ${
              uiState.voteMode === 'quick'
                ? '点击任意存活玩家卡片：可直接指认淘汰，或长按安全重看自己忘掉的词。'
                : '点 + / − 统计每人得票数，提交后自动判定最高票出局或触发平票 PK。'
            }
          </p>
        </section>

        <!-- 玩家列表网格 -->
        <section class="players-grid">
          ${session.players
            .map((p) => {
              const isElim = !p.alive;
              const isPkCandidate = isPk && pkSet.has(p.id);
              const isDimmedByPk = isPk && p.alive && !isPkCandidate;
              const votes = Number(uiState.voteCounts[p.id] || 0);

              let footHtml = '';
              if (isElim) {
                if (session.config.revealRoleOnEliminate) {
                  const meta = ROLE_META[p.role];
                  footHtml = `<span class="role-pill role-pill--${p.role}" style="padding:2px 9px;font-size:11px;">${meta.icon} ${meta.label}</span><span>第${p.eliminatedRound}轮出局</span>`;
                } else {
                  footHtml = `<span>已出局（身份保密）</span><span>第${p.eliminatedRound}轮</span>`;
                }
              } else if (isPkCandidate) {
                footHtml = `<span style="color:#fde68a;font-weight:700;">⚔️ PK 候选</span><span>存活</span>`;
              } else {
                footHtml = `<span style="color:#6ee7b7;font-weight:600;">● 存活</span><span>${uiState.voteMode === 'quick' ? '点卡片操作' : '点右侧重看'}</span>`;
              }

              const tallyControlsHtml =
                uiState.voteMode === 'tally' && p.alive && !isDimmedByPk
                  ? `
                <div class="vote-controls">
                  <button class="mini-step" data-vote-delta="-1" data-pid="${p.id}" ${votes <= 0 ? 'disabled' : ''}>−</button>
                  <span class="vote-badge tabular">${votes} 票</span>
                  <button class="mini-step" data-vote-delta="1" data-pid="${p.id}">+</button>
                </div>
              `
                  : '';

              return `
                <div
                  class="player-tile ${isElim ? 'is-out' : ''} ${isPkCandidate ? 'is-pk' : ''} ${votes > 0 && uiState.voteMode === 'tally' ? 'is-selected' : ''}"
                  data-player-tile="${p.id}"
                  style="${isDimmedByPk ? 'opacity:0.42;' : ''}"
                >
                  <div class="player-tile__head">
                    <div class="player-avatar">${p.avatar}</div>
                    <div class="player-meta">
                      <div class="player-seat">${p.seat}号位</div>
                      <div class="player-name">${escapeHtml(p.name)}</div>
                    </div>
                    ${
                      p.alive && uiState.voteMode === 'tally'
                        ? `<button class="icon-btn" style="width:30px;height:30px;font-size:14px;" data-peek-pid="${p.id}" title="安全重看词语">👁️</button>`
                        : ''
                    }
                  </div>
                  <div class="player-tile__foot">${footHtml}</div>
                  ${tallyControlsHtml}
                </div>
              `;
            })
            .join('')}
        </section>
      </main>

      ${
        uiState.voteMode === 'tally'
          ? `
        <footer class="sticky-footer">
          <button class="btn btn--primary" id="btn-submit-tally" ${totalVotes <= 0 ? 'disabled' : ''}>
            ⚖️ 结算本轮投票（已计 ${totalVotes} 票）
          </button>
        </footer>
      `
          : `
        <footer class="sticky-footer">
          <button class="btn btn--secondary" style="flex:1;" id="btn-footer-peek">
            👁️ 忘词重看
          </button>
          <button class="btn btn--primary" style="flex:1.5;" id="btn-footer-elim">
            🚨 选择出局玩家
          </button>
        </footer>
      `
      }
    </div>
  `;

  // 计时器逻辑
  const timerDisplay = container.querySelector('#timer-display');
  const timerToggleBtn = container.querySelector('#btn-timer-toggle');

  const updateTimerUi = () => {
    if (!timerDisplay) return;
    timerDisplay.textContent = formatSec(uiState.timerLeft);
    timerDisplay.classList.toggle('is-urgent', uiState.timerLeft <= 10 && uiState.timerLeft > 0);
    if (timerToggleBtn) {
      timerToggleBtn.textContent = timerRunning ? '⏸ 暂停' : uiState.timerLeft <= 0 ? '↻ 重置' : '▶ 开始';
    }
  };

  timerToggleBtn?.addEventListener('click', () => {
    sound.tap();
    if (timerRunning) {
      stopTimer();
      updateTimerUi();
      return;
    }
    if (uiState.timerLeft <= 0) {
      uiState.timerLeft = defaultSecs;
    }
    timerRunning = true;
    updateTimerUi();
    timerInterval = window.setInterval(() => {
      uiState.timerLeft = Math.max(0, uiState.timerLeft - 1);
      if (uiState.timerLeft <= 5 && uiState.timerLeft > 0) {
        sound.tick();
      }
      if (uiState.timerLeft === 0) {
        sound.alarm();
        stopTimer();
        showToast('⏰ 发言时间到！', 'error');
      }
      updateTimerUi();
    }, 1000);
  });

  container.querySelector('#btn-timer-next')?.addEventListener('click', () => {
    sound.tap();
    stopTimer();
    uiState.speakerCursor = (uiState.speakerCursor + 1) % Math.max(1, speakingOrder.length);
    uiState.timerLeft = defaultSecs;
    onRerender();
  });

  container.querySelectorAll('[data-speaker-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.tap();
      stopTimer();
      uiState.speakerCursor = Number(btn.getAttribute('data-speaker-idx'));
      uiState.timerLeft = defaultSecs;
      onRerender();
    });
  });

  // 顶部音效与菜单
  container.querySelector('#btn-play-sound')?.addEventListener('click', () => {
    setSoundEnabled(!isSoundEnabled());
    sound.tap();
    stopTimer();
    onRerender();
  });

  container.querySelector('#btn-play-menu')?.addEventListener('click', () => {
    sound.tap();
    openModal({
      html: `
        <h3 class="modal-sheet__title">🎮 对局菜单</h3>
        <div class="modal-actions modal-actions--col">
          <button class="btn btn--secondary btn--block" id="menu-rules">📖 查看本局规则说明</button>
          <button class="btn btn--danger btn--block" id="menu-reveal">🔓 提前结束并全员亮牌</button>
          <button class="btn btn--secondary btn--block" id="menu-home">🏠 放弃本局并返回设置</button>
          <button class="btn btn--ghost btn--block" id="menu-close">继续游戏</button>
        </div>
      `,
      onMount(sheet, close) {
        sheet.querySelector('#menu-close')?.addEventListener('click', close);
        sheet.querySelector('#menu-rules')?.addEventListener('click', () => {
          close();
          openRulesHelpModal(session);
        });
        sheet.querySelector('#menu-reveal')?.addEventListener('click', () => {
          close();
          stopTimer();
          onRevealAllNow();
        });
        sheet.querySelector('#menu-home')?.addEventListener('click', () => {
          close();
          stopTimer();
          onBackToSetup();
        });
      },
    });
  });

  // 投票方式切换
  container.querySelectorAll('[data-vote-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.tap();
      stopTimer();
      uiState.voteMode = btn.getAttribute('data-vote-mode');
      onRerender();
    });
  });

  container.querySelector('#btn-reset-votes')?.addEventListener('click', () => {
    sound.tap();
    uiState.voteCounts = {};
    onRerender();
  });

  container.querySelector('#btn-clear-pk')?.addEventListener('click', () => {
    sound.tap();
    onSetPk([]);
  });

  container.querySelector('#btn-manual-pk')?.addEventListener('click', () => {
    sound.tap();
    openManualPkModal(session, (ids) => {
      onSetPk(ids);
    });
  });

  // 快捷指认模式：点击玩家卡片
  if (uiState.voteMode === 'quick') {
    container.querySelectorAll('[data-player-tile]').forEach((tile) => {
      tile.addEventListener('click', () => {
        const pid = Number(tile.getAttribute('data-player-tile'));
        const player = session.players.find((p) => p.id === pid);
        if (!player || !player.alive) return;
        if (isPk && !pkSet.has(pid)) {
          showToast('当前正在平票 PK，请从高亮的 PK 候选人中选择', 'error');
          return;
        }
        sound.tap();
        openPlayerActionSheet(player, session, {
          onEliminate: () => {
            stopTimer();
            onEliminate(player.id);
          },
          onPeek: () => openSafePeekModal(player, session),
        });
      });
    });

    container.querySelector('#btn-footer-peek')?.addEventListener('click', () => {
      sound.tap();
      openSelectPlayerModal(session, '选择你的名字以安全重看词语', false, (player) => {
        openSafePeekModal(player, session);
      });
    });

    container.querySelector('#btn-footer-elim')?.addEventListener('click', () => {
      sound.tap();
      openSelectPlayerModal(session, '选择本轮得票最高出局的玩家', isPk, (player) => {
        confirmEliminateModal(player, () => {
          stopTimer();
          onEliminate(player.id);
        });
      });
    });
  } else {
    // 计票模式
    container.querySelectorAll('[data-vote-delta]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        sound.tap();
        const pid = Number(btn.getAttribute('data-pid'));
        const delta = Number(btn.getAttribute('data-vote-delta'));
        const nextVal = Math.max(0, Number(uiState.voteCounts[pid] || 0) + delta);
        uiState.voteCounts[pid] = nextVal;
        onRerender();
      });
    });

    container.querySelectorAll('[data-peek-pid]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        sound.tap();
        const pid = Number(btn.getAttribute('data-peek-pid'));
        const player = session.players.find((p) => p.id === pid);
        if (player) openSafePeekModal(player, session);
      });
    });

    container.querySelector('#btn-submit-tally')?.addEventListener('click', () => {
      sound.tap();
      stopTimer();
      onTallySubmit({ ...uiState.voteCounts });
    });
  }

  return () => {
    stopTimer();
  };
}

/**
 * 白板出局后的「绝地猜词翻盘」专属视图
 */
function renderWhiteGuessScreen(container, ctx) {
  const { session, onResolveWhiteGuess } = ctx;
  const info = session.pendingWhiteGuess;
  const player = session.players.find((p) => p.id === info.playerId);

  container.innerHTML = `
    <div class="screen screen--full anim-fade-up">
      <header class="topbar">
        <div class="topbar__left">
          <span class="role-pill role-pill--blank">🃏 白板绝地翻盘</span>
        </div>
      </header>

      <main class="content" style="justify-content:center;">
        <section class="winner-hero winner-hero--blank">
          <div class="winner-hero__emoji">🃏</div>
          <h1 class="winner-hero__title">${escapeHtml(player?.name || info.playerName)} 是白板！</h1>
          <p class="winner-hero__reason">
            白板在出局前拥有 <strong>1 次猜平民词</strong> 的机会！请该玩家大声说出猜想的平民词，由大家核对判定。
          </p>
        </section>

        <section class="panel" style="display:flex;flex-direction:column;gap:12px;">
          <label style="font-size:13.5px;font-weight:700;" for="white-guess-input">
            记录白板猜测的词语（选填）
          </label>
          <input
            class="input"
            id="white-guess-input"
            type="text"
            maxlength="20"
            placeholder="例如：珍珠奶茶（也可直接口头说出）"
          />

          <div class="hold-reveal-box" id="judge-reveal-box">
            <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">
              主持人/已出局玩家按住核对平民词（松手立即隐藏）
            </div>
            <div class="hold-reveal-box__word">${escapeHtml(session.wordInfo.civilianWord)}</div>
          </div>

          <button class="btn btn--secondary btn--block" id="btn-hold-judge">
            👇 按住此处核对「平民词」
          </button>
        </section>

        <div style="display:flex;flex-direction:column;gap:10px;margin-top:4px;">
          <button class="btn btn--success btn--block" id="btn-guess-right">
            🎉 猜对了！白板直接翻盘获胜
          </button>
          <button class="btn btn--danger btn--block" id="btn-guess-wrong">
            ❌ 猜错了，白板出局并继续游戏
          </button>
        </div>
      </main>
    </div>
  `;

  const box = container.querySelector('#judge-reveal-box');
  const holdBtn = container.querySelector('#btn-hold-judge');
  bindHoldToReveal(holdBtn, box, () => sound.tap());
  bindHoldToReveal(box, box, () => sound.tap());

  const inputEl = container.querySelector('#white-guess-input');

  container.querySelector('#btn-guess-right')?.addEventListener('click', () => {
    sound.victory();
    onResolveWhiteGuess(true, inputEl?.value || '');
  });

  container.querySelector('#btn-guess-wrong')?.addEventListener('click', () => {
    sound.eliminate();
    onResolveWhiteGuess(false, inputEl?.value || '');
  });
}

function openPlayerActionSheet(player, session, { onEliminate, onPeek }) {
  openModal({
    html: `
      <div style="display:flex;align-items:center;gap:12px;">
        <div class="player-avatar" style="width:46px;height:46px;font-size:26px;">${player.avatar}</div>
        <div>
          <h3 class="modal-sheet__title">${escapeHtml(player.name)}</h3>
          <p class="modal-sheet__desc">${player.seat} 号位 · 当前存活</p>
        </div>
      </div>
      <div class="modal-actions modal-actions--col">
        <button class="btn btn--danger btn--block" id="act-elim">🚨 指认投票淘汰 TA</button>
        <button class="btn btn--secondary btn--block" id="act-peek">👁️ 我是 TA，忘词了想安全重看</button>
        <button class="btn btn--ghost btn--block" id="act-cancel">取消</button>
      </div>
    `,
    onMount(sheet, close) {
      sheet.querySelector('#act-cancel')?.addEventListener('click', close);
      sheet.querySelector('#act-elim')?.addEventListener('click', () => {
        close();
        confirmEliminateModal(player, onEliminate);
      });
      sheet.querySelector('#act-peek')?.addEventListener('click', () => {
        close();
        onPeek();
      });
    },
  });
}

function confirmEliminateModal(player, onConfirm) {
  openModal({
    center: true,
    html: `
      <h3 class="modal-sheet__title">确认淘汰 ${escapeHtml(player.name)}？</h3>
      <p class="modal-sheet__desc">
        确认后，${player.seat}号「${escapeHtml(player.name)}」将在本轮出局，系统会自动判定胜负或进入下一轮。
      </p>
      <div class="modal-actions">
        <button class="btn btn--secondary" id="c-cancel">再想想</button>
        <button class="btn btn--danger" id="c-ok">确认出局</button>
      </div>
    `,
    onMount(sheet, close) {
      sheet.querySelector('#c-cancel')?.addEventListener('click', close);
      sheet.querySelector('#c-ok')?.addEventListener('click', () => {
        close();
        onConfirm();
      });
    },
  });
}

/**
 * 安全的「长按重看词语」防偷看弹窗
 */
function openSafePeekModal(player, session) {
  const isBlank = player.role === ROLES.BLANK;
  const showRole = session.config.showRoleOnCard || isBlank;
  const meta = ROLE_META[player.role];
  const displayWord = isBlank ? '白板（无词语）' : player.word;

  openModal({
    center: true,
    html: `
      <h3 class="modal-sheet__title">🔒 安全重看：${escapeHtml(player.name)}</h3>
      <p class="modal-sheet__desc">
        请确保当前手机在 <strong>${escapeHtml(player.name)}</strong> 手中，且周围无人偷看屏幕。
      </p>
      <div class="hold-reveal-box" id="peek-box">
        ${
          showRole
            ? `<div style="margin-bottom:8px;"><span class="role-pill role-pill--${player.role}">${meta.icon} ${meta.label}</span></div>`
            : ''
        }
        <div class="hold-reveal-box__word">${escapeHtml(displayWord)}</div>
        <div style="font-size:11.5px;color:var(--text-muted);margin-top:8px;">
          ${session.wordInfo.categoryIcon} 分类：${escapeHtml(session.wordInfo.categoryName)}
        </div>
      </div>
      <button class="btn btn--primary btn--block" id="btn-hold-peek">👇 按住查看词语（松手立刻隐藏）</button>
      <button class="btn btn--ghost btn--block" id="btn-close-peek">看好了，关闭</button>
    `,
    onMount(sheet, close) {
      const box = sheet.querySelector('#peek-box');
      const holdBtn = sheet.querySelector('#btn-hold-peek');
      bindHoldToReveal(holdBtn, box, () => sound.flip());
      bindHoldToReveal(box, box, () => sound.flip());
      sheet.querySelector('#btn-close-peek')?.addEventListener('click', close);
    },
  });
}

function openSelectPlayerModal(session, title, onlyPk, onPick) {
  const pkSet = new Set(session.pkCandidateIds || []);
  const list = session.players.filter((p) => p.alive && (!onlyPk || pkSet.has(p.id)));

  openModal({
    html: `
      <h3 class="modal-sheet__title">${escapeHtml(title)}</h3>
      <div class="players-grid" style="max-height:52dvh;overflow-y:auto;">
        ${list
          .map(
            (p) => `
          <button class="player-tile" data-pick-id="${p.id}">
            <div class="player-tile__head">
              <div class="player-avatar">${p.avatar}</div>
              <div class="player-meta">
                <div class="player-seat">${p.seat}号位</div>
                <div class="player-name">${escapeHtml(p.name)}</div>
              </div>
            </div>
          </button>
        `,
          )
          .join('')}
      </div>
      <div class="modal-actions">
        <button class="btn btn--ghost btn--block" id="pick-cancel">取消</button>
      </div>
    `,
    onMount(sheet, close) {
      sheet.querySelector('#pick-cancel')?.addEventListener('click', close);
      sheet.querySelectorAll('[data-pick-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = Number(btn.getAttribute('data-pick-id'));
          const target = session.players.find((p) => p.id === id);
          close();
          if (target) onPick(target);
        });
      });
    },
  });
}

function openManualPkModal(session, onConfirmPk) {
  const alive = session.players.filter((p) => p.alive);
  const selected = new Set(session.pkCandidateIds || []);

  openModal({
    html: `
      <h3 class="modal-sheet__title">⚖️ 选择平票 PK 的玩家</h3>
      <p class="modal-sheet__desc">勾选得票相同的玩家（至少 2 人），进入加时 PK 发言。</p>
      <div class="players-grid" id="pk-pick-grid" style="max-height:48dvh;overflow-y:auto;">
        ${alive
          .map(
            (p) => `
          <button class="player-tile ${selected.has(p.id) ? 'is-selected' : ''}" data-pk-toggle="${p.id}">
            <div class="player-tile__head">
              <div class="player-avatar">${p.avatar}</div>
              <div class="player-meta">
                <div class="player-seat">${p.seat}号位</div>
                <div class="player-name">${escapeHtml(p.name)}</div>
              </div>
            </div>
          </button>
        `,
          )
          .join('')}
      </div>
      <div class="modal-actions">
        <button class="btn btn--secondary" id="pk-cancel">取消</button>
        <button class="btn btn--primary" id="pk-confirm">开始 PK</button>
      </div>
    `,
    onMount(sheet, close) {
      sheet.querySelectorAll('[data-pk-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sound.tap();
          const id = Number(btn.getAttribute('data-pk-toggle'));
          if (selected.has(id)) {
            selected.delete(id);
            btn.classList.remove('is-selected');
          } else {
            selected.add(id);
            btn.classList.add('is-selected');
          }
        });
      });

      sheet.querySelector('#pk-cancel')?.addEventListener('click', close);
      sheet.querySelector('#pk-confirm')?.addEventListener('click', () => {
        if (selected.size < 2) {
          showToast('请至少选择 2 位平票玩家', 'error');
          return;
        }
        close();
        onConfirmPk(Array.from(selected));
      });
    },
  });
}

function openRulesHelpModal(session) {
  openModal({
    html: `
      <h3 class="modal-sheet__title">📖 本局规则速查</h3>
      <div class="timeline">
        <div class="timeline-item"><strong>配置：</strong>${session.config.civilianCount} 平民 · ${session.config.undercoverCount} 卧底 · ${session.config.blankCount} 白板</div>
        <div class="timeline-item"><strong>发言技巧：</strong>每人每轮用一句话描述自己拿到的词，不能直接说出原词中任意字眼（可由大家线下约定是否禁同字）。</div>
        <div class="timeline-item"><strong>平民胜：</strong>所有卧底与白板全部出局。</div>
        <div class="timeline-item"><strong>卧底/白板胜：</strong>当存活平民人数 ≤ 存活卧底+白板人数（或仅剩 2 人）时直接获胜。</div>
        <div class="timeline-item"><strong>白板翻盘：</strong>${session.config.allowWhiteGuess ? '已开启 — 白板出局时猜中平民词直接获胜！' : '未开启'}</div>
      </div>
      <div class="modal-actions">
        <button class="btn btn--primary btn--block" id="help-ok">知道了</button>
      </div>
    `,
    onMount(sheet, close) {
      sheet.querySelector('#help-ok')?.addEventListener('click', close);
    },
  });
}

/**
 * 出局过渡揭晓弹窗（游戏未结束时调用）
 */
export function showEliminationModal(player, session, onContinue) {
  const reveal = session.config.revealRoleOnEliminate;
  const meta = ROLE_META[player.role];

  openModal({
    center: true,
    dismissible: false,
    html: `
      <div style="text-align:center;">
        <div style="font-size:48px;margin-bottom:6px;">${player.avatar}</div>
        <h3 class="modal-sheet__title">${escapeHtml(player.name)} 出局！</h3>
        <p class="modal-sheet__desc" style="margin-top:8px;">
          ${
            reveal
              ? `TA 的真实身份是：<span class="role-pill role-pill--${player.role}" style="vertical-align:middle;">${meta.icon} ${meta.label}</span>`
              : '本局开启了「出局保密身份」，推理继续！'
          }
        </p>
        <p class="modal-sheet__desc" style="margin-top:8px;">
          胜负尚未分出，准备进入 <strong>第 ${session.round} 轮</strong> 发言！
        </p>
      </div>
      <div class="modal-actions">
        <button class="btn btn--primary btn--block" id="elim-next-round">进入第 ${session.round} 轮</button>
      </div>
    `,
    onMount(sheet, close) {
      sheet.querySelector('#elim-next-round')?.addEventListener('click', () => {
        sound.tap();
        close();
        if (typeof onContinue === 'function') onContinue();
      });
    },
  });
}
