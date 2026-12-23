const DECIMALS = 100;

export function stepValue({ value, min, max, step, direction }) {
  const current = Number.isFinite(value) ? value : min;
  const next = Math.round((current + direction * step) * DECIMALS) / DECIMALS;

  return Math.min(max, Math.max(min, next));
}

function numberAttr(input, name, fallback) {
  const parsed = Number(input.getAttribute(name));

  return input.hasAttribute(name) && Number.isFinite(parsed) ? parsed : fallback;
}

function stepButton(sign, label) {
  const stepBtn = document.createElement('button');

  stepBtn.type = 'button';
  stepBtn.className = 'step-btn';
  stepBtn.textContent = sign === -1 ? '−' : '+';
  stepBtn.setAttribute('aria-label', label);

  return stepBtn;
}

function fireInput(control) {
  control.dispatchEvent(new Event('input', { bubbles: true }));
}

function stepNumber(input, direction) {
  input.value = String(stepValue({
    value: input.value === '' ? NaN : Number(input.value),
    min: numberAttr(input, 'min', 0),
    max: numberAttr(input, 'max', Number.MAX_SAFE_INTEGER),
    step: numberAttr(input, 'data-step', 1),
    direction
  }));
  fireInput(input);
}

function stepSelect(select, direction) {
  const index = Math.min(select.options.length - 1, Math.max(0, select.selectedIndex + direction));

  select.selectedIndex = index;
  fireInput(select);
}

export function mountStepper(container, name) {
  const control = container.querySelector('input, select');
  const step = control.tagName === 'SELECT' ? stepSelect : stepNumber;
  const down = stepButton(-1, `Decrease ${name}`);
  const up = stepButton(1, `Increase ${name}`);

  down.addEventListener('click', () => step(control, -1));
  up.addEventListener('click', () => step(control, 1));
  container.prepend(down);
  container.append(up);
}
