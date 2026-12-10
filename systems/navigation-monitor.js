(function (root) {
  'use strict';

  const pred = typeof module === 'object' ? require('../performance/navigation-predictions') : root.McduNavigationPredictions;
  const profile = typeof module === 'object' ? require('../guidance/vertical-profile') : root.McduVerticalProfile;
  const air = typeof module === 'object' ? require('../navigation/air-data') : root.McduAirData;
  const rnp = typeof module === 'object' ? require('../navigation/navigation-performance') : root.McduNavigationPerformance;
  const rta = typeof module === 'object' ? require('../performance/rta') : root.McduRta;
  const finite = Number.isFinite;

  function initial() {
    return { alternates: Array(5).fill(null), manualRadio: { L: '', R: '' },
      air: { tasKt: null, casKt: null, satC: null }, trainingWeather: {}, trainingRta: '' };
  }

  function alternateEntry(id, database, near) {
    const point = database.find(id, near);
    if (!point) return null;
    const type = point.type === 'APT' ? 'AIRPORT' : point.type === 'FIX' ? 'WAYPOINT' : 'NAVAID';
    return { id: point.icao || point.name || id, point, type, via: 'DIRECT' };
  }

  function alternateSlots(review, database, available) {
    return review.alternates.map(item => item && available ? (() => {
      const current = alternateEntry(item.id, database, item.point);
      return current ? { ...current, via: item.via } : { ...item, point: null };
    })() : item ? { ...item, point: null } : null);
  }

  function read({ snapshot, vertical, aircraft, progress, resolved, prepared, performance, flight, now, clockUtc,
    settings, review, database, route, passage, constraint, rtaLimits }) {
    const procedure = database.approachDetails(route, resolved?.destination);
    const summary = pred.flightProgress({ route: resolved, progress, metrics: prepared.metrics, sequence: flight.sequence,
      speed: aircraft.groundSpeedKt, now: clockUtc, performance, vertical, wind: vertical.forecastWind || aircraft.wind, passage,
      forecastWind: vertical.forecastWind });
    const alternateContext = { position: snapshot.fmc, destination: resolved?.destination, routeRemaining: summary.destination?.distanceNm,
      procedure, performance, speed: aircraft.groundSpeedKt, now: clockUtc, wind: aircraft.wind };
    const restriction = vertical.phasePage === 'CRZ' || aircraft.onGround ? null : vertical.schedules[vertical.phasePage].restriction;
    const limits = rtaLimits || {};
    const rtaPlan = vertical.rtaTarget;
    const timing = rta.window(vertical.rta, rtaPlan, clockUtc, aircraft.groundSpeedKt, vertical.speed, limits, aircraft.onGround);
    const waypoint = prepared.metrics?.legs.slice(flight.sequence).find(leg =>
      [leg.waypoint.name, leg.waypoint.point?.name, leg.waypoint.point?.icao, leg.waypoint.point?.iata].includes(rtaPlan?.waypoint));
    const targetAltitudeFt = waypoint ? constraint(waypoint.waypoint.constraint).altitude ??
      profile.altitudeAt(vertical.profile, waypoint.startNm + waypoint.course.distance) ?? null : null;
    return {
      summary, performance: rnp.read(snapshot, vertical.flightPhase, settings, procedure),
      air: air.read({ aircraft, airData: review.air, gpsLTrack: snapshot.gpsLTrack, onGround: aircraft.onGround, tat: performance.actualOatC }),
      restriction, rta: { ...vertical.rta, ...timing, targetAltitudeFt, now: clockUtc },
      approach: { ...(procedure || {}), constraint: constraint(progress?.next?.constraint) },
      nextCourse: progress?.course ?? null, calculatedAt: now, alternateContext
    };
  }

  function validateRta(target, route, sequence = 0) {
    return target && !route?.waypoints.slice(sequence).some(leg => leg.point &&
      [leg.name, leg.point.name, leg.point.icao, leg.point.iata].includes(target.waypoint)) ? 'NOT IN FLIGHT PLAN (SIM)' : '';
  }

  const api = { initial, alternateEntry, alternateSlots, read, validateRta };
  if (typeof module === 'object') module.exports = api;
  else root.McduNavigationMonitor = api;
})(globalThis);
