import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { beepsHeard, generateBeepSchedule, maxBeeps, validateBeepsConfig } from '../public/js/random-beeps.js';

function seededRandom(seed) {
  let state = seed;

  return () => {
    state = (state + 0x6d_2b_79_f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const CONFIG = { totalSec: 300, minIntervalSec: 10, minBeeps: 10 };

describe('maxBeeps', () => {
  it('fits as many intervals as the total allows', () => {
    assert.equal(maxBeeps(CONFIG), 30);
  });
});

describe('validateBeepsConfig', () => {
  describe('when the config is feasible', () => {
    it('returns null', () => {
      assert.equal(validateBeepsConfig(CONFIG), null);
    });
  });

  describe('when beeps times interval exactly equals the total', () => {
    it('returns null', () => {
      assert.equal(validateBeepsConfig({ ...CONFIG, minBeeps: 30 }), null);
    });
  });

  describe('when beeps times interval exceeds the total', () => {
    it('returns beeps_infeasible', () => {
      assert.equal(validateBeepsConfig({ ...CONFIG, minBeeps: 31 }), 'beeps_infeasible');
    });
  });

  describe('when a field is not an integer', () => {
    it('returns config_invalid', () => {
      assert.equal(validateBeepsConfig({ ...CONFIG, minBeeps: Number.NaN }), 'config_invalid');
      assert.equal(validateBeepsConfig({ ...CONFIG, minIntervalSec: 2.5 }), 'config_invalid');
    });
  });

  describe('when a field is out of range', () => {
    it('returns the matching code', () => {
      assert.equal(validateBeepsConfig({ ...CONFIG, totalSec: 5 }), 'total_out_of_range');
      assert.equal(validateBeepsConfig({ ...CONFIG, minIntervalSec: 1 }), 'interval_out_of_range');
      assert.equal(validateBeepsConfig({ ...CONFIG, minBeeps: 0 }), 'beeps_out_of_range');
    });
  });
});

describe('generateBeepSchedule', () => {
  describe('when the config is infeasible', () => {
    it('throws the validation code', () => {
      assert.throws(() => generateBeepSchedule({ ...CONFIG, minBeeps: 31 }), { message: 'beeps_infeasible' });
    });
  });

  describe('for many random seeds', () => {
    it('keeps the minimum count, the minimum gap and stays inside the total', () => {
      const configs = [CONFIG, { totalSec: 60, minIntervalSec: 5, minBeeps: 12 }, { totalSec: 30, minIntervalSec: 30, minBeeps: 1 }];

      for (const config of configs) {
        for (let seed = 1; seed <= 200; seed++) {
          const times = generateBeepSchedule({ ...config, random: seededRandom(seed) });

          assert.ok(times.length >= config.minBeeps);
          assert.ok(times.length <= maxBeeps(config));
          assert.ok(times[0] >= config.minIntervalSec);
          assert.ok(times.at(-1) <= config.totalSec);

          for (let i = 1; i < times.length; i++) {
            assert.ok(times[i] - times[i - 1] >= config.minIntervalSec - 1e-9);
          }
        }
      }
    });
  });

  describe('when beeps times interval equals the total', () => {
    it('places a beep at every interval', () => {
      const times = generateBeepSchedule({ totalSec: 30, minIntervalSec: 10, minBeeps: 3 });

      assert.deepEqual(times, [10, 20, 30]);
    });
  });

  describe('when random always returns zero', () => {
    it('produces exactly the minimum beeps packed at the minimum gap', () => {
      const times = generateBeepSchedule({ ...CONFIG, random: () => 0 });

      assert.equal(times.length, 10);
      assert.deepEqual(times, [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    });
  });
});

describe('beepsHeard', () => {
  it('counts beeps at or before the elapsed time', () => {
    assert.equal(beepsHeard([10, 20, 30], 9.9), 0);
    assert.equal(beepsHeard([10, 20, 30], 20), 2);
    assert.equal(beepsHeard([10, 20, 30], 99), 3);
  });
});
