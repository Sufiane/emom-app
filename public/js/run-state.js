import { formatClock } from './schedule.js';

const FLASH_WINDOW_SECONDS = 3;
const UNKNOWN_NEXT_TYPES = new Set(['random', 'beeps']);

const HAPTIC_PATTERNS = {
  work: [300],
  rest: [100, 60, 100],
  finish: [500]
};

export function nextPhaseOf(workoutType, segments, index) {
  if (UNKNOWN_NEXT_TYPES.has(workoutType)) {
    return null;
  }

  const next = segments[index + 1];

  if (next == null) {
    return null;
  }

  return { kind: next.kind, seconds: next.end - next.start };
}

export function phaseFraction(segment, now) {
  const length = segment.end - segment.start;

  return Math.min(1, Math.max(0, (now - segment.start) / length));
}

export function formatNext(next) {
  const length = next.seconds < 60 ? `${next.seconds}s` : formatClock(next.seconds);

  return `${next.kind.toUpperCase()} ${length}`;
}

export function flashFor(previous, state) {
  const key = `${state.phase}:${state.round ?? 0}`;
  const second = state.remainingPhase == null ? null : Math.ceil(state.remainingPhase);
  const current = { key, second };

  if (previous == null || previous.key !== key) {
    return { current, flash: previous == null ? null : 'change' };
  }

  const inWindow = second != null && second >= 1 && second <= FLASH_WINDOW_SECONDS;
  const advanced = second !== previous.second;

  return { current, flash: inWindow && advanced ? 'tick' : null };
}

export function hapticPattern(phase) {
  return HAPTIC_PATTERNS[phase] ?? null;
}
