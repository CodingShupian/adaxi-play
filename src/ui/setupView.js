/**
 * 首页与开局设置视图
 */

import { getCategorySummary, getCandidatePairs } from '../data/wordbank.js';
import {
  PLAYER_AVATARS,
  getRecommendedDistribution,
  validateConfig,
} from '../core/engine.js';
import { isSoundEnabled, setSoundEnabled, sound } from '../core/sound.js';
import { escapeHtml, openModal, showToast } from './dom.js';

export function renderSetupView(container, ctx) {
  const { config, customPairs, usedPairs, records, onUpdateConfig, onStartGame, onOpenWordbank } =
    ctx;

  const categories = getCategorySummary(customPairs);
  const selectedSet = new Set(config.selectedCategories || []);
  const useAllCategories = selectedSet.size === 0;
  const candidateCount = getCandidatePairs(config.selectedCategories, customPairs).length;
  const validation = validateConfig(config);
  const civilianCount = Math.max(0, config.playerCount - config.undercoverCount - config.blankCount);

  const speakOptions = [
    { value: 0, label: '不限时' },
    { value: 30, label: '30秒' },
    { value: 45, label: '45秒' },
    { value: 60, label: '60秒' },
  ];

  container.innerHTML = `
    <div class="screen anim-fade-up">
      <header class="hero-header">
        <div class="brand">
          <div class="brand__badge" aria-hidden="true">🕵️</div>
          <div>
            <h1 class="brand__name">谁是卧底</h1>
            <p class="brand__sub">手机同屏聚会版 · 18大分类词库</p>
          </div>
        </div>
        <div class="topbar__right">
          <button class="icon-btn" id="btn-records" title="历史战绩" aria-label="历史战绩">🏆</button>
          <button class="icon-btn" id="btn-wordbank" title="词库管理" aria-label="词库管理">📚</button>
          <button class="icon-btn" id="btn-sound" title="音效开关" aria-label="音效开关">
            ${isSoundEnabled() ? '🔊' : '🔇'}
          </button>
        </div>
      </header>

      <main class="content">
        <!-- 1. 人数与身份配比 -->
        <section class="panel">
          <div class="panel__head">
            <h2 class="panel__title">👥 人数与身份配置</h2>
            <button class="btn btn--ghost" id="btn-recommend">✨ 推荐配比</button>
          </div>

          <div class="count-hero">
            <div>
              <div class="count-hero__label">游戏总人数</div>
              <div class="count-hero__sub">支持 3 – 16 人同屏轮流看牌</div>
            </div>
            <div class="stepper">
              <button class="stepper__btn" id="player-minus" ${config.playerCount <= 3 ? 'disabled' : ''}>−</button>
              <span class="stepper__val tabular">${config.playerCount}</span>
              <button class="stepper__btn" id="player-plus" ${config.playerCount >= 16 ? 'disabled' : ''}>+</button>
            </div>
          </div>

          <div class="roles-grid">
            <div class="role-box role-box--civilian">
              <div class="role-box__title">🛡️ 平民</div>
              <div class="role-box__num tabular">${civilianCount}</div>
              <div class="role-box__auto">自动补齐</div>
            </div>

            <div class="role-box role-box--undercover">
              <div class="role-box__title">🕵️ 卧底</div>
              <div class="role-box__num tabular">${config.undercoverCount}</div>
              <div class="role-box__controls">
                <button class="mini-step" id="uc-minus" ${config.undercoverCount <= 0 ? 'disabled' : ''}>−</button>
                <button class="mini-step" id="uc-plus">+</button>
              </div>
            </div>

            <div class="role-box role-box--blank">
              <div class="role-box__title">🃏 白板</div>
              <div class="role-box__num tabular">${config.blankCount}</div>
              <div class="role-box__controls">
                <button class="mini-step" id="bl-minus" ${config.blankCount <= 0 ? 'disabled' : ''}>−</button>
                <button class="mini-step" id="bl-plus">+</button>
              </div>
            </div>
          </div>

          ${
            !validation.valid
              ? `<p style="margin:10px 0 0;color:#fda4af;font-size:12.5px;font-weight:600;">⚠️ ${escapeHtml(validation.error)}</p>`
              : ''
          }
        </section>

        <!-- 2. 玩家昵称 -->
        <section class="panel">
          <div class="panel__head">
            <h2 class="panel__title">🎭 玩家名单</h2>
            <button class="btn btn--ghost" id="btn-edit-names">✏️ 自定义昵称</button>
          </div>
          <div class="name-chips">
            ${Array.from({ length: config.playerCount }, (_, i) => {
              const name = (config.playerNames[i] || `${i + 1}号玩家`).trim();
              return `<span class="name-chip"><span>${PLAYER_AVATARS[i % PLAYER_AVATARS.length]}</span>${escapeHtml(name)}</span>`;
            }).join('')}
          </div>
        </section>

        <!-- 3. 分类词库选择 -->
        <section class="panel">
          <div class="panel__head">
            <h2 class="panel__title">🗂️ 词库分类</h2>
            <div style="display:flex;gap:6px;">
              <button class="btn btn--ghost" id="btn-cat-all">${useAllCategories ? '✓ 全部分类' : '全选随机'}</button>
            </div>
          </div>
          <p class="panel__hint" style="margin:0 0 10px;">
            ${
              useAllCategories
                ? `当前将从全部 ${categories.length} 个分类（共 ${candidateCount} 组词）随机出题`
                : `已选 ${selectedSet.size} 个分类，共 ${candidateCount} 组候选词对（已玩过 ${usedPairs.length} 组不重复）`
            }
          </p>
          <div class="cat-grid">
            ${categories
              .map((cat) => {
                const isSelected = !useAllCategories && selectedSet.has(cat.id);
                return `
                  <button class="cat-chip ${isSelected ? 'is-selected' : ''}" data-cat-id="${cat.id}">
                    <div class="cat-chip__top">
                      <span class="cat-chip__icon">${cat.icon}</span>
                      <span class="cat-chip__count tabular">${cat.count}词</span>
                    </div>
                    <span class="cat-chip__name">${escapeHtml(cat.name)}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </section>

        <!-- 4. 玩法规则 -->
        <section class="panel">
          <div class="panel__head">
            <h2 class="panel__title">⚙️ 玩法与规则设置</h2>
          </div>
          <div class="setting-list">
            <div>
              <div style="font-size:13.5px;font-weight:700;margin-bottom:6px;">翻卡看牌模式</div>
              <div class="segmented">
                <button class="segmented__btn ${!config.showRoleOnCard ? 'is-active' : ''}" data-role-mode="blind">
                  经典暗牌（推荐）
                </button>
                <button class="segmented__btn ${config.showRoleOnCard ? 'is-active' : ''}" data-role-mode="open">
                  明身份模式
                </button>
              </div>
              <div class="setting-row__desc" style="margin-top:6px;">
                ${
                  config.showRoleOnCard
                    ? '翻卡后同时显示身份（平民/卧底/白板）与词语，适合新手局。'
                    : '平民与卧底仅见词语、不知自己身份；白板可见「白板」身份，体验最经典！'
                }
              </div>
            </div>

            <div>
              <div style="font-size:13.5px;font-weight:700;margin-bottom:6px;">单人发言参考倒计时</div>
              <div class="segmented">
                ${speakOptions
                  .map(
                    (opt) => `
                  <button class="segmented__btn ${config.speakSeconds === opt.value ? 'is-active' : ''}" data-speak-sec="${opt.value}">
                    ${opt.label}
                  </button>
                `,
                  )
                  .join('')}
              </div>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-row__title">淘汰时公布出局者身份</div>
                <div class="setting-row__desc">关闭后出局不亮身份，推理更烧脑</div>
              </div>
              <button class="switch ${config.revealRoleOnEliminate ? 'is-on' : ''}" id="sw-reveal-elim" aria-label="淘汰时公布身份"></button>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-row__title">白板出局猜词翻盘</div>
                <div class="setting-row__desc">白板被投出时，可获得 1 次猜平民词直接翻盘的机会</div>
              </div>
              <button class="switch ${config.allowWhiteGuess ? 'is-on' : ''}" id="sw-white-guess" aria-label="白板出局猜词翻盘"></button>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-row__title">首轮避免白板第一位发言</div>
                <div class="setting-row__desc">防止白板开局零信息时第一个发言太尴尬</div>
              </div>
              <button class="switch ${config.avoidBlankFirstSpeaker ? 'is-on' : ''}" id="sw-avoid-blank" aria-label="首轮避免白板首位发言"></button>
            </div>
          </div>
        </section>
      </main>

      <footer class="sticky-footer">
        <button class="btn btn--primary" id="btn-start" ${!validation.valid || candidateCount === 0 ? 'disabled' : ''}>
          🃏 开始发牌（${config.playerCount}人局）
        </button>
      </footer>
    </div>
  `;

  // 顶部工具按钮
  container.querySelector('#btn-sound')?.addEventListener('click', () => {
    setSoundEnabled(!isSoundEnabled());
    sound.tap();
    onUpdateConfig({ ...config });
  });

  container.querySelector('#btn-wordbank')?.addEventListener('click', () => {
    sound.tap();
    onOpenWordbank();
  });

  container.querySelector('#btn-records')?.addEventListener('click', () => {
    sound.tap();
    openRecordsModal(records);
  });

  // 推荐配比
  container.querySelector('#btn-recommend')?.addEventListener('click', () => {
    sound.tap();
    const rec = getRecommendedDistribution(config.playerCount);
    onUpdateConfig({
      ...config,
      undercoverCount: rec.undercoverCount,
      blankCount: rec.blankCount,
    });
    showToast(`已切换为 ${rec.playerCount} 人推荐配比：${rec.civilianCount}平 ${rec.undercoverCount}卧 ${rec.blankCount}白`);
  });

  // 人数增减
  const changePlayerCount = (delta) => {
    const nextCount = Math.max(3, Math.min(16, config.playerCount + delta));
    if (nextCount === config.playerCount) return;
    sound.tap();
    const rec = getRecommendedDistribution(nextCount);
    onUpdateConfig({
      ...config,
      playerCount: nextCount,
      undercoverCount: rec.undercoverCount,
      blankCount: rec.blankCount,
    });
  };

  container.querySelector('#player-minus')?.addEventListener('click', () => changePlayerCount(-1));
  container.querySelector('#player-plus')?.addEventListener('click', () => changePlayerCount(1));

  // 卧底/白板微调
  const adjustRole = (field, delta) => {
    const nextVal = config[field] + delta;
    if (nextVal < 0) return;
    const candidate = { ...config, [field]: nextVal };
    const check = validateConfig(candidate);
    if (!check.valid) {
      showToast(check.error, 'error');
      return;
    }
    sound.tap();
    onUpdateConfig(candidate);
  };

  container.querySelector('#uc-minus')?.addEventListener('click', () => adjustRole('undercoverCount', -1));
  container.querySelector('#uc-plus')?.addEventListener('click', () => adjustRole('undercoverCount', 1));
  container.querySelector('#bl-minus')?.addEventListener('click', () => adjustRole('blankCount', -1));
  container.querySelector('#bl-plus')?.addEventListener('click', () => adjustRole('blankCount', 1));

  // 编辑昵称弹窗
  container.querySelector('#btn-edit-names')?.addEventListener('click', () => {
    sound.tap();
    openEditNamesModal(config, (nextNames) => {
      onUpdateConfig({ ...config, playerNames: nextNames });
      showToast('玩家昵称已保存', 'success');
    });
  });

  // 分类多选
  container.querySelector('#btn-cat-all')?.addEventListener('click', () => {
    sound.tap();
    onUpdateConfig({ ...config, selectedCategories: [] });
    showToast('已切换为全部分类随机出题');
  });

  container.querySelectorAll('[data-cat-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.tap();
      const id = btn.getAttribute('data-cat-id');
      const next = new Set(config.selectedCategories || []);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      onUpdateConfig({ ...config, selectedCategories: Array.from(next) });
    });
  });

  // 看牌模式
  container.querySelectorAll('[data-role-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.tap();
      const open = btn.getAttribute('data-role-mode') === 'open';
      onUpdateConfig({ ...config, showRoleOnCard: open });
    });
  });

  // 倒计时分段
  container.querySelectorAll('[data-speak-sec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.tap();
      const sec = Number(btn.getAttribute('data-speak-sec'));
      onUpdateConfig({ ...config, speakSeconds: sec });
    });
  });

  // 开关项
  container.querySelector('#sw-reveal-elim')?.addEventListener('click', () => {
    sound.tap();
    onUpdateConfig({ ...config, revealRoleOnEliminate: !config.revealRoleOnEliminate });
  });
  container.querySelector('#sw-white-guess')?.addEventListener('click', () => {
    sound.tap();
    onUpdateConfig({ ...config, allowWhiteGuess: !config.allowWhiteGuess });
  });
  container.querySelector('#sw-avoid-blank')?.addEventListener('click', () => {
    sound.tap();
    onUpdateConfig({ ...config, avoidBlankFirstSpeaker: !config.avoidBlankFirstSpeaker });
  });

  // 开始发牌
  container.querySelector('#btn-start')?.addEventListener('click', () => {
    sound.flip();
    onStartGame();
  });
}

function openEditNamesModal(config, onSave) {
  const rowsHtml = Array.from({ length: config.playerCount }, (_, i) => {
    const val = config.playerNames[i] || `${i + 1}号玩家`;
    return `
      <div style="display:flex;align-items:center;gap:8px;">
        <span style="width:32px;text-align:center;font-size:20px;">${PLAYER_AVATARS[i % PLAYER_AVATARS.length]}</span>
        <input
          class="input"
          type="text"
          maxlength="12"
          data-name-idx="${i}"
          value="${escapeHtml(val)}"
          placeholder="${i + 1}号玩家"
        />
      </div>
    `;
  }).join('');

  openModal({
    html: `
      <h3 class="modal-sheet__title">✏️ 编辑玩家昵称</h3>
      <p class="modal-sheet__desc">输入好友昵称后，传手机看牌和投票时都会直接显示名字。</p>
      <div style="display:flex;flex-direction:column;gap:8px;max-height:46dvh;overflow-y:auto;padding-right:2px;">
        ${rowsHtml}
      </div>
      <div class="modal-actions">
        <button class="btn btn--secondary" id="modal-reset-names">恢复默认</button>
        <button class="btn btn--primary" id="modal-save-names">保存昵称</button>
      </div>
    `,
    onMount(sheet, close) {
      sheet.querySelector('#modal-reset-names')?.addEventListener('click', () => {
        sheet.querySelectorAll('[data-name-idx]').forEach((input, idx) => {
          input.value = `${idx + 1}号玩家`;
        });
      });

      sheet.querySelector('#modal-save-names')?.addEventListener('click', () => {
        const nextNames = [...config.playerNames];
        sheet.querySelectorAll('[data-name-idx]').forEach((input) => {
          const idx = Number(input.getAttribute('data-name-idx'));
          const trimmed = input.value.trim();
          nextNames[idx] = trimmed || `${idx + 1}号玩家`;
        });
        onSave(nextNames);
        close();
      });
    },
  });
}

function openRecordsModal(records) {
  const listHtml =
    records.length === 0
      ? `<p class="modal-sheet__desc" style="text-align:center;padding:24px 0;">还没有完成的对局记录，快和朋友们开一局吧！</p>`
      : `
        <div class="roster-list" style="max-height:52dvh;overflow-y:auto;">
          ${records
            .map((rec) => {
              const dt = new Date(rec.finishedAt);
              const timeStr = `${dt.getMonth() + 1}/${dt.getDate()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
              return `
                <div class="roster-item" style="flex-direction:column;align-items:stretch;gap:6px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="font-size:14px;">${escapeHtml(rec.winTitle || '已完成')}</strong>
                    <span style="font-size:11.5px;color:var(--text-muted);">${timeStr} · ${rec.playerCount}人 · ${rec.rounds}轮</span>
                  </div>
                  <div style="font-size:12.5px;color:var(--text-secondary);">
                    ${rec.categoryIcon || '🗂️'} ${escapeHtml(rec.categoryName)} · 平民「${escapeHtml(rec.civilianWord)}」 / 卧底「${escapeHtml(rec.undercoverWord)}」
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;

  openModal({
    html: `
      <h3 class="modal-sheet__title">🏆 最近对局战绩</h3>
      ${listHtml}
      <div class="modal-actions">
        <button class="btn btn--secondary btn--block" id="modal-close-rec">关闭</button>
      </div>
    `,
    onMount(sheet, close) {
      sheet.querySelector('#modal-close-rec')?.addEventListener('click', close);
    },
  });
}
