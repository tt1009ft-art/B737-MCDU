(function (root) {
  'use strict';

  function transition(previous, requested, eligible, canActivate) {
    if (!requested) return 'OFF';
    if (!eligible) return previous === 'ACTIVE' || previous === 'SUSPENDED' ? 'SUSPENDED' : 'ARMED';
    return canActivate ? 'ACTIVE' : 'ARMED';
  }

  function evaluate(previous, requested, { progress, fmcPosition, performance, speed, offset }) {
    const lateralEligible = !!fmcPosition && !!progress?.next?.point &&
      Number.isFinite(progress.direct?.distance) && Number.isFinite(progress.crossTrack);
    const verticalEligible = lateralEligible && performance.verticalConstraint !== null && performance.speedTarget !== null;
    const lnav = transition(previous.lnav, requested.lnav, lateralEligible, speed > 0);
    const vnav = transition(previous.vnav, requested.vnav, verticalEligible, lnav === 'ACTIVE');
    return {
      lnav, vnav, lateralEligible, verticalEligible,
      desiredTrack: lateralEligible ? progress.direct.bearing : null,
      crossTrack: lateralEligible ? progress.crossTrack - offset : null,
      targetAltitude: verticalEligible ? performance.verticalConstraint : null
    };
  }

  const api = { transition, evaluate };
  if (typeof module === 'object') module.exports = api;
  else root.McduGuidance = api;
})(globalThis);
