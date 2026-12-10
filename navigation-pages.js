(function () {
  'use strict';

  const nav = window.McduNavigation;
  const distance = value => Number.isFinite(value) ? value.toFixed(1) + ' NM' : '-----';
  const bearing = value => Number.isFinite(value) ? String(Math.round(value) % 360).padStart(3, '0') + '°T' : '---°T';
  const airportCodes = airport => (airport?.icao || '----') + ' / ' + (airport?.iata || '---');

  function render(page, context, cells) {
    const { F, T, L, A, P } = cells;
    const { route, database, flight, stored, snapshot, legPage, routePage, performance, ndReview } = context;
    const coordinates = (label, point, copyAction) => {
      const [lat, lon] = nav.coordinateParts(point);
      return [copyAction && point ? { ...A(lat, copyAction), label } : T(label, lat), T('', lon)];
    };
    const routeFooter = fallback => stored.perfAcars?.flightPlan?.status === 'REVIEW_PENDING' && !stored.draft ? [
      A('<REJECT UPLINK', 'comm-reject', 'flightPlan'), A('LOAD>', 'comm-load-route')
    ] : [
      stored.draft ? A('<ERASE', 'erase') : L('<' + fallback, fallback),
      stored.active ? fallback === 'RTE 1' && page === 'RTE 2' ? L('TAKEOFF>', 'TAKEOFF REF') :
        L('PERF INIT>', 'PERF INIT') : A('ACTIVATE>', 'activate')
    ];

    switch (page) {
      case 'POS REF':
        return P(coordinates('FMC POS / ' + snapshot.source, snapshot.fmc),
          coordinates('GPS POS', snapshot.gps, 'gps'), coordinates('IRS POS', snapshot.irs),
          [T('IRS STATUS', snapshot.irsStatus), T('GPS', snapshot.gps ? 'AVAILABLE' : 'OFFLINE')],
          [T('ALT / FT', String(Math.round(snapshot.position.alt))), T('HDG / GS', bearing(flight.heading) + '/' + flight.speed)],
          [L('<POS INIT', 'POS INIT'), L('INDEX>', 'INIT/REF INDEX')]);

      case 'RTE 1': {
        const { origin, destination, waypoints } = database.resolveRoute(route, snapshot.position);
        const direct = nav.course(origin, destination);
        const availability = route.origin || route.dest ? (origin ? 'DB' : '---') + '/' + (destination ? 'DB' : '---') : '';
        return P([F('ORIGIN', 'route', 'origin', '□□□□', 'airport'), F('DEST', 'route', 'dest', '□□□□', 'airport')],
          [F('RUNWAY', 'route', 'rwy', '-----', 'rwy'), route.origin ? T('ORIG ICAO/IATA', airportCodes(origin)) : null],
          [T('ORIG / DEST', availability), F('FLT NO', 'route', 'flt')],
          [{ ...L('<ALTN DEST', 'ALTERNATE DESTINATION'), label: 'DIRECT ' + distance(direct?.distance) },
          { ...L('OFFSET>', 'LATERAL OFFSET'), label: 'BRG ' + bearing(direct?.bearing) }],
          [T('FOUND / TOTAL', waypoints.filter(leg => leg.point).length + '/' + waypoints.length),
            route.dest ? T('DEST ICAO/IATA', airportCodes(destination)) : null],
          routeFooter('RTE 2'));
      }

      case 'RTE 2':
      case 'LEGS': {
        const { origin, waypoints } = database.resolveRoute(route, snapshot.position);
        const isLegs = page === 'LEGS';
        const start = (isLegs ? legPage : routePage) * 5;
        const legs = Array.from({ length: 5 }, (_, row) => {
          const i = start + row;
          const waypoint = waypoints[i];
          const editable = route.legs[i];
          const discontinuity = waypoint?.kind === 'discontinuity';
          if (discontinuity) return [F('ROUTE DISCONTINUITY', 'leg', i, '-----', 'wp')];
          if (!isLegs) {
            const via = editable ? F(row === 0 ? 'VIA' : '', 'via', i, 'DIRECT', 'airway') :
              T(waypoint?.destination ? 'DEST' : row === 0 ? 'VIA' : '', waypoint?.destination ? waypoint.name : '');
            return [via, F(row === 0 ? 'TO' : '', 'leg', i, '-----', 'wp')];
          }
          const segment = nav.course(i === 0 ? origin : waypoints[i - 1]?.point, waypoint?.point);
          const center = ndReview?.index === i ? 'CTR ' : '';
          const active = waypoint && route === stored.active && flight.sequence === i ? 'ACT ' : '';
          const measurement = segment ? bearing(segment.bearing) + ' ' + distance(segment.distance) :
            waypoint && !waypoint.point ? 'NOT IN DB' : '';
          const secondary = editable ? F('SPD/ALT', 'constraint', i, '---/-----', 'constraint') :
            waypoint?.destination ? T('DEST', waypoint.name) : i === waypoints.length && performance.cruiseAltitudeFt !== null
              ? T('CRZ ALT', String(performance.cruiseAltitudeFt)) : null;
          const first = waypoint?.destination && !editable ? T(center + active + measurement, waypoint.name) :
            F(center + active + measurement, 'leg', i, '-----', 'wp');
          return [first, secondary];
        });
        const footer = routeFooter('RTE 1');
        if (isLegs && ndReview) footer[1] = A('MAP CTR STEP>', 'nd-review-step');
        return P(...legs, footer);
      }

      default:
        return null;
    }
  }

  window.McduNavigationPages = { render };
})();
