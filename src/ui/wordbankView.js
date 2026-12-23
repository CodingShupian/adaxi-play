/**
 * 分类词库浏览器与自定义词对管理视图
 */

import {
  WORD_CATEGORIES,
  getTotalBuiltinPairCount,
  makePairKey,
} from '../data/wordbank.js';
import { sound } from '../core/sound.js';
import { escapeHtml, showToast } from './dom.js';

export function renderWordbankView(container, ctx) {
  const {
    customPairs,
    usedPairs,
    viewState,
    onAddCustomPair,
    onRemoveCustomPair,
    onClearUsedPairs,
    onBack,
    onRerender,
  } = ctx;

  if (!viewState.activeCatId) {
    viewState.activeCatId = customPairs.length > 0 ? 'custom' : WORD_CATEGORIES[0].id;
  }
  if (typeof viewState.revealWords !== 'boolean') {
    viewState.revealWords = false; // 默认防剧透遮罩
  }
  if (typeof viewState.searchQuery !== 'string') {
    viewState.searchQuery = '';
  }

  const usedSet = new Set(usedPairs || []);
  const totalBuiltin = getTotalBuiltinPairCount();

  const allTabs = [
    { id: 'custom', name: '自定义词库', icon: '✨', count: customPairs.length },
    ...WORD_CATEGORIES.map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      count: c.pairs.length,
    })),
  ];

  const query = viewState.searchQuery.trim().toLowerCase();
  let displayedPairs = [];

  if (query) {
    // 全局搜索
    for (const item of customPairs) {
      if (item.wordA.toLowerCase().includes(query) || item.wordB.toLowerCase().includes(query)) {
        displayedPairs.push({
          categoryId: 'custom',
          categoryName: '自定义词库',
          wordA: item.wordA,
          wordB: item.wordB,
          customId: item.id,
          used: usedSet.has(makePairKey('custom', [item.wordA, item.wordB])),
        });
      }
    }
    for (const cat of WORD_CATEGORIES) {
      for (const [a, b] of cat.pairs) {
        if (
          a.toLowerCase().includes(query) ||
          b.toLowerCase().includes(query) ||
          cat.name.toLowerCase().includes(query)
        ) {
          displayedPairs.push({
            categoryId: cat.id,
            categoryName: cat.name,
            wordA: a,
            wordB: b,
            customId: null,
            used: usedSet.has(makePairKey(cat.id, [a, b])),
          });
        }
      }
    }
  } else if (viewState.activeCatId === 'custom') {
    displayedPairs = customPairs.map((item) => ({
      categoryId: 'custom',
      categoryName: '自定义词库',
      wordA: item.wordA,
      wordB: item.wordB,
      customId: item.id,
      used: usedSet.has(makePairKey('custom', [item.wordA, item.wordB])),
    }));
  } else {
    const activeCat = WORD_CATEGORIES.find((c) => c.id === viewState.activeCatId) || WORD_CATEGORIES[0];
    displayedPairs = activeCat.pairs.map(([a, b]) => ({
      categoryId: activeCat.id,
      categoryName: activeCat.name,
      wordA: a,
      wordB: b,
      customId: null,
      used: usedSet.has(makePairKey(activeCat.id, [a, b])),
    }));
  }

  container.innerHTML = `
    <div class="screen screen--full anim-fade-up">
      <header class="topbar">
        <div class="topbar__left">
          <button class="icon-btn" id="wb-back" title="返回" aria-label="返回">←</button>
          <h2 class="topbar__title">词库大全</h2>
        </div>
        <div class="topbar__right">
          <button class="btn btn--ghost" id="wb-toggle-mask">
            ${viewState.revealWords ? '🙈 隐藏防剧透' : '👁️ 显示词语'}
          </button>
        </div>
      </header>

      <main class="content">
        <!-- 统计与重置 -->
        <section class="panel" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;">
          <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.5;">
            <div>内置 <strong style="color:var(--text-primary);">${WORD_CATEGORIES.length} 大分类 · ${totalBuiltin} 组</strong> · 自定义 <strong style="color:var(--text-primary);">${customPairs.length} 组</strong></div>
            <div>已玩过 <strong style="color:#fcd34d;">${usedPairs.length}</strong> 组（抽完前自动去重）</div>
          </div>
          <button class="btn btn--secondary btn--sm" id="wb-reset-used" ${usedPairs.length === 0 ? 'disabled' : ''}>
            重置已用
          </button>
        </section>

        <!-- 添加自定义词对 -->
        <section class="panel">
          <div class="panel__head">
            <h3 class="panel__title">✨ 添加我的专属词对</h3>
          </div>
          <div class="input-row">
            <input class="input" id="wb-input-a" type="text" maxlength="16" placeholder="词语 A（如：海底捞）" />
            <input class="input" id="wb-input-b" type="text" maxlength="16" placeholder="词语 B（如：呷哺呷哺）" />
          </div>
          <button class="btn btn--primary btn--block" id="wb-add-btn" style="margin-top:10px;min-height:42px;">
            ＋ 加入自定义词库
          </button>
        </section>

        <!-- 搜索与分类浏览 -->
        <section class="panel" style="display:flex;flex-direction:column;gap:12px;">
          <input
            class="input"
            id="wb-search"
            type="search"
            value="${escapeHtml(viewState.searchQuery)}"
            placeholder="🔍 搜索词库关键词或分类名..."
          />

          <div class="order-strip" aria-label="词库分类切换">
            ${allTabs
              .map(
                (t) => `
              <button
                class="order-tag ${!query && viewState.activeCatId === t.id ? 'is-active' : ''}"
                data-wb-tab="${t.id}"
              >
                ${t.icon} ${escapeHtml(t.name)} (${t.count})
              </button>
            `,
              )
              .join('')}
          </div>

          <div class="pair-list">
            ${
              displayedPairs.length === 0
                ? `<p class="panel__hint" style="text-align:center;padding:20px 0;">${
                    viewState.activeCatId === 'custom' && !query
                      ? '还没有自定义词对，可以在上方添加朋友们专属的内部梗哦！'
                      : '没有找到匹配的词对'
                  }</p>`
                : displayedPairs
                    .map(
                      (item) => `
                  <div class="pair-item">
                    <div class="pair-item__words ${viewState.revealWords ? '' : 'is-masked'}">
                      <span>${escapeHtml(item.wordA)}</span>
                      <span style="color:var(--text-muted);margin:0 6px;">vs</span>
                      <span>${escapeHtml(item.wordB)}</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                      ${item.used ? `<span style="font-size:11px;color:#fcd34d;font-weight:700;">已玩过</span>` : ''}
                      ${
                        item.customId
                          ? `<button class="btn btn--ghost btn--sm" data-del-custom="${item.customId}" style="color:#fda4af;">删除</button>`
                          : ''
                      }
                    </div>
                  </div>
                `,
                    )
                    .join('')
            }
          </div>
        </section>
      </main>
    </div>
  `;

  container.querySelector('#wb-back')?.addEventListener('click', () => {
    sound.tap();
    onBack();
  });

  container.querySelector('#wb-toggle-mask')?.addEventListener('click', () => {
    sound.tap();
    viewState.revealWords = !viewState.revealWords;
    onRerender();
  });

  container.querySelector('#wb-reset-used')?.addEventListener('click', () => {
    sound.tap();
    onClearUsedPairs();
    showToast('已重置已用词记录，全部词库可重新抽取', 'success');
  });

  container.querySelector('#wb-add-btn')?.addEventListener('click', () => {
    const a = container.querySelector('#wb-input-a')?.value || '';
    const b = container.querySelector('#wb-input-b')?.value || '';
    try {
      onAddCustomPair(a, b);
      sound.flip();
      viewState.activeCatId = 'custom';
      viewState.revealWords = true;
      onRerender();
      showToast('已添加到自定义词库！', 'success');
    } catch (err) {
      showToast(err.message || '添加失败', 'error');
    }
  });

  const searchInput = container.querySelector('#wb-search');
  searchInput?.addEventListener('input', (e) => {
    viewState.searchQuery = e.target.value;
    if (viewState.searchQuery.trim()) {
      viewState.revealWords = true;
    }
    onRerender();
    // 保持输入焦点和光标位置
    const nextInput = container.querySelector('#wb-search');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }
  });

  container.querySelectorAll('[data-wb-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.tap();
      viewState.searchQuery = '';
      viewState.activeCatId = btn.getAttribute('data-wb-tab');
      onRerender();
    });
  });

  container.querySelectorAll('[data-del-custom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.tap();
      const id = btn.getAttribute('data-del-custom');
      onRemoveCustomPair(id);
      showToast('已删除自定义词对');
    });
  });
}
