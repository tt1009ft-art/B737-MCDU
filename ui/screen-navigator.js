(function (root) {
  'use strict';

  const order = ['nd', 'mcdu', 'adirs', 'printer'];
  function swipe(dx, dy, elapsedMs, current = dx < 0 ? 'mcdu' : 'nd') {
    if (elapsedMs > 650 || Math.abs(dx) < 60 || Math.abs(dx) < 1.5 * Math.abs(dy)) return null;
    return order[order.indexOf(current) + (dx < 0 ? -1 : 1)] ?? null;
  }

  function mount({ onChange }) {
    const shell = document.getElementById('sim-screens');
    const panels = Object.fromEntries(order.map(id => [id, document.getElementById('sim-' + id)]));
    const buttons = Object.fromEntries(order.map(id => [id, document.getElementById('show-' + id)]));
    const offsets = Object.fromEntries(order.map(id => [id, 0]));
    let current = 'mcdu';
    let gesture = null;
    let settleTimer = null;

    function show(id, focus = false) {
      if (current === id) return;
      clearTimeout(settleTimer);
      for (const panel of Object.values(panels)) panel.removeAttribute('data-screen-settled');
      offsets[current] = window.scrollY;
      if (panels[current].contains(document.activeElement)) document.activeElement.blur();
      current = id;
      shell.dataset.screen = id;
      for (const key of order) {
        panels[key].style.setProperty('--screen-offset', order.indexOf(key) < order.indexOf(id) ? '102%' : '-102%');
        const active = key === id;
        panels[key].inert = !active;
        panels[key].setAttribute('aria-hidden', String(!active));
        buttons[key].setAttribute('aria-pressed', String(active));
      }
      window.scrollTo(0, offsets[id]);
      if (focus) buttons[id].focus({ preventScroll: true });
      // A hidden page or some WebKit compositing paths can suspend a CSS
      // transition before it reaches its final transform. The screen state
      // must settle even when the decorative transition never finishes.
      settleTimer = setTimeout(() => {
        if (current !== id) return;
        for (const panel of Object.values(panels)) panel.setAttribute('data-screen-settled', '');
      }, 350);
      onChange(id);
    }

    for (const [id, button] of Object.entries(buttons)) button.onclick = () => show(id, true);
    shell.addEventListener('touchstart', event => {
      gesture = null;
      if (event.touches.length !== 1 || !event.target.closest('[data-swipe-surface]') ||
          event.target.closest('button, input, select, textarea, a, label, summary, [data-no-swipe]')) return;
      const touch = event.touches[0];
      if (touch.clientX < 24 || touch.clientX > innerWidth - 24) return;
      gesture = { id: touch.identifier, x: touch.clientX, y: touch.clientY, started: event.timeStamp };
    }, { passive: true });
    shell.addEventListener('touchmove', event => {
      const touch = event.touches[0];
      if (event.touches.length !== 1 || !gesture || gesture.id !== touch.identifier ||
          event.timeStamp - gesture.started > 650) {
        gesture = null;
        return;
      }
      const dx = Math.abs(touch.clientX - gesture.x);
      const dy = Math.abs(touch.clientY - gesture.y);
      if (dy > 12 && dy > dx) gesture = null;
      else if (dx >= 12 && dx >= dy * 1.5 && event.cancelable) event.preventDefault();
    }, { passive: false });
    shell.addEventListener('touchend', event => {
      const start = gesture;
      gesture = null;
      const touch = Array.from(event.changedTouches).find(candidate => candidate.identifier === start?.id);
      if (!touch) return;
      const id = swipe(touch.clientX - start.x, touch.clientY - start.y, event.timeStamp - start.started, current);
      if (!id || id === current) return;
      if (event.cancelable) event.preventDefault();
      show(id);
    }, { passive: false });
    shell.addEventListener('touchcancel', () => { gesture = null; });
    return { active: () => current };
  }

  const api = { mount, swipe, order };
  if (typeof module === 'object') module.exports = api;
  else root.McduScreenNavigator = api;
})(globalThis);
