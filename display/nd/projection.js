(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../../navigation') : root.McduNavigation;
  const radians = Math.PI / 180;
  const earthNm = 3440.065;
  const cellDeg = 5;
  const pointsPerOption = 22;
  const headingPaths = new Set(['HEADING', 'VA', 'VI', 'VM', 'RF', 'AF']);
  const pointValid = point => Number.isFinite(point?.lat) && Number.isFinite(point?.lon) && Math.abs(point.lat) <= 90;

  function polar(distance, bearing, center, reference, range) {
    if (!Number.isFinite(distance) || !(range > 0)) return null;
    const angle = ((bearing ?? reference) - reference) * radians;
    const radius = distance / range * center.radius;
    return { x: center.x + radius * Math.sin(angle), y: center.y - radius * Math.cos(angle), distance };
  }

  function project(point, origin, center, reference, range) {
    if (!pointValid(point) || !pointValid(origin)) return null;
    const { distance, bearing } = nav.course(origin, point);
    return polar(distance, bearing, center, reference, range);
  }

  function routePoints(route) {
    if (!route) return [];
    return [route.origin, ...route.waypoints.flatMap(leg => headingPaths.has(leg.pathType) ?
      [null, leg.point] : [leg.point])];
  }

  function linePath(points, projection, range, origin) {
    if (!points?.length) return '';
    let d = '';
    let last = null;
    let connected = false;
    const plot = point => {
      const position = projection(point);
      if (!position || position.distance > range * 1.25) {
        connected = false;
        return;
      }
      d += (connected ? 'L' : 'M') + position.x.toFixed(1) + ' ' + position.y.toFixed(1);
      connected = true;
    };
    for (const point of points) {
      if (!pointValid(point)) {
        last = null;
        connected = false;
        continue;
      }
      const leg = last && nav.course(last, point);
      if (leg?.bearing != null && pointValid(origin)) {
        const local = nav.course(last, origin);
        const arc = local.distance / earthNm;
        const along = earthNm * Math.atan2(Math.sin(arc) *
          Math.cos(((local.bearing ?? leg.bearing) - leg.bearing) * radians), Math.cos(arc));
        const start = Math.max(0, along - range * 1.6);
        const end = Math.min(leg.distance, along + range * 1.6);
        if (start > 0) connected = false;
        if (start <= end) {
          const samples = Math.ceil((end - start) / Math.max(0.2, range / 8));
          for (let i = Number(start === 0); i <= samples; i++) {
            const distance = samples ? start + (end - start) * i / samples : start;
            plot(nav.advance(last, leg.bearing, distance));
          }
        }
        if (end < leg.distance) connected = false;
      } else plot(point);
      last = point;
    }
    return d.includes('L') ? d : '';
  }

  const latCell = lat => Math.min(35, Math.max(0, Math.floor((lat + 90) / cellDeg)));
  const lonCell = lon => Math.floor(nav.normalizeHeading(lon + 180) / cellDeg);

  const stationKey = (name, lat, lon, type) => [name, lat, lon, type].join('/');

  function makeIndex(catalog, details) {
    const usage = new Map((details?.stations ?? []).map(([name, lat, lon, type, value]) =>
      [stationKey(name, lat, lon, type), value]));
    const groups = { ARPT: catalog.airports, STA: catalog.navaids, WPT: catalog.waypoints };
    return Object.fromEntries(Object.entries(groups).map(([kind, rows]) => {
      const cells = new Map();
      for (const [name, lat, lon, type, icao] of rows) {
        const point = { name: kind === 'ARPT' && icao || name, lat, lon, kind };
        if (!pointValid(point)) continue;
        if (kind === 'STA') Object.assign(point, { type, usage: usage.get(stationKey(name, lat, lon, type)) });
        const key = latCell(lat) * 72 + lonCell(lon);
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(point);
      }
      return [kind, cells];
    }));
  }

  function query(index, kind, origin, range, excluded = new Set(), extra = [], filter = () => true) {
    if (!pointValid(origin) || !(range > 0)) return [];
    const cells = index[kind];
    const span = range / 59;
    const top = Math.min(90, origin.lat + span);
    const bottom = Math.max(-90, origin.lat - span);
    // Use the highest latitude in the search band for a conservative longitude bound.
    const maxLatitude = Math.max(Math.abs(top), Math.abs(bottom));
    const meridians = Math.min(36, Math.ceil(span / Math.max(0.00001, Math.cos(maxLatitude * radians)) / cellDeg) + 1);
    const column = lonCell(origin.lon);
    const best = [];
    const insert = point => {
      if (!pointValid(point) || excluded.has(pointKey(point)) || !filter(point)) return;
      const { distance } = nav.course(origin, point);
      if (distance > range || best.length >= pointsPerOption && distance >= best.at(-1).distance) return;
      let place = best.findIndex(other => other.distance > distance);
      if (place === -1) place = best.length;
      best.splice(place, 0, { ...point, distance });
      if (best.length > pointsPerOption) best.pop();
    };
    for (let i = latCell(bottom); i <= latCell(top); i++) {
      const width = Math.min(72, 1 + meridians * 2);
      for (let j = 0; j < width; j++) {
        const key = i * 72 + (column - meridians + j + 72) % 72;
        for (const point of cells.get(key) || []) insert(point);
      }
    }
    for (const point of extra) {
      if (point.kind === kind) insert(point);
    }
    return best;
  }

  const pointKey = point => point.lat.toFixed(5) + '/' + point.lon.toFixed(5);

  function trend(position, track, speed, turnRate, range) {
    if (!pointValid(position) || !Number.isFinite(track) || !(speed > 0) || !Number.isFinite(turnRate)) return [];
    const segments = range <= 10 ? 1 : range === 20 ? 2 : 3;
    const sections = [];
    let current = position;
    for (let i = 0; i < segments; i++) {
      const section = [current];
      for (let j = 0; j < 6; j++) {
        const seconds = i * 30 + j * 5 + 2.5;
        current = nav.advance(current, track + turnRate * seconds, speed * 5 / 3600);
        section.push(current);
      }
      sections.push(section);
    }
    return sections;
  }

  const api = { polar, project, routePoints, linePath, makeIndex, query, pointKey, pointValid, trend };
  if (typeof module === 'object') module.exports = api;
  else root.McduNdProjection = api;
})(globalThis);
