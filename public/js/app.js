import { api } from './api.js';
import { playTestBell } from './audio-test.js';
import { getMixWithMusic, isIos, setMixWithMusic } from './audio-prefs.js';
import { loadLastSettings, saveLastSettings } from './last-settings.js';
import { MAX_WORK_SEC, MIN_LAYERS, MIN_WORK_SEC, stepsOf, validatePyramid } from './pyramids.js';
import { maxBeeps, validateBeepsConfig } from './random-beeps.js';
import { maxBursts, validateRandomConfig } from './random-hiit.js';
import { flashFor, formatNext, hapticPattern } from './run-state.js';
import { formatClock, formatTotalOrPlaceholder, intervalTotalSeconds, pyramidTotalSeconds, workoutTotalSeconds } from './schedule.js';
import { mountStepper } from './stepper.js';
import { timelineSegments } from './timeline.js';
import { commitPendingToast, showUndoToast } from './undo-toast.js';
import { WorkoutTimer } from './timer.js';

const byId = (id) => document.getElementById(id);
const views = ['auth', 'list', 'form', 'runner'];
let loggedIn = false;

function showView(name) {
  for (const view of views) {
    byId(`view-${view}`).classList.toggle('hidden', view !== name);
  }

  document.body.dataset.view = name;
}

function applyChrome() {
  byId('logout-btn').classList.toggle('hidden', !loggedIn);
  byId('login-btn').classList.toggle('hidden', loggedIn);
  byId('guest-banner').classList.toggle('hidden', loggedIn);
  byId('learn').classList.toggle('hidden', loggedIn);
}

const TYPE_DESCRIPTIONS = {
  emom: 'Start a set at the top of every interval and rest for whatever time is left.',
  intervals: 'Alternating high-intensity work and recovery periods.',
  random: 'Random work bursts separated by rest, so you never know when the next one starts.',
  pyramids: 'Work builds up layer by layer to a peak, then back down.',
  beeps: 'Beeps fire at random moments. Stay alert for the next one.'
};

const TYPE_LABELS = { emom: 'EMOM', intervals: 'Intervals', random: 'Random HIIT', pyramids: 'Pyramids', beeps: 'Random beeps' };

// ---- Auth ----

const authForm = byId('auth-form');
const authError = byId('auth-error');

async function handleAuth(action) {
  authError.textContent = '';

  const email = byId('auth-email').value.trim();
  const password = byId('auth-password').value;

  try {
    await action(email, password);
    await enterApp();
  } catch (error) {
    authError.textContent = errorMessage(error.message);
  }
}

authForm.addEventListener('submit', (event) => {
  event.preventDefault();
  handleAuth(api.login);
});

byId('register-btn').addEventListener('click', () => {
  if (authForm.reportValidity()) {
    handleAuth(api.register);
  }
});

byId('logout-btn').addEventListener('click', async () => {
  await api.logout();
  showGuestHome();
});

byId('login-btn').addEventListener('click', () => showView('auth'));
byId('banner-login').addEventListener('click', () => showView('auth'));
byId('guest-link').addEventListener('click', () => showGuestHome());

// ---- Workout list ----

async function renderList() {
  await commitPendingToast();
  const { workouts } = await api.listWorkouts();
  const list = byId('workout-list');

  list.innerHTML = '';
  byId('list-empty').classList.toggle('hidden', workouts.length > 0);

  for (const workout of workouts) {
    list.appendChild(workoutItem(workout));
  }
}

function workoutItem(workout) {
  const total = workoutTotalSeconds(workout);
  const typeLabel = TYPE_LABELS[workout.type] ?? 'EMOM';
  let summary;

  if (workout.type === 'random') {
    summary = `${formatClock(total)} · bursts ${workout.burst_min_sec}-${workout.burst_max_sec}s · rest ≥ ${workout.min_rest_sec}s`;
  } else if (workout.type === 'intervals') {
    summary = `${workout.rounds} × (${workout.work_sec}s / ${workout.rest_sec}s) · ${formatClock(total)}`;
  } else if (workout.type === 'pyramids') {
    const modeLabel = workout.mode === 'hard' ? 'Hard' : 'Normal';

    summary = `${workout.layers.length} layers (${workout.layers[0]}-${workout.layers.at(-1)}s) · ${modeLabel} · ${formatClock(total)}`;
  } else {
    summary = `${workout.rounds} × ${workout.work_sec}s · ${formatClock(total)}`;
  }

  const item = document.createElement('li');
  const run = document.createElement('button');
  const badge = document.createElement('span');
  const info = document.createElement('span');
  const name = document.createElement('strong');
  const detail = document.createElement('span');

  item.className = 'workout-card';
  run.type = 'button';
  run.className = 'card-run';
  run.setAttribute('aria-label', `Run ${workout.name}`);
  run.addEventListener('click', () => openRunner(workout));
  badge.className = 'type-badge';
  badge.dataset.type = workout.type;
  badge.textContent = typeLabel;
  info.className = 'card-info';
  name.textContent = workout.name;
  detail.className = 'muted';
  detail.textContent = summary;
  info.append(name, detail);
  run.append(badge, info);

  item.append(run, workoutMenu(workout, item));

  return item;
}

