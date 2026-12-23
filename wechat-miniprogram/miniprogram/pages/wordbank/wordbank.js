const {
  WORD_CATEGORIES,
  getTotalBuiltinPairCount,
  makePairKey,
} = require('../../utils/wordbank');
const {
  loadCustomPairs,
  addCustomPair,
  removeCustomPair,
  loadUsedPairs,
  clearUsedPairs,
  vibrate,
} = require('../../utils/storage');

Page({
  data: {
    categoryCount: WORD_CATEGORIES.length,
    builtinCount: getTotalBuiltinPairCount(),
    customCount: 0,
    usedCount: 0,
    tabs: [],
    activeTab: WORD_CATEGORIES[0].id,
    revealWords: false,
    searchQuery: '',
    wordA: '',
    wordB: '',
    displayedPairs: [],
  },

  onShow() {
    this.refreshList();
  },

  refreshList() {
    const customPairs = loadCustomPairs();
    const usedPairs = loadUsedPairs();
    const usedSet = new Set(usedPairs);

    const tabs = [
      { id: 'custom', name: '自定义词库', icon: '✨', count: customPairs.length },
      ...WORD_CATEGORIES.map((c) => ({
        id: c.id,
        name: c.name,
        icon: c.icon,
        count: c.pairs.length,
      })),
    ];

    const q = String(this.data.searchQuery || '').trim().toLowerCase();
    let list = [];

    if (q) {
      customPairs.forEach((item) => {
        if (item.wordA.toLowerCase().includes(q) || item.wordB.toLowerCase().includes(q)) {
          list.push({
            wordA: item.wordA,
            wordB: item.wordB,
            customId: item.id,
            used: usedSet.has(makePairKey('custom', [item.wordA, item.wordB])),
          });
        }
      });
      WORD_CATEGORIES.forEach((cat) => {
        cat.pairs.forEach(([a, b]) => {
          if (
            a.toLowerCase().includes(q) ||
            b.toLowerCase().includes(q) ||
            cat.name.toLowerCase().includes(q)
          ) {
            list.push({
              wordA: a,
              wordB: b,
              customId: '',
              used: usedSet.has(makePairKey(cat.id, [a, b])),
            });
          }
        });
      });
    } else if (this.data.activeTab === 'custom') {
      list = customPairs.map((item) => ({
        wordA: item.wordA,
        wordB: item.wordB,
        customId: item.id,
        used: usedSet.has(makePairKey('custom', [item.wordA, item.wordB])),
      }));
    } else {
      const cat = WORD_CATEGORIES.find((c) => c.id === this.data.activeTab) || WORD_CATEGORIES[0];
      list = cat.pairs.map(([a, b]) => ({
        wordA: a,
        wordB: b,
        customId: '',
        used: usedSet.has(makePairKey(cat.id, [a, b])),
      }));
    }

    this.setData({
      tabs,
      customCount: customPairs.length,
      usedCount: usedPairs.length,
      displayedPairs: list,
    });
  },

  onToggleMask() {
    vibrate();
    this.setData({ revealWords: !this.data.revealWords });
  },

  onResetUsed() {
    vibrate();
    clearUsedPairs();
    this.refreshList();
    wx.showToast({ title: '已重置已用词记录', icon: 'success' });
  },

  onInputA(e) {
    this.setData({ wordA: e.detail.value });
  },

  onInputB(e) {
    this.setData({ wordB: e.detail.value });
  },

  onAddCustom() {
    try {
      addCustomPair(this.data.wordA, this.data.wordB);
      vibrate('medium');
      this.setData({
        wordA: '',
        wordB: '',
        activeTab: 'custom',
        revealWords: true,
        searchQuery: '',
      });
      this.refreshList();
      wx.showToast({ title: '已添加到自定义词库', icon: 'success' });
    } catch (err) {
      wx.showToast({ title: err.message || '添加失败', icon: 'none' });
    }
  },

  onDeleteCustom(e) {
    vibrate();
    removeCustomPair(e.currentTarget.dataset.id);
    this.refreshList();
    wx.showToast({ title: '已删除', icon: 'none' });
  },

  onSearchInput(e) {
    const val = e.detail.value;
    this.setData({
      searchQuery: val,
      revealWords: val.trim() ? true : this.data.revealWords,
    });
    this.refreshList();
  },

  onSelectTab(e) {
    vibrate();
    this.setData({
      activeTab: e.currentTarget.dataset.id,
      searchQuery: '',
    });
    this.refreshList();
  },
});
