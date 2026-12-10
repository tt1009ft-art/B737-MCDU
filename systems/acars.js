(function (root) {
  'use strict';

  const channel = () => ({ status: 'IDLE', payload: null });
  const initial = () => ({ sequence: 0, init: channel(), takeoff: channel(), report: null,
    flightPlan: channel(), winds: channel(), supplemental: channel() });

  function requestId(acars, kind) {
    acars.sequence = (acars.sequence ?? 0) + 1;
    return kind + '/' + acars.sequence;
  }

  function request(acars, kind, configured, context = {}) {
    if (!configured) return 'ACARS NOT AVAILABLE';
    if (['REQUESTED', 'UPLINK_RECEIVED', 'REVIEW_PENDING'].includes(acars[kind].status)) return 'REQUEST ALREADY OPEN';
    acars[kind] = { status: 'REQUESTED', payload: null, simulated: true, direction: 'UPLINK',
      id: requestId(acars, kind), ...context };
    return '';
  }

  function receive(acars, kind, payload, revision = null, context = {}) {
    if (acars[kind].status !== 'REQUESTED') return 'NO OPEN REQUEST';
    acars[kind] = { ...acars[kind], status: 'UPLINK_RECEIVED', payload, revision, ...context };
    return '';
  }

  function review(acars, kind) {
    if (acars[kind].status !== 'UPLINK_RECEIVED') return 'NO UPLINK DATA';
    acars[kind].status = 'REVIEW_PENDING';
    return '';
  }

  function finish(acars, kind, accepted) {
    if (accepted && acars[kind].status !== 'REVIEW_PENDING') return 'NO UPLINK DATA';
    if (!accepted && !['REQUESTED', 'UPLINK_RECEIVED', 'REVIEW_PENDING'].includes(acars[kind].status)) return 'NO OPEN REQUEST';
    acars[kind] = { ...acars[kind], status: accepted ? 'ACCEPTED' : 'REJECTED', payload: null };
    return '';
  }

  function interruptReview(acars, kind, now) {
    const item = acars[kind];
    if (item?.status !== 'REVIEW_PENDING') return false;
    item.status = 'UPLINK_RECEIVED';
    item.resumeAt = now + 30000;
    return true;
  }

  function deferReview(acars, kind, now) {
    if (Number.isFinite(acars[kind]?.resumeAt)) acars[kind].resumeAt = now + 30000;
  }

  function resumeReview(acars, kind, now) {
    const item = acars[kind];
    if (!Number.isFinite(item?.resumeAt) || item.status !== 'UPLINK_RECEIVED' || now < item.resumeAt) return false;
    delete item.resumeAt;
    review(acars, kind);
    return true;
  }

  function report(acars, configured, limits, time) {
    if (!configured) return 'ACARS NOT AVAILABLE';
    acars.report = { status: 'RECORDED LOCALLY', time, limits: JSON.parse(JSON.stringify(limits)) };
    return '';
  }

  function flightReport(acars, configured, details, time) {
    if (!configured) return 'ACARS NOT AVAILABLE';
    acars.flightReport = { status: 'RECORDED LOCALLY', source: 'SIMULATED', time, details };
    return '';
  }

  function weatherRequest(acars, configured, airports, time) {
    if (!configured) return 'ACARS NOT AVAILABLE';
    if (!airports.length) return 'NO AIRPORTS (SIM)';
    if (['REQUESTED', 'RESPONSE_PENDING'].includes(acars.weather?.status)) return 'REQUEST ALREADY OPEN';
    acars.weather = { status: 'REQUESTED', airports: [...new Set(airports)], time, source: 'TRAINING' };
    return '';
  }

  function advanceWeather(acars, provider) {
    if (acars.weather?.status === 'REQUESTED') acars.weather.status = 'RESPONSE_PENDING';
    else if (acars.weather?.status === 'RESPONSE_PENDING') {
      acars.weather.responses = acars.weather.airports.map(airport => ({ airport, text: provider(airport) ?? null }));
      acars.weather.status = acars.weather.responses.some(report => report.text) ? 'RESPONSE_AVAILABLE' : 'FAILED';
    } else return false;
    return true;
  }

  function receiveRta(acars, target, now) {
    acars.rtaUplink = { ...target };
    acars.rta = { id: requestId(acars, 'RTA'), direction: 'UPLINK', status: 'REVIEW_PENDING', source: 'TRAINING',
      simulated: true, createdAtUtc: now, receivedAtUtc: now };
  }

  function acceptRta(acars) {
    delete acars.rtaUplink;
    if (acars.rta) acars.rta.status = 'ACCEPTED';
  }

  function fail(acars, kind) {
    if (acars[kind]?.status !== 'REQUESTED') return 'NO OPEN REQUEST';
    acars[kind].status = 'FAILED';
    return '';
  }

  function routeUplink(input, database, near, companyRoutes) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
    if (input.companyRoute && !Object.hasOwn(companyRoutes, input.companyRoute)) return null;
    const company = input?.companyRoute && companyRoutes[input.companyRoute];
    const value = { ...company, ...input };
    if (!/^[A-Z0-9]{2,7}$/.test(value.origin ?? '') || !/^[A-Z0-9]{2,7}$/.test(value.dest ?? '') ||
        value.flt != null && !/^[A-Z0-9]{1,8}$/.test(value.flt) ||
        !Array.isArray(value.legs) || value.legs.length > 200) return null;
    const legs = [];
    const seen = new Set();
    for (const item of value.legs) {
      const name = typeof item === 'string' ? item : item?.name;
      const via = item?.via || 'DIRECT';
      const constraint = item?.constraint || '';
      if (name === 'DISCO' || item?.kind === 'discontinuity' || seen.has(name) ||
          !/^[A-Z0-9]{1,7}$/.test(name ?? '') || via !== 'DIRECT' && !database.indexAirway(via).length ||
          constraint && !/^(\d{2,3})?\/(FL\d{2,3}|\d{3,5})[AB]?$/.test(constraint)) return null;
      const previous = legs.at(-1)?.name || value.origin;
      if (via !== 'DIRECT' && !database.indexAirway(via).some(([first, last]) =>
        first === previous && last === name || first === name && last === previous)) return null;
      seen.add(name);
      legs.push({ name, via, constraint });
    }
    const route = { origin: value.origin, dest: value.dest, flt: value.flt || '', legs,
      companyRoute: input.companyRoute || '', navReference: near };
    const resolved = database.resolveRoute(route, near);
    if (!resolved.origin || !resolved.destination || resolved.waypoints.some(leg => !leg.point)) return null;
    const { origin, destination } = resolved;
    const catalog = database.catalog;
    for (const [key, type, airport] of [['rwy','runways',origin],['arrRwy','runways',destination],
      ['sid','sid',origin],['star','star',destination],['app','approaches',destination]]) {
      if (!value[key]) continue;
      const records = catalog?.[type]?.[key === 'app' ? airport.icao : airport.airportRef] ?? [];
      if (!records.some(item => (Array.isArray(item) ? item[0] : item) === value[key])) return null;
      route[key] = value[key];
    }
    return route;
  }

  function windsUplink(input, route) {
    if (!Array.isArray(input) || !input.length || input.length > 200 || !route) return null;
    const result = [];
    const seen = new Set();
    for (const item of input) {
      const { waypoint, altitudeFt, directionDeg, speedKt, validFromUtc, validUntilUtc, forecastUtc } = item ?? {};
      const key = waypoint + '/' + altitudeFt;
      if (seen.has(key) || !route.waypoints.some(leg => leg.point && leg.name === waypoint) ||
          ![altitudeFt, directionDeg, speedKt, validFromUtc, validUntilUtc, forecastUtc].every(Number.isFinite) ||
          altitudeFt < 0 || altitudeFt > 60000 || directionDeg < 0 || directionDeg >= 360 || speedKt < 0 || speedKt > 250 ||
          validFromUtc > forecastUtc || forecastUtc > validUntilUtc) return null;
      result.push({ waypoint, altitudeFt, directionDeg, speedKt, validFromUtc, validUntilUtc, forecastUtc });
      seen.add(key);
    }
    return result;
  }

  const api = { initial, request, receive, review, finish, report, flightReport, weatherRequest, advanceWeather, receiveRta, acceptRta, fail, routeUplink, windsUplink, interruptReview, deferReview, resumeReview };
  if (typeof module === 'object') module.exports = api;
  else root.McduAcars = api;
})(globalThis);