function workoutMenu(workout, item) {
  const wrap = document.createElement('div');
  const toggle = document.createElement('button');
  const menu = document.createElement('div');

  wrap.className = 'card-menu';
  toggle.type = 'button';
  toggle.className = 'menu-toggle secondary';
  toggle.textContent = '⋯';
  toggle.setAttribute('aria-label', `More actions for ${workout.name}`);
  toggle.setAttribute('aria-haspopup', 'menu');
  toggle.setAttribute('aria-expanded', 'false');
  menu.className = 'menu-pop hidden';
  menu.setAttribute('role', 'menu');

  const close = () => {
    menu.classList.add('hidden');
    toggle.setAttribute('aria-expanded', 'false');
  };

  toggle.addEventListener('click', (event) => {
    event.stopPropagation();

    const opening = menu.classList.contains('hidden');

    closeMenus();
    menu.classList.toggle('hidden', !opening);
    toggle.setAttribute('aria-expanded', String(opening));
  });
  menu.close = close;

  for (const [label, onClick, variant] of [
    ['Edit', () => openForm(workout), ''],
    ['Delete', () => removeWorkout(workout.id, item), 'danger']
  ]) {
    const entry = button(label, () => {
      close();
      onClick();
    }, variant);

    entry.setAttribute('role', 'menuitem');
    menu.appendChild(entry);
  }

  wrap.append(toggle, menu);

  return wrap;
}

function closeMenus() {
  for (const menu of document.querySelectorAll('.menu-pop')) {
    menu.close();
  }
}

document.addEventListener('click', closeMenus);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeMenus();
  }
});

function button(label, onClick, variant) {
  const element = document.createElement('button');
  element.textContent = label;

  if (variant) {
    element.className = variant;
  }

  element.addEventListener('click', onClick);

  return element;
}

function escapeHtml(value) {
  const div = document.createElement('div');
  div.textContent = value;

  return div.innerHTML;
}

function syncListEmpty() {
  const remaining = document.querySelectorAll('#workout-list li:not(.hidden)').length;

  byId('list-empty').classList.toggle('hidden', remaining > 0);
}

function removeWorkout(id, item) {
  item.classList.add('hidden');
  syncListEmpty();
  showUndoToast(byId('toast'), {
    message: 'Workout deleted',
    onUndo: () => {
      item.classList.remove('hidden');
      syncListEmpty();
    },
    onCommit: async () => {
      try {
        await api.deleteWorkout(id);
        item.remove();
      } catch {
        item.classList.remove('hidden');
        syncListEmpty();
      }
    }
  });
}

byId('new-btn').addEventListener('click', () => openForm(null));

// ---- Form ----

const workoutForm = byId('workout-form');
const formError = byId('form-error');
let editingId = null;
let currentType = 'emom';

for (const stepperBox of document.querySelectorAll('#view-form .stepper')) {
  mountStepper(stepperBox, stepperBox.closest('.field').querySelector('.field-label').firstChild.textContent.trim().toLowerCase());
}

const intervalInput = byId('w-interval');
const roundsInput = byId('w-rounds');
const leadInput = byId('w-lead');
const workInput = byId('w-work');
const restInput = byId('w-rest');
const totalMinInput = byId('w-total-min');
const minRestInput = byId('w-min-rest');
const burstMinInput = byId('w-burst-min');
const burstMaxInput = byId('w-burst-max');

function randomConfig() {
  return {
    total_sec: Math.round(Number(totalMinInput.value) * 60),
    min_rest_sec: Number(minRestInput.value),
    burst_min_sec: Number(burstMinInput.value),
    burst_max_sec: Number(burstMaxInput.value)
  };
}

function randomEngineConfig(config) {
  return {
    totalSec: config.total_sec,
    minRestSec: config.min_rest_sec,
    burstMinSec: config.burst_min_sec,
    burstMaxSec: config.burst_max_sec
  };
}

const beepsTotalMinInput = byId('w-beeps-total-min');
const beepsIntervalInput = byId('w-beeps-interval');
const beepsMinInput = byId('w-beeps-min');

function beepsWorkout() {
  return {
    type: 'beeps',
    name: byId('w-name').value.trim() || 'Workout',
    total_sec: Math.round(Number(beepsTotalMinInput.value) * 60),
    min_interval_sec: Number(beepsIntervalInput.value),
    min_beeps: Number(beepsMinInput.value)
  };
}

function beepsEngineConfig(workout) {
  return {
    totalSec: workout.total_sec,
    minIntervalSec: workout.min_interval_sec,
    minBeeps: workout.min_beeps
  };
}

