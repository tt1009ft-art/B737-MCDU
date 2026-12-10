(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation') : root.McduNavigation;
  const inputs = typeof module === 'object' ? require('./inputs') : root.McduPerfInputs;
  const profile = typeof module === 'object' ? require('../guidance/vertical-profile') : root.McduVerticalProfile;
  const finite = Number.isFinite;

  function prediction(performance, distanceNm, track, speed, now, wind, routeFuel, remainingNm) {
    if (!finite(distanceNm) || distanceNm < 0) return null;
    const fuel = performance.actualFuelWeightKg;
    const estimate = inputs.estimate(performance, performance.costIndex, distanceNm, track, wind);
    const estimatedBurn = finite(routeFuel) && remainingNm > 0 && finite(fuel)
      ? (fuel - routeFuel) * distanceNm / remainingNm : estimate.fuelPredictionKg;
    return { distanceNm, headingDeg: track, etaUtc: profile.predictionTime(now, distanceNm, speed),
      predictedFuelKg: !finite(fuel) ? null : distanceNm === 0 ? fuel :
        finite(estimatedBurn) ? Math.max(0, Math.round(fuel - estimatedBurn)) : null,
      tripAltitudeFt: estimate.tripAltitudeFt, dataSource: 'SIMULATED' };
  }

  function flightProgress({ route, progress, metrics, sequence, speed, now, performance,
    vertical, wind, passage, forecastWind }) {
    const legs = route?.waypoints || [];
    if (forecastWind && speed > 0 && finite(progress?.course)) {
      const forecastHeadwind = (value, heading) => value && finite(value.speed) && finite(value.direction) ?
        value.speed * Math.cos((value.direction - heading) * Math.PI / 180) : 0;
      const actual = vertical.actual?.wind;
      speed = Math.max(1, speed + forecastHeadwind(actual, progress.course) - forecastHeadwind(forecastWind, progress.course));
    }
    const next = legs[sequence];
    const subsequent = legs[sequence + 1];
    const activeTrack = progress?.course ?? null;
    const activeDistance = metrics?.active ? metrics.active.startNm + metrics.active.course.distance - metrics.positionNm :
      ['HEADING', 'VA', 'VI', 'VM'].includes(progress?.pathType) ? null : progress?.direct?.distance ?? null;
    const fullDistance = metrics?.remainingNm ?? progress?.remaining ?? null;
    const remainderFuel = vertical.cruise.predictedFuelKg;
    const predict = (id, location, distanceNm, course) => id ? {
      id, point: location || null, ...prediction(performance, distanceNm, course, speed, now, wind, remainderFuel, fullDistance)
    } : null;
    const connection = nav.course(next?.point, subsequent?.point);
    const final = legs.at(-1);
    const lastLegCourse = nav.course(legs.at(-2)?.point || route?.origin, final?.point);
    const phases = ['PREFLIGHT', 'TAKEOFF', 'CLIMB', 'CRUISE_CLIMB'].includes(vertical.flightPhase);
    const p = vertical.profile;
    const ordered = phases ? [p.topOfClimb, p.stepPoint, p.topOfDescent, p.endOfDescent] :
      ['DESCENT','CRUISE_DESCENT','APPROACH'].includes(vertical.flightPhase) ?
        [p.endOfDescent] : [p.stepPoint, p.topOfDescent, p.endOfDescent];
    const to = predict(next?.name, next?.point, activeDistance, activeTrack);
    const legTimes = metrics?.legs.map((leg, index) => index < sequence ? null : index === sequence ? to?.etaUtc ?? null :
      profile.predictionTime(now, leg.startNm + leg.course.distance - metrics.positionNm, speed)) ?? [];
    return { from: passage ?? null, to, legTimes,
      next: predict(subsequent?.name, subsequent?.point, finite(activeDistance) && connection ?
        activeDistance + connection.distance : null, connection?.bearing),
      destination: predict(route?.destination?.name, route?.destination, fullDistance, lastLegCourse?.bearing),
      profilePoint: ordered.find(point => point?.valid && point.distanceAheadNm >= 0) ?? null,
      currentFuelKg: performance.actualFuelWeightKg };
  }

  function nearest(position, airports, count = 5) {
    if (!position || !finite(position.lat) || !finite(position.lon)) return [];
    const ranked = [];
    for (const [name, lat, lon, , icao, iata] of airports) {
      if (!finite(lat) || !finite(lon)) continue;
      const point = { name, lat, lon, icao, iata, type: 'APT' };
      const { distance } = nav.course(position, point);
      if (ranked.length === count && distance >= ranked.at(-1).distance) continue;
      ranked.push({ point, distance });
      ranked.sort((a, b) => a.distance - b.distance || a.point.name.localeCompare(b.point.name));
      if (ranked.length > count) ranked.pop();
    }
    return ranked.map(item => item.point);
  }

  function alternate({ target, position, destination, routeRemaining, procedure, performance, speed, now, wind }) {
    const { point, via } = target;
    const distanceFromDestination = nav.course(destination, point)?.distance ?? null;
    const direct = nav.course(position, point);
    const base = { identifier: target.id, type: target.type, via, destinationToAlternateNm: distanceFromDestination };
    if (!direct) return { ...base, predictionValid: false, dataSource: 'NO POSITION' };
    if (via !== 'MISAPP') return { ...base,
      ...prediction(performance, direct.distance, direct.bearing, speed, now, wind), predictionValid: true };
    const missed = procedure?.missedLegs;
    if (!destination || !Array.isArray(missed) || !missed.length ||
        missed.some(leg => !finite(leg?.lat) || !finite(leg?.lon)) || !finite(routeRemaining)) {
      return { ...base, predictionValid: false, dataSource: 'MISSED APP DATA UNAVAILABLE' };
    }
    const chain = [destination, ...missed, point];
    const missedDistance = chain.slice(1).reduce((sum, leg, index) => sum + nav.course(chain[index], leg).distance, 0);
    return { ...base, ...prediction(performance, routeRemaining + missedDistance, direct.bearing, speed, now, wind),
      predictionValid: true, dataSource: 'PUBLISHED MISSED LEGS / SIMULATED PERFORMANCE' };
  }

  const api = { prediction, flightProgress, nearest, alternate };
  if (typeof module === 'object') module.exports = api;
  else root.McduNavigationPredictions = api;
})(globalThis);
