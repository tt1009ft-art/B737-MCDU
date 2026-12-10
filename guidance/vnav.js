(function (root) {
  'use strict';

  const profile = typeof module === 'object' ? require('./vertical-profile') : root.McduVerticalProfile;
  const finite = Number.isFinite;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const climb = phase => ['CLIMB', 'CRUISE_CLIMB'].includes(phase);
  const descent = phase => ['DESCENT', 'CRUISE_DESCENT'].includes(phase);

  function eligibility(state) {
    const reasons = [];
    if (state.onGround) reasons.push('AIRCRAFT_ON_GROUND');
    if (!state.adiruNav) reasons.push('ADIRU_NOT_NAV');
    if (!state.adiruValid) reasons.push('ADIRU_DATA_INVALID');
    if (!state.performanceValid || !state.speedValid) reasons.push('PERFORMANCE_DATA_INVALID');
    if (state.glideslope) reasons.push('GLIDESLOPE_ACTIVE');
    if (state.goAround) reasons.push('GO_AROUND_ACTIVE');
    if (!state.armed || !state.operative) reasons.push('VNAV_NOT_ARMED_OR_OPERATIVE');
    if (!state.endValid) reasons.push('END_OF_DESCENT_INVALID');
    if (state.advisorySelected && !state.alreadyActive) reasons.push('ENG_OUT_ADVISORY');
    if (state.pathDescent && !state.lnavValid) reasons.push('LNAV_INVALID_FOR_PATH_DESCENT');
    return { eligible: reasons.length === 0, reasons };
  }

  function targetAltitude({ phase, actualFt, cruiseFt, endFt, selectedFt, waypoint }) {
    if (!finite(actualFt)) return null;
    if (phase === 'CRUISE') return finite(cruiseFt) ? cruiseFt : null;
    if (!finite(selectedFt)) return null;
    if (climb(phase) && finite(cruiseFt)) {
      const limit = waypoint?.qualifier !== 'A' ? waypoint?.altitude : null;
      return Math.max(actualFt, Math.min(cruiseFt, selectedFt, limit ?? Infinity));
    }
    if (descent(phase) && finite(endFt)) {
      const limit = waypoint?.qualifier !== 'B' ? waypoint?.altitude : null;
      return Math.min(actualFt, Math.max(endFt, selectedFt, limit ?? -Infinity));
    }
    return finite(cruiseFt) ? cruiseFt : null;
  }

  function mode({ active, level, phase, strategy, lnavEngaged, holdAltitude, pathDescent }) {
    if (!active) return 'NONE';
    if (lnavEngaged && (holdAltitude || pathDescent)) return 'PATH';
    if (!level && (climb(phase) || descent(phase) && strategy === 'SPD')) return 'SPD';
    return 'NONE';
  }

  function evaluate(previous, requested, input, lnav, lateralEligible) {
    const { model, mcp, actual, advisorySelected, earlyDescentRequested, armed, constraint } = input;
    const { flightPhase, strategy, profile: activeProfile, performancePlanValid, speed, climbRateFpm,
      effectiveCruiseFt, requestAltitudeFt, pathCapture } = model;
    const cruiseDescent = flightPhase === 'CRUISE_DESCENT';
    const enroutePath = flightPhase === 'DESCENT' && strategy === 'PATH';
    const pathDescent = enroutePath || cruiseDescent && strategy === 'PATH';
    const lnavEngaged = lnav === 'ACTIVE';
    const earlyPending = earlyDescentRequested && enroutePath;
    const operative = mcp.operative && input.fmcValid;
    const profileCurrent = profile.isCurrent(activeProfile, model.routeRevision, model.performanceRevision);
    const result = eligibility({ onGround: actual.onGround, adiruNav: actual.adiruNav, adiruValid: actual.adiruValid,
      performanceValid: performancePlanValid, speedValid: speed.ias !== null || speed.mach !== null,
      glideslope: mcp.glideslope, goAround: mcp.goAround, armed: requested && armed, operative,
      endValid: profileCurrent && activeProfile.endOfDescent?.valid,
      advisorySelected, alreadyActive: previous.vnav === 'ACTIVE', pathDescent, lnavValid: lateralEligible });
    const state = !requested ? 'OFF' : result.eligible ? 'ACTIVE' :
      ['ACTIVE', 'SUSPENDED'].includes(previous.vnav) ? 'SUSPENDED' : 'ARMED';
    const active = state === 'ACTIVE';
    const pathBeforeTod = enroutePath && model.distanceToTodNm > 0 && !earlyPending;
    const target = pathBeforeTod ? actual.altitudeFt : targetAltitude({ phase: flightPhase, actualFt: actual.altitudeFt, cruiseFt: effectiveCruiseFt,
      endFt: cruiseDescent ? requestAltitudeFt : activeProfile.endOfDescent?.altitudeFt,
      selectedFt: mcp.altitudeFt, waypoint: constraint });
    const level = Math.abs(actual.verticalSpeedFpm) <= 150;
    const holdAltitude = level && finite(target) && Math.abs(actual.altitudeFt - target) <= 150 && ['CLIMB', 'CRUISE', 'CRUISE_CLIMB', 'DESCENT', 'CRUISE_DESCENT'].includes(flightPhase);
    const guidanceMode = mode({ active, level, phase: flightPhase, strategy, lnavEngaged, holdAltitude, pathDescent });
    let capture = 'INACTIVE';
    if (earlyPending) {
      capture = !active ? 'EARLY_DESCENT' : pathCapture === 'PATH_CAPTURED' ||
        (!holdAltitude && Math.abs(activeProfile.extendedDeviationFt ?? Infinity) <= 150) ? 'PATH_CAPTURED' : 'PATH_CAPTURE_PENDING';
    }
    let targetVs = null;
    if (guidanceMode !== 'NONE' && finite(target)) {
      if (holdAltitude) targetVs = 0;
      else if (guidanceMode === 'SPD') targetVs = climb(flightPhase) ? climbRateFpm : -1500;
      else if (capture === 'PATH_CAPTURE_PENDING') targetVs = -1000;
      else if (enroutePath && finite(activeProfile.pathSlopeFtPerNm)) {
        const feedForward = -activeProfile.pathSlopeFtPerNm * actual.groundSpeedKt / 60;
        targetVs = clamp(feedForward - (activeProfile.extendedDeviationFt ?? 0) * 0.35, -3500, 0);
      } else if (cruiseDescent) targetVs = -1000;
    }
    const inhibitedSpeed = ['TAKEOFF', 'APPROACH', 'GO_AROUND'].includes(flightPhase);
    const commandValid = active && guidanceMode !== 'NONE' && finite(target) && !inhibitedSpeed;
    const events = [...result.reasons];
    if (!activeProfile.valid) events.push('VERTICAL_PROFILE_INVALID');
    else if (!profileCurrent) events.push('STALE_PERFORMANCE_DATA');
    if (requested && !result.eligible) events.push('VNAV_ENGAGEMENT_INHIBITED');
    if (speed.mode === 'RTA' && model.rta?.status === 'UNAVAILABLE') events.push('RTA_PREDICTION_UNAVAILABLE');
    if (capture === 'PATH_CAPTURE_PENDING') events.push(capture);
    return { state, requested, armed: requested && armed, active, operative, ...result, guidanceMode, capture,
      targetAltitudeFt: active && !inhibitedSpeed ? target : null, targetVerticalSpeedFpm: commandValid && finite(targetVs) ? Math.round(targetVs) : null,
      targetIasKt: commandValid ? speed.ias : null, targetMach: commandValid ? speed.mach : null,
      speedInhibited: inhibitedSpeed, commandValid, levelFlight: level,
      events };
  }

  const api = { eligibility, evaluate, mode, targetAltitude };
  if (typeof module === 'object') module.exports = api;
  else root.McduVnav = api;
})(globalThis);