function beepsErrorMessage(code, workout) {
  if (code === 'beeps_infeasible') {
    const needed = workout.min_beeps * workout.min_interval_sec;

    return `${workout.min_beeps} beeps at least ${workout.min_interval_sec}s apart need ${needed}s, but the total is only ${workout.total_sec}s`;
  }

  return errorMessage(code);
}

const ERROR_MESSAGES = {
  total_out_of_range: 'Total time must be between 10 seconds and 60 minutes',
  interval_out_of_range: 'Minimum interval must be between 2 and 600 seconds',
  beeps_out_of_range: 'Minimum beeps must be between 1 and 300',
  name_required: 'Enter a workout name',
  name_too_long: 'Workout name is too long',
  type_invalid: 'Choose a valid workout type',
  rounds_not_integer: 'Rounds must be a whole number',
  rounds_out_of_range: 'Rounds must be between 1 and 120',
  warning_lead_sec_not_integer: 'Warning lead must be a whole number of seconds',
  warning_lead_sec_out_of_range: 'Warning lead must be between 3 and 15 seconds',
  work_sec_not_integer: 'Work time must be a whole number of seconds',
  work_sec_interval_not_allowed: 'EMOM interval must be 30, 60, 90 or 120 seconds',
  work_sec_out_of_range: 'Work time must be between 5 and 600 seconds',
  rest_sec_not_integer: 'Rest time must be a whole number of seconds',
  rest_sec_out_of_range: 'Rest time must be between 1 and 600 seconds',
  rest_sec_must_be_zero: 'Rest must be zero for this workout type',
  warning_lead_too_long: 'Warning lead must be shorter than both work and rest',
  total_sec_not_integer: 'Total time must be a whole number',
  total_sec_out_of_range: 'Total time must be between 1 and 60 minutes',
  min_rest_sec_not_integer: 'Minimum rest must be a whole number of seconds',
  min_rest_sec_out_of_range: 'Minimum rest must be between 5 and 120 seconds',
  burst_min_sec_not_integer: 'Shortest burst must be a whole number of seconds',
  burst_min_sec_out_of_range: 'Shortest burst must be between 5 and 120 seconds',
  burst_max_sec_not_integer: 'Longest burst must be a whole number of seconds',
  burst_max_sec_out_of_range: 'Longest burst must be between 5 and 120 seconds',
  burst_min_exceeds_max: 'Shortest burst must not exceed longest burst',
  burst_range_invalid: 'Shortest burst must not exceed longest burst',
  config_invalid: 'Enter whole numbers above zero in every field',
  workout_id_invalid: 'Invalid workout',
  workout_not_found: 'Workout not found',
  email_invalid: 'Enter a valid email address',
  layers_too_few: 'Add at least 3 layers',
  layers_not_ascending: 'Each layer must be longer than the one before',
  work_out_of_range: 'Each layer must be between 5 and 600 seconds',
  rest_out_of_range: 'Rest must be a whole number of seconds, at least 1',
  lead_too_long: 'Warning lead must be shorter than the shortest work or rest',
  mode_invalid: 'Choose Normal or Hard mode',
  layers_invalid: 'Add your layers',
  rest_too_close_to_work: 'Rest must be at least 5 seconds shorter than the first layer'
};

function errorMessage(code) {
  return ERROR_MESSAGES[code] ?? code;
}

function randomErrorMessage(code, config) {
  if (code === 'total_sec_too_short') {
    return `Total too short: need at least ${config.burst_min_sec + 2 * config.min_rest_sec}s`;
  }

  return errorMessage(code);
}

function pyramidErrorMessage(code, workout) {
  if (code === 'rest_too_close_to_work') {
    const limit = workout.layers[0] - 5;

    if (limit < 1) {
      return 'Hard mode needs a first layer of at least 6 seconds';
    }

    return `Rest must be ${limit}s or less (first layer minus 5)`;
  }

  return errorMessage(code);
}

const PRESETS = {
  tabata: { work: 20, rest: 10, rounds: 8, lead: 3 },
  hiit: { work: 30, rest: 15, rounds: 10, lead: 5 }
};

function setSectionActive(section, active) {
  section.classList.toggle('hidden', !active);

  for (const control of section.querySelectorAll('input, select, button')) {
    control.disabled = !active;
  }
}

