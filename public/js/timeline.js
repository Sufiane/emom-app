import { stepsOf } from './pyramids.js';

const MAX_ROUNDS = 500;

export function timelineSegments(workout) {
  if (workout.type === 'pyramids') {
    const steps = stepsOf(workout);

    if (!steps.every((step) => step.work_sec > 0 && step.rest_sec >= 0)) {
      return [];
    }

    return steps.flatMap((step, index) => [
      { kind: 'work', sec: step.work_sec },
      ...(index < steps.length - 1 ? [{ kind: 'rest', sec: step.rest_sec }] : [])
    ]);
  }

  if (workout.type === 'random' || workout.type === 'beeps') {
    return [];
  }

  const rest = workout.rest_sec || 0;

  if (!Number.isInteger(workout.rounds) || workout.rounds < 1 || workout.rounds > MAX_ROUNDS || !(workout.work_sec > 0)) {
    return [];
  }

  return Array.from({ length: workout.rounds }, (_, index) => [
    { kind: 'work', sec: workout.work_sec },
    ...(rest > 0 && index < workout.rounds - 1 ? [{ kind: 'rest', sec: rest }] : [])
  ]).flat();
}
