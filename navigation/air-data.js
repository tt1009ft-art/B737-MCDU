(function (root) {
  'use strict';

  const finite = Number.isFinite;
  function windComponents(wind, reference) {
    if (!wind || !finite(wind.direction) || !finite(wind.speed) || !finite(reference)) return null;
    const angle = (wind.direction - reference) * Math.PI / 180;
    const headwind = wind.speed * Math.cos(angle);
    const crosswind = wind.speed * Math.sin(angle);
    return { headwindKt: Math.max(0, headwind), tailwindKt: Math.max(0, -headwind),
      crosswindKt: Math.abs(crosswind), crosswindFrom: Math.abs(crosswind) < 0.0001 ? null :
        crosswind > 0 ? 'RIGHT' : 'LEFT' };
  }

  function calculatedWind(headingDeg, trackDeg, tasKt, groundSpeedKt) {
    if (![headingDeg, trackDeg, tasKt, groundSpeedKt].every(finite)) return null;
    const heading = headingDeg * Math.PI / 180;
    const track = trackDeg * Math.PI / 180;
    const eastFrom = tasKt * Math.sin(heading) - groundSpeedKt * Math.sin(track);
    const northFrom = tasKt * Math.cos(heading) - groundSpeedKt * Math.cos(track);
    const speed = Math.hypot(eastFrom, northFrom);
    return { direction: speed < 0.01 ? 0 : (Math.atan2(eastFrom, northFrom) * 180 / Math.PI + 360) % 360, speed };
  }

  function read({ aircraft, airData, gpsLTrack, onGround, tat }) {
    const altitude = aircraft.altitudeFt;
    const isa = 15 - Math.max(0, Math.min(altitude, 36089)) * 0.0019812;
    const sat = airData.satC;
    const tas = finite(airData.tasKt) ? airData.tasKt : finite(aircraft.mach) && finite(sat)
      ? aircraft.mach * Math.sqrt(1.4 * 287.05 * (sat + 273.15)) * 1.943844 : null;
    const estimate = calculatedWind(aircraft.heading, aircraft.track, tas, aircraft.groundSpeedKt);
    return { satC: sat, displayedSatC: onGround ? null : sat, isaC: isa, isaDeviationC: finite(sat) ? sat - isa : null,
      tatC: tat, iasKt: aircraft.ias, casKt: airData.casKt, mach: aircraft.mach,
      tasKt: tas, groundSpeedKt: aircraft.groundSpeedKt, wind: aircraft.wind, calculatedWind: estimate, gpsLTrack,
      windComponents: windComponents(aircraft.wind, aircraft.track), windReference: 'TRUE TRACK' };
  }
  const api = { read, windComponents, calculatedWind };
  if (typeof module === 'object') module.exports = api;
  else root.McduAirData = api;
})(globalThis);
