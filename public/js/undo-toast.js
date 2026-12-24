const DEFAULT_MS = 6000;
let active = null;

function finish(toast, undone) {
  clearTimeout(toast.timer);
  toast.element.classList.add('hidden');
  toast.element.replaceChildren();

  if (active === toast) {
    active = null;
  }

  if (undone) {
    return toast.onUndo();
  }

  return toast.onCommit();
}

export function commitPendingToast() {
  if (active != null) {
    return finish(active, false);
  }

  return undefined;
}

export function showUndoToast(element, { message, onUndo, onCommit, ms = DEFAULT_MS }) {
  commitPendingToast();

  const text = document.createElement('span');
  const undo = document.createElement('button');
  const toast = { element, onUndo, onCommit, timer: null };

  text.textContent = message;
  undo.type = 'button';
  undo.className = 'toast-undo';
  undo.textContent = 'Undo';
  undo.addEventListener('click', () => finish(toast, true));
  element.replaceChildren(text, undo);
  element.classList.remove('hidden');
  toast.timer = setTimeout(() => finish(toast, false), ms);
  active = toast;
}
