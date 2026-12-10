(function (root) {
  'use strict';

  const speedNames = Object.freeze(['v1', 'vr', 'v2']);
  const emptyResult = Object.freeze({ calculatedValueKt: null, manualValueKt: null, uplinkValueKt: null,
    confirmedValueKt: null, source: 'NONE', status: 'UNAVAILABLE', revision: null, referenceWeightKg: null });

  function synchronize(perf, values) {
    const signature = JSON.stringify(values);
    if (signature !== perf.takeoffSignature) {
      perf.takeoffRevision++;
      perf.takeoffSignature = signature;
    }
    return perf.takeoffRevision;
  }

  function entry(perf, field, value, source, referenceWeightKg, confirm) {
    const result = {
      ...emptyResult, ...perf.speeds[field], source, revision: perf.takeoffRevision, referenceWeightKg,
      status: confirm ? 'CONFIRMED' : 'CANDIDATE',
      confirmedValueKt: confirm ? value : null
    };
    const key = { FMC: 'calculatedValueKt', MANUAL: 'manualValueKt', ACARS: 'uplinkValueKt' }[source];
    result[key] = value;
    perf.speeds[field] = result;
  }

  function readSpeed(perf, name) {
    const result = perf.speeds[name] || emptyResult;
    return result.status !== 'UNAVAILABLE' && result.revision !== null && result.revision !== perf.takeoffRevision
      ? { ...result, status: 'STALE' } : result;
  }

  function confirmSpeed(perf, name) {
    const entry = readSpeed(perf, name);
    if (entry.status !== 'CANDIDATE' || entry.source !== 'FMC') return 'SPEED NOT AVAILABLE';
    perf.speeds[name] = { ...entry, status: 'CONFIRMED', confirmedValueKt: entry.calculatedValueKt };
    return '';
  }

  function speeds(perf) {
    return Object.fromEntries(speedNames.map(name => [name, readSpeed(perf, name)]));
  }

  function tow(perf) {
    const refs = Object.values(perf.speeds).filter(speed => speed.confirmedValueKt !== null)
      .map(speed => speed.referenceWeightKg).filter(Number.isFinite);
    return new Set(refs).size > 1 ? 'MIXED' : refs[0] ?? null;
  }

  function trim(perf, weights) {
    if (weights.grossWeightKg === null || perf.takeoffCgPercentMac === null) {
      return { status: 'INPUT_INCOMPLETE', value: null };
    }
    if (!perf.trainingTrim) return { status: 'NOT_AVAILABLE', value: null };
    return perf.trainingTrim.revision === perf.takeoffRevision
      ? { status: 'CALCULATED', value: perf.trainingTrim.value, source: 'TRAINING ENTRY' }
      : { status: 'STALE', value: null };
  }

  function nextPage(completion, route, departure) {
    if (!completion.airplaneInitialPosition) return 'POS INIT';
    if (!completion.performanceData) return 'PERF INIT';
    if (!route) return 'RTE 1';
    if (!departure) return 'DEPARTURES';
    return 'INIT/REF INDEX';
  }

  const api = { speedNames, emptyResult, synchronize, entry, readSpeed, confirmSpeed, speeds, tow, trim, nextPage };
  if (typeof module === 'object') module.exports = api;
  else root.McduTakeoff = api;
})(globalThis);
