(function (root) {
  'use strict';

  const weight = typeof module === 'object' ? require('./weight') : root.McduWeight;
  const flaps = [15, 30, 40];
  const initial = () => ({ manualWeightKg: null, selected: null, windCorrectionKt: 5,
    glideslopeEnabled: true, completedRunway: null });

  function runwayKey(route) {
    const runway = route?.arrRwy || /\bRWY\s+(\d{2}[LCR]?)\b/.exec(route?.app || '')?.[1];
    return route?.dest && runway ? route.dest + '/' + runway : null;
  }

  function landingData(state, route, resolved, database) {
    const key = runwayKey(route);
    const airport = resolved?.destination;
    const rows = database.catalog.runways[airport?.airportRef] || [];
    const title = route?.app || '';
    const approach = database.approachDetails(route, airport);
    const channel = /\bILS\b/.test(title) || approach?.type === 'ILS';
    const namedRunway = /\bRWY\s+(\d{2}[LCR]?)\b/.exec(title)?.[1];
    const runwayId = route?.arrRwy || (channel ? namedRunway : null);
    const published = channel && (!namedRunway || runwayId === namedRunway)
      ? database.catalog.ils[airport?.airportRef]?.find(row => row[0] === runwayId && /^ILS/.test(row[4])) : null;
    const runway = rows.find(row => row[0] === runwayId);
    const length = runway?.[1];
    const runwayLengthFt = key && state.completedRunway === key || !(length > 0) ? null : length;
    return {
      runwayId: runway?.[0] ?? null, runwayLengthFt,
      runwayLengthM: runwayLengthFt === null ? null : runwayLengthFt * 0.3048,
      landingDistanceAvailableFt: null, takeoffDistanceAvailableFt: null,
      ils: channel ? { identifier: title, localizer: approach?.ilsIdentifier ?? published?.[1] ?? null,
        frequencyMHz: approach?.ilsFrequencyMHz ?? published?.[2] ?? null,
        frontCourseDeg: approach?.frontCourseDeg ?? published?.[3] ?? null } : null
    };
  }

  function read(state, { performance, route, resolved, database, prediction, perfValid, aircraft, guidance, glideslopeActive = false }) {
    const current = perfValid ? performance.grossWeightKg : null;
    const effective = state.manualWeightKg ?? current;
    const candidates = flaps.map((flapSetting, index) => ({
      flapSetting, referenceWeightKg: effective, vrefKt: perfValid && effective >= 35000 && effective <= 85000
        ? Math.round([143, 136, 130][index] * Math.sqrt(effective / 60000)) : null, source: 'TRAINING_DATA'
    }));
    const selected = state.selected?.source === 'TRAINING_DATA'
      ? candidates.find(item => item.flapSetting === state.selected.flapSetting && item.vrefKt !== null) ?? null
      : state.selected;
    return {
      ...landingData(state, route, resolved, database), currentCalculatedGrossWeightKg: current,
      crewEnteredWeightKg: state.manualWeightKg, referenceGrossWeightKg: effective,
      predictedLandingWeightKg: Number.isFinite(performance.zeroFuelWeightKg) && Number.isFinite(prediction?.fuelKg)
        ? performance.zeroFuelWeightKg + prediction.fuelKg : null,
      candidates, selected, windCorrectionKt: state.windCorrectionKt,
      correctedSpeedKt: selected ? selected.vrefKt + state.windCorrectionKt : null,
      actualIasKt: aircraft?.ias ?? null, guidanceSpeedTargetKt: guidance?.vertical?.targetIasKt ?? null,
      glideslopeEnabled: state.glideslopeEnabled, glideslopeSignalValid: null,
      glideslopeArmed: null, glideslopeCaptured: null, glideslopeActive
    };
  }

  function parse(key, text, unit) {
    if (key === 'weight') {
      const kg = weight.enter(text, unit);
      return kg >= 30000 && kg <= 100000 ? kg : null;
    }
    if (key === 'wind') return /^\d{1,2}$/.test(text) && +text <= 20 ? +text : null;
    const match = /^(15|30|40)\/(\d{2,3})$/.exec(text);
    return match && +match[2] >= 90 && +match[2] <= 200
      ? { flapSetting: +match[1], vrefKt: +match[2], source: 'MANUAL' } : null;
  }

  const api = { initial, runwayKey, read, parse, flaps };
  if (typeof module === 'object') module.exports = api;
  else root.McduApproach = api;
})(globalThis);
