(function (root) {
  'use strict';

  function nextIndex(onGround, speed) {
    return !onGround ? 'NAV STATUS' : speed < 20 ? 'MAINT INDEX' : null;
  }

  function completion(stored, { position, navigationReady, performanceReady, performanceComplete }) {
    const complete = {
      airplaneInitialPosition: !!position && !!stored.pos.irs,
      routeStructure: !!stored.active?.origin && !!stored.active?.dest && navigationReady,
      performanceData: (performanceComplete ?? (!!stored.perf.gw && !!stored.perf.alt)) && performanceReady
    };
    return { ...complete, complete: Object.values(complete).every(Boolean) };
  }

  function gate(gates, reference, id) {
    if (!reference || !id) return null;
    return gates.get(reference.airportRef)?.get(id) || null;
  }

  function setPositionEntry({ key, input, reference, findAirport, gates }) {
    if (key === 'ref') {
      const airport = findAirport(input);
      return airport ? { airport } : { error: 'AIRPORT NOT IN DB', category: 'DATABASE' };
    }
    if (!reference) return { error: 'ENTER REF AIRPORT', category: 'CONDITION' };
    const found = gate(gates, reference, input);
    return found ? { gate: found } : { error: 'GATE NOT IN DB', category: 'DATABASE' };
  }

  const api = { nextIndex, completion, gate, setPositionEntry };
  if (typeof module === 'object') module.exports = api;
  else root.McduPreflight = api;
})(globalThis);
