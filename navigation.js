(function (root) {
  'use strict';

  const rad = Math.PI / 180;
  const earthRadiusNm = 3440.065;
  const normalizeHeading = value => ((value % 360) + 360) % 360;
  const normalizeLongitude = value => normalizeHeading(value + 180) - 180;
  const clampUnit = value => Math.max(-1, Math.min(1, value));

  function course(from, to) {
    if (!from || !to) return null;
    const lat1 = from.lat * rad;
    const lat2 = to.lat * rad;
    const delta = normalizeLongitude(to.lon - from.lon) * rad;
    const east = Math.sin(delta) * Math.cos(lat2);
    const north = Math.sin(lat2 - lat1) + 2 * Math.sin(lat1) * Math.cos(lat2) * Math.sin(delta / 2) ** 2;
    const perpendicular = Math.hypot(north, east);
    const dot = Math.sin(lat1) * Math.sin(lat2) + Math.cos(lat1) * Math.cos(lat2) * Math.cos(delta);
    return {
      distance: earthRadiusNm * Math.atan2(perpendicular, dot),
      bearing: perpendicular < 1e-12 ? null : normalizeHeading(Math.atan2(east, north) / rad)
    };
  }

  function advance(from, heading, distance) {
    if (!distance) return { lat: from.lat, lon: from.lon };
    const latitude = from.lat * rad;
    const bearing = heading * rad;
    const angle = (distance / earthRadiusNm) % (2 * Math.PI);
    const lat = Math.asin(clampUnit(Math.sin(latitude) * Math.cos(angle) +
      Math.cos(latitude) * Math.sin(angle) * Math.cos(bearing)));
    const delta = Math.atan2(Math.sin(bearing) * Math.sin(angle) * Math.cos(latitude),
      Math.cos(angle) - Math.sin(latitude) * Math.sin(lat));
    return { lat: lat / rad, lon: normalizeLongitude(from.lon + delta / rad) };
  }

  function crossTrack(start, end, position) {
    const track = course(start, end);
    const toPosition = course(start, position);
    if (track?.bearing == null || !toPosition) return null;
    if (toPosition.distance < 1e-8) return 0;
    if (toPosition.bearing == null) return null;
    return earthRadiusNm * Math.asin(clampUnit(Math.sin(toPosition.distance / earthRadiusNm) *
      Math.sin((toPosition.bearing - track.bearing) * rad)));
  }

  function coordinateParts(point) {
    if (!point) return ['-----', '-----'];
    const encode = (value, width, hemispheres) => {
      const minutes = Math.round(Math.abs(value) * 600);
      const degrees = String(Math.floor(minutes / 600)).padStart(width, '0');
      const remainder = (minutes % 600 / 10).toFixed(1).padStart(4, '0');
      return hemispheres[value < 0 ? 1 : 0] + degrees + remainder;
    };
    return [encode(point.lat, 2, 'NS'), encode(point.lon, 3, 'EW')];
  }

  function readCoordinate(text) {
    const match = /^([NS])(\d{2})(\d{2}(?:\.\d+)?)\s*([EW])(\d{3})(\d{2}(?:\.\d+)?)$/.exec(text);
    if (!match) return null;
    const [, north, latitude, latMinutes, east, longitude, lonMinutes] = match;
    const lat = Number(latitude) + Number(latMinutes) / 60;
    const lon = Number(longitude) + Number(lonMinutes) / 60;
    if (Number(latMinutes) > 59.9 || Number(lonMinutes) > 59.9 || lat > 90 || lon > 180) return null;
    return { lat: north === 'N' ? lat : -lat, lon: east === 'E' ? lon : -lon };
  }

  function eta(distance, speed, now) {
    if (!Number.isFinite(distance) || distance < 0 || !(speed > 0)) return null;
    const arrival = new Date(now + (distance / speed) * 3600000);
    return Number.isFinite(arrival.getTime()) ? arrival.toISOString().slice(11, 16) + 'Z' : null;
  }

  const api = { normalizeHeading, normalizeLongitude, course, advance, crossTrack, coordinateParts, readCoordinate, eta };
  if (typeof module === 'object') module.exports = api;
  else root.McduNavigation = api;
})(globalThis);
