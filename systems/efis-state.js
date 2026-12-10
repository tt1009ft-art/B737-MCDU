(function (root) {
  'use strict';

  const standardHpa = 1013.25;
  const hpaPerInHg = 33.8638866667;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const initial = (side = 'CAPT') => ({
    side, minimumsReference: 'RADIO', radioMinimumsFt: null, baroMinimumsFt: null,
    radioAlert: 'WHITE', baroBugVisible: false, fpvSelected: false, metersSelected: false,
    baroUnit: 'IN', baroCorrectionHpa: standardHpa, standardSelected: false, POS: false, backlight: true
  });

  function restore(state, saved) {
    for (const key of ['radioMinimumsFt', 'baroMinimumsFt', 'radioResetAt', 'baroResetAt']) {
      if (Number.isFinite(saved[key])) state[key] = saved[key];
    }
    for (const key of ['fpvSelected', 'metersSelected', 'standardSelected', 'baroBugVisible']) state[key] = saved[key] === true;
    if (saved.radioAlert === 'AMBER') state.radioAlert = 'AMBER';
    if (saved.minimumsReference === 'BARO') state.minimumsReference = 'BARO';
    if (saved.baroUnit === 'HPA') state.baroUnit = 'HPA';
    if (saved.backlight === false) state.backlight = false;
    if (Number.isFinite(saved.baroCorrectionHpa)) state.baroCorrectionHpa = clamp(saved.baroCorrectionHpa, 800, 1100);
  }

  const minimumsKey = state => state.minimumsReference === 'RADIO' ? 'radioMinimumsFt' : 'baroMinimumsFt';
  function adjustMinimum(state, steps) {
    const key = minimumsKey(state);
    const radio = key === 'radioMinimumsFt';
    return { [key]: clamp((state[key] ?? 0) + steps * 10, radio ? 0 : -1000, radio ? 9999 : 19999),
      ...(radio ? {} : { baroBugVisible: true }) };
  }

  function resetMinimum(state, now) {
    return state.minimumsReference === 'RADIO' ? { radioAlert: 'WHITE', radioResetAt: now } :
      { baroBugVisible: false, baroResetAt: now };
  }

  const effectivePressure = state => state.standardSelected ? standardHpa : state.baroCorrectionHpa;
  const readout = state => state.baroUnit === 'IN' ? (effectivePressure(state) / hpaPerInHg).toFixed(2) :
    String(Math.round(effectivePressure(state)));

  function adjustPressure(state, steps) {
    const scale = state.baroUnit === 'IN' ? 0.01 * hpaPerInHg : 1;
    const value = Math.round(effectivePressure(state) / scale);
    return { baroCorrectionHpa: clamp((value + steps) * scale, 800, 1100), standardSelected: false };
  }

  function weatherAllowed(state) {
    return state.rangeNm <= 320 && (state.mapFormat === 'EXPANDED' && state.mode !== 'PLAN' || state.mode === 'MAP');
  }

  function displayState(state, { actualAltitudeFt, selectedAltitudeFt, actualPressureHpa }) {
    const altitude = value => state.metersSelected && Number.isFinite(value) ? Math.round(value * 0.3048) : null;
    return {
      fpv: state.fpvSelected, horizonHeading: state.fpvSelected, altitudeMeters: altitude(actualAltitudeFt),
      selectedAltitudeMeters: altitude(selectedAltitudeFt), effectivePressureHpa: effectivePressure(state),
      actualPressureHpa: actualPressureHpa ?? null,
      correctedAltitudeFt: Number.isFinite(actualPressureHpa) && Number.isFinite(actualAltitudeFt) ?
        actualAltitudeFt + (effectivePressure(state) - actualPressureHpa) * 27 : null
    };
  }

  const api = { initial, restore, minimumsKey, adjustMinimum, resetMinimum, adjustPressure, readout, weatherAllowed, displayState };
  if (typeof module === 'object') module.exports = api;
  else root.McduEfisState = api;
})(globalThis);
