(function (root) {
  'use strict';

  const performance = typeof module === 'object' ? require('../performance/vertical') : root.McduVerticalPerformance;
  const profile = typeof module === 'object' ? require('../guidance/vertical-profile') : root.McduVerticalProfile;
  const phases = typeof module === 'object' ? require('../guidance/flight-phase') : root.McduFlightPhase;
  const windProfile = typeof module === 'object' ? require('../navigation/wind-profile') : root.McduWindProfile;
  const finite = Number.isFinite;

  const initialMcp = () => ({ altitudeFt: null, selectedHeadingTrue: null, operative: true, glideslope: false, goAround: false });
  const runtime = () => ({ phase: 'PREFLIGHT', signature: '', performanceRevision: 0, earlyDescent: false,
    capture: 'INACTIVE', intervention: false, descentSelected: false });
  const aircraftInputs = () => ({ ias: null, mach: null, wind: null });

  function withRunway(route, runway) {
    if (!route || !runway || !finite(runway.lat) || !finite(runway.lon) || !route.waypoints.length) return route;
    const last = route.waypoints.at(-1);
    if (!last.point || last.kind === 'discontinuity') return route;
    const threshold = { ...route.destination, lat: runway.lat, lon: runway.lon };
    return { ...route, destination: threshold,
      waypoints: [...route.waypoints.slice(0, -1), { ...last, point: threshold }] };
  }

  function prepare({ plan, runtime, mcp, aircraft, route, runway, departureElevationFt,
    sequence, position, activeCruiseFt, uploaded }) {
    const metrics = profile.routeMetrics(withRunway(route, runway), sequence, position);
    const endFt = finite(runway?.alt) ? runway.alt : plan.endAltitudeFt;
    const bearing = metrics?.active?.course.bearing;
    const uplinkWind = windProfile.atAltitude(uploaded ?? [], activeCruiseFt ?? aircraft.altitudeFt);
    const wind = windProfile.atAltitude(plan.forecast.windLayers, aircraft.altitudeFt) || uplinkWind;
    const angle = performance.descentAngle(wind, bearing, plan.forecast);
    const tod = profile.topOfDescent(metrics, activeCruiseFt, endFt, angle);
    const requested = plan.requestedCruiseAltitudeFt;
    const inRequestedDirection = finite(requested) && finite(activeCruiseFt) &&
      (requested > activeCruiseFt ? mcp.altitudeFt > activeCruiseFt : mcp.altitudeFt < activeCruiseFt);
    const intervention = runtime.intervention && finite(mcp.altitudeFt) && inRequestedDirection;
    const flightPhase = phases.evaluate(runtime.phase, {
      ...aircraft, cruiseAltitudeFt: activeCruiseFt, departureElevationFt, arrivalElevationFt: endFt,
      remainingNm: metrics?.remainingNm, distanceToTodNm: tod === null ? null : tod - metrics.positionNm,
      earlyDescent: (runtime.earlyDescent || runtime.descentSelected) && !aircraft.onGround, intervention,
      requestedCruiseAltitudeFt: requested, approach: mcp.glideslope, goAround: mcp.goAround
    });
    return { metrics, endFt, endSource: finite(runway?.alt) ? 'NAV RUNWAY ELEVATION' : 'CREW TRAINING INPUT',
      distanceToTodNm: tod === null ? null : tod - metrics.positionNm, bearing, flightPhase, wind, uplinkWind, angle,
      phasePage: phases.page(flightPhase), intervention };
  }

  function read({ preparation, flightRuntime, plan, activePerf, storedPerf, aircraft, mcp, now, routeRevision,
    constraint, adiru, fmcValid, perfDatabaseValid, armed, modified }) {
    const { metrics, endFt, endSource, bearing, angle, flightPhase, phasePage, intervention } = preparation;
    const waypoint = constraint(metrics?.active?.waypoint.constraint);
    const rta = performance.rtaPrediction(plan.rta, metrics, now, aircraft.groundSpeedKt, activePerf.rtaToleranceSeconds);
    const schedules = Object.fromEntries(['CLB', 'CRZ', 'DES'].map(page => [page,
      performance.schedule(plan, page, activePerf, aircraft.altitudeFt, storedPerf.phaseLimits[page], waypoint, rta)]));
    const speed = ['CRUISE_CLIMB','CRUISE_DESCENT'].includes(flightPhase) ? schedules.CRZ : schedules[phasePage];
    const climbRateFpm = performance.climbRate(schedules.CLB.mode, activePerf.grossWeightKg, aircraft.altitudeFt, activePerf.n1Limit);
    const cruiseWind = preparation.wind || (finite(activePerf.cruiseWindSpeedKt)
      ? { direction: activePerf.cruiseWindDirectionDeg, speed: activePerf.cruiseWindSpeedKt } : aircraft.wind);
    const headwind = windProfile.headwind(cruiseWind, bearing);
    const signature = JSON.stringify([
      activePerf.grossWeightKg, activePerf.actualFuelWeightKg, activePerf.effectiveFuelWeightKg,
      activePerf.reserveFuelWeightKg, activePerf.costIndex, activePerf.cruiseAltitudeFt, activePerf.outsideAirTemperatureC,
      activePerf.cruiseWindDirectionDeg, activePerf.cruiseWindSpeedKt, activePerf.n1Limit, activePerf.activeThrustMode,
      activePerf.rtaToleranceSeconds, activePerf.takeoffFlaps, storedPerf.phaseLimits, aircraft.wind, aircraft.engineOut, plan
    ]);
    if (signature !== flightRuntime.signature) {
      flightRuntime.signature = signature;
      flightRuntime.performanceRevision++;
    }
    const performanceRevision = flightRuntime.performanceRevision;
    const cruiseFt = activePerf.cruiseAltitudeFt;
    const stepFt = plan.stepAltitudeFt ?? plan.requestedCruiseAltitudeFt;
    const context = { metrics, now, groundSpeedKt: aircraft.groundSpeedKt, altitudeFt: aircraft.altitudeFt,
      cruiseFt, endFt, angle, climbRate: climbRateFpm, stepFt, flightPhase, routeRevision, performanceRevision,
      constraint, source: endSource, currentFuelKg: activePerf.actualFuelWeightKg };
    const geometricProfile = profile.build(context);
    const cruise = performance.cruisePrediction(activePerf, metrics, aircraft.groundSpeedKt, headwind, stepFt, phasePage, geometricProfile);
    const activeProfile = profile.build({ ...context, predictedFuelKg: cruise.predictedFuelKg });
    const modifiedProfile = modified ? profile.build({ ...context, ...modified, routeRevision: null }) : null;
    const activeDistance = metrics?.active ? profile.distanceToWaypoint(metrics, metrics.active.waypoint.name) : null;
    const activeAltitude = waypoint.altitude;
    const bearingTarget = plan.bearingTarget || { name: metrics?.active?.waypoint.name, altitudeFt: activeAltitude };
    const bearingDistance = bearingTarget.name ? profile.distanceToWaypoint(metrics, bearingTarget.name) : null;
    const undershoot = finite(activeDistance) && aircraft.groundSpeedKt > 0 && finite(activeAltitude) && finite(cruiseFt)
      ? Math.max(0, activeAltitude - Math.min(cruiseFt, aircraft.altitudeFt + climbRateFpm * activeDistance / aircraft.groundSpeedKt * 60)) : null;
    const changedCruise = finite(plan.requestedCruiseAltitudeFt);
    const performancePlanValid = performance.usable(activePerf, perfDatabaseValid);
    const model = { forecastWind: preparation.uplinkWind, flightPhase, phasePage, schedules, speed, climbRateFpm, cruise, rta, rtaTarget: plan.rta, strategy: plan.descentStrategy,
      effectiveCruiseFt: intervention ? plan.requestedCruiseAltitudeFt : cruiseFt,
      requestAltitudeFt: plan.requestedCruiseAltitudeFt, performancePlanValid, distanceToTodNm: preparation.distanceToTodNm,
      profile: activeProfile, modifiedProfile, routeRevision, performanceRevision, pathCapture: flightRuntime.capture,
      activeWaypointId: metrics?.active?.waypoint.name ?? null, activeDistance,
      activeTimeUtc: profile.predictionTime(now, activeDistance, aircraft.groundSpeedKt), undershoot,
      alongTrackDistanceNm: metrics?.positionNm ?? null, remainingNm: metrics?.remainingNm ?? null,
      actualFpaDeg: aircraft.groundSpeedKt > 0 ? Math.atan2(aircraft.verticalSpeedFpm * 60,
        aircraft.groundSpeedKt * profile.feetPerNm) * 180 / Math.PI : null,
      verticalBearingDeg: profile.verticalBearing(aircraft.altitudeFt, bearingTarget.altitudeFt, bearingDistance),
      requiredVsFpm: profile.requiredVs(aircraft.altitudeFt, bearingTarget.altitudeFt, bearingDistance, aircraft.groundSpeedKt),
      bearingTarget: bearingTarget.name ? bearingTarget : null, changePage: changedCruise
        ? performance.cruiseChange(cruiseFt, plan.requestedCruiseAltitudeFt) : null };
    const guidanceInputs = { model, mcp, actual: { ...aircraft, adiruNav: adiru.mode === 'NAV', adiruValid: adiru.valid },
      fmcValid, armed, constraint: waypoint, advisorySelected: schedules[phasePage].mode === 'ENG OUT',
      earlyDescentRequested: flightRuntime.earlyDescent };
    return { model, guidanceInputs };
  }

  const api = { initialMcp, runtime, aircraftInputs, prepare, read };
  if (typeof module === 'object') module.exports = api;
  else root.McduVerticalNavigation = api;
})(globalThis);
