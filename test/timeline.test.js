import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { timelineSegments } from '../public/js/timeline.js';

describe('timelineSegments', () => {
  describe('when the workout is intervals', () => {
    it('alternates work and rest and drops the final rest', () => {
      const segments = timelineSegments({ type: 'intervals', rounds: 2, work_sec: 20, rest_sec: 10 });

      assert.deepEqual(segments, [
        { kind: 'work', sec: 20 },
        { kind: 'rest', sec: 10 },
        { kind: 'work', sec: 20 }
      ]);
    });
  });

  describe('when the workout is an emom', () => {
    it('has one work segment per round and no rest', () => {
      const segments = timelineSegments({ type: 'emom', rounds: 3, work_sec: 60, rest_sec: 0 });

      assert.equal(segments.length, 3);
      assert.ok(segments.every((segment) => segment.kind === 'work'));
    });
  });

  describe('when the workout is a hard pyramid', () => {
    it('uses the shared rest between steps', () => {
      const segments = timelineSegments({ type: 'pyramids', mode: 'hard', layers: [20, 30], rest_sec: 10 });
      const total = segments.reduce((sum, segment) => sum + segment.sec, 0);

      assert.equal(segments.length, 5);
      assert.equal(total, 20 + 30 + 20 + 2 * 10);
    });
  });

  describe('when the workout is random or beeps', () => {
    it('has no segments', () => {
      assert.deepEqual(timelineSegments({ type: 'random' }), []);
      assert.deepEqual(timelineSegments({ type: 'beeps' }), []);
    });
  });

  describe('when the inputs are invalid', () => {
    it('has no segments', () => {
      assert.deepEqual(timelineSegments({ type: 'intervals', rounds: 0, work_sec: 20, rest_sec: 10 }), []);
      assert.deepEqual(timelineSegments({ type: 'pyramids', mode: 'normal', layers: [20, NaN, 40] }), []);
    });
  });
});
