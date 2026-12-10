(function () {
  'use strict';

  const nav = window.McduNavigation;
  const distance = value => Number.isFinite(value) ? value.toFixed(1) + ' NM' : '-----';
  const bearing = value => Number.isFinite(value) ? String(Math.round(value) % 360).padStart(3, '0') + '°T' : '---°T';
  const offset = value => Number.isFinite(value) ?
    (value < -0.05 ? 'L ' : value > 0.05 ? 'R ' : '') + distance(Math.abs(value)) : '-----';
  const airportCodes = airport => (airport?.icao || '----') + ' / ' + (airport?.iata || '---');

  function parseRadial(text) {
    const match = /^(\d{1,3})\/(\d{1,4}(?:\.\d)?)$/.exec(text);
    if (!match || Number(match[1]) > 360 || Number(match[2]) > 9999) return null;
    return { bearing: Number(match[1]), distance: Number(match[2]) };
  }

  function render(page, context, cells) {
    const { F, T, L, A, P } = cells;
    const { route, database, flight, stored, snapshot, now, navDate, legPage, routePage, guidance } = context;
    const coordinates = (label, point, copyAction) => {
      const [lat, lon] = nav.coordinateParts(point);
      return [copyAction && point ? { ...A(lat, copyAction), label } : T(label, lat), T('', lon)];
    };
    const routeFooter = fallback => [
      stored.draft ? A('<ERASE', 'erase') : L('<' + fallback, fallback),
      stored.active ? L('PERF INIT>', 'PERF INIT') : A('ACTIVATE>', 'activate')
    ];

    switch (page) {
      case 'IDENT':
        return P([T('MODEL', '737-800'), T('ENG RATING', 'CFM56-7B')],
          [T('NAV DATA', 'OURAIRPORTS')], [T('DATA UPDATED', navDate)], [], [],
          [L('<INDEX', 'INIT/REF INDEX'), L('POS INIT>', 'POS INIT')]);

      case 'POS INIT': {
        const reference = database.find(stored.pos.ref, snapshot.position, true);
        return P(coordinates('SET POSITION', flight),
          [F('REF AIRPORT', 'pos', 'ref', '□□□□', 'airport'), reference ? { ...A('COPY REF>', 'ref'), label: airportCodes(reference) } :
            T('', stored.pos.ref ? 'NOT IN DB' : '')],
          [F('GATE', 'pos', 'gate'), L('POS REF>', 'POS REF')],
          coordinates('GPS POS', snapshot.gps, 'gps'),
          [T('IRS', snapshot.irsStatus), F('SET IRS POS', 'pos', 'irs', '□□□□□□□□', 'irs')],
          [L('<INDEX', 'INIT/REF INDEX'), L('ROUTE>', 'RTE 1')]);
      }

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
          [T('DIRECT DIST', distance(direct?.distance)), T('TRUE BRG', bearing(direct?.bearing))],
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
          const active = waypoint && route === stored.active && flight.sequence === i ? 'ACT ' : '';
          const measurement = segment ? bearing(segment.bearing) + ' ' + distance(segment.distance) :
            waypoint && !waypoint.point ? 'NOT IN DB' : '';
          return [F(active + measurement, 'leg', i, '-----', 'wp'), editable ?
            F('SPD/ALT', 'constraint', i, '---/-----', 'constraint') : waypoint?.destination ? T('DEST', waypoint.name) : null];
        });
        return P(...legs, routeFooter('RTE 1'));
      }

      case 'PROGRESS': {
        const resolved = stored.active ? database.resolveRoute(stored.active, snapshot.position) : { waypoints: [] };
        const progress = window.McduFlight.routeProgress(resolved, flight.sequence, snapshot.fmc, flight.speed, now);
        return P([T('ORIGIN', stored.active?.origin || '----'), T('DEST', stored.active?.dest || '----')],
          [T('NEXT WPT', progress.next?.kind === 'discontinuity' ? 'DISCONTINUITY' : progress.next?.name || '-----'), T('FMC SOURCE', snapshot.source)],
          [T('DIST TO NEXT', distance(progress.direct?.distance)), T('TRUE BRG', bearing(progress.direct?.bearing))],
          [T('NEXT ETA UTC', progress.nextEta || '-----'), T('XTK', offset(guidance.crossTrack))],
          [T('DEST DIST', distance(progress.remaining)), T('DEST ETA UTC', progress.destinationEta || '-----')],
          [L('<LEGS', 'LEGS'), progress.next && snapshot.fmc ? A('NEXT LEG>', 'sequence') : null]);
      }

      case 'FIX INFO': {
        const fix = database.find(stored.fix.name, snapshot.fmc || snapshot.position);
        const fromAircraft = nav.course(snapshot.fmc, fix);
        const fromFix = nav.course(fix, snapshot.fmc);
        const radial = parseRadial(stored.fix.rad);
        const target = fix && radial ? nav.advance(fix, radial.bearing, radial.distance) : null;
        const fixData = fix?.type === 'APT' ? T('ICAO / IATA', airportCodes(fix)) :
          T('DATA', fix?.type || (stored.fix.name ? 'NOT IN DB' : ''));
        return P([F('FIX', 'fix', 'name', '□□□□□', 'wp'), fixData],
          [F('RADIAL/DIST', 'fix', 'rad', '---/----', 'radial')],
          [T('BRG TO FIX', bearing(fromAircraft?.bearing)), T('DIST TO FIX', distance(fromAircraft?.distance))],
          [T('RADIAL FROM FIX', bearing(fromFix?.bearing))],
          coordinates('ENTERED POINT', target), [L('<PROGRESS', 'PROGRESS')]);
      }

      default:
        return null;
    }
  }

  window.McduNavigationPages = { render, parseRadial };
})();
