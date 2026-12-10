(function (root) {
  'use strict';

  function read(hardware, guidance, performance) {
    const fmc = hardware.components[hardware.source];
    const link = (validity, data) => ({
      power: fmc.power, failure: fmc.failure, validity: fmc.validity && validity,
      dataStatus: !fmc.power ? 'OFF' : fmc.failure ? 'FAIL' : fmc.validity && validity ? 'READY' : 'NO VALID DATA',
      ...data
    });
    return {
      dfcs: link(guidance.lateralEligible, {
        lnav: guidance.lnav, vnav: guidance.vnav,
        desiredTrack: guidance.desiredTrack, targetAltitude: guidance.targetAltitude
      }),
      autothrottle: link(performance.speedTarget !== null || performance.n1Target !== null, {
        speedTarget: performance.speedTarget,
        n1Target: performance.n1Target === null ? null : Math.min(performance.n1Target, performance.n1Limit ?? Infinity)
      }),
      cds: hardware.components.cds
    };
  }

  const api = { read };
  if (typeof module === 'object') module.exports = api;
  else root.McduInterfaces = api;
})(globalThis);
