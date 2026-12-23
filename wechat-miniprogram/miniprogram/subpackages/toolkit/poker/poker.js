const { shuffleArray } = require('../../../utils/engine');
const { vibrate } = require('../../../utils/storage');

const SUITS = [
  { id: 'spade', name: '黑桃', symbol: '♠', isRed: false },
  { id: 'heart', name: '红桃', symbol: '♥', isRed: true },
  { id: 'club', name: '梅花', symbol: '♣', isRed: false },
  { id: 'diamond', name: '方块', symbol: '♦', isRed: true },
];

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const DRINK_RULES = {
  A: '指定牌：指定在场任意 1 位朋友喝一口！',
  2: '陪酒牌：在下次有人抽到 2 之前，谁喝你都陪半口！',
  3: '逛三园：从你开始玩「逛三园 / 词语接龙」，卡壳受罚！',
  4: '照相机：随时喊「定」，所有人必须保持静止 5 秒，动者受罚！',
  5: '摸鼻子：随时偷偷摸鼻子，最后一个反应过来跟着摸的人受罚！',
  6: '找同花：说出 6 个同一类事物，说不出受罚！',
  7: '逢 7 过：从你开始数数，遇 7 或 7 的倍数拍手跳过！',
  8: '免死/厕所牌：恭喜获得一次「免罚或离席特权」！',
  9: '独饮牌：抽到 9 自己乖乖喝一口！',
  10: '神经病：别人叫你名字绝对不能答应，答应就受罚！',
  J: '左边喝：坐在你左边的朋友喝一口！',
  Q: '右边喝：坐在你右边的朋友喝一口！',
  K: '国王牌：给全场公杯倒一点饮料，或定一条本桌新规矩！',
  SJ: '小王护身符：指定任意两人猜拳，输者受罚！',
  BJ: '大王全场干杯：全场举杯同乐，一起喝一口！',
};

function buildDeck(includeJokers) {
  const cards = [];
  for (const s of SUITS) {
    for (const r of RANKS) {
      cards.push({
        id: `${s.id}_${r}`,
        rankLabel: r,
        suitSymbol: s.symbol,
        centerArt: s.symbol,
        fullName: `${s.name} ${r}`,
        isRed: s.isRed,
        isJoker: false,
        drinkRule: DRINK_RULES[r],
      });
    }
  }
  if (includeJokers) {
    cards.push({
      id: 'joker_small',
      rankLabel: '王',
      suitSymbol: '🃏',
      centerArt: '🃏',
      fullName: '小王 · JOKER',
      isRed: false,
      isJoker: true,
      drinkRule: DRINK_RULES.SJ,
    });
    cards.push({
      id: 'joker_big',
      rankLabel: '王',
      suitSymbol: '👑',
      centerArt: '👑',
      fullName: '大王 · JOKER',
      isRed: true,
      isJoker: true,
      drinkRule: DRINK_RULES.BJ,
    });
  }
  return shuffleArray(cards);
}

Page({
  data: {
    includeJokers: true,
    mode: 'deck', // deck(不放回) | infinite(无限随机)
    totalDeckSize: 54,
    remainingCount: 54,
    currentCard: null,
    isShuffling: false,
    showDrinkingRule: true,
    drawnHistory: [],
  },

  deck: [],
  drawSeq: 0,

  onLoad() {
    this.resetDeck(true, false);
  },

  resetDeck(includeJokers, animate = true) {
    this.deck = buildDeck(includeJokers);
    this.setData({
      includeJokers,
      totalDeckSize: this.deck.length,
      remainingCount: this.deck.length,
      currentCard: null,
      drawnHistory: [],
      isShuffling: animate,
    });
    if (animate) {
      vibrate('medium');
      setTimeout(() => {
        this.setData({ isShuffling: false });
      }, 380);
    }
  },

  onToggleJokers() {
    vibrate();
    const next = !this.data.includeJokers;
    this.resetDeck(next, true);
    wx.showToast({ title: next ? '已切换为 54 张（含大小王）' : '已切换为 52 张标准牌', icon: 'none' });
  },

  onToggleMode() {
    vibrate();
    const next = this.data.mode === 'deck' ? 'infinite' : 'deck';
    this.setData({ mode: next });
    wx.showToast({ title: next === 'deck' ? '整副不放回抽牌模式' : '无限随机抽牌模式', icon: 'none' });
  },

  onToggleRule() {
    vibrate();
    this.setData({ showDrinkingRule: !this.data.showDrinkingRule });
  },

  onShuffleDeck() {
    this.resetDeck(this.data.includeJokers, true);
    wx.showToast({ title: '🔀 已重新洗牌！', icon: 'none' });
  },

  onDrawCard() {
    if (this.data.isShuffling) return;

    if (this.data.mode === 'deck' && this.deck.length === 0) {
      this.onShuffleDeck();
      return;
    }

    vibrate('medium');
    let card = null;
    if (this.data.mode === 'deck') {
      card = this.deck.pop();
    } else {
      const full = buildDeck(this.data.includeJokers);
      card = full[Math.floor(Math.random() * full.length)];
    }

    this.drawSeq += 1;
    const itemWithUid = { ...card, uid: `d_${this.drawSeq}` };
    const drawnHistory = [itemWithUid, ...this.data.drawnHistory].slice(0, 54);

    this.setData({
      currentCard: itemWithUid,
      remainingCount: this.deck.length,
      drawnHistory,
    });
  },
});
