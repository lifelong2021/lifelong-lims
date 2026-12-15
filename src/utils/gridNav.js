const NAV_SELECTOR =
  'input:not([disabled]):not([type="hidden"]), select:not([disabled]), button[data-nav="true"]:not([disabled])';

export function getFocusableControls(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(NAV_SELECTOR)).filter(
    el => el.offsetParent !== null
  );
}

export function focusElement(el) {
  if (!el) return;
  el.focus({ preventScroll: false });
  if (el.tagName === 'INPUT' && typeof el.select === 'function') {
    try {
      el.select();
    } catch {
      // ignore non-selectable input types
    }
  }
}

export function moveLinear(container, currentEl, delta = 1) {
  const items = getFocusableControls(container);
  const idx = items.indexOf(currentEl);
  if (idx === -1) return false;
  const next = items[idx + delta];
  if (next) {
    focusElement(next);
    return true;
  }
  return false;
}

export function moveSpatial(container, currentEl, direction) {
  const items = getFocusableControls(container);
  if (items.length <= 1) return false;

  const curRect = currentEl.getBoundingClientRect();
  const cx = curRect.left + curRect.width / 2;
  const cy = curRect.top + curRect.height / 2;

  let best = null;
  let bestScore = Infinity;

  for (const el of items) {
    if (el === currentEl) continue;
    const r = el.getBoundingClientRect();
    const ex = r.left + r.width / 2;
    const ey = r.top + r.height / 2;
    const dx = ex - cx;
    const dy = ey - cy;

    let valid = false;
    let score = Infinity;

    if (direction === 'ArrowDown' && dy > 4) {
      valid = true;
      score = dy + Math.abs(dx) * 2.2;
    } else if (direction === 'ArrowUp' && dy < -4) {
      valid = true;
      score = -dy + Math.abs(dx) * 2.2;
    } else if (direction === 'ArrowRight' && dx > 8) {
      valid = true;
      score = dx + Math.abs(dy) * 3.0;
    } else if (direction === 'ArrowLeft' && dx < -8) {
      valid = true;
      score = -dx + Math.abs(dy) * 3.0;
    }

    if (valid && score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  if (best) {
    focusElement(best);
    return true;
  }
  return false;
}
