/**
 * 谁是卧底（WhoRU）应用主控制器
 */

import {
  PHASES,
  abortGameToReveal,
  completePlayerCardView,
  createGameSession,
  eliminatePlayer,
  resolveWhiteGuess,
  setPkCandidates,
  tallyVotes,
} from './core/engine.js';
import {
  addCustomPair,
  addUsedPair,
  clearUsedPairs,
  loadConfig,
  loadCustomPairs,
  loadRecords,
  loadUsedPairs,
  removeCustomPair,
  saveConfig,
  saveGameRecord,
} from './core/storage.js';
import { sound } from './core/sound.js';
import { closeModal, showToast } from './ui/dom.js';
import { renderSetupView } from './ui/setupView.js';
import { renderPassRevealView } from './ui/passRevealView.js';
import { renderPlayView, showEliminationModal } from './ui/playView.js';
import { renderResultView } from './ui/resultView.js';
import { renderWordbankView } from './ui/wordbankView.js';

const appState = {
  screen: 'setup', // 'setup' | 'wordbank' | 'game'
  config: loadConfig(),
  customPairs: loadCustomPairs(),
  usedPairs: loadUsedPairs(),
  records: loadRecords(),
  session: null,
  playUiState: {},
  wordbankState: {},
};

let cleanupActiveView = null;

function mountRoot() {
  return document.getElementById('app');
}

function startNewSession() {
  try {
    const session = createGameSession(
      appState.config,
      appState.customPairs,
      appState.usedPairs,
    );
    if (session.wordInfo.poolReset) {
      clearUsedPairs();
      appState.usedPairs = [];
      showToast('所选分类词库已全部玩完，已自动重新洗牌！');
    }
    appState.usedPairs = addUsedPair(session.wordInfo.key);
    appState.session = session;
    appState.playUiState = {
      voteMode: 'quick',
      voteCounts: {},
      speakerCursor: 0,
      timerLeft: session.config.speakSeconds || 0,
    };
    appState.screen = 'game';
    render();
  } catch (err) {
    showToast(err.message || '开局失败，请检查设置', 'error');
  }
}

function handleEliminationOutcome(result) {
  const session = appState.session;
  if (!session) return;

  // 重置投票计票与发言倒计时状态
  appState.playUiState.voteCounts = {};
  appState.playUiState.speakerCursor = 0;
  appState.playUiState.timerLeft = session.config.speakSeconds || 0;

  if (result.outcome === 'white_guess') {
    sound.eliminate();
    render();
    return;
  }

  if (result.outcome === 'finished') {
    appState.records = saveGameRecord(session);
    sound.victory();
    render();
    return;
  }

  // 游戏继续，弹出出局揭晓过渡提示
  sound.eliminate();
  render();
  showEliminationModal(result.eliminatedPlayer, session);
}

function render() {
  if (typeof cleanupActiveView === 'function') {
    cleanupActiveView();
    cleanupActiveView = null;
  }
  closeModal();

  const root = mountRoot();
  if (!root) return;

  window.scrollTo({ top: 0, behavior: 'instant' });

  if (appState.screen === 'wordbank') {
    renderWordbankView(root, {
      customPairs: appState.customPairs,
      usedPairs: appState.usedPairs,
      viewState: appState.wordbankState,
      onAddCustomPair(a, b) {
        appState.customPairs = addCustomPair(a, b);
        render();
      },
      onRemoveCustomPair(id) {
        appState.customPairs = removeCustomPair(id);
        render();
      },
      onClearUsedPairs() {
        clearUsedPairs();
        appState.usedPairs = [];
        render();
      },
      onBack() {
        appState.screen = 'setup';
        render();
      },
      onRerender() {
        render();
      },
    });
    return;
  }

  if (appState.screen === 'setup' || !appState.session) {
    renderSetupView(root, {
      config: appState.config,
      customPairs: appState.customPairs,
      usedPairs: appState.usedPairs,
      records: appState.records,
      onUpdateConfig(nextConfig) {
        appState.config = nextConfig;
        saveConfig(nextConfig);
        render();
      },
      onStartGame() {
        startNewSession();
      },
      onOpenWordbank() {
        appState.screen = 'wordbank';
        render();
      },
    });
    return;
  }

  const session = appState.session;

  if (session.phase === PHASES.PASS_REVEAL) {
    renderPassRevealView(root, {
      session,
      onCompletePlayer() {
        completePlayerCardView(session);
        render();
      },
      onRenamePlayer(idx, nextName) {
        if (session.players[idx]) {
          session.players[idx].name = nextName;
        }
        const nextNames = [...appState.config.playerNames];
        nextNames[idx] = nextName;
        appState.config = { ...appState.config, playerNames: nextNames };
        saveConfig(appState.config);
        render();
      },
      onAbortToSetup() {
        appState.session = null;
        appState.screen = 'setup';
        render();
      },
      onRedeal() {
        startNewSession();
      },
    });
    return;
  }

  if (session.phase === PHASES.SPEAKING || session.phase === PHASES.WHITE_GUESS) {
    cleanupActiveView = renderPlayView(root, {
      session,
      uiState: appState.playUiState,
      onEliminate(playerId) {
        try {
          const result = eliminatePlayer(session, playerId);
          handleEliminationOutcome(result);
        } catch (err) {
          showToast(err.message || '操作失败', 'error');
        }
      },
      onTallySubmit(voteCounts) {
        const tally = tallyVotes(session, voteCounts);
        if (tally.status === 'empty') {
          showToast('请至少记录 1 票后再结算', 'error');
          return;
        }
        if (tally.status === 'tie') {
          appState.playUiState.voteCounts = {};
          const names = tally.tiedIds
            .map((id) => session.players.find((p) => p.id === id)?.name || `${id}号`)
            .join('、');
          showToast(`⚖️ ${names} 并列最高票（${tally.maxVotes}票），进入平票 PK！`, 'info', 3000);
          render();
          return;
        }
        if (tally.status === 'eliminated' && tally.targetId) {
          const result = eliminatePlayer(session, tally.targetId);
          handleEliminationOutcome(result);
        }
      },
      onSetPk(playerIds) {
        setPkCandidates(session, playerIds);
        appState.playUiState.voteCounts = {};
        if (playerIds.length >= 2) {
          showToast('⚔️ 已进入平票 PK 模式！');
        } else {
          showToast('已取消平票 PK');
        }
        render();
      },
      onResolveWhiteGuess(isCorrect, guessedWord) {
        try {
          const result = resolveWhiteGuess(session, isCorrect, guessedWord);
          appState.playUiState.voteCounts = {};
          appState.playUiState.speakerCursor = 0;
          appState.playUiState.timerLeft = session.config.speakSeconds || 0;
          if (result.outcome === 'finished') {
            appState.records = saveGameRecord(session);
          } else {
            showToast(`白板未猜中，继续进入第 ${session.round} 轮！`);
          }
          render();
        } catch (err) {
          showToast(err.message || '判定失败', 'error');
        }
      },
      onRevealAllNow() {
        abortGameToReveal(session);
        render();
      },
      onBackToSetup() {
        appState.session = null;
        appState.screen = 'setup';
        render();
      },
      onRerender() {
        render();
      },
    });
    return;
  }

  if (session.phase === PHASES.FINISHED) {
    renderResultView(root, {
      session,
      onPlayAgain() {
        startNewSession();
      },
      onBackToSetup() {
        appState.session = null;
        appState.screen = 'setup';
        render();
      },
    });
  }
}

// 注册 PWA Service Worker（支持离线运行）
if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

render();
