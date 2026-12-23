import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { stepValue } from '../public/js/stepper.js';

const base = { min: 1, max: 10, step: 1 };

describe('stepValue', () => {
  describe('when stepping up within range', () => {
    it('adds the step', () => {
      assert.equal(stepValue({ ...base, value: 4, direction: 1 }), 5);
    });
  });

  describe('when stepping past the maximum', () => {
    it('clamps to max', () => {
      assert.equal(stepValue({ ...base, value: 10, direction: 1 }), 10);
    });
  });

  describe('when stepping below the minimum', () => {
    it('clamps to min', () => {
      assert.equal(stepValue({ ...base, value: 1, direction: -1 }), 1);
    });
  });

  describe('when the value is not a number', () => {
    it('starts from min', () => {
      assert.equal(stepValue({ ...base, value: NaN, direction: 1 }), 2);
    });
  });

  describe('when the step is fractional', () => {
    it('avoids floating point drift', () => {
      assert.equal(stepValue({ min: 0.5, max: 60, step: 0.1, value: 0.2, direction: 1 }), 0.5);
      assert.equal(stepValue({ min: 0, max: 60, step: 0.1, value: 0.2, direction: 1 }), 0.3);
    });
  });
});
