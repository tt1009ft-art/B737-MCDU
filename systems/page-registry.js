(function (root) {
  'use strict';

  const keys = Object.freeze({
    'INIT REF': 'INIT/REF INDEX', RTE: 'RTE 1', CLB: 'CLB', CRZ: 'CRZ', DES: 'DES',
    LEGS: 'LEGS', 'DEP ARR': 'DEP/ARR INDEX', HOLD: 'HOLD', PROG: 'PROGRESS',
    'N1 LIMIT': 'N1 LIMIT', FIX: 'FIX INFO'
  });
  const fmc = [
    'IDENT', 'PERF DEFAULTS', 'SW OPTIONS', 'DATALINK CONFIG', 'MODEL/ENGINE DATA',
    'SELECTABLE CONFIGURATION', 'INIT/REF INDEX', 'POS INIT', 'POS REF', 'POS SHIFT', 'RTE 1', 'RTE 2',
    'DEP/ARR INDEX', 'DEPARTURES', 'ARRIVALS', 'DEP RUNWAYS', 'ARR RUNWAYS',
    'SID LIST', 'STAR LIST', 'SID INFO', 'STAR INFO', 'ILS FREQ', 'APPROACH LIST', 'LEGS', 'PERF INIT', 'PERF LIMITS',
    'N1 LIMIT', 'TAKEOFF REF', 'CLB', 'CRZ', 'DES', 'DES FORECASTS', 'VERT MODES', 'PROGRESS', 'NAV STATUS', 'NAV OPTIONS',
    'ALTERNATE DESTINATION', 'ALTN DETAIL', 'NEAREST AIRPORTS', 'LATERAL OFFSET', 'APPROACH REF', 'NAVIGATION REFERENCE',
    'HOLD', 'FIX INFO', 'FMC COMM', 'MESSAGES', 'COMPANY ROUTE'
  ];
  const maintenance = [
    'MAINT INDEX', 'FMCS STATUS', 'CDS', 'CURRENT STATUS', 'FAULT HISTORY', 'GROUND TESTS',
    'DU OPTICAL TEST', 'DU LOOP TEST', 'DEU SELF-TEST'
  ];
  const paginated = new Set([
    'PROGRESS', 'IDENT', 'RTE 1', 'RTE 2', 'LEGS', 'PERF INIT', 'PERF LIMITS', 'TAKEOFF REF', 'DEP RUNWAYS', 'ARR RUNWAYS', 'SID LIST', 'STAR LIST',
    'SID INFO', 'STAR INFO', 'ILS FREQ', 'APPROACH LIST', 'MESSAGES'
  ]);
  const definitions = Object.fromEntries(
    [['CDU', ['MENU', 'ACARS', 'DFDAU']], ['FMC', fmc], ['MAINT', maintenance]]
      .flatMap(([access, pages]) => pages.map(id => [id, Object.freeze({
        access, classification: 'SIMULATED', title: ({
          'ALTERNATE DESTINATION': 'ALTN DEST',
          'ALTN DETAIL': 'ALTN DEST',
          'NAVIGATION REFERENCE': 'NAV REFERENCE'
        })[id] || id,
        key: Object.keys(keys).find(key => keys[key] === id) || null,
        selector: 'LSK 1–6 LEFT/RIGHT',
        input: 'PER FIELD', pagination: paginated.has(id), commit: 'PENDING TRANSACTIONS',
        failMessage: access === 'FMC' ? 'FMC NOT AVAILABLE' : 'CDU UNAVAILABLE'
      })]))
  );

  const api = { keys, definitions };
  if (typeof module === 'object') module.exports = api;
  else root.McduPageRegistry = api;
})(globalThis);
