import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { flashFor, formatNext, hapticPattern, nextPhaseOf, phaseFraction } from '../public/js/run-state.js';

const segments = [
  { kind: 'work', round: 1, start: 0, end: 40 },
  { kind: 'rest', round: 1, start: 40, end: 55 },
  { kind: 'work', round: 2, start: 55, end: 95 }
];

describe('nextPhaseOf', () => {
  describe('when an interval has a following segment', () => {
    it('returns its kind and length', () => {
      assert.deepEqual(nextPhaseOf('intervals', segments, 0), { kind: 'rest', seconds: 15 });
    });
  });

  describe('when on the last segment', () => {
    it('returns null', () => {
      assert.equal(nextPhaseOf('intervals', segments, 2), null);
    });
  });

  describe('when the workout is random or beeps', () => {
    it('hides the next phase', () => {
      assert.equal(nextPhaseOf('random', segments, 0), null);
      assert.equal(nextPhaseOf('beeps', segments, 0), null);
    });
  });
});

describe('phaseFraction', () => {
  it('reports progress within the segment', () => {
    assert.equal(phaseFraction(segments[1], 47.5), 0.5);
  });

  it('clamps outside the segment', () => {
    assert.equal(phaseFraction(segments[1], 10), 0);
    assert.equal(phaseFraction(segments[1], 99), 1);
  });
});

describe('formatNext', () => {
  it('shows short phases in seconds', () => {
    assert.equal(formatNext({ kind: 'rest', seconds: 15 }), 'REST 15s');
  });

  it('shows long phases as a clock', () => {
    assert.equal(formatNext({ kind: 'work', seconds: 90 }), 'WORK 01:30');
  });
});

describe('flashFor', () => {
  const state = (overrides) => ({ phase: 'work', round: 1, remainingPhase: 30, ...overrides });

  describe('on the first update', () => {
    it('does not flash', () => {
      assert.equal(flashFor(null, state({})).flash, null);
    });
  });

  describe('when the phase changes', () => {
    it('flashes a change', () => {
      const { current } = flashFor(null, state({}));

      assert.equal(flashFor(current, state({ phase: 'rest' })).flash, 'change');
    });
  });

  describe('when the round changes within the same phase kind', () => {
    it('flashes a change', () => {
      const { current } = flashFor(null, state({}));

      assert.equal(flashFor(current, state({ round: 2 })).flash, 'change');
    });
  });

  describe('when a new second starts inside the last 3 seconds', () => {
    it('flashes a tick', () => {
      const { current } = flashFor(null, state({ remainingPhase: 3.4 }));

      assert.equal(flashFor(current, state({ remainingPhase: 2.9 })).flash, 'tick');
    });
  });

  describe('when the second has not changed', () => {
    it('does not flash', () => {
      const { current } = flashFor(null, state({ remainingPhase: 2.9 }));

      assert.equal(flashFor(current, state({ remainingPhase: 2.2 })).flash, null);
    });
  });

  describe('when more than 3 seconds remain', () => {
    it('does not flash', () => {
      const { current } = flashFor(null, state({ remainingPhase: 10.5 }));

      assert.equal(flashFor(current, state({ remainingPhase: 9.8 })).flash, null);
    });
  });

  describe('when the phase length is unknown', () => {
    it('does not tick', () => {
      const { current } = flashFor(null, state({ remainingPhase: null }));

      assert.equal(flashFor(current, state({ remainingPhase: null })).flash, null);
    });
  });
});

describe('hapticPattern', () => {
  it('maps phases to patterns', () => {
    assert.deepEqual(hapticPattern('work'), [300]);
    assert.equal(hapticPattern('countdown'), null);
  });
});