function setType(type) {
  currentType = type;

  for (const opt of document.querySelectorAll('.type-opt')) {
    const selected = opt.dataset.type === type;

    opt.setAttribute('aria-selected', String(selected));

    if (selected) {
      opt.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  }

  byId('type-desc').textContent = TYPE_DESCRIPTIONS[type];

  for (const group of document.querySelectorAll('.type-fields')) {
    setSectionActive(group, group.dataset.for === type);
  }

  for (const element of document.querySelectorAll('[data-except]')) {
    setSectionActive(element, !element.dataset.except.split(' ').includes(type));
  }

  const runOnly = !loggedIn || type === 'beeps';

  byId('form-submit').textContent = runOnly ? 'Start' : 'Save';
  byId('w-name').required = !runOnly;
  setSectionActive(byId('w-name-field'), !runOnly);

  if (type === 'pyramids') {
    syncLayerRows();
    syncPyramidMode();
  }

  updateFormDerived();
}

for (const opt of document.querySelectorAll('.type-opt')) {
  opt.addEventListener('click', () => setType(opt.dataset.type));
}

for (const presetBtn of document.querySelectorAll('[data-preset]')) {
  presetBtn.addEventListener('click', () => {
    const preset = PRESETS[presetBtn.dataset.preset];

    if (preset == null) {
      return;
    }

    workInput.value = String(preset.work);
    restInput.value = String(preset.rest);
    roundsInput.value = String(preset.rounds);
    leadInput.value = String(preset.lead);
    updateFormDerived();
  });
}

const DEFAULT_PYRAMID_LAYERS = [20, 30, 40];
const DEFAULT_PYRAMID_REST_SEC = 15;
const PYRAMID_LAYER_STEP_SEC = 10;
const PYRAMID_STEPPER_STEP_SEC = 5;
const layerList = byId('pyramid-layers');
const pyramidRestInput = byId('w-pyramid-rest');
let pyramidMode = 'normal';

function layerInputs() {
  return [...layerList.querySelectorAll('input')];
}

function pyramidLayers() {
  return layerInputs().map((input) => Number(input.value));
}

function pyramidWorkout() {
  return {
    type: 'pyramids',
    name: byId('w-name').value.trim() || 'Workout',
    mode: pyramidMode,
    layers: pyramidLayers(),
    rest_sec: pyramidMode === 'hard' ? Number(pyramidRestInput.value) : 0,
    warning_lead_sec: Number(leadInput.value)
  };
}

function syncLayerRows() {
  const rows = [...layerList.children];

  rows.forEach((row, index) => {
    const number = index + 1;

    row.querySelector('input').setAttribute('aria-label', `Layer ${number} work seconds`);

    const [lower, higher, remove] = row.querySelectorAll('button');

    lower.setAttribute('aria-label', `Decrease layer ${number}`);
    higher.setAttribute('aria-label', `Increase layer ${number}`);

    remove.setAttribute('aria-label', `Remove layer ${number}`);
    remove.disabled = rows.length <= MIN_LAYERS;
  });
}

function addLayerRow(value) {
  const row = document.createElement('div');
  const stepperBox = document.createElement('div');
  const input = document.createElement('input');
  const remove = button('Remove', () => {
    row.remove();
    syncLayerRows();
    updateFormDerived();
  }, 'secondary');

  row.className = 'layer-row';
  input.type = 'number';
  input.inputMode = 'numeric';
  input.min = String(MIN_WORK_SEC);
  input.max = String(MAX_WORK_SEC);
  input.value = String(value);
  input.dataset.step = String(PYRAMID_STEPPER_STEP_SEC);
  input.addEventListener('input', updateFormDerived);
  stepperBox.className = 'stepper';
  stepperBox.append(input);
  mountStepper(stepperBox, `layer ${layerList.children.length + 1}`);
  row.append(stepperBox, remove);
  layerList.appendChild(row);
  syncLayerRows();
}

function resetPyramidRows(layers) {
  layerList.innerHTML = '';

  for (const layer of layers) {
    addLayerRow(layer);
  }
}

function syncPyramidMode() {
  const hard = pyramidMode === 'hard';

  for (const modeBtn of document.querySelectorAll('.mode-opt')) {
    modeBtn.setAttribute('aria-pressed', String(modeBtn.dataset.mode === pyramidMode));
  }

  setSectionActive(byId('pyramid-rest-field'), hard);
  byId('pyramid-mode-hint').textContent = hard
    ? 'One shared rest after every step, at least 5s shorter than the first layer.'
    : 'Rest equals work on every step.';
}

function setPyramidMode(mode) {
  pyramidMode = mode;
  syncPyramidMode();
  updateFormDerived();
}

for (const modeBtn of document.querySelectorAll('.mode-opt')) {
  modeBtn.addEventListener('click', () => setPyramidMode(modeBtn.dataset.mode));
}

byId('pyramid-add').addEventListener('click', () => {
  const last = pyramidLayers().at(-1) || 0;

  addLayerRow(Math.min(MAX_WORK_SEC, last + PYRAMID_LAYER_STEP_SEC));
  updateFormDerived();
});

function pyramidPreview(workout) {
  const steps = stepsOf(workout);
  const sequence = steps.map((step) => (Number.isFinite(step.work_sec) ? step.work_sec : '--')).join(' → ');
  const restValue = Number.isFinite(workout.rest_sec) ? workout.rest_sec : '--';
  const rest = workout.mode === 'hard' ? ` · ${restValue}s rest` : '';

  return `${sequence} · ${steps.length} steps${rest}`;
}

function updatePyramidDerived() {
  const workout = pyramidWorkout();

  byId('w-pyramid-preview').textContent = pyramidPreview(workout);
  byId('w-total').textContent = formatTotalOrPlaceholder(pyramidTotalSeconds(workout));
  renderTimeline(workout);
}

function renderTimeline(workout) {
  const segments = timelineSegments(workout);
  const timeline = byId('timeline');

  timeline.replaceChildren(...segments.map((segment) => {
    const bar = document.createElement('span');

    bar.className = `seg seg-${segment.kind}`;
    bar.style.flexGrow = String(segment.sec);

    return bar;
  }));
  timeline.classList.toggle('hidden', segments.length === 0);
  byId('total-legend').classList.toggle('hidden', segments.length === 0);
}

function currentTimedWorkout() {
  const rounds = Number(roundsInput.value) || 0;

  if (currentType === 'intervals') {
    return { type: 'intervals', rounds, work_sec: Number(workInput.value) || 0, rest_sec: Number(restInput.value) || 0 };
  }

  return { type: 'emom', rounds, work_sec: Number(intervalInput.value), rest_sec: 0 };
}

function updateFormDerived() {
  const config = randomEngineConfig(randomConfig());

  byId('w-bursts').textContent = validateRandomConfig(config) == null ? String(maxBursts(config)) : '0';

  const beeps = beepsWorkout();

  byId('w-beeps-max').textContent = Number.isInteger(beeps.total_sec) && beeps.min_interval_sec > 0
    ? String(maxBeeps(beepsEngineConfig(beeps)))
    : '0';

  byId('w-lead-out').textContent = leadInput.value;
  leadInput.setAttribute('aria-valuetext', `${leadInput.value} seconds`);

  if (currentType === 'pyramids') {
    updatePyramidDerived();

    return;
  }

  if (currentType === 'random') {
    byId('w-total').textContent = formatTotalOrPlaceholder(randomConfig().total_sec);
    renderTimeline({ type: 'random' });

    return;
  }

  if (currentType === 'beeps') {
    byId('w-total').textContent = formatTotalOrPlaceholder(beepsWorkout().total_sec);
    renderTimeline({ type: 'beeps' });

    return;
  }

  const timed = currentTimedWorkout();

  byId('w-total').textContent = formatClock(intervalTotalSeconds(timed));
  renderTimeline(timed);
}

for (const input of [intervalInput, roundsInput, leadInput, workInput, restInput, totalMinInput, minRestInput, burstMinInput, burstMaxInput, pyramidRestInput, beepsTotalMinInput, beepsIntervalInput, beepsMinInput]) {
  input.addEventListener('input', updateFormDerived);
}

function currentSettings() {
  return {
    type: currentType,
    interval: Number(intervalInput.value),
    rounds: Number(roundsInput.value),
    lead: Number(leadInput.value),
    work: Number(workInput.value),
    rest: Number(restInput.value),
    totalMin: Number(totalMinInput.value),
    minRest: Number(minRestInput.value),
    burstMin: Number(burstMinInput.value),
    burstMax: Number(burstMaxInput.value),
    pyramidMode,
    pyramidRest: Number(pyramidRestInput.value),
    layers: pyramidLayers(),
    beepsTotalMin: Number(beepsTotalMinInput.value),
    beepsInterval: Number(beepsIntervalInput.value),
    beepsMin: Number(beepsMinInput.value)
  };
}

function startGuestWorkout(workout) {
  saveLastSettings(currentSettings());
  openRunner(workout);
}

function applyLastSettings(settings) {
  const fields = [
    [intervalInput, settings.interval],
    [roundsInput, settings.rounds],
    [leadInput, settings.lead],
    [workInput, settings.work],
    [restInput, settings.rest],
    [totalMinInput, settings.totalMin],
    [minRestInput, settings.minRest],
    [burstMinInput, settings.burstMin],
    [burstMaxInput, settings.burstMax],
    [pyramidRestInput, settings.pyramidRest],
    [beepsTotalMinInput, settings.beepsTotalMin],
    [beepsIntervalInput, settings.beepsInterval],
    [beepsMinInput, settings.beepsMin]
  ];

  for (const [input, value] of fields) {
    if (value == null) {
      continue;
    }

    const previous = input.value;

    input.value = String(value);

    if (input.value === '') {
      input.value = previous;
    }
  }

  if (settings.pyramidMode != null) {
    pyramidMode = settings.pyramidMode;
  }

  if (settings.layers != null) {
    resetPyramidRows(settings.layers);
  }
}

function openForm(workout) {
  editingId = workout ? workout.id : null;
  formError.textContent = '';
  byId('form-title').textContent = loggedIn ? (workout ? 'Edit workout' : 'New workout') : 'Quick workout';
  byId('form-cancel').classList.toggle('hidden', !loggedIn);

  const nameInput = byId('w-name');
  nameInput.placeholder = loggedIn ? '' : 'Workout';
  nameInput.value = workout ? workout.name : '';

  const type = workout ? workout.type : 'emom';

  pyramidMode = 'normal';
  pyramidRestInput.value = String(DEFAULT_PYRAMID_REST_SEC);
  resetPyramidRows(DEFAULT_PYRAMID_LAYERS);

  const timed = workout != null && type !== 'random' && type !== 'pyramids';

  if (type === 'intervals') {
    workInput.value = String(timed ? workout.work_sec : 40);
    restInput.value = String(timed ? workout.rest_sec : 20);
  } else {
    intervalInput.value = String(timed ? workout.work_sec : 60);
  }

  roundsInput.value = String(timed ? workout.rounds : 10);
  leadInput.value = String(timed ? workout.warning_lead_sec : 10);

  if (workout != null && type === 'pyramids') {
    pyramidMode = workout.mode;
    pyramidRestInput.value = String(workout.mode === 'hard' ? workout.rest_sec : DEFAULT_PYRAMID_REST_SEC);
    resetPyramidRows(workout.layers);
    leadInput.value = String(workout.warning_lead_sec);
  }

  const saved = workout != null && type === 'random';

  totalMinInput.value = String(saved ? workout.total_sec / 60 : 2);
  minRestInput.value = String(saved ? workout.min_rest_sec : 15);
  burstMinInput.value = String(saved ? workout.burst_min_sec : 15);
  burstMaxInput.value = String(saved ? workout.burst_max_sec : 30);

  const remembered = workout == null && !loggedIn ? loadLastSettings() : null;

  if (remembered != null) {
    applyLastSettings(remembered);
  }

  setType(remembered != null ? remembered.type : type);
  showView('form');
}

workoutForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  formError.textContent = '';

  if (currentType === 'random') {
    const config = randomConfig();
    const code = validateRandomConfig(randomEngineConfig(config));

    if (code != null) {
      formError.textContent = randomErrorMessage(code, config);

      return;
    }

    const randomName = byId('w-name').value.trim();

    if (!loggedIn) {
      startGuestWorkout({ name: randomName || 'Workout', type: 'random', ...config });

      return;
    }

    await saveWorkout({ name: randomName, type: 'random', ...config });

    return;
  }

  if (currentType === 'beeps') {
    const beeps = beepsWorkout();
    const code = validateBeepsConfig(beepsEngineConfig(beeps));

    if (code != null) {
      formError.textContent = beepsErrorMessage(code, beeps);

      return;
    }

    startGuestWorkout(beeps);

    return;
  }

  if (currentType === 'pyramids') {
    const pyramid = pyramidWorkout();
    const code = validatePyramid(pyramid);

    if (code != null) {
      formError.textContent = pyramidErrorMessage(code, pyramid);

      return;
    }

    if (!loggedIn) {
      startGuestWorkout(pyramid);

      return;
    }

    await saveWorkout({ ...pyramid, name: byId('w-name').value.trim() });

    return;
  }

  const rounds = Number(roundsInput.value);
  const warningLead = Number(leadInput.value);
  const name = byId('w-name').value.trim();
  const payload = currentType === 'intervals'
    ? {
      name,
      type: 'intervals',
      rounds,
      work_sec: Number(workInput.value),
      rest_sec: Number(restInput.value),
      warning_lead_sec: warningLead
    }
    : {
      name,
      type: 'emom',
      rounds,
      work_sec: Number(intervalInput.value),
      rest_sec: 0,
      warning_lead_sec: warningLead
    };

  if (!loggedIn) {
    if (payload.name.length === 0) {
      payload.name = 'Workout';
    }

    startGuestWorkout(payload);

    return;
  }

  await saveWorkout(payload);
});

