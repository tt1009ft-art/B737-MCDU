(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation') : root.McduNavigation;
  const earthRadiusNm = 3440.065;
  const rad = Math.PI / 180;

  function parse(text) {
    const match = /^([LR])(\d{1,2})(?:\.(\d))?$/.exec(text);
    if (!match) return null;
    const distanceTenthsNm = Number(match[2]) * 10 + Number(match[3] || 0);
    if (distanceTenthsNm < 1 || distanceTenthsNm > 999) return null;
    return { direction: match[1] === 'L' ? 'LEFT' : 'RIGHT', distanceTenthsNm };
  }

  function format(value) {
    return value ? value.direction[0] + (value.distanceTenthsNm / 10).toFixed(1) : '';
  }

  function routePoints(route) {
    return route ? [{ name: route.origin?.name, point: route.origin }, ...route.waypoints] : [];
  }

  function findIndex(points, id, minimum = 0) {
    return points.findIndex((point, index) => index >= minimum &&
      [point.name, point.point?.name, point.point?.icao, point.point?.iata].includes(id));
  }

  function checkWaypoint(route, id, sequence, exists) {
    if (!/^[A-Z0-9]{1,6}$/.test(id) || !exists) return 'INVALID ENTRY';
    const points = routePoints(route);
    const index = findIndex(points, id, sequence);
    if (index === -1) return findIndex(points, id) === -1 ? 'NOT IN FLIGHT PLAN' : 'NO OFFSET AT LEG ' + id;
    const point = points[index];
    return point.point && !point.kind ? '' : 'NO OFFSET AT LEG ' + id;
  }

  function segment(start, end, lateralNm) {
    const path = nav.course(start, end);
    if (path?.bearing == null || path.distance < 0.01) return null;
    const count = Math.max(1, Math.ceil(path.distance / 30));
    return Array.from({ length: count + 1 }, (_, index) => {
      const distance = path.distance * index / count;
      const point = index === count ? end : nav.advance(start, path.bearing, distance);
      const track = index === count ? nav.normalizeHeading(nav.course(end, start).bearing + 180) :
        nav.course(point, end).bearing;
      return nav.advance(point, nav.normalizeHeading(track + (lateralNm > 0 ? 90 : -90)), Math.abs(lateralNm));
    });
  }

  function build(value, route, sequence = 0) {
    if (!value?.startWaypointId || !value.endWaypointId) return { error: 'ENTER START/END (SIM)' };
    if (!Number.isInteger(value.distanceTenthsNm) || value.distanceTenthsNm < 1 || value.distanceTenthsNm > 999 ||
        !['LEFT', 'RIGHT'].includes(value.direction)) return { error: 'INVALID ENTRY' };
    const points = routePoints(route);
    const first = findIndex(points, value.startWaypointId, sequence);
    const last = findIndex(points, value.endWaypointId, first + 1);
    if (first < 0 || last <= first) return { error: 'NO OFFSET AT LEG ' + (first < 0 ? value.startWaypointId : value.endWaypointId) };
    const lateralNm = value.distanceTenthsNm / 10 * (value.direction === 'RIGHT' ? 1 : -1);
    const paths = [];
    for (let index = first; index < last; index++) {
      const { point: start } = points[index];
      const next = points[index + 1];
      const supported = next.point && !next.kind && (!next.pathType || ['DIRECT', 'GREAT_CIRCLE', 'TF', 'DF'].includes(next.pathType));
      const vertices = start && supported ? segment(start, next.point, lateralNm) : null;
      if (!vertices) return { error: 'NO OFFSET AT LEG ' + (next.name || value.endWaypointId) };
      paths.push({ index, vertices });
    }
    const start = points[first].point;
    const end = points[last].point;
    const transition = { entry: [start, paths[0].vertices[0]], exit: [paths.at(-1).vertices.at(-1), end],
      turns: paths.slice(1).map((path, index) => [paths[index].vertices.at(-1), path.vertices[0]]) };
    return { error: '', first, last, paths, transition, geometry: [start, ...paths.flatMap(path => path.vertices), end],
      classification: 'SIMULATED' };
  }

  function along(track, from, position) {
    const separation = nav.course(from, position);
    if (!separation || separation.bearing === null) return 0;
    const arc = separation.distance / earthRadiusNm;
    return earthRadiusNm * Math.atan2(Math.sin(arc) * Math.cos((separation.bearing - track) * rad), Math.cos(arc));
  }

  function reference(offset, sequence, position) {
    if (!position || !offset || sequence < offset.first || sequence >= offset.last) return null;
    const path = offset.paths[sequence - offset.first];
    const transition = sequence === offset.first ? offset.transition.entry : offset.transition.turns[sequence - offset.first - 1];
    const points = [transition[0], ...path.vertices];
    if (sequence === offset.last - 1) points.push(offset.transition.exit[1]);
    let nearest = null;
    for (let i = 1; i < points.length; i++) {
      const from = points[i - 1];
      const to = points[i];
      const track = nav.course(from, to);
      if (track?.bearing == null) continue;
      const distanceAlong = along(track.bearing, from, position);
      const crossTrack = nav.crossTrack(from, to, position);
      if (!Number.isFinite(crossTrack)) continue;
      const outside = Math.max(0, -distanceAlong, distanceAlong - track.distance);
      const separation = Math.hypot(crossTrack, outside);
      if (!nearest || separation < nearest.separation) {
        nearest = { from, to, crossTrack, separation, desiredTrack: track.bearing };
      }
    }
    return nearest ? { ...nearest, sequencingDistance: nav.course(position, points.at(-1))?.distance ?? null } : null;
  }

  function state(committed, draft, pending, revision, sequence, currentRoute, modifiedRoute = currentRoute) {
    const active = committed?.sourceRouteRevision === revision && sequence < committed.last ? committed : null;
    const ready = draft?.startWaypointId && draft.endWaypointId;
    const planned = ready ? build(draft, modifiedRoute, modifiedRoute === currentRoute ? sequence : 0) : null;
    const status = Object.hasOwn(pending, 'offset') ? 'EXEC_PENDING' :
      ready ? 'READY' : draft ? draft.startWaypointId || draft.endWaypointId ? 'WAYPOINT_ENTRY_PENDING' : 'DISTANCE_ENTERED' :
        active ? 'ACTIVE' : committed ? 'CANCELLED' : 'IDLE';
    return { status, active, pending: draft, pendingGeometry: planned && !planned.error ? planned.geometry : null,
      originalGeometry: routePoints(currentRoute).map(item => item.point ?? null), ofstAnnunciator: !!active };
  }

  const routeContains = (route, id) => findIndex(routePoints(route), id) >= 0;

  const api = { parse, format, routeContains, checkWaypoint, build, reference, state };
  if (typeof module === 'object') module.exports = api;
  else root.McduOffset = api;
})(globalThis);
