(function (root) {
  'use strict';

  const navigation = typeof module === 'object' ? require('./navigation.js') : root.McduNavigation;
  const { course, advance, normalizeHeading, crossTrack, eta } = navigation;
  const alignmentTime = 5000;
  const limits = Object.freeze({
    lat: [-90, 90], lon: [-180, 180], alt: [-2000, 60000], heading: [0, 360], speed: [0, 1000],
    track: [0, 360], verticalSpeed: [-10000, 10000]
  });

  function initialFlight(now) {
    return { lat: 35.55, lon: 139.766667, alt: 0, heading: 0, speed: 0,
      at: now, gps: true, irs: null, sequence: 0, track: null, verticalSpeed: 0 };
  }

  function motion(flight, anchor, now) {
    if (!anchor) return null;
    const hours = Math.max(0, now - anchor.at) / 3600000;
    return advance(anchor, flight.track ?? flight.heading, flight.speed * hours);
  }

  function readFlight(flight, now, { powered, fmcAvailable }) {
    const verticalSpeed = flight.verticalSpeed ?? 0;
    const altitude = flight.alt + Math.max(0, now - flight.at) / 60000 * verticalSpeed;
    const position = { ...motion(flight, flight, now), alt: Math.max(limits.alt[0], Math.min(limits.alt[1], altitude)),
      heading: flight.heading, speed: flight.speed, track: flight.track ?? flight.heading, verticalSpeed };
    const gps = powered && flight.gps ? position : null;
    const irsStatus = !powered ? 'OFF' : !flight.irs ? 'NOT SET' : now < flight.irs.ready ? 'ALIGNING' : 'NAV';
    const irs = irsStatus === 'NAV' ? motion(flight, flight.irs, now) : null;
    const fmc = fmcAvailable && powered ? gps || irs : null;
    return { position, gps, irs, irsStatus, fmc, source: !fmc ? 'NONE' : gps ? 'GPS' : 'IRS' };
  }

  function setAircraft(flight, values, reposition, now) {
    const position = reposition ? values : motion(flight, flight, now);
    const settings = { ...values, lat: position.lat, lon: position.lon,
      track: values.track ?? values.heading, verticalSpeed: values.verticalSpeed ?? 0 };
    if (Object.keys(limits).some(key => !Number.isFinite(settings[key]) ||
      settings[key] < limits[key][0] || settings[key] > limits[key][1])) return false;
    const irs = reposition || !flight.irs ? null :
      { ...flight.irs, ...motion(flight, flight.irs, now), at: now };
    Object.assign(flight, settings, {
      heading: normalizeHeading(settings.heading), track: values.track == null ? null : normalizeHeading(settings.track),
      at: now, irs
    });
    return true;
  }

  function align(flight, reference, now) {
    flight.irs = reference ? { ...reference, at: now, ready: now + alignmentTime } : null;
  }

  function identifiers({ name, icao, iata }) {
    return new Set([name, icao, iata].filter(Boolean));
  }

  function makeDatabase(points, lookup = () => null) {
    const index = new Map();
    for (const [name, lat, lon, type, icao = '', iata = '', airportRef = null, , metadata] of points) {
      const point = { name, lat, lon, type, icao, iata, airportRef };
      if (metadata?.[0] != null) point.elevationFt = metadata[0];
      if (metadata?.[1] != null) point.variationDeg = metadata[1];
      for (const code of identifiers(point)) {
        if (!index.has(code)) index.set(code, []);
        index.get(code).push(point);
      }
    }

    function findPermanent(name, near, airportOnly = false) {
      let best = null;
      let bestDistance = Infinity;
      for (const point of index.get(name) || []) {
        if (airportOnly && point.type !== 'APT') continue;
        const distance = near ? course(near, point).distance : 0;
        if (distance >= bestDistance) continue;
        best = point;
        bestDistance = distance;
      }
      return best;
    }

    const find = (name, near, airportOnly = false) => findPermanent(name, near, airportOnly) || lookup(name, airportOnly);

    function resolveRoute(route, fallback) {
      const reference = route.navReference || fallback;
      const origin = find(route.origin, reference, true);
      let near = origin || reference;
      let destination = null;
      let endsAtDestination = false;
      const waypoints = route.legs.map((leg, index) => {
        if (route.dest && index === route.legs.length - 1) {
          destination = find(route.dest, near, true);
          endsAtDestination = leg.name === route.dest || !!destination && identifiers(destination).has(leg.name);
        }
        const point = leg.kind === 'discontinuity' ? null : endsAtDestination ? destination : leg.generatedFix || find(leg.name, near);
        if (point) near = point;
        return { ...leg, point };
      });
      if (route.dest && !endsAtDestination) {
        destination = find(route.dest, near, true);
        waypoints.push({ name: route.dest, point: destination, destination: true });
      }
      return { origin, destination, waypoints };
    }

    return { find, findPermanent, permanentMatches: name => index.get(name) || [], resolveRoute };
  }

  function routeProgress(route, activeIndex, fmc, speed, now) {
    const next = route.waypoints[activeIndex];
    const previous = activeIndex === 0 ? route.origin : route.waypoints[activeIndex - 1]?.point;
    const direct = course(fmc, next?.point);
    const pathType = next?.pathType || 'GREAT_CIRCLE';
    const useHeading = ['HEADING', 'VA', 'VI', 'VM'].includes(pathType);
    const headingPoint = useHeading && previous && Number.isFinite(next.headingDeg) ?
      advance(previous, next.headingDeg, 1) : null;
    let remaining = useHeading ? null : direct?.distance ?? null;
    for (let i = activeIndex + 1; remaining !== null && i < route.waypoints.length; i++) {
      const following = route.waypoints[i];
      const segment = ['HEADING', 'VA', 'VI', 'VM'].includes(following.pathType) ? null :
        course(route.waypoints[i - 1].point, following.point);
      remaining = segment ? remaining + segment.distance : null;
    }
    return {
      next, direct, remaining, pathType,
      course: useHeading ? headingPoint && next.headingDeg : direct?.bearing ?? null,
      crossTrack: crossTrack(previous, useHeading ? headingPoint : next?.point, fmc),
      nextEta: useHeading ? null : eta(direct?.distance, speed, now),
      destinationEta: eta(remaining, speed, now)
    };
  }

  const api = { limits, initialFlight, readFlight, setAircraft, align, makeDatabase, routeProgress };
  if (typeof module === 'object') module.exports = api;
  else root.McduFlight = api;
})(globalThis);
