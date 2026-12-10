(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation') : root.McduNavigation;
  const earth = 3440.065;
  const radians = Math.PI / 180;
  const initial = () => ({ entries: [null, null, null], fix: null, abeam: false });
  const headingPaths = ['HEADING', 'VA', 'VI', 'VM', 'RF', 'AF'];

  function parse(text) {
    const match = /^(\d{1,3})?(?:\/(\d{1,3}(?:\.\d)?))?$/.exec(text);
    if (!match || !match[1] && !match[2] || +match[1] > 360 || match[2] && +match[2] <= 0) return null;
    return { radialDeg: match[1] ? nav.normalizeHeading(+match[1]) : null, distanceNm: match[2] ? +match[2] : null };
  }

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const vector = ({ lat, lon }) => [Math.cos(lat * radians) * Math.cos(lon * radians),
    Math.cos(lat * radians) * Math.sin(lon * radians), Math.sin(lat * radians)];
  const clamp = n => Math.max(-1, Math.min(1, n));
  const arc = (a, b) => Math.acos(clamp(dot(a, b)));

  // Solve a*cos(t) + b*sin(t) = c on the forward portion of the route segment.
  function solutions(a, b, c, end) {
    const magnitude = Math.hypot(a, b);
    if (magnitude < 1e-12 || Math.abs(c) > magnitude + 1e-12) return [];
    const angle = Math.acos(clamp(c / magnitude));
    const phase = Math.atan2(b, a);
    return [-angle, angle].flatMap(delta => [-2 * Math.PI, 0, 2 * Math.PI].map(turn => phase + delta + turn))
      .filter(value => value >= -1e-8 && value <= end + 1e-8).map(value => Math.max(0, Math.min(end, value)))
      .sort((first, second) => first - second);
  }

  function onSegment(from, to, fix, entry) {
    const length = nav.course(from, to);
    if (!(length?.distance > 0.0001) || length.bearing == null) return null;
    const start = vector(from);
    const finish = vector(to);
    const end = length.distance / earth;
    const tangent = finish.map((value, index) => (value - Math.cos(end) * start[index]) / Math.sin(end));
    const center = vector(fix);
    const point = value => nav.advance(from, length.bearing, value * earth);
    let candidates;
    if (entry.abeam) {
      const t = Math.atan2(dot(center, tangent), dot(center, start));
      candidates = t >= 0 && t <= end ? [t] : [];
    } else if (entry.radialDeg !== null && entry.distanceNm !== null) {
      const target = vector(nav.advance(fix, entry.radialDeg, entry.distanceNm));
      const before = arc(start, target);
      candidates = Math.abs(before + arc(target, finish) - end) < 1e-7 ? [before] : [];
    } else if (entry.radialDeg !== null) {
      const [x, y, z] = center;
      const [u, v, w] = vector(nav.advance(fix, entry.radialDeg, 60));
      const plane = [y * w - z * v, z * u - x * w, x * v - y * u];
      candidates = solutions(dot(start, plane), dot(tangent, plane), 0, end).filter(value => {
        const result = nav.course(fix, point(value));
        return result.distance < 0.0001 || result.bearing !== null &&
          Math.abs(nav.normalizeHeading(result.bearing - entry.radialDeg + 180) - 180) < 0.02;
      });
    } else {
      candidates = solutions(dot(start, center), dot(tangent, center), Math.cos(entry.distanceNm / earth), end);
    }
    const t = candidates[0];
    if (t === undefined) return null;
    const location = point(t);
    return { ...location, alongNm: t * earth, fromFix: nav.course(fix, location) };
  }

  function predict(fix, entry, { route, sequence, position, now, speed, altitudeAt }) {
    if (!fix || !entry || !route || !position) return null;
    const previous = sequence > 0 ? route.waypoints[sequence - 1]?.point : route.origin;
    const active = route.waypoints[sequence]?.point;
    const activeCourse = nav.course(previous, active);
    let start = position;
    if (activeCourse?.bearing != null) {
      const estimate = nav.course(previous, position);
      const delta = ((estimate.bearing ?? activeCourse.bearing) - activeCourse.bearing) * radians;
      const angular = estimate.distance / earth;
      const along = Math.atan2(Math.sin(angular) * Math.cos(delta), Math.cos(angular)) * earth;
      start = nav.advance(previous, activeCourse.bearing, Math.max(0, Math.min(activeCourse.distance, along)));
    }
    let total = 0;
    let best = null;
    for (const leg of route.waypoints.slice(sequence)) {
      if (!leg.point || headingPaths.includes(leg.pathType)) break;
      const hit = onSegment(start, leg.point, fix, entry);
      if (hit && (!best || hit.fromFix.distance < best.fromFix.distance)) {
        const dtg = total + hit.alongNm;
        best = { ...hit, dtg, etaUtc: speed > 0 ? now + dtg / speed * 3600000 : null, altitudeFt: altitudeAt?.(dtg) ?? null };
        if (!entry.abeam) break;
      }
      total += nav.course(start, leg.point).distance;
      start = leg.point;
    }
    return best;
  }

  function current(fix, position) {
    const from = nav.course(fix, position);
    const to = nav.course(position, fix);
    return { fromFixTrueDeg: from?.bearing ?? null, toFixTrueDeg: to?.bearing ?? null, distanceNm: from?.distance ?? null,
      fromFixMagneticDeg: from?.bearing != null && Number.isFinite(fix.variationDeg)
        ? nav.normalizeHeading(from.bearing - fix.variationDeg) : null };
  }

  function overlays(page, context) {
    if (!page.fix) return [];
    const { fix } = page;
    const abeam = page.abeam && context ? predict(fix, { abeam: true }, context) : null;
    return [{ points: [fix], name: fix.name }, ...(abeam ? [{ points: [fix, abeam], mark: 'ABM' }] : []),
      ...page.entries.filter(Boolean).flatMap(entry => {
      const paths = [];
      if (entry.radialDeg !== null) paths.push({ points: [fix, nav.advance(fix, entry.radialDeg, entry.distanceNm ?? 250)] });
      if (entry.distanceNm !== null) paths.push({ points: Array.from({ length: 73 },
        (_, i) => nav.advance(fix, i * 5, entry.distanceNm)) });
      const intersection = context ? predict(fix, entry, context) : null;
      if (intersection) paths.push({ points: [intersection], mark: 'INTERSECTION' });
      return paths;
    })];
  }

  const api = { initial, parse, predict, onSegment, overlays, current };
  if (typeof module === 'object') module.exports = api;
  else root.McduFixReference = api;
})(globalThis);
