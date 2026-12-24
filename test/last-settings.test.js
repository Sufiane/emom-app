import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { loadLastSettings, sanitizeSettings, saveLastSettings } from '../public/js/last-settings.js';

function memoryStorage() {
  const store = new Map();

  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value))
  };
}

describe('last settings', () => {
  let original;

  beforeEach(() => {
    original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  });

  afterEach(() => {
    if (original) {
      Object.defineProperty(globalThis, 'localStorage', original);
    } else {
      delete globalThis.localStorage;
    }
  });

  function useStorage(storage) {
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  }

  describe('when nothing is stored', () => {
    it('loads null', () => {
      useStorage(memoryStorage());
      assert.equal(loadLastSettings(), null);
    });
  });

  describe('when settings were saved', () => {
    it('loads them back', () => {
      useStorage(memoryStorage());
      saveLastSettings({ type: 'intervals', work: 30, rest: 15, rounds: 8, lead: 5 });
      assert.deepEqual(loadLastSettings(), { type: 'intervals', work: 30, rest: 15, rounds: 8, lead: 5 });
    });
  });

  describe('when stored JSON is corrupt', () => {
    it('loads null', () => {
      useStorage({ getItem: () => '{nope', setItem: () => {} });
      assert.equal(loadLastSettings(), null);
    });
  });

  describe('when storage throws', () => {
    const throwing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      }
    };

    it('loads null and does not throw on save', () => {
      useStorage(throwing);
      assert.equal(loadLastSettings(), null);
      assert.doesNotThrow(() => saveLastSettings({ type: 'emom' }));
    });
  });

  describe('sanitizeSettings', () => {
    it('rejects an unknown type', () => {
      assert.equal(sanitizeSettings({ type: 'zumba' }), null);
    });

    it('drops non-numeric and unknown fields', () => {
      assert.deepEqual(sanitizeSettings({ type: 'emom', rounds: '10', lead: 7, evil: 1 }), { type: 'emom', lead: 7 });
    });

    it('keeps valid pyramid fields and drops bad ones', () => {
      assert.deepEqual(
        sanitizeSettings({ type: 'pyramids', pyramidMode: 'hard', layers: [20, 30, 40] }),
        { type: 'pyramids', pyramidMode: 'hard', layers: [20, 30, 40] }
      );
      assert.deepEqual(sanitizeSettings({ type: 'pyramids', pyramidMode: 'x', layers: [20, 'a'] }), { type: 'pyramids' });
    });
  });
});
