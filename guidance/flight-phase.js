(function (root) {
  'use strict';

  function evaluate(previous, { onGround, altitudeFt, groundSpeedKt, verticalSpeedFpm, cruiseAltitudeFt,
    departureElevationFt, arrivalElevationFt, remainingNm, distanceToTodNm, earlyDescent, intervention,
    requestedCruiseAltitudeFt, approach, goAround }) {
    if (onGround) {
      if (groundSpeedKt >= 40) return 'TAKEOFF';
      return previous && !['PREFLIGHT', 'TAKEOFF'].includes(previous) ? 'FLIGHT_COMPLETE' : 'PREFLIGHT';
    }
    if (goAround) return 'GO_AROUND';
    if (approach || Number.isFinite(remainingNm) && remainingNm <= 12 &&
        Number.isFinite(arrivalElevationFt) && altitudeFt <= arrivalElevationFt + 2500) return 'APPROACH';
    if (intervention && Number.isFinite(requestedCruiseAltitudeFt) && Number.isFinite(cruiseAltitudeFt)) {
      return requestedCruiseAltitudeFt > cruiseAltitudeFt ? 'CRUISE_CLIMB' : 'CRUISE_DESCENT';
    }
    if (earlyDescent || Number.isFinite(distanceToTodNm) && distanceToTodNm <= 0) return 'DESCENT';
    if (previous === 'TAKEOFF' && verticalSpeedFpm > 0 && Number.isFinite(departureElevationFt) &&
        altitudeFt < departureElevationFt + 1500) return 'TAKEOFF';
    if (previous === 'DESCENT' && verticalSpeedFpm <= 100) return 'DESCENT';
    if (Number.isFinite(cruiseAltitudeFt) && Math.abs(altitudeFt - cruiseAltitudeFt) <= 300) return 'CRUISE';
    if (verticalSpeedFpm < -150 || previous === 'CRUISE' && Number.isFinite(cruiseAltitudeFt) &&
        altitudeFt > cruiseAltitudeFt + 300) return 'DESCENT';
    return 'CLIMB';
  }

  function page(phase) {
    if (['DESCENT', 'CRUISE_DESCENT', 'APPROACH'].includes(phase)) return 'DES';
    if (phase === 'CRUISE') return 'CRZ';
    return 'CLB';
  }

  const api = { evaluate, page };
  if (typeof module === 'object') module.exports = api;
  else root.McduFlightPhase = api;
})(globalThis);
