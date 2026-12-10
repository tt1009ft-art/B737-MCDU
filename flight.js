(function (root) {
  'use strict';

  const navigation = typeof module === 'object' ? require('./navigation.js') : root.McduNavigation;
  const { course, advance, normalizeHeading, crossTrack, eta } = navigation;
  const alignmentTime = 5000;
  const limits = Object.freeze({
    lat: [-90, 90], lon: [-180, 180], alt: [-2000, 60000], heading: [0, 360], speed: [0, 1000]
  });

  function initialFlight(now) {
    return { lat: 35.55, lon: 139.766667, alt: 0, heading: 0, speed: 0,
      at: now, gps: true, irs: null, sequence: 0 };
  }

  function motion(flight, anchor, now) {
    if (!anchor) return null;
    const hours = Math.max(0, now - anchor.at) / 3600000;
    return advance(anchor, flight.heading, flight.speed * hours);
  }

  function readFlight(flight, now, { powered, fmcAvailable }) {
    const position = { ...motion(flight, flight, now), alt: flight.alt, heading: flight.heading, speed: flight.speed };
    const gps = powered && flight.gps ? position : null;
    const irsStatus = !powered ? 'OFF' : !flight.irs ? 'NOT SET' : now < flight.irs.ready ? 'ALIGNING' : 'NAV';
    const irs = irsStatus === 'NAV' ? motion(flight, flight.irs, now) : null;
    const fmc = fmcAvailable && powered ? gps || irs : null;
    return { position, gps, irs, irsStatus, fmc, source: !fmc ? 'NONE' : gps ? 'GPS' : 'IRS' };
  }

  function setAircraft(flight, values, reposition, now) {
    const position = reposition ? values : motion(flight, flight, now);
    const settings = { ...values, lat: position.lat, lon: position.lon };
    if (Object.keys(limits).some(key => !Number.isFinite(settings[key]) ||
      settings[key] < limits[key][0] || settings[key] > limits[key][1])) return false;
    const irs = reposition || !flight.irs ? null :
      { ...flight.irs, ...motion(flight, flight.irs, now), at: now };
    Object.assign(flight, settings, { heading: normalizeHeading(settings.heading), at: now, irs });
    return true;
  }

  function align(flight, reference, now) {
    flight.irs = reference ? { ...reference, at: now, ready: now + alignmentTime } : null;
  }

  function makeDatabase(points) {
    const index = new Map();
    for (const [name, lat, lon, type] of points) {
      if (!index.has(name)) index.set(name, []);
      index.get(name).push({ name, lat, lon, type });
    }

    function find(name, near, airportOnly = false) {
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

    function resolveRoute(route, fallback) {
      const reference = route.navReference || fallback;
      const origin = find(route.origin, reference, true);
      let near = origin || reference;
      const waypoints = route.legs.map((leg, index) => {
        const isDestination = index === route.legs.length - 1 && leg.name === route.dest;
        const point = find(leg.name, near, isDestination);
        if (point) near = point;
        return { ...leg, point };
      });
      if (route.dest && route.dest !== waypoints[waypoints.length - 1]?.name) {
        waypoints.push({ name: route.dest, point: find(route.dest, near, true), destination: true });
      }
      const destination = route.dest ? waypoints[waypoints.length - 1]?.point : null;
      return { origin, destination, waypoints };
    }

    return { find, resolveRoute };
  }

  function routeProgress(route, activeIndex, fmc, speed, now) {
    const next = route.waypoints[activeIndex];
    const previous = activeIndex === 0 ? route.origin : route.waypoints[activeIndex - 1]?.point;
    const direct = course(fmc, next?.point);
    let remaining = direct?.distance ?? null;
    for (let i = activeIndex + 1; remaining !== null && i < route.waypoints.length; i++) {
      const segment = course(route.waypoints[i - 1].point, route.waypoints[i].point);
      remaining = segment ? remaining + segment.distance : null;
    }
    return {
      next, direct, remaining,
      crossTrack: crossTrack(previous, next?.point, fmc),
      nextEta: eta(direct?.distance, speed, now),
      destinationEta: eta(remaining, speed, now)
    };
  }

  const api = { limits, initialFlight, readFlight, setAircraft, align, makeDatabase, routeProgress };
  if (typeof module === 'object') module.exports = api;
  else root.McduFlight = api;
})(globalThis);
