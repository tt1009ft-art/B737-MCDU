(function (root) {
  'use strict';

  const profile = typeof module === 'object' ? require('../guidance/vertical-profile') : root.McduVerticalProfile;

  function time(text, now) {
    const match = /^(\d{2})(\d{2})(\d{2})?(?:Z)?(\+1|N)?$/.exec(text);
    if (!match || +match[1] > 23 || +match[2] > 59 || +(match[3] || 0) > 59 || !Number.isFinite(now)) return null;
    const day = 86400000;
    const utc = Math.floor(now / day) * day + (+match[1] * 3600 + +match[2] * 60 + +(match[3] || 0)) * 1000;
    return match[4] || utc < now ? utc + day : utc;
  }

  function predict(target, metrics, now, groundSpeedKt, tolerance = 30) {
    const distance = target ? profile.distanceToWaypoint(metrics, target.waypoint) : null;
    const etaUtc = profile.predictionTime(now, distance, groundSpeedKt);
    const base = { distance, etaUtc };
    if (etaUtc === null || !Number.isFinite(target?.utc)) {
      return { ...base, status: 'UNAVAILABLE', errorSeconds: null, speedCorrectionKt: 0 };
    }
    const errorSeconds = (etaUtc - target.utc) / 1000;
    const timeLeft = (target.utc - now) / 1000;
    return { ...base, status: Math.abs(errorSeconds) <= tolerance ? 'WITHIN TOL' : errorSeconds > 0 ? 'LATE' : 'EARLY',
      errorSeconds, speedCorrectionKt: Math.abs(errorSeconds) <= tolerance || timeLeft <= 0 ? 0 :
        Math.max(-15, Math.min(15, distance * 3600 / timeLeft - groundSpeedKt)) };
  }

  function window(predicted, target, now, speed, schedule, bounds, onGround) {
    const reference = speed > 0 ? speed : onGround && Number.isFinite(schedule?.ias) ? schedule.ias : null;
    if (reference === null || !(predicted.distance > 0)) return { early: null, late: null, recommended: null };
    // Convert IAS limits to a ground speed band using the available simulated reference ratio.
    const ratio = schedule?.ias > 0 ? reference / schedule.ias : 1;
    const lower = Math.max(60, reference - 15, (bounds?.min ?? 0) * ratio);
    const upper = Math.min(reference + 15, (schedule?.max ?? bounds?.max ?? Infinity) * ratio);
    if (lower > upper) return { early: null, late: null, recommended: null };
    const earliestDuration = predicted.distance / upper * 3600000;
    const latestDuration = predicted.distance / lower * 3600000;
    if (onGround) return Number.isFinite(target?.utc) ? { early: target.utc - latestDuration,
      late: target.utc - earliestDuration, recommended: target.utc - predicted.distance / Math.max(lower, Math.min(upper, reference)) * 3600000 } :
      { early: null, late: null, recommended: null };
    return { early: now + earliestDuration, late: now + latestDuration, recommended: null };
  }

  const api = { time, predict, window };
  if (typeof module === 'object') module.exports = api;
  else root.McduRta = api;
})(globalThis);