async function saveWorkout(payload) {
  try {
    if (editingId) {
      await api.updateWorkout(editingId, payload);
    } else {
      await api.createWorkout(payload);
    }

    await renderList();
    showView('list');
  } catch (error) {
    formError.textContent = errorMessage(error.message);
  }
}

byId('form-cancel').addEventListener('click', () => showView('list'));

byId('audio-test').addEventListener('click', () => {
  byId('audio-test-hint').textContent = playTestBell()
    ? 'Playing the bell. No sound? Check volume and the silent switch.'
    : 'Audio is not supported in this browser.';
});

// ---- Runner ----

let timer = null;
const startBtn = byId('run-start');
const runnerSection = byId('view-runner');

const mixToggle = byId('run-mix');
const mixHint = byId('run-mix-hint');

function syncMixHint() {
  mixHint.hidden = !(mixToggle.checked && isIos());
}

mixToggle.checked = getMixWithMusic();
syncMixHint();
mixToggle.addEventListener('change', () => {
  setMixWithMusic(mixToggle.checked);
  syncMixHint();
});

let wakeLock = null;

async function acquireWakeLock() {
  try {
    if ('wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
    }
  } catch {
    wakeLock = null;
  }
}

function releaseWakeLock() {
  if (wakeLock != null) {
    wakeLock.release().catch(() => {});
    wakeLock = null;
  }
}

