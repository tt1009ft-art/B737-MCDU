(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation') : root.McduNavigation;
  const feetPerNm = 6076.12;
  const earthRadiusNm = 3440.065;
  const radians = Math.PI / 180;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const finite = Number.isFinite;

  function project(start, course, position) {
    const direct = nav.course(start, position);
    if (!direct || !finite(direct.bearing) || !finite(course.bearing)) return 0;
    const arc = direct.distance / earthRadiusNm;
    const difference = (direct.bearing - course.bearing) * radians;
    return earthRadiusNm * Math.atan2(Math.sin(arc) * Math.cos(difference), Math.cos(arc));
  }

  function routeMetrics(route, sequence, position) {
    if (!route?.origin || !route.destination || !position || !route.waypoints.length) return null;
    let start = route.origin;
    let total = 0;
    const legs = [];
    for (const waypoint of route.waypoints) {
      if (!waypoint.point || waypoint.kind === 'discontinuity' || ['HEADING', 'VA', 'VI', 'VM'].includes(waypoint.pathType)) return null;
      const course = nav.course(start, waypoint.point);
      if (!course || !finite(course.distance)) return null;
      legs.push({ start, waypoint, course, startNm: total });
      total += course.distance;
      start = waypoint.point;
    }
    if (!(total > 0)) return null;
    const active = legs[sequence];
    const positionNm = active ? active.startNm + clamp(project(active.start, active.course, position), 0, active.course.distance) : total;
    return { legs, active, total, positionNm, remainingNm: total - positionNm, sequence };
  }

  function distanceToWaypoint(metrics, name) {
    const leg = metrics?.legs.slice(metrics.sequence).find(item =>
      [item.waypoint.name, item.waypoint.point.icao, item.waypoint.point.iata].includes(name));
    return leg ? leg.startNm + leg.course.distance - metrics.positionNm : null;
  }

  function coordinates(metrics, distance) {
    const leg = metrics.legs.find(item => item.startNm + item.course.distance >= distance) || metrics.legs.at(-1);
    return nav.advance(leg.start, leg.course.bearing, distance - leg.startNm);
  }

  function predictionTime(now, distance, speed) {
    return finite(now) && finite(distance) && distance >= 0 && speed > 0 ? now + distance / speed * 3600000 : null;
  }

  function topOfDescent(metrics, cruiseFt, endFt, angle) {
    if (!metrics || !finite(cruiseFt) || !finite(endFt) || cruiseFt <= endFt || !finite(angle) || angle <= 0) return null;
    return Math.max(0, metrics.total - (cruiseFt - endFt) / (feetPerNm * Math.tan(angle * radians)));
  }

  function verticalBearing(fromFt, toFt, distanceNm) {
    return [fromFt, toFt, distanceNm].every(finite) && distanceNm > 0
      ? Math.atan2(toFt - fromFt, distanceNm * feetPerNm) / radians : null;
  }

  function requiredVs(fromFt, toFt, distanceNm, groundSpeedKt) {
    return [fromFt, toFt, distanceNm, groundSpeedKt].every(finite) && distanceNm > 0 && groundSpeedKt > 0
      ? (toFt - fromFt) / (distanceNm / groundSpeedKt * 60) : null;
  }

  function build({ metrics, now, groundSpeedKt, altitudeFt, cruiseFt, endFt, angle, climbRate, stepFt,
    flightPhase, routeRevision, performanceRevision, constraint, predictedFuelKg, currentFuelKg, source }) {
    const revisions = { routeRevision, performanceRevision };
    const invalid = { ...revisions, valid: false, topOfClimb: null, topOfDescent: null, endOfDescent: null,
      stepPoint: null, constraints: [], plannedAltitudeFt: null, verticalDeviationFt: null, extendedDeviationFt: null };
    const tod = topOfDescent(metrics, cruiseFt, endFt, angle);
    if (tod === null || !finite(altitudeFt)) return invalid;
    const { total, positionNm, remainingNm } = metrics;
    const point = (id, type, distance, alt, positionSource = 'SIMULATED GEOMETRIC') => {
      const { lat, lon } = coordinates(metrics, distance);
      const distanceAheadNm = distance - positionNm;
      const fuel = [currentFuelKg, predictedFuelKg].every(finite) && remainingNm > 0 && distanceAheadNm >= 0
        ? currentFuelKg + (predictedFuelKg - currentFuelKg) * distanceAheadNm / remainingNm : null;
      return { id, type, lat, lon, latitude: lat, longitude: lon, alongTrackDistanceNm: distance,
        distanceAheadNm, altitudeFt: alt, predictedSpeedKt: groundSpeedKt > 0 ? groundSpeedKt : null,
        predictedTimeUtc: predictionTime(now, distanceAheadNm, groundSpeedKt), predictedFuelKg: fuel,
        valid: true, calculationSource: positionSource };
    };
    const constraints = metrics.legs.flatMap((leg, index) => {
      const limits = constraint(leg.waypoint.constraint);
      const distance = leg.startNm + leg.course.distance;
      const records = [];
      if (finite(limits.altitude)) records.push({
        ...point('ALT-' + index, 'ALT CONSTRAINT', distance, limits.altitude, 'ACTIVE ROUTE'),
        waypoint: leg.waypoint.name, qualifier: limits.qualifier
      });
      if (finite(limits.speed)) records.push({
        ...point('SPD-' + index, 'SPD CONSTRAINT', distance, null, 'ACTIVE ROUTE'),
        waypoint: leg.waypoint.name, speedLimitKt: limits.speed
      });
      return records;
    });
    const altitudeDifference = cruiseFt - altitudeFt;
    const climbing = ['PREFLIGHT', 'TAKEOFF', 'CLIMB', 'CRUISE_CLIMB'].includes(flightPhase);
    const tc = climbRate > 0 && groundSpeedKt > 0 && altitudeDifference > 0 && climbing
      ? positionNm + groundSpeedKt * altitudeDifference / climbRate / 60 : null;
    const stepDistance = groundSpeedKt > 0 && finite(stepFt) && stepFt > cruiseFt && tod > positionNm + 2
      ? positionNm + (tod - positionNm) * 0.55 : null;
    const slope = feetPerNm * Math.tan(angle * radians);
    const extended = endFt + (total - positionNm) * slope;
    // Interpolate between the geometric descent anchors and applicable crew-entered constraints.
    const anchors = [{ distance: tod, altitude: cruiseFt }];
    for (const item of constraints.filter(item => item.type === 'ALT CONSTRAINT' &&
      item.alongTrackDistanceNm > tod && item.alongTrackDistanceNm < total)) {
      const baseline = Math.min(cruiseFt, endFt + (total - item.alongTrackDistanceNm) * slope);
      const limit = clamp(item.altitudeFt, endFt, cruiseFt);
      const assigned = item.qualifier === 'A' ? Math.max(baseline, limit) :
        item.qualifier === 'B' ? Math.min(baseline, limit) : limit;
      const previous = anchors.at(-1);
      if (item.alongTrackDistanceNm === previous.distance) continue;
      anchors.push({ distance: item.alongTrackDistanceNm, altitude: assigned });
    }
    anchors.push({ distance: total, altitude: endFt });
    const following = anchors.findIndex(item => item.distance >= positionNm);
    let planned = cruiseFt;
    let segmentSlope = slope;
    if (following > 0) {
      const next = anchors[following];
      const prev = anchors[following - 1];
      segmentSlope = (prev.altitude - next.altitude) / (next.distance - prev.distance);
      planned = prev.altitude - (positionNm - prev.distance) * segmentSlope;
    }
    return { ...revisions, valid: true, topOfClimb: finite(tc) && tc <= tod ? point('T/C', 'TOP OF CLIMB', tc, cruiseFt) : null,
      topOfDescent: point('T/D', 'TOP OF DESCENT', tod, cruiseFt),
      endOfDescent: point('E/D', 'END OF DESCENT', total, endFt, source),
      stepPoint: stepDistance === null ? null : point('STEP', 'STEP POINT', stepDistance, stepFt),
      plannedAltitudeFt: planned, verticalDeviationFt: altitudeFt - planned,
      extendedDeviationFt: altitudeFt - (positionNm >= tod ? planned : extended),
      pathSlopeFtPerNm: segmentSlope, descentAnchors: anchors, climbAnchor: finite(tc) && tc <= tod ?
        { distance: positionNm, altitude: altitudeFt } : null, constraints };
  }

  function altitudeAt(profile, distance) {
    if (!profile?.valid || !finite(distance)) return null;
    const anchors = profile.descentAnchors;
    const first = anchors[0];
    const top = profile.topOfClimb;
    const climb = profile.climbAnchor;
    if (climb && top && distance >= climb.distance && distance < top.alongTrackDistanceNm) {
      const fraction = (distance - climb.distance) / (top.alongTrackDistanceNm - climb.distance);
      return climb.altitude + fraction * (top.altitudeFt - climb.altitude);
    }
    if (distance <= first.distance) return first.altitude;
    const index = anchors.findIndex(anchor => anchor.distance >= distance);
    if (index < 1) return null;
    const before = anchors[index - 1];
    const after = anchors[index];
    const fraction = (distance - before.distance) / (after.distance - before.distance);
    return before.altitude + fraction * (after.altitude - before.altitude);
  }

  function isCurrent(profile, routeRevision, performanceRevision) {
    return !!profile?.valid && profile.routeRevision === routeRevision && profile.performanceRevision === performanceRevision;
  }

  const api = { feetPerNm, routeMetrics, distanceToWaypoint, topOfDescent, build, altitudeAt, isCurrent,
    predictionTime, verticalBearing, requiredVs };
  if (typeof module === 'object') module.exports = api;
  else root.McduVerticalProfile = api;
})(globalThis);
