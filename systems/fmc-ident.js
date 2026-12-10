(function (root) {
  'use strict';

  // The regional bank contains real published training data. The aggregate bank has no uniform validity period.
  const bankIds = Object.freeze(['world', 'faa']);
  const bankState = () => ({ active: 'world', inactive: 'faa' });

  function modelVisible(failed) {
    return !['airframePin', 'enginePin', 'performanceDatabase', 'pinPerformanceMismatch'].some(failed);
  }

  function validity(bank, now) {
    if (!bank) return 'MISSING';
    if (!Number.isFinite(bank.from) || !Number.isFinite(bank.until)) return 'UNSPECIFIED';
    return now >= bank.from && now < bank.until ? 'VALID' : 'OUTDATED';
  }

  function swap(state, ground, banks, missing) {
    if (!ground) return 'DB SWAP INHIBITED';
    if (missing || !banks[state.active] || !banks[state.inactive]) return 'NAV DATA NOT AVAILABLE';
    const first = state.active;
    state.active = state.inactive;
    state.inactive = first;
    return '';
  }

  function bite(failed, { activeBank, ownFmc, otherFmc, cdu }) {
    return {
      'FMC Cross Check': ownFmc && otherFmc ? 'PASS' : 'FAIL',
      'Airframe Program Pin Parity Check': failed('airframePin') ? 'FAIL' : 'PASS',
      'Engine Program Pin Parity Check': failed('enginePin') ? 'FAIL' : 'PASS',
      'Navigation Database Cross Compare': !activeBank || failed('navCrossCompare') ? 'FAIL' : 'PASS (SIM)',
      'Operational Flight Program Cross Compare': failed('ofpCrossCompare') ||
        failed('fmc1Ofp') || failed('fmc2Ofp') ? 'FAIL (SIM)' : 'UNVERIFIED',
      'MCDU Internal BITE': cdu ? 'PASS' : 'FAIL'
    };
  }

  function fmcTime(simTime, fromGps, internal) {
    return { utc: fromGps || !internal ? simTime : internal.utc + simTime - internal.simTime,
      source: fromGps ? 'GPS' : 'INTERNAL' };
  }

  function timeEntry(input, simTime) {
    if (!/^(?:[01]\d|2[0-3])[0-5]\d$/.test(input)) return null;
    const date = new Date(simTime);
    date.setUTCHours(Number(input.slice(0, 2)), Number(input.slice(2)), 0, 0);
    return { utc: date.getTime(), simTime };
  }

  const api = { bankIds, bankState, modelVisible, validity, swap, bite, fmcTime, timeEntry };
  if (typeof module === 'object') module.exports = api;
  else root.McduIdent = api;
})(globalThis);
