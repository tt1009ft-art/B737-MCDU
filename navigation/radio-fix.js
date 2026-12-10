(function (root) {
  'use strict';

  const nav = typeof module === 'object' ? require('../navigation') : root.McduNavigation;
  const radians = Math.PI / 180;
  const earthRadiusNm = 3440.065;
  const feetPerNm = 6076.12;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const scale = (a, k) => a.map(value => value * k);
  const add = (a, b) => a.map((value, i) => value + b[i]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => Math.hypot(...a);

  function unit(point) {
    const lat = point.lat * radians;
    const lon = point.lon * radians;
    return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
  }

  function position(vector) {
    return { lat: Math.atan2(vector[2], Math.hypot(vector[0], vector[1])) / radians,
      lon: nav.normalizeLongitude(Math.atan2(vector[1], vector[0]) / radians) };
  }

  function closest(points, prior) {
    const origin = unit(prior);
    const best = points.reduce((selected, point) =>
      !selected || dot(point, origin) > dot(selected, origin) ? point : selected, null);
    return best ? position(best) : null;
  }

  function dmeRadius(measurement, altitudeFt) {
    const distance = measurement.slantRangeNm;
    if (!Number.isFinite(distance) || distance < 0) return null;
    const elevationFt = measurement.station.elevationFt;
    if (!Number.isFinite(elevationFt) || !Number.isFinite(altitudeFt)) return distance;
    const delta = (altitudeFt - elevationFt) / feetPerNm;
    const square = distance * distance - delta * delta;
    return square > 0 ? Math.sqrt(square) : null;
  }

  function circles(first, second, prior) {
    const x = dmeRadius(first, prior.alt);
    const y = dmeRadius(second, prior.alt);
    if (x === null || y === null) return null;

    const a = unit(first.station);
    const b = unit(second.station);
    const normal = cross(a, b);
    const sine = norm(normal);
    if (sine < 1e-7) return null;
    const perpendicular = scale(normal, 1 / sine);
    const tangent = cross(perpendicular, a);
    const along = Math.cos(x / earthRadiusNm);
    const across = (Math.cos(y / earthRadiusNm) - dot(a, b) * along) / sine;
    const height = 1 - along * along - across * across;
    if (height < -1e-12) return null;

    const center = add(scale(a, along), scale(tangent, across));
    const displacement = Math.sqrt(Math.max(0, height));
    return closest([add(center, scale(perpendicular, displacement)), add(center, scale(perpendicular, -displacement))], prior);
  }

  function rangeAndRadial(dme, transmitter, radialDeg, prior, maximumNm) {
    const radius = dmeRadius(dme, prior.alt);
    if (radius === null || !Number.isFinite(radialDeg)) return null;

    const center = unit(dme.station);
    const a = unit(transmitter);
    const lat = transmitter.lat * radians;
    const lon = transmitter.lon * radians;
    const north = [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)];
    const east = [-Math.sin(lon), Math.cos(lon), 0];
    const tangent = add(scale(north, Math.cos(radialDeg * radians)), scale(east, Math.sin(radialDeg * radians)));
    const c = dot(center, a);
    const s = dot(center, tangent);
    const length = Math.hypot(c, s);
    const ratio = Math.cos(radius / earthRadiusNm) / length;
    if (Math.abs(ratio) > 1 + 1e-12) return null;

    const separation = Math.acos(Math.min(1, Math.max(-1, ratio)));
    const bearing = Math.atan2(s, c);
    const points = [bearing + separation, bearing - separation]
      .filter(angle => angle >= 0 && angle * earthRadiusNm <= maximumNm)
      .map(angle => add(scale(a, Math.cos(angle)), scale(tangent, Math.sin(angle))));
    return closest(points, prior);
  }

  const api = { circles, rangeAndRadial };
  if (typeof module === 'object') module.exports = api;
  else root.McduRadioFix = api;
})(globalThis);
