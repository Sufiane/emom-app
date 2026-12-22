export const MIN_BEEPS_TOTAL_SEC = 10;
export const MAX_BEEPS_TOTAL_SEC = 3600;
export const MIN_BEEP_INTERVAL_SEC = 2;
export const MAX_BEEP_INTERVAL_SEC = 600;
export const MIN_BEEP_COUNT = 1;
export const MAX_BEEP_COUNT = 300;

function isInteger(value) {
  return Number.isInteger(value);
}

export function maxBeeps({ totalSec, minIntervalSec }) {
  return Math.floor(totalSec / minIntervalSec);
}

export function validateBeepsConfig({ totalSec, minIntervalSec, minBeeps }) {
  if (![totalSec, minIntervalSec, minBeeps].every(isInteger)) {
    return 'config_invalid';
  }

  if (totalSec < MIN_BEEPS_TOTAL_SEC || totalSec > MAX_BEEPS_TOTAL_SEC) {
    return 'total_out_of_range';
  }

  if (minIntervalSec < MIN_BEEP_INTERVAL_SEC || minIntervalSec > MAX_BEEP_INTERVAL_SEC) {
    return 'interval_out_of_range';
  }

  if (minBeeps < MIN_BEEP_COUNT || minBeeps > MAX_BEEP_COUNT) {
    return 'beeps_out_of_range';
  }

  if (minBeeps * minIntervalSec > totalSec) {
    return 'beeps_infeasible';
  }

  return null;
}

function randomInt(random, maxInclusive) {
  return Math.floor(random() * (maxInclusive + 1));
}

export function generateBeepSchedule({ totalSec, minIntervalSec, minBeeps, random = Math.random }) {
  const error = validateBeepsConfig({ totalSec, minIntervalSec, minBeeps });

  if (error != null) {
    throw new Error(error);
  }

  const most = maxBeeps({ totalSec, minIntervalSec });
  const count = minBeeps + randomInt(random, Math.floor((most - minBeeps) / 2));
  const free = totalSec - count * minIntervalSec;

  const offsets = [];

  for (let i = 0; i < count; i++) {
    offsets.push(random() * free);
  }

  offsets.sort((left, right) => left - right);

  return offsets.map((offset, index) => (index + 1) * minIntervalSec + offset);
}

export function beepsHeard(times, elapsed) {
  let heard = 0;

  while (heard < times.length && times[heard] <= elapsed) {
    heard += 1;
  }

  return heard;
}
