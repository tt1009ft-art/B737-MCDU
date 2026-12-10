(function (root) {
  'use strict';

  const bus = root.McduNdBus;
  const model = root.McduEfisState;
  const rotary = root.McduRotary;
  const get = id => document.getElementById(id);

  function mount({ read, change, now }) {
    const switches = {
      FPV: 'fpvSelected', MTRS: 'metersSelected', WXR: 'WXR', STA: 'STA', WPT: 'WPT',
      ARPT: 'ARPT', DATA: 'DATA', POS: 'POS', TERR: 'TERR', TFC: 'TFC'
    };
    const knobs = [
      ['mode', bus.modes, ['APP', 'VOR', 'MAP', 'PLN'], -130, 130],
      ['rangeNm', bus.ranges, bus.ranges, -145, 145]
    ];
    for (const [key, choices, labels, minimum, maximum] of knobs) {
      const control = get('efis-' + key);
      rotary.engrave(get('efis-' + key + '-marks'), labels, minimum, maximum);
      rotary.bind(control, {
        turn: (step, tap) => {
          const current = choices.indexOf(read()[key]);
          const index = tap && current === choices.length - 1 ? 0 :
            Math.max(0, Math.min(choices.length - 1, current + step));
          change({ [key]: choices[index] });
        },
        end: last => change({ [key]: last ? choices.at(-1) : choices[0] })
      });
    }
    for (const [id, key] of Object.entries(switches)) get('efis-' + id).onclick = () => change({ [key]: !read()[key] });
    for (const side of ['L', 'R']) {
      const toggle = get('efis-bearing-' + side);
      const choices = ['VOR', 'OFF', 'ADF'];
      rotary.bind(toggle, {
        turn: (step, tapped) => {
          const index = choices.indexOf(read()['bearing' + side]);
          const next = tapped && index === 2 ? 0 : Math.min(2, Math.max(0, index + step));
          change({ ['bearing' + side]: choices[next] });
        },
        end: last => change({ ['bearing' + side]: choices[last ? 2 : 0] })
      });
    }
    for (const [id, key, first, last] of [['mins-ref', 'minimumsReference', 'RADIO', 'BARO'], ['baro-unit', 'baroUnit', 'IN', 'HPA']]) {
      rotary.bind(get('efis-' + id), { turn: () => change({ [key]: read()[key] === first ? last : first }),
        end: end => change({ [key]: end ? last : first }) });
    }
    rotary.bind(get('efis-mins-value'), { turn: steps => change(model.adjustMinimum(read(), steps)) });
    rotary.bind(get('efis-baro-value'), { turn: steps => change(model.adjustPressure(read(), steps)) });
    get('efis-RST').onclick = () => change(model.resetMinimum(read(), now()));
    get('efis-STD').onclick = () => change({ standardSelected: !read().standardSelected });
    get('efis-ctr').onclick = () => {
      if (read().mode !== 'PLAN') change({ mapFormat: read().mapFormat === 'CENTERED' ? 'EXPANDED' : 'CENTERED' });
    };

    function sync() {
      const state = read();
      for (const [key, choices, labels, minimum, maximum] of knobs) {
        const element = get('efis-' + key);
        const index = choices.indexOf(state[key]);
        element.setAttribute('aria-valuenow', String(index + 1));
        element.setAttribute('aria-valuemax', String(choices.length));
        rotary.position(element, labels[index], minimum + (maximum - minimum) * index / (choices.length - 1));
      }
      for (const [id, key] of Object.entries(switches)) get('efis-' + id).setAttribute('aria-pressed', String(state[key]));
      for (const side of ['L', 'R']) {
        const toggle = get('efis-bearing-' + side);
        toggle.dataset.position = state['bearing' + side];
        toggle.setAttribute('aria-valuenow', ['VOR', 'OFF', 'ADF'].indexOf(state['bearing' + side]) + 1);
        toggle.setAttribute('aria-valuetext', state['bearing' + side]);
      }
      get('efis-ctr').disabled = state.mode === 'PLAN';
      get('efis-ctr').setAttribute('aria-pressed', String(state.mapFormat === 'CENTERED' && state.mode !== 'PLAN'));
      get('efis-STD').setAttribute('aria-pressed', String(state.standardSelected));
      const minimum = state[model.minimumsKey(state)];
      get('efis-mins-readout').textContent = minimum === null ? '– – –' : minimum + ' FT';
      get('efis-baro-readout').textContent = model.readout(state) + (state.standardSelected ? ' STD' : ' ' + state.baroUnit);
      rotary.position(get('efis-mins-ref'), state.minimumsReference, state.minimumsReference === 'RADIO' ? -52 : 52);
      rotary.position(get('efis-baro-unit'), state.baroUnit, state.baroUnit === 'IN' ? -52 : 52);
      rotary.position(get('efis-mins-value'), minimum ?? 'unset', (minimum ?? 0) * 1.3);
      rotary.position(get('efis-baro-value'), model.readout(state), (state.baroCorrectionHpa - 1013.25) * 8);
      get('efis-hardware').dataset.backlight = state.backlight;
    }

    return { sync };
  }

  root.McduEfis = { mount };
})(globalThis);
