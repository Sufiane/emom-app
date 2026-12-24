const KEY = 'emom.lastSettings';
const TYPES = ['emom', 'intervals', 'random', 'pyramids', 'beeps'];
const NUMBER_KEYS = [
  'interval', 'rounds', 'lead', 'work', 'rest', 'totalMin', 'minRest', 'burstMin', 'burstMax',
  'pyramidRest', 'beepsTotalMin', 'beepsInterval', 'beepsMin'
];

export function sanitizeSettings(raw) {
  if (raw == null || typeof raw !== 'object' || !TYPES.includes(raw.type)) {
    return null;
  }

  const settings = { type: raw.type };

  for (const key of NUMBER_KEYS) {
    if (typeof raw[key] === 'number' && Number.isFinite(raw[key])) {
      settings[key] = raw[key];
    }
  }

  if (raw.pyramidMode === 'normal' || raw.pyramidMode === 'hard') {
    settings.pyramidMode = raw.pyramidMode;
  }

  if (Array.isArray(raw.layers) && raw.layers.length > 0 && raw.layers.every((layer) => Number.isFinite(layer))) {
    settings.layers = raw.layers.map(Number);
  }

  return settings;
}

export function loadLastSettings() {
  try {
    return sanitizeSettings(JSON.parse(globalThis.localStorage.getItem(KEY)));
  } catch {
    return null;
  }
}

export function saveLastSettings(settings) {
  try {
    globalThis.localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage blocked: settings are not remembered.
  }
}
