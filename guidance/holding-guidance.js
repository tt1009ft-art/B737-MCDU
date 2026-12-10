(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation') : root.McduNavigation;
  const rta = typeof module === 'object' ? require('../performance/rta') : root.McduRta;
  const initial = () => ({ entries: [], flying: null, nextId: 1, lastExitUtc: null });
  const finite = Number.isFinite;
  const status = (state, pending, pendingExit) => pendingExit ? 'EXIT_ARMED_PENDING_EXEC' : pending ? 'MODIFIED' :
    state.flying?.status ?? (state.entries.some(entry => !entry.completed) ? 'ENTRY_PENDING' :
      state.lastExitUtc != null ? 'COMPLETED' : 'NOT_DEFINED');
  const defaultTime = altitude => finite(altitude) ? altitude > 14000 ? 1.5 : 1 : null;
  const stamp = (item, index, routeRevision) => item.name + '/' + index + '/' + routeRevision;

  function definition(item, index, revision, { altitude, bearing, ppos, id }) {
    const trainingDefault = { id, fixId: ppos ? 'PPOS/' + id : stamp(item, index, revision), fix: { ...item.point, name: item.name },
      routeIndex: index, revision, ppos: !!ppos, entryType: 'DIRECT', quadrant: null, radialDeg: null,
      inboundCourseDeg: nav.normalizeHeading(bearing ?? 0), turnDirection: 'RIGHT', courseSource: 'DEFAULT',
      legTimeMin: defaultTime(altitude), legDistanceNm: null, legMode: 'TIME', legSource: 'DEFAULT',
      targetSpeedKt: null, targetAltitudeFt: null, efcTimeUtc: null, completed: false };
    const published = ppos ? null : item.hold;
    if (!published) return trainingDefault;
    const { inboundCourseDeg, turnDirection, legTimeMin, legDistanceNm, targetSpeedKt, targetAltitudeFt } = published;
    // Guidance accepts the normalized true-course fields supplied by an imported procedure.
    const course = finite(inboundCourseDeg) && inboundCourseDeg >= 0 && inboundCourseDeg < 360 &&
      ['LEFT', 'RIGHT'].includes(turnDirection) && published.courseReference === 'TRUE'
      ? { inboundCourseDeg, turnDirection, courseSource: 'DATABASE' } : {};
    const leg = finite(legDistanceNm) && legDistanceNm > 0 ? { legMode: 'DISTANCE', legDistanceNm, legSource: 'DATABASE' } :
      finite(legTimeMin) && legTimeMin > 0 ? { legMode: 'TIME', legTimeMin, legSource: 'DATABASE' } : {};
    return { ...trainingDefault, ...course, ...leg, targetSpeedKt: finite(targetSpeedKt) && targetSpeedKt > 0 ? targetSpeedKt : null,
      targetAltitudeFt: finite(targetAltitudeFt) ? targetAltitudeFt : null };
  }

  function parse(key, text, now) {
    let match;
    switch (key) {
      case 'quad':
        match = /^(N|NE|E|SE|S|SW|W|NW)\/(\d{1,3})$/.exec(text);
        return match && +match[2] <= 360 ? { quadrant: match[1], radialDeg: nav.normalizeHeading(+match[2]) } : null;
      case 'course':
        match = /^(\d{1,3})\/([LR])$/.exec(text);
        return match && +match[1] <= 360 ? { inboundCourseDeg: nav.normalizeHeading(+match[1]),
          turnDirection: match[2] === 'L' ? 'LEFT' : 'RIGHT', courseSource: 'MANUAL' } : null;
      case 'time':
      case 'distance': {
        if (!/^\d{1,2}(?:\.\d)?$/.test(text) || +text < 0.1 || +text > (key === 'time' ? 9.9 : 99.9)) return null;
        return key === 'time' ? { legMode: 'TIME', legTimeMin: +text, legSource: 'MANUAL' } :
          { legMode: 'DISTANCE', legDistanceNm: +text, legSource: 'MANUAL' };
      }
      case 'target':
        match = /^(\d{2,3})\/(FL\d{2,3}|\d{2,5})$/.exec(text);
        if (!match || +match[1] < 90 || +match[1] > 300) return null;
        const altitude = match[2].startsWith('FL') ? +match[2].slice(2) * 100 : +match[2];
        return altitude <= 45000 ? { targetSpeedKt: +match[1], targetAltitudeFt: altitude } : null;
      case 'efc': {
        const utc = rta.time(text, now);
        return finite(utc) ? { efcTimeUtc: utc } : null;
      }
      default: return null;
    }
  }

  function available({ fuelKg, reserveKg, tripFuelKg, flowKgHour }) {
    if (![fuelKg, reserveKg, tripFuelKg, flowKgHour].every(finite) ||
        fuelKg < 0 || reserveKg < 0 || tripFuelKg < 0 || flowKgHour <= 0) return null;
    return Math.max(0, fuelKg - reserveKg - tripFuelKg) / flowKgHour * 60;
  }

  function bestSpeed(weight, altitude, sat, flap) {
    if (![weight, altitude, sat, flap].every(finite) || flap !== 0 || weight < 35000 || weight > 85000) return null;
    return Math.round(Math.min(altitude < 10000 ? 230 : 265, 205 * Math.sqrt(weight / 60000) + (sat - 15) * 0.05));
  }

  function geometry(hold, speed) {
    const track = hold.inboundCourseDeg;
    const side = hold.turnDirection === 'RIGHT' ? 1 : -1;
    const radius = Math.max(0.35, speed / 165);
    const leg = hold.legMode === 'DISTANCE' ? hold.legDistanceNm : speed * hold.legTimeMin / 60;
    const reciprocal = nav.normalizeHeading(track + 180);
    const inboundStart = nav.advance(hold.fix, reciprocal, leg);
    function turn(center, startAngle, endpoint) {
      return [...Array.from({ length: 5 }, (_, i) => nav.advance(center, startAngle + side * (i + 1) * 30, radius)), endpoint];
    }
    const outboundCenter = nav.advance(hold.fix, track + side * 90, radius);
    const outboundStart = nav.advance(hold.fix, track + side * 90, 2 * radius);
    const outboundEnd = nav.advance(inboundStart, track + side * 90, 2 * radius);
    const inboundCenter = nav.advance(inboundStart, track + side * 90, radius);
    return [hold.fix, ...turn(outboundCenter, track - side * 90, outboundStart), outboundEnd,
      ...turn(inboundCenter, track + side * 90, inboundStart), hold.fix];
  }

  function validate(hold, route, revision, sequence) {
    if (!hold || hold.revision !== revision || !route?.waypoints[sequence]?.point) return 'HOLD ROUTE CHANGED (SIM)';
    if (!hold.ppos && (hold.routeIndex < sequence ||
        stamp(route.waypoints[hold.routeIndex] || {}, hold.routeIndex, revision) !== hold.fixId)) return 'HOLD FIX NOT AHEAD (SIM)';
    return '';
  }

  function tick(state, { route, revision, sequence, position, speed, now, eligible }) {
    if (!eligible || !position) return null;
    if (state.flying && state.flying.hold.revision !== revision) state.flying = null;
    const flying = state.flying;
    if (!flying) {
      const hold = state.entries.find(item => !item.completed && item.revision === revision &&
        (item.ppos || item.routeIndex === sequence) && nav.course(position, item.fix).distance <= 0.5);
      if (!hold) return null;
      state.flying = { hold, path: geometry(hold, hold.targetSpeedKt ?? Math.max(100, speed)), target: 1, status: 'ACTIVE',
        resume: hold.ppos ? sequence : sequence + 1 };
      return 'ENTRY';
    }
    if (flying.status === 'EXIT_COMMITTED' && flying.target === flying.path.length - 1) flying.status = 'EXIT_AT_FIX';
    const distance = nav.course(position, flying.path[flying.target]).distance;
    if (distance > 0.28) return null;
    flying.target++;
    if (flying.target < flying.path.length) {
      if (flying.status === 'EXIT_COMMITTED' && flying.target === flying.path.length - 1) flying.status = 'EXIT_AT_FIX';
      return 'TURN';
    }
    if (flying.status === 'EXIT_AT_FIX') {
      const entry = state.entries.find(item => item.id === flying.hold.id);
      if (entry) entry.completed = true;
      state.flying = null;
      state.lastExitUtc = now;
      return { event: 'EXIT', resume: Math.min(flying.resume, route.waypoints.length), ppos: flying.hold.ppos };
    }
    flying.target = 1;
    return 'CIRCUIT';
  }

  function reference(state, position, revision) {
    const flying = state.flying;
    if (!position || flying?.hold.revision !== revision) return null;
    const target = flying.path[flying.target];
    const previous = flying.path[flying.target - 1];
    return { desiredTrack: nav.course(position, target)?.bearing, crossTrack: nav.crossTrack(previous, target, position) };
  }

  const api = { initial, status, defaultTime, definition, parse, available, bestSpeed, validate, tick, reference, geometry };
  if (typeof module === 'object') module.exports = api;
  else root.McduHolding = api;
})(globalThis);
