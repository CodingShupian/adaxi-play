/**
 * 轻量音效与触感震动模块（纯 Web Audio API 合成，零外部音频依赖）
 */

import { loadSoundEnabled, saveSoundEnabled } from './storage.js';

let audioCtx = null;
let soundEnabled = loadSoundEnabled();

function getAudioContext() {
  if (!soundEnabled) return null;
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration = 0.08, type = 'sine', volume = 0.12, delay = 0) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function vibrate(pattern = 15) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // 忽略不支持震动的设备
  }
}

export function isSoundEnabled() {
  return soundEnabled;
}

export function setSoundEnabled(next) {
  soundEnabled = Boolean(next);
  saveSoundEnabled(soundEnabled);
}

export const sound = {
  tap() {
    playTone(540, 0.045, 'triangle', 0.08);
    vibrate(10);
  },
  flip() {
    playTone(360, 0.07, 'sine', 0.1);
    playTone(580, 0.09, 'triangle', 0.1, 0.055);
    vibrate(18);
  },
  hide() {
    playTone(460, 0.06, 'sine', 0.08);
    playTone(310, 0.08, 'sine', 0.08, 0.045);
    vibrate(12);
  },
  eliminate() {
    playTone(260, 0.14, 'sawtooth', 0.09);
    playTone(180, 0.22, 'triangle', 0.11, 0.1);
    vibrate([25, 40, 45]);
  },
  tick() {
    playTone(880, 0.04, 'sine', 0.07);
  },
  alarm() {
    playTone(740, 0.12, 'square', 0.08);
    playTone(740, 0.12, 'square', 0.08, 0.16);
    playTone(980, 0.2, 'square', 0.09, 0.32);
    vibrate([60, 50, 60]);
  },
  victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      playTone(f, 0.18, 'triangle', 0.12, idx * 0.09);
    });
    vibrate([20, 30, 20, 30, 60]);
  },
};
