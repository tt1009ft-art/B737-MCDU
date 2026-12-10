(function (root) {
  'use strict';

  function read(hardware, guidance, performance) {
    const fmc = hardware.components[hardware.source];
    const vertical = guidance.vertical;
    const speedTarget = vertical?.commandValid ? vertical.targetIasKt : null;
    const machTarget = vertical?.commandValid ? vertical.targetMach : null;
    const n1 = performance.n1Target === null ? null : Math.min(performance.n1Target, performance.n1Limit ?? Infinity);
    const thrustTarget = n1 ?? performance.n1Limit;
    const link = (validity, data) => ({
      power: fmc.power, failure: fmc.failure, validity: fmc.validity && validity,
      dataStatus: !fmc.power ? 'OFF' : fmc.failure ? 'FAIL' : fmc.validity && validity ? 'READY' : 'NO VALID DATA',
      ...data
    });
    return {
      dfcs: link(guidance.lateralEligible || !!vertical?.commandValid, {
        lnav: guidance.lnav, vnav: guidance.vnav,
        desiredTrack: guidance.desiredTrack, targetAltitude: guidance.targetAltitude,
        verticalMode: vertical?.guidanceMode ?? 'NONE',
        verticalValid: fmc.validity && !!vertical?.commandValid,
        airspeedTarget: fmc.validity ? speedTarget : null, machTarget: fmc.validity ? machTarget : null,
        verticalSpeedTarget: fmc.validity ? vertical?.targetVerticalSpeedFpm ?? null : null,
        glideslopeEnabled: guidance.approach?.glideslopeEnabled ?? null,
        accelerationHeightReferenceFt: performance.accelerationHeightReferenceFt
      }),
      autothrottle: link(speedTarget !== null || machTarget !== null || thrustTarget !== null, {
        speedTarget: fmc.validity ? speedTarget : null, machTarget: fmc.validity ? machTarget : null,
        n1Target: fmc.validity ? thrustTarget : null,
        n1Reference: performance.n1Limit, thrustMode: performance.activeThrustMode,
        modeCommand: !fmc.validity ? 'NONE' : speedTarget !== null || machTarget !== null ? 'SPEED' :
          thrustTarget !== null ? 'N1' : 'NONE'
      }),
      cds: { ...hardware.components.cds, navigation: fmc.validity ? {
        position: guidance.position ?? null, flightPlanPath: guidance.flightPlanPath ?? [],
        profilePoints: guidance.profilePoints ?? [], originalRoute: guidance.originalRouteGeometry ?? [],
        activeOffsetRoute: guidance.offsetGeometry ?? null, pendingOffsetRoute: guidance.pendingOffsetGeometry ?? null,
        offsetReference: guidance.offsetReference ?? null, activeHoldPath: guidance.holdGeometry ?? null,
        fixOverlays: guidance.fixOverlays ?? []
      } : null, performance: fmc.validity ? {
        n1Bug: performance.n1Limit, v1: performance.v1, vr: performance.vr, v2: performance.v2
      } : null }
    };
  }

  const api = { read };
  if (typeof module === 'object') module.exports = api;
  else root.McduInterfaces = api;
})(globalThis);
