(function (root) {
  'use strict';

  function render({ stored: db }, { F, T, L, A, P }) {
    const field = root.McduPerfInitPage.field;
    const rows = ['CLB','CRZ','DES'].map(phase => [
      field(F, phase + ' MIN (SIM)', 'phase-' + phase + '-min', db.perf.phaseLimits[phase].min),
      field(F, phase + ' MAX (SIM)', 'phase-' + phase + '-max', db.perf.phaseLimits[phase].max)
    ]);
    const pending = db.perfAcars.init.status === 'REVIEW_PENDING';
    return { indicator: '2/2', rows: P(
      [field(F, 'TIME ERROR TOL (S)', 'rta', db.perf.rtaTolerance)],
      ...rows,
      [db.customer.acars ? A('<PERF LIM REPORT', 'perf-acars', 'report') : T('PERF LIM REPORT', 'OFFLINE')],
      [pending ? A('<LOAD', 'perf-acars', 'load-init') : L('<INDEX', 'INIT/REF INDEX')]
    ) };
  }

  root.McduPerfLimitsPage = { render };
})(globalThis);