async function lockLandscape() {
  if (!screen.orientation?.lock) return false;
  try {
    await screen.orientation.lock('landscape');
    return true;
  } catch {
    return false;
  }
}

function unlockOrientation() {
  try {
    screen.orientation?.unlock?.();
  } catch {
    // Ignore.
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || timer == null || timer.finished) {
    return;
  }

  // Mobile browsers auto-suspend the AudioContext while backgrounded.
  // If the user hadn't actually paused, kick audio back on and re-grab
  // the screen wake lock now that the page is foregrounded again.
  if (runnerSection.dataset.state === 'running') {
    timer.resume();
    acquireWakeLock();
  }
});

function phaseLabel(workout, phase, round) {
  if (workout.type === 'pyramids') {
    const tag = phase === 'rest' ? 'REST' : 'WORK';

    return `${tag} · Step ${round} / ${stepsOf(workout).length}`;
  }

  if (workout.type === 'intervals') {
    const tag = phase === 'rest' ? 'REST' : 'WORK';

    return `${tag} · Round ${round} / ${workout.rounds}`;
  }

  return `Round ${round} / ${workout.rounds}`;
}

function runnerSummary(workout) {
  if (workout.type === 'beeps') {
    return `Random beeps · ${formatClock(workout.total_sec)} · min ${workout.min_beeps} beeps`;
  }

  if (workout.type === 'random') {
    return `Random HIIT · ${formatClock(workout.total_sec)} · bursts ${workout.burst_min_sec}-${workout.burst_max_sec}s`;
  }

  if (workout.type === 'pyramids') {
    return `Pyramids · ${workout.layers.length} layers · ${formatClock(pyramidTotalSeconds(workout))}`;
  }

  return `${TYPE_LABELS[workout.type] ?? 'EMOM'} · ${workout.rounds} rounds`;
}

