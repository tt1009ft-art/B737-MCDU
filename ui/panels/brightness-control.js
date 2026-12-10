(function (root) {
  'use strict';

  function mount({ read, change }) {
    const knob = document.getElementById('nd-brightness');
    const display = document.getElementById('nd-svg');
    const rotary = root.McduRotary;
    rotary.bind(knob, { turn: step => change(Math.max(15, Math.min(100, read() + step * 5))),
      end: last => change(last ? 100 : 15), amount: 14 });
    return { sync() {
      const value = read();
      rotary.position(knob, value + '%', -125 + (value - 15) / 85 * 250);
      knob.setAttribute('aria-valuenow', String(value));
      display.style.opacity = value / 100;
    } };
  }

  root.McduBrightnessPanel = { mount };
})(globalThis);
