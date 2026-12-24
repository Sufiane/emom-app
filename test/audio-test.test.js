import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { playTestBell } from '../public/js/audio-test.js';

describe('playTestBell', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');

  afterEach(() => {
    if (original) {
      Object.defineProperty(globalThis, 'AudioContext', original);
    } else {
      delete globalThis.AudioContext;
    }
  });

  describe('when Web Audio is unavailable', () => {
    it('returns false', () => {
      delete globalThis.AudioContext;
      assert.equal(playTestBell(), false);
    });
  });
});