function initialClockSeconds(workout) {
  if (workout.type === 'random' || workout.type === 'beeps') {
    return workout.total_sec;
  }

  if (workout.type === 'pyramids') {
    return workout.layers[0];
  }

  return workout.work_sec;
}

function runnerHeading(workout) {
  const summary = runnerSummary(workout);

  if (!loggedIn && workout.name === 'Workout') {
    return summary;
  }

  return `${workout.name} · ${summary}`;
}

async function openRunner(workout) {
  stopTimer();
  byId('run-name').textContent = runnerHeading(workout);
  byId('run-time').textContent = formatClock(initialClockSeconds(workout));
  byId('run-rounds').textContent = workout.type === 'random' || workout.type === 'beeps' ? 'Ready' : phaseLabel(workout, 'work', 1);
  byId('run-total').textContent = `Total ${formatClock(workoutTotalSeconds(workout))}`;
  runnerSection.dataset.phase = 'work';
  setProgress(0);
  setRunState('idle');
  resetRunFeedback();
  startBtn.dataset.workout = JSON.stringify(workout);
  setResetConfirm(false);
  showView('runner');
  const locked = await lockLandscape();
  byId('run-rotate').classList.toggle('hidden', locked);
}

const START_LABELS = { idle: 'Start', running: 'Pause', paused: 'Resume', done: 'Run again' };

function setRunState(state) {
  runnerSection.dataset.state = state;
  startBtn.textContent = START_LABELS[state];
}

let flashMemory = null;

function resetRunFeedback() {
  flashMemory = null;
  byId('run-next').hidden = true;
}

function playFlash(kind) {
  const flash = byId('run-flash');

  flash.dataset.kind = kind;
  flash.classList.remove('active');
  void flash.offsetWidth;
  flash.classList.add('active');
}

function vibrate(phase) {
  const pattern = hapticPattern(phase);

  if (pattern != null && typeof navigator.vibrate === 'function') {
    navigator.vibrate(pattern);
  }
}

function renderNext(state) {
  const nextEl = byId('run-next');

  nextEl.hidden = state.next == null;

  if (state.next != null) {
    nextEl.dataset.kind = state.next.kind;
    nextEl.textContent = `Next: ${formatNext(state.next)}`;
  }
}

function giveFeedback(state) {
  const { current, flash } = flashFor(flashMemory, state);

  flashMemory = current;

  if (flash != null) {
    playFlash(flash);
  }

  if (flash === 'change') {
    vibrate(state.phase);
  }
}

function setProgress(fraction) {
  runnerSection.style.setProperty('--progress', String(fraction));
}

function renderRandomUpdate(state) {
  runnerSection.dataset.phase = state.phase;

  if (state.phase === 'rest') {
    byId('run-time').textContent = formatClock(state.remainingTotal);
    byId('run-rounds').textContent = 'REST';
    byId('run-total').textContent = '';

    return;
  }

  byId('run-time').textContent = formatClock(state.remainingPhase);
  byId('run-rounds').textContent = `GO · Burst ${state.round}`;
  byId('run-total').textContent = `Total remaining ${formatClock(state.remainingTotal)}`;
}

