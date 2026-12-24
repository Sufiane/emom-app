import { getMixWithMusic } from './audio-prefs.js';
import { audioContextClass } from './playback.js';
import { playBell } from './timer.js';

const CLOSE_AFTER_MS = 3000;

export function playTestBell() {
  const ContextClass = audioContextClass();

  if (ContextClass == null) {
    return false;
  }

  if ('audioSession' in navigator) {
    try {
      navigator.audioSession.type = getMixWithMusic() ? 'ambient' : 'playback';
    } catch {
      // Value rejected; the default session still plays.
    }
  }

  const ctx = new ContextClass();

  ctx.resume().catch(() => {});
  playBell(ctx, ctx.currentTime + 0.05);
  setTimeout(() => ctx.close().catch(() => {}), CLOSE_AFTER_MS);

  return true;
}
