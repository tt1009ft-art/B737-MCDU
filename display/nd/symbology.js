(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../../navigation') : root.McduNavigation;
  const usable = speed => Number.isFinite(speed) && speed >= 0;
  const tasVisible = speed => usable(speed) && speed >= 101;
  const groundSpeed = speed => usable(speed) ? String(Math.round(speed)).padStart(speed < 29.5 ? 2 : 3, '0') : '---';
  const trueAirspeed = speed => tasVisible(speed) ? String(Math.round(speed)).padStart(3, '0') : '---';

  function windData(state) {
    const { wind, mode, orientationTrue, variationDeg, tasKt } = state;
    if (!tasVisible(tasKt) || !wind || !Number.isFinite(wind.direction) || !usable(wind.speed)) return null;
    const direction = nav.normalizeHeading(wind.direction - (variationDeg ?? 0));
    return { direction, speed: Math.round(wind.speed),
      arrow: mode !== 'PLAN' && wind.speed > 0 ? wind.direction + 180 - orientationTrue : null };
  }

  function positionSymbols(channels, onside, project, diameter = 14) {
    const read = type => ['L', 'R'].flatMap(side => {
      const sensor = channels?.[type]?.[side];
      const at = sensor?.valid && sensor.position ? project(sensor.position) : null;
      return at ? [{ type, side, point: at }] : [];
    });
    const adiru = read('adiru');
    let gps = read('gps');
    if (gps.length === 2 && Math.hypot(gps[0].point.x - gps[1].point.x, gps[0].point.y - gps[1].point.y) <= diameter) {
      gps = gps.filter(item => item.side === onside);
    }
    return [...adiru, ...gps];
  }

  function stationEligible(station, range, manual) {
    return /^(VOR|DME|TAC)/.test((station.classification ?? station.type)) && !manual.has(station.lat.toFixed(5) + '/' + station.lon.toFixed(5)) &&
      (range > 40 ? ['HI', 'BOTH'].includes(station.usage) : ['HI', 'LO', 'BOTH'].includes(station.usage));
  }

  function vertical(state, onGround, fault, mapValid) {
    const entered = state.distanceToTodNm == null || state.distanceToTodNm <= 0 || state.flightPhase === 'APPROACH';
    const expected = entered && !onGround &&
      ['DESCENT', 'CRUISE_DESCENT', 'APPROACH'].includes(state.flightPhase);
    const ft = state.profile.verticalDeviationFt;
    const status = fault ? 'INVALID' : !expected ? 'INHIBITED' :
      mapValid && state.profile.valid && Number.isFinite(ft) ? 'VALID' : 'NCD';
    return { status, ft, draw: status === 'VALID', flag: status === 'INVALID' || status === 'NCD' };
  }

  const api = { groundSpeed, trueAirspeed, windData, positionSymbols, stationEligible, vertical };
  if (typeof module === 'object') module.exports = api;
  else root.McduNdSymbols = api;
})(globalThis);
