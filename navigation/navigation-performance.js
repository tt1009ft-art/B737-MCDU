(function (root) {
  'use strict';

  const defaults = Object.freeze({ OCEANIC: 12, ENROUTE: 2, TERMINAL: 1, APPROACH: 0.5 });
  const positive = value => Number.isFinite(value) && value > 0;

  function phase(flightPhase, region) {
    if (['APPROACH', 'GO_AROUND'].includes(flightPhase)) return 'APPROACH';
    if (Object.hasOwn(defaults, region)) return region;
    return ['CRUISE', 'CRUISE_CLIMB', 'CRUISE_DESCENT'].includes(flightPhase) ? 'ENROUTE' : 'TERMINAL';
  }

  function read(snapshot, flightPhase, { rnp, rnpVertical, navRegion }, procedure) {
    const region = phase(flightPhase, navRegion);
    const lowest = key => {
      const values = [procedure?.[key], ...(procedure?.legs || []).map(leg => leg[key])].filter(positive);
      return values.length ? Math.min(...values) : null;
    };
    const approachLat = lowest('lateralRnpNm');
    const approachVert = lowest('verticalRnpFt');
    const published = region === 'APPROACH';
    const requirement = (manual, data, fallback) => positive(manual) ? [manual, 'MANUAL'] :
      positive(data) ? [data, 'DATABASE'] : [fallback, fallback === null ? null : 'DEFAULT'];
    const [lateralRnpNm, rnpSource] = requirement(Number(rnp), published ? approachLat : null, defaults[region]);
    const [verticalRnpFt, verticalRnpSource] = requirement(Number(rnpVertical), published ? approachVert : null, null);
    const lateralAnpNm = snapshot.uncertainty;
    const verticalAnpFt = snapshot.verticalUncertaintyFt ?? null;
    return { phase: region, lateralRnpNm, verticalRnpFt, lateralAnpNm, verticalAnpFt, rnpSource, verticalRnpSource,
      approachLateralRnpNm: positive(Number(rnp)) ? Number(rnp) : approachLat,
      approachVerticalRnpFt: positive(Number(rnpVertical)) ? Number(rnpVertical) : approachVert,
      updateMode: snapshot.mode, positionValid: !!snapshot.fmc,
      exceeded: (Number.isFinite(lateralAnpNm) && positive(lateralRnpNm) && lateralAnpNm > lateralRnpNm) ||
        (Number.isFinite(verticalAnpFt) && positive(verticalRnpFt) && verticalAnpFt > verticalRnpFt) };
  }

  const api = { defaults, phase, read };
  if (typeof module === 'object') module.exports = api;
  else root.McduNavigationPerformance = api;
})(globalThis);
