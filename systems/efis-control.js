(function (root) {
  'use strict';

  const bus = root.McduNdBus;

  function mount({ read, change }) {
    const get = id => document.getElementById(id);
    const knobs = [
      ['mode', bus.modes, value => value],
      ['rangeNm', bus.ranges, value => value + ' NM']
    ];
    for (const [key, choices, label] of knobs) {
      const control = get('efis-' + key);
      const select = delta => {
        const index = choices.indexOf(read()[key]);
        const next = Math.max(0, Math.min(choices.length - 1, index + delta));
        if (next !== index) change(key, choices[next]);
      };
      let start = null;
      let turned = false;
      control.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        turned = false;
        start = { id: event.pointerId, x: event.clientX, y: event.clientY };
        control.setPointerCapture(event.pointerId);
      });
      control.addEventListener('pointermove', event => {
        if (start?.id !== event.pointerId) return;
        const delta = event.clientX - start.x - (event.clientY - start.y);
        if (Math.abs(delta) < 28) return;
        turned = true;
        select(Math.sign(delta));
        start.x = event.clientX;
        start.y = event.clientY;
      });
      const release = () => { start = null; };
      control.addEventListener('pointerup', release);
      control.addEventListener('pointercancel', () => { turned = false; release(); });
      control.onclick = () => {
        if (!turned) {
          if (read()[key] === choices.at(-1)) change(key, choices[0]);
          else select(1);
        }
        turned = false;
      };
      control.onkeydown = event => {
        if (['ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
          event.preventDefault();
          if (event.key === 'Home' || event.key === 'End') change(key, event.key === 'Home' ? choices[0] : choices.at(-1));
          else select(['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : -1);
        }
      };
      control.addEventListener('wheel', event => {
        if (document.activeElement !== control) return;
        event.preventDefault();
        select(Math.sign(event.deltaY));
      }, { passive: false });
      control.label = label;
    }
    const flags = ['STA', 'WPT', 'ARPT', 'DATA', 'WXR', 'TERR', 'TFC'];
    for (const key of flags) get('efis-' + key).onclick = () => change(key, !read()[key]);
    for (const side of ['L', 'R']) get('efis-bearing-' + side).onchange = event => change('bearing' + side, event.target.value);
    get('efis-ctr').onclick = () => change('mapFormat', read().mapFormat === 'CENTERED' ? 'EXPANDED' : 'CENTERED');
    get('nd-brightness').oninput = event => change('brightness', event.target.valueAsNumber);

    function sync() {
      const state = read();
      for (const [key, choices] of knobs) {
        const element = get('efis-' + key);
        const index = choices.indexOf(state[key]);
        const description = element.label(state[key]);
        element.textContent = description;
        element.setAttribute('aria-valuenow', String(index + 1));
        element.setAttribute('aria-valuemax', String(choices.length));
        element.setAttribute('aria-valuetext', description);
        element.style.setProperty('--knob-angle', (-115 + 230 * index / (choices.length - 1)) + 'deg');
      }
      for (const key of flags) get('efis-' + key).setAttribute('aria-pressed', String(state[key]));
      for (const side of ['L', 'R']) get('efis-bearing-' + side).value = state['bearing' + side];
      get('efis-ctr').disabled = state.mode !== 'MAP';
      get('efis-ctr').setAttribute('aria-pressed', String(state.mapFormat === 'CENTERED' && state.mode === 'MAP'));
      get('nd-brightness').value = state.brightness;
      get('nd-svg').style.opacity = state.brightness / 100;
    }

    return { sync };
  }

  root.McduEfis = { mount };
})(globalThis);
