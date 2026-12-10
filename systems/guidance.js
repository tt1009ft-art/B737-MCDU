(function (root) {
  'use strict';

  const vertical = typeof module === 'object' ? require('../guidance/vnav') : root.McduVnav;

  function transition(previous, requested, eligible, canActivate) {
    if (!requested) return 'OFF';
    if (!eligible) return previous === 'ACTIVE' || previous === 'SUSPENDED' ? 'SUSPENDED' : 'ARMED';
    return canActivate ? 'ACTIVE' : 'ARMED';
  }

  function evaluate(previous, requested, { progress, fmcPosition, speed, offset = 0, offsetReference, holdReference, fccAvailable = true, verticalInput }) {
    const lateralEligible = !!fmcPosition && !!progress?.next?.point &&
      Number.isFinite(progress.direct?.distance) && Number.isFinite(progress.crossTrack);
    const lnavEligible = lateralEligible && fccAvailable;
    const lnav = transition(previous.lnav, requested.lnav, lnavEligible, speed > 0);
    const output = verticalInput ? vertical.evaluate(previous, requested.vnav, verticalInput, lnav, lnavEligible) : null;
    return {
      lnav, vnav: output?.state ?? 'OFF', vertical: output, lateralEligible: lnavEligible, verticalEligible: output?.eligible ?? false,
      desiredTrack: lateralEligible ? holdReference?.desiredTrack ?? offsetReference?.desiredTrack ?? progress.course ?? progress.direct.bearing : null,
      crossTrack: lateralEligible ? holdReference?.crossTrack ?? offsetReference?.crossTrack ?? progress.crossTrack - offset : null,
      targetAltitude: output?.targetAltitudeFt ?? null
    };
  }

  const api = { transition, evaluate };
  if (typeof module === 'object') module.exports = api;
  else root.McduGuidance = api;
})(globalThis);
