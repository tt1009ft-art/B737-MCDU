(function () {
  'use strict';

  const { airports } = window.MCDU_TERMINAL_DATA;
  const departurePages = ['DEPARTURES', 'DEP RUNWAYS', 'SID LIST', 'SID INFO'];
  const arrivalPages = ['ARRIVALS', 'ARR RUNWAYS', 'STAR LIST', 'STAR INFO', 'ILS FREQ', 'APPROACH LIST'];
  const empty = [];

  function render(page, { route, database, position, pageIndex }, { F, T, L, A, P }) {
    const departure = departurePages.includes(page);
    if (!departure && !arrivalPages.includes(page)) return null;
    const { origin, destination } = database.resolveRoute(route, position);
    const airport = departure ? origin : destination;
    const [runways = empty, localizers = empty, sids = empty, stars = empty] = airports[airport?.airportRef] || [];
    const airportCode = airport?.name || (departure ? route.origin : route.dest) || '';
    const section = departure ? 'DEPARTURES' : 'ARRIVALS';
    const kind = departure ? 'SID' : 'STAR';
    const procedures = departure ? sids : stars;
    const approaches = departure ? empty : database.catalog.approaches[airport?.icao] || empty;
    const procedureField = departure ? 'sid' : 'star';
    const runwayField = departure ? 'rwy' : 'arrRwy';
    const selectedProcedure = procedures.find(([name]) => name === route[procedureField]);

    const catalogLink = (name, count) => L(name + (count ? ' (' + count + ')' : '') + '>', name);
    const selected = (field, value) => route[field] === value ? 'SEL' : '';
    const choice = (value, field, label) => ({ ...A('<' + value, 'terminal-choice', { value, field, section }), label });
    const pageOf = (rows, noData) => {
      const count = Math.max(1, Math.ceil(rows.length / 5));
      const current = Math.min(pageIndex, count - 1);
      const visible = rows.length ? rows.slice(current * 5, current * 5 + 5) : [[T('', noData)]];
      visible.length = 5;
      return {
        total: count,
        indicator: (current + 1) + '/' + count,
        rows: P(...visible, [L('<' + section, section), T('AIRPORT', airportCode)])
      };
    };
    const missing = airportCode ? 'NO DATA' : 'ENTER AIRPORT';

    if (page === section) {
      const runwayPage = departure ? 'DEP RUNWAYS' : 'ARR RUNWAYS';
      const procedure = F(kind, 'route', procedureField);
      const runway = F('RUNWAY', 'route', runwayField, '-----', 'rwy');
      return {
        total: 1,
        indicator: '1/1',
        rows: P(departure ? [runway, procedure] : [procedure, F('APPROACH', 'route', 'app')],
          [catalogLink(runwayPage, runways.length), catalogLink(kind + ' LIST', procedures.length)],
          departure ? [] : [runway, catalogLink('ILS FREQ', localizers.length)],
          [T('AIRPORT', airportCode || '-----'), selectedProcedure ? L(kind + ' INFO>', kind + ' INFO') : null],
          departure ? [] : [null, catalogLink('APPROACH LIST', approaches.length)],
          [L('<INDEX', 'DEP/ARR INDEX')])
      };
    }

    switch (page) {
      case 'DEP RUNWAYS':
      case 'ARR RUNWAYS':
        return pageOf(runways.map(([name, length, surface, heading]) => [
          choice(name, runwayField, selected(runwayField, name) || (Number.isFinite(heading) ? Math.round(heading) + '°T' : 'RWY')),
          T(surface || 'LENGTH', length ? length + ' FT' : '-----')
        ]), missing);

      case 'ILS FREQ':
        return pageOf(localizers.map(([runway, ident, frequency, course, type]) => [
          T(selected('arrRwy', runway) ? 'SEL • LOC IDENT' : 'RWY / LOC IDENT', runway + ' ' + ident),
          T(type + (course ? ' ' + course + '°M' : ''), frequency + ' MHZ')
        ]), missing);

      case 'APPROACH LIST':
        return pageOf(approaches.map(name => [choice(name, 'app', selected('app', name) || 'CHART TITLE')]), missing);

      case 'SID LIST':
      case 'STAR LIST':
        return pageOf(procedures.map(([name, eligibleRunways, transitions]) => [
          choice(name, procedureField, selected(procedureField, name) || kind),
          T(eligibleRunways.length ? 'RWY ' + eligibleRunways.join('/') : 'RWY DATA UNAVAIL',
            transitions.length ? transitions.length + ' TRANS' : '')
        ]), missing);

      case 'SID INFO':
      case 'STAR INFO': {
        const [name, eligibleRunways, transitions] = selectedProcedure || ['', empty, empty];
        const rows = Array.from({ length: Math.max(eligibleRunways.length, transitions.length) }, (_, i) => [
          eligibleRunways[i] ? T(i === 0 ? name + ' RWY' : '', eligibleRunways[i]) : null,
          transitions[i] ? T(i === 0 ? 'TRANSITION' : '', transitions[i]) : null
        ]);
        return pageOf(rows, name ? 'NO RWY OR TRANS DATA' : 'SELECT ' + kind);
      }

      default:
        return null;
    }
  }

  window.McduTerminalPages = { render };
})();
