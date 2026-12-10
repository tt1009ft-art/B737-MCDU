(function () {
  'use strict';

  function render(page, ctx, { F, T, L, A, P }) {
    const { snapshot, options, hardware, stored, db, messagePage } = ctx;
    const status = snapshot.channels;
    const tentative = key => Object.hasOwn(stored.pending, key);
    const cancel = tentativeKeys => tentativeKeys.some(tentative) ? A('<CANCEL', 'erase-system', tentativeKeys) : null;
    const option = (name, key) => A(name + ' ' + (options[key] ? 'INH' : 'AUTO'), 'inhibit', key);
    const [lat, lon] = window.McduNavigation.coordinateParts(snapshot.fmc);
    const integer = value => value === null || value === undefined ? '-----' : String(Math.round(value));

    switch (page) {
      case 'NAV STATUS':
        return { rows: P([T('UPDATE MODE', snapshot.mode), F('RNP (SIM)', 'settings', 'rnp', '-----', 'rnp')],
          [T('FMC', hardware.source.toUpperCase()), T('ANP (SIM)', snapshot.uncertainty == null ? '-----' : snapshot.uncertainty.toFixed(2) + ' NM')],
          [T('GPS L', status.gps.L.dataStatus), T('GPS R', status.gps.R.dataStatus)],
          [T('ADIRU L', status.adiru.L.dataStatus), T('ADIRU R', status.adiru.R.dataStatus)],
          [A('LNAV ' + ctx.guidance.lnav, 'guidance', 'lnav'), A('VNAV ' + ctx.guidance.vnav, 'guidance', 'vnav')],
          [L('<INDEX', 'INIT/REF INDEX'), L('OPTIONS>', 'NAV OPTIONS')]) };

      case 'NAV OPTIONS':
        return { rows: P([option('GPS', 'gps'), option('DME', 'dme')],
          [option('VOR', 'vor'), option('LOC', 'loc')],
          [T('DME', snapshot.signals.dme.map(item => item.station.id).join('/') || '-----'),
            T('VOR / LOC', (snapshot.signals.vor?.station.id || '---') + '/' + (snapshot.signals.loc?.station.id || '---'))],
          [L('<POS SHIFT', 'POS SHIFT'), L('NAV REF>', 'NAVIGATION REFERENCE')],
          [L('<ALTN DEST', 'ALTERNATE DESTINATION'), L('OFFSET>', 'LATERAL OFFSET')],
          [L('<NAV STATUS', 'NAV STATUS'), L('FMC COMM>', 'FMC COMM')]) };

      case 'POS SHIFT':
        return { rows: P([T('FMC POS', lat), T('', lon)],
          [F('ENTER POSITION', 'transaction', 'posShift', '----------------', 'irs')],
          [T('STATUS', tentative('posShift') ? 'EXEC TO APPLY' : stored.corrections[hardware.source] ? 'APPLIED' : 'READY')],
          [], [cancel(['posShift'])], [L('<POS REF', 'POS REF'), L('NAV OPTIONS>', 'NAV OPTIONS')]) };

      case 'ALTERNATE DESTINATION':
        return { rows: P([F('ALTN AIRPORT', 'transaction', 'alternate', '□□□□', 'airport')],
          [T('ACTIVE ALTN', stored.settings.alternate || '-----')],
          [T('', tentative('alternate') ? 'EXEC TO APPLY' : '')],
          [], [cancel(['alternate'])], [L('<NAV OPTIONS', 'NAV OPTIONS')]) };

      case 'LATERAL OFFSET':
        return { rows: P([F('L/R + NM', 'transaction', 'offset', '-----', 'offset')],
          [T('ACTIVE OFFSET', stored.settings.offset || '-----')],
          [T('GUIDANCE XTK', ctx.guidance.crossTrack === null ? '-----' : ctx.guidance.crossTrack.toFixed(1) + ' NM')],
          [T('', tentative('offset') ? 'EXEC TO APPLY' : '')],
          [cancel(['offset'])], [L('<NAV OPTIONS', 'NAV OPTIONS')]) };

      case 'NAVIGATION REFERENCE': {
        const query = stored.reference.query || '';
        const point = db.find(query, snapshot.position);
        const airway = db.indexAirway(query);
        const position = window.McduNavigation.coordinateParts(point);
        return { rows: P([F('IDENT / AIRWAY', 'reference', 'query', '-----', 'wp')],
          [T('DATA TYPE', point?.type || (airway.length ? 'AIRWAY' : query ? 'NOT IN DB' : '-----'))],
          [T('POSITION', position[0]), T('', position[1])],
          [T('AIRWAY SEGMENTS', airway.length ? String(airway.length) : '-----'), L('NAV STATUS>', 'NAV STATUS')],
          [L('<COMPANY RTE', 'COMPANY ROUTE')],
          [L('<NAV OPTIONS', 'NAV OPTIONS'), L('POS REF>', 'POS REF')]) };
      }

      case 'FMC COMM':
        return { rows: P([T('DATA LINK', 'OFFLINE')], [L('<MESSAGES', 'MESSAGES')],
          [T('DFCS TRACK', integer(ctx.interfaces.dfcs.desiredTrack)),
            T('A/T SPD TGT', integer(ctx.interfaces.autothrottle.speedTarget))],
          [], [], [L('<NAV OPTIONS', 'NAV OPTIONS')]) };

      case 'MESSAGES': {
        const entries = stored.logs;
        const total = Math.max(1, Math.ceil(entries.length / 5));
        const index = Math.min(messagePage, total - 1);
        const current = entries.slice(index * 5, index * 5 + 5).map(entry => [T('', entry.slice(25))]);
        current.length = 5;
        return { indicator: (index + 1) + '/' + total, total,
          rows: P(...current, [L('<FMC COMM', 'FMC COMM')]) };
      }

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
