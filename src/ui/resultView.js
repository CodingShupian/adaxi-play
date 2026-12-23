/**
 * 终局复盘与结算视图
 */

import { ROLES, ROLE_META } from '../core/engine.js';
import { sound } from '../core/sound.js';
import { escapeHtml } from './dom.js';

export function renderResultView(container, ctx) {
  const { session, onPlayAgain, onBackToSetup } = ctx;

  const winnerEmojiMap = {
    civilian: '🏆',
    undercover: '🕵️',
    blank: '🃏',
    undercover_and_blank: '🎭',
    aborted: '🔓',
  };

  const winnerClass = session.winner || 'aborted';
  const showConfetti = winnerClass !== 'aborted';

  const confettiHtml = showConfetti
    ? `
      <div class="confetti-layer" aria-hidden="true">
        ${Array.from({ length: 18 }, (_, i) => {
          const colors = ['#FF6B4A', '#F59E0B', '#3B82F6', '#10B981', '#EC4899', '#A855F7'];
          const left = ((i * 19) % 94) + 3;
          const delay = ((i * 0.17) % 1.8).toFixed(2);
          const color = colors[i % colors.length];
          return `<span class="confetti-piece" style="left:${left}%;background:${color};animation-delay:${delay}s;"></span>`;
        }).join('')}
      </div>
    `
    : '';

  // 按角色分组排序展示：卧底、白板、平民，更方便赛后一眼看清谁是坏人
  const roleOrder = { [ROLES.UNDERCOVER]: 0, [ROLES.BLANK]: 1, [ROLES.CIVILIAN]: 2 };
  const sortedPlayers = [...session.players].sort((a, b) => {
    const diff = roleOrder[a.role] - roleOrder[b.role];
    return diff !== 0 ? diff : a.seat - b.seat;
  });

  const historyHtml =
    session.history.length === 0
      ? `<p class="panel__hint" style="margin:0;">本局尚未进行淘汰即揭晓。</p>`
      : `
        <div class="timeline">
          ${session.history
            .map((ev) => {
              if (ev.type === 'eliminate') {
                const meta = ROLE_META[ev.role];
                return `<div class="timeline-item"><strong>第 ${ev.round} 轮</strong> · ${escapeHtml(ev.playerName)} 被投票出局（${meta.icon} ${meta.label}）</div>`;
              }
              if (ev.type === 'pk') {
                return `<div class="timeline-item"><strong>第 ${ev.round} 轮</strong> · 出现平票 PK：${escapeHtml((ev.tiedNames || []).join(' vs '))}</div>`;
              }
              if (ev.type === 'white_guess') {
                const guessTxt = ev.guessedWord ? `「${escapeHtml(ev.guessedWord)}」` : '';
                return `<div class="timeline-item"><strong>第 ${ev.round} 轮</strong> · 白板 ${escapeHtml(ev.playerName)} 猜词${guessTxt}：${ev.isCorrect ? '🎉 猜中翻盘！' : '❌ 未猜中'}</div>`;
              }
              return '';
            })
            .join('')}
        </div>
      `;

  container.innerHTML = `
    <div class="screen anim-fade-up">
      <header class="topbar">
        <div class="topbar__left">
          <h2 class="topbar__title">对局复盘</h2>
        </div>
        <div class="topbar__right">
          <span class="stat-pill">共 ${session.round} 轮</span>
        </div>
      </header>

      <main class="content">
        <!-- 胜负主横幅 -->
        <section class="winner-hero winner-hero--${winnerClass}">
          ${confettiHtml}
          <div class="winner-hero__emoji">${winnerEmojiMap[winnerClass] || '🎉'}</div>
          <h1 class="winner-hero__title">${escapeHtml(session.winTitle || '本局结束')}</h1>
          <p class="winner-hero__reason">${escapeHtml(session.winReason || '')}</p>
        </section>

        <!-- 本局词语揭晓 -->
        <section class="panel">
          <div class="panel__head">
            <h2 class="panel__title">🔑 本局词语揭晓</h2>
            <span class="panel__hint">${session.wordInfo.categoryIcon} ${escapeHtml(session.wordInfo.categoryName)}</span>
          </div>
          <div class="words-compare">
            <div class="word-box word-box--civilian">
              <div class="word-box__label">🛡️ 平民词</div>
              <div class="word-box__text">${escapeHtml(session.wordInfo.civilianWord)}</div>
            </div>
            <div class="word-box word-box--undercover">
              <div class="word-box__label">🕵️ 卧底词</div>
              <div class="word-box__text">${escapeHtml(session.wordInfo.undercoverWord)}</div>
            </div>
          </div>
        </section>

        <!-- 全员身份大公开 -->
        <section class="panel">
          <div class="panel__head">
            <h2 class="panel__title">🎭 全员身份一览</h2>
            <span class="panel__hint">${session.players.length} 位玩家</span>
          </div>
          <div class="roster-list">
            ${sortedPlayers
              .map((p) => {
                const meta = ROLE_META[p.role];
                const wordLabel = p.role === ROLES.BLANK ? '白板（无词）' : p.word;
                const statusLabel = p.alive ? '存活至终局' : `第${p.eliminatedRound}轮出局`;
                return `
                  <div class="roster-item">
                    <div class="roster-item__left">
                      <div class="player-avatar" style="width:34px;height:34px;font-size:18px;">${p.avatar}</div>
                      <div class="player-meta">
                        <div class="player-name">${p.seat}号 · ${escapeHtml(p.name)}</div>
                        <div class="player-seat">${escapeHtml(wordLabel)} · ${statusLabel}</div>
                      </div>
                    </div>
                    <div class="roster-item__right">
                      <span class="role-pill role-pill--${p.role}" style="padding:3px 10px;font-size:12px;">
                        ${meta.icon} ${meta.label}
                      </span>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </section>

        <!-- 回合日志 -->
        <section class="panel">
          <div class="panel__head">
            <h2 class="panel__title">📜 本局进程回顾</h2>
          </div>
          ${historyHtml}
        </section>
      </main>

      <footer class="sticky-footer">
        <button class="btn btn--secondary" id="btn-result-setup">⚙️ 调整设置</button>
        <button class="btn btn--primary" id="btn-result-again">🔄 原班人马再来一局</button>
      </footer>
    </div>
  `;

  container.querySelector('#btn-result-setup')?.addEventListener('click', () => {
    sound.tap();
    onBackToSetup();
  });

  container.querySelector('#btn-result-again')?.addEventListener('click', () => {
    sound.flip();
    onPlayAgain();
  });
}
