(function (root) {
  'use strict';

  const flight = typeof module === 'object' ? require('../flight.js') : root.McduFlight;

  function build(nav, terminal, enroute, approachData = { airports: {} }) {
    const airports = nav.points.filter(row => row[3] === 'APT');
    const navaids = nav.points.filter(row => row[3] !== 'APT');
    const names = ['runways', 'ils', 'sid', 'star'];
    const catalog = {
      airports, navaids, waypoints: enroute.fixes, airways: enroute.airways,
      approaches: approachData.airports, approachDetails: approachData.navigation || {}
    };
    names.forEach((type, index) => {
      catalog[type] = Object.fromEntries(Object.entries(terminal.airports)
        .filter(([, groups]) => groups[index].length).map(([code, groups]) => [code, groups[index]]));
    });
    return {
      ...flight.makeDatabase([...nav.points, ...enroute.fixes]),
      catalog,
      approachDetails(route, airport) {
        const approaches = catalog.approachDetails[airport?.icao || route?.dest];
        return route?.app && approaches && Object.hasOwn(approaches, route.app) ? approaches[route.app] : null;
      },
      indexAirway(name) {
        return Object.hasOwn(catalog.airways, name) ? catalog.airways[name] : [];
      },
      initialPosition(name, runway, near) {
        const airport = this.find(name, near, true);
        if (!airport) return null;
        if (!runway) return airport;
        const end = catalog.runways[airport.airportRef]?.find(row => row[0] === runway);
        if (!end?.[4]) return null;
        const [lat, lon, alt] = end[4];
        return { lat, lon, alt, track: end[3] };
      }
    };
  }

  const api = { build };
  if (typeof module === 'object') module.exports = api;
  else root.McduDatabase = api;
})(globalThis);
