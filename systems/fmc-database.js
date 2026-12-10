(function (root) {
  'use strict';

  function effectiveTime(value) {
    const match = /^(\d{2})(\d{2})Z\s+(\d{2})\/(\d{2})\/(\d{2})$/.exec(value);
    return match ? Date.UTC(2000 + Number(match[5]), Number(match[3]) - 1, Number(match[4]), Number(match[1]), Number(match[2])) : null;
  }

  function build({ world, terminal, enroute, approach, buildDatabase, buildRadio, lookup, radioDetails }) {
    const empty = { points: [] };
    const noAirportData = { airports: {} };
    const noEnrouteData = { fixes: [], airways: {} };
    const regional = () => ({
      points: world.points.filter(row => row[3] === 'APT' &&
        (approach.airports[row[4]] || terminal.airports[row[6]]?.slice(1).some(items => items.length)))
    });
    const banks = {
      world: { id: 'OURAIRPORTS', from: null, until: null, points: () => world },
      faa: { id: 'FAA ' + approach.cycle, from: effectiveTime(approach.from), until: effectiveTime(approach.until), points: regional },
      missing: { points: () => empty }
    };
    function load(key) {
      const bank = banks[key] || banks.world;
      if (!bank.database) {
        const missing = bank === banks.missing;
        bank.database = buildDatabase(bank.points(), missing ? noAirportData : terminal,
          missing ? noEnrouteData : enroute, missing ? noAirportData : approach, missing ? undefined : lookup);
        bank.radio = buildRadio(bank.database.catalog.navaids, terminal.airports, bank.database.catalog.airports, radioDetails);
      }
      return bank;
    }
    return { banks, load };
  }

  const api = { build, effectiveTime };
  if (typeof module === 'object') module.exports = api;
  else root.McduFmcDatabase = api;
})(globalThis);
