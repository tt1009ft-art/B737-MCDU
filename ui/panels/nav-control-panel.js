(function (root) {
  'use strict';

  function mount({ turn, transfer, test }) {
    const get = id => document.getElementById(id);
    const rotary = root.McduRotary;
    const radio = root.McduNavRadio;
    for (const ring of ['inner', 'outer']) rotary.bind(get('nav-' + ring), { turn: steps => turn(ring, steps) });
    get('nav-tfr').onclick = transfer;
    get('nav-test').onclick = test;

    function render({ record, panel, dimAt, now, test, side }) {
      const [active, standby] = radio.windows(record, panel, dimAt, now);
      get('nav-active').textContent = active;
      get('nav-standby').textContent = standby;
      get('nav-radio-title').textContent = 'NAV ' + (side === 'L' ? '1' : '2');
      get('nav-test').setAttribute('aria-pressed', String(!!test));
      get('nav-test').disabled = !panel.validity;
      get('nav-tfr').disabled = !panel.validity;
      rotary.position(get('nav-outer'), Math.floor(record.standbyKHz / 1000), (record.standbyKHz / 1000 | 0) * 36);
      rotary.position(get('nav-inner'), String(record.standbyKHz % 1000 / 10).padStart(2, '0'), record.standbyKHz % 1000 * 0.36);
    }
    return { render };
  }

  root.McduNavPanel = { mount };
})(globalThis);