function renderBeepsUpdate(state, workout) {
  runnerSection.dataset.phase = 'work';
  byId('run-time').textContent = formatClock(state.remainingTotal);
  byId('run-rounds').textContent = `Beeps · ${state.beeps}`;
  byId('run-total').textContent = `Minimum ${workout.min_beeps}`;
}

function onRunUpdate(state) {
  setProgress(state.phaseProgress ?? 0);

  if (state.phase === 'countdown') {
    giveFeedback(state);
    byId('run-time').textContent = String(state.count);
    byId('run-rounds').textContent = 'Get ready';
    byId('run-total').textContent = '';
    runnerSection.dataset.phase = 'countdown';
    byId('run-next').hidden = true;

    return;
  }

  renderNext(state);
  giveFeedback(state);

  const workout = JSON.parse(startBtn.dataset.workout);

  if (workout.type === 'beeps') {
    renderBeepsUpdate(state, workout);

    return;
  }

  if (workout.type === 'random') {
    renderRandomUpdate(state);

    return;
  }

  byId('run-time').textContent = formatClock(state.remainingPhase);
  byId('run-rounds').textContent = phaseLabel(workout, state.phase, state.round);
  byId('run-total').textContent = `Total remaining ${formatClock(state.remainingTotal)}`;
  runnerSection.dataset.phase = state.phase;
}

function onRunFinish() {
  releaseWakeLock();
  setRunState('done');
  setProgress(1);
  byId('run-next').hidden = true;
  vibrate('finish');
  byId('run-rounds').textContent = 'Finished';

  if (!loggedIn) {
    byId('signup-modal').showModal();
  }
}

byId('modal-dismiss').addEventListener('click', () => {
  byId('signup-modal').close();
});

byId('modal-signup').addEventListener('click', () => {
  byId('signup-modal').close();
  stopTimer();
  showView('auth');
});

startBtn.addEventListener('click', () => {
  const state = runnerSection.dataset.state;

  if (state === 'idle' || state === 'done') {
    const workout = JSON.parse(startBtn.dataset.workout);
    timer = new WorkoutTimer(workout, onRunUpdate, onRunFinish, Math.random, mixToggle.checked);
    timer.start();
    acquireWakeLock();
    setRunState('running');
  } else if (state === 'running' || state === 'paused') {
    togglePause();
  }
});

function togglePause() {
  const state = runnerSection.dataset.state;

  if (state === 'running' && timer != null) {
    timer.pause();
    releaseWakeLock();
    setRunState('paused');
  } else if (state === 'paused' && timer != null) {
    timer.resume();
    acquireWakeLock();
    setRunState('running');
  }
}

byId('run-time').addEventListener('click', togglePause);
byId('run-time').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    togglePause();
  }
});

let resetConfirmTimer = null;

function setResetConfirm(confirming) {
  const btn = byId('run-reset');

  btn.dataset.confirm = String(confirming);
  btn.setAttribute('aria-label', confirming ? 'Confirm reset' : 'Reset');
}

byId('run-reset').addEventListener('click', () => {
  clearTimeout(resetConfirmTimer);

  if (byId('run-reset').dataset.confirm === 'true') {
    openRunner(JSON.parse(startBtn.dataset.workout));
  } else {
    setResetConfirm(true);
    resetConfirmTimer = setTimeout(() => setResetConfirm(false), 3000);
  }
});

byId('run-rotate').addEventListener('click', () => {
  document.body.classList.toggle('landscape-rotate');
});

byId('run-back').addEventListener('click', () => {
  stopTimer();
  document.body.classList.remove('landscape-rotate');
  unlockOrientation();

  if (loggedIn && JSON.parse(startBtn.dataset.workout).type !== 'beeps') {
    showView('list');
  } else {
    showView('form');
  }
});

// Runner keyboard shortcuts. Space = pause/resume, Esc = back, R = reset.
// Suppressed when an input control is focused.
document.addEventListener('keydown', (event) => {
  if (document.body.dataset.view !== 'runner') {
    return;
  }

  const tag = event.target.tagName;

  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return;
  }

  if (event.code === 'Space' || event.key === ' ') {
    event.preventDefault();
    const state = runnerSection.dataset.state;

    if (state === 'running' || state === 'paused') {
      togglePause();
    } else {
      startBtn.click();
    }
  } else if (event.key === 'Escape') {
    event.preventDefault();
    byId('run-back').click();
  } else if (event.key === 'r' || event.key === 'R') {
    event.preventDefault();
    byId('run-reset').click();
  }
});

function stopTimer() {
  releaseWakeLock();

  if (timer != null) {
    timer.stop();
    timer = null;
  }
}

// ---- Bootstrap ----

async function enterApp() {
  loggedIn = true;
  applyChrome();
  await renderList();
  showView('list');
}

function showGuestHome() {
  loggedIn = false;
  applyChrome();
  openForm(null);
}

async function boot() {
  try {
    await api.me();
    await enterApp();
  } catch {
    showGuestHome();
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

boot();
