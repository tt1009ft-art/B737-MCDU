(function (root) {
  'use strict';

  function read(hardware, guidance, performance, navigation, ndSide = 'CAPT') {
    const dfcsSource = hardware.routing?.dfcs ?? hardware.source;
    const autothrottleSource = hardware.routing?.autothrottle ?? hardware.source;
    const cdSource = hardware.routing?.nd[ndSide] ?? hardware.source;
    const fmc = hardware.components[dfcsSource];
    const autothrottleFmc = hardware.components[autothrottleSource];
    const displayFmc = hardware.components[cdSource];
    const vertical = guidance.vertical;
    const speedTarget = vertical?.commandValid ? vertical.targetIasKt : null;
    const machTarget = vertical?.commandValid ? vertical.targetMach : null;
    const n1 = performance.n1Target === null ? null : Math.min(performance.n1Target, performance.n1Limit ?? Infinity);
    const thrustTarget = n1 ?? performance.n1Limit;
    const link = (sourceFmc, validity, data) => {
      const source = hardware.components[sourceFmc];
      return {
        sourceFmc, power: source.power, failure: source.failure, validity: source.validity && validity,
        dataStatus: !source.power ? 'OFF' : source.failure ? 'FAIL' : source.validity && validity ? 'READY' : 'NO VALID DATA',
        ...data
      };
    };
    return {
      dfcs: link(dfcsSource, guidance.lateralEligible || !!vertical?.commandValid, {
        lnav: guidance.lnav, vnav: guidance.vnav,
        desiredTrack: fmc.validity ? guidance.desiredTrack : null, targetAltitude: fmc.validity ? guidance.targetAltitude : null,
        verticalMode: vertical?.guidanceMode ?? 'NONE',
        verticalValid: fmc.validity && !!vertical?.commandValid,
        airspeedTarget: fmc.validity ? speedTarget : null, machTarget: fmc.validity ? machTarget : null,
        verticalSpeedTarget: fmc.validity ? vertical?.targetVerticalSpeedFpm ?? null : null,
        glideslopeEnabled: guidance.approach?.glideslopeEnabled ?? null,
        accelerationHeightReferenceFt: performance.accelerationHeightReferenceFt
      }),
      autothrottle: link(autothrottleSource, speedTarget !== null || machTarget !== null || thrustTarget !== null, {
        speedTarget: autothrottleFmc.validity ? speedTarget : null, machTarget: autothrottleFmc.validity ? machTarget : null,
        n1Target: autothrottleFmc.validity ? thrustTarget : null,
        n1Reference: performance.n1Limit, thrustMode: performance.activeThrustMode,
        modeCommand: !autothrottleFmc.validity ? 'NONE' : speedTarget !== null || machTarget !== null ? 'SPEED' :
          thrustTarget !== null ? 'N1' : 'NONE'
      }),
      cds: { ...hardware.components.cds, sourceFmc: cdSource,
        navigation: hardware.components.cds.validity && displayFmc.validity ? {
        position: navigation ? navigation.channels.fmc[cdSource]?.position ?? null : guidance.position ?? null, flightPlanPath: guidance.flightPlanPath ?? [],
        profilePoints: guidance.profilePoints ?? [], originalRoute: guidance.originalRouteGeometry ?? [],
        activeOffsetRoute: guidance.offsetGeometry ?? null, pendingOffsetRoute: guidance.pendingOffsetGeometry ?? null,
        offsetReference: guidance.offsetReference ?? null, activeHoldPath: guidance.holdGeometry ?? null,
        fixOverlays: guidance.fixOverlays ?? []
      } : null, performance: hardware.components.cds.validity && displayFmc.validity ? {
        n1Bug: performance.n1Limit, v1: performance.v1, vr: performance.vr, v2: performance.v2
      } : null }
    };
  }

  const api = { read };
  if (typeof module === 'object') module.exports = api;
  else root.McduInterfaces = api;
})(globalThis);
