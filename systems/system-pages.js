(function () {
  'use strict';

  function render(page, ctx, { F, T, L, A, P }) {
    const { snapshot, hardware, stored } = ctx;
    const tentative = key => Object.hasOwn(stored.pending, key);
    const cancel = tentativeKeys => tentativeKeys.some(tentative) ? A('<CANCEL', 'erase-system', tentativeKeys) : null;
    const [lat, lon] = window.McduNavigation.coordinateParts(snapshot.fmc);

    switch (page) {
      case 'POS SHIFT':
        return { rows: P([T('FMC POS', lat), T('', lon)],
          [F('ENTER POSITION', 'transaction', 'posShift', '----------------', 'irs')],
          [T('STATUS', tentative('posShift') ? 'EXEC TO APPLY' : stored.corrections[hardware.source] ? 'APPLIED' : 'READY')],
          [], [cancel(['posShift'])], [L('<NAV STATUS', 'NAV STATUS'), L('NAV OPTIONS>', 'NAV OPTIONS')]) };

      case 'COMPANY ROUTE': {
        const code = stored.reference.company || '';
        return { rows: P([F('LOCAL ROUTE ID', 'reference', 'company', '-----', 'wp')],
          [code && stored.active ? A('<SAVE ACTIVE', 'company-save') : null,
            code && Object.hasOwn(stored.companyRoutes, code) ? A('LOAD MOD>', 'company-load') : null],
          [T('SAVED ROUTES', String(Object.keys(stored.companyRoutes).length))],
          [], [], [L('<NAV REF', 'NAVIGATION REFERENCE'), L('ROUTE>', 'RTE 1')]) };
      }

      default:
        return null;
    }
  }

  window.McduSystemPages = { render };
})();
