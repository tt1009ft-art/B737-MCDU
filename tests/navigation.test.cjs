const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const nav = require('../navigation.js');
const flight = require('../flight.js');

const point = (lat, lon) => ({ lat, lon });
const near = (actual, expected, tolerance = 0.02) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`);

test('distance and true bearing use the short path across the antimeridian', () => {
  const result = nav.course(point(0, 179), point(0, -179));
  near(result.distance, 120.08);
  near(result.bearing, 90);
  assert.equal(nav.course(point(0, 0), point(0, 180)).bearing, null);
  assert.equal(nav.course(point(90, 1), point(90, 12)).bearing, null);
  assert.equal(nav.course(null, point(0, 0)), null);
});

test('cross track is signed relative to the programmed segment', () => {
  near(nav.crossTrack(point(0, 0), point(0, 10), point(1, 5)), -60.04);
  near(nav.crossTrack(point(0, 0), point(0, 10), point(-1, 5)), 60.04);
  assert.equal(nav.crossTrack(point(0, 0), point(0, 0), point(-1, 5)), null);
});

test('coordinate editing handles hemisphere and degree/minute boundaries', () => {
  assert.deepEqual(nav.readCoordinate('S4500.0 W12330.0'), point(-45, -123.5));
  assert.deepEqual(nav.coordinateParts(point(89.9999, -179.9999)), ['N9000.0', 'W18000.0']);
  for (const invalid of ['N9060.0E13900.0', 'N9000.1E13900.0', 'N3500.0E18100.0', 'N3500.0E13960.0']) {
    assert.equal(nav.readCoordinate(invalid), null);
  }
  near(nav.advance(point(0, 179), 90, 120.08).lon, -179);
  assert.equal(nav.eta(100, 200, Date.UTC(2026, 11, 10, 23, 45)), '00:15Z');
  assert.equal(nav.eta(100, 0, 0), null);
});

test('changing motion re-anchors both sensors and repositioning clears IRS alignment', () => {
  const aircraft = flight.initialFlight(0);
  const power = { powered: true, fmcAvailable: true };
  const settings = { lat: 0, lon: 179, alt: 2000, heading: 90, speed: 120.08 };
  assert.equal(flight.setAircraft(aircraft, settings, true, 0), true);
  flight.align(aircraft, point(1, 179), 0);
  assert.equal(flight.readFlight(aircraft, 4900, power).irsStatus, 'ALIGNING');
  assert.equal(flight.readFlight(aircraft, 5000, power).source, 'GPS');
  aircraft.gps = false;
  assert.equal(flight.readFlight(aircraft, 5000, power).source, 'IRS');
  assert.equal(flight.readFlight(aircraft, 5000, { ...power, fmcAvailable: false }).source, 'NONE');
  const before = flight.readFlight(aircraft, 3600000, power);
  near(before.position.lon, -179);
  assert.equal(flight.setAircraft(aircraft, { ...settings, speed: 0 }, false, 3600000), true);
  const after = flight.readFlight(aircraft, 7200000, power);
  assert.deepEqual(after.irs, before.irs);
  near(after.position.lon, before.position.lon);
  assert.equal(flight.setAircraft(aircraft, { ...settings, lat: 91 }, true, 7200000), false);
  assert.equal(flight.setAircraft(aircraft, settings, true, 7200000), true);
  assert.equal(flight.readFlight(aircraft, 7200000, power).source, 'NONE');
});

test('route planning resolves repeated identifiers and leaves gaps uncomputed', () => {
  const database = flight.makeDatabase([
    ['START', 0, 0, 'APT'], ['DUP', 10, 10, 'NDB'], ['DUP', 0, 1, 'VOR'],
    ['DEST', 0, 2, 'NDB'], ['DEST', 0, 3, 'APT']
  ]);
  const route = database.resolveRoute({ origin: 'START', dest: 'DEST', legs: [
    { name: 'DUP' }, { name: 'UNKNOWN' }, { name: 'DEST' }
  ] }, point(10, 10));
  assert.equal(route.waypoints[0].point.type, 'VOR');
  assert.equal(route.waypoints[1].point, null);
  assert.equal(route.destination.type, 'APT');
  const progress = flight.routeProgress(route, 0, point(0, 0), 200, 0);
  near(progress.direct.distance, 60.04);
  assert.equal(progress.remaining, null);
  assert.match(progress.nextEta, /Z$/);
  assert.equal(progress.destinationEta, null);
  assert.equal(flight.routeProgress(route, 2, point(0, 0), 200, 0).crossTrack, null);
});

test('ICAO and IATA resolve to the same airport and do not duplicate the final leg', () => {
  const database = flight.makeDatabase([
    ['RJTT', 35.55, 139.78, 'APT', 'RJTT', 'HND'],
    ['KJFK', 40.64, -73.78, 'APT', 'KJFK', 'JFK'],
    ['JFK', 40.63, -73.77, 'VOR']
  ]);
  assert.equal(database.find('JFK', point(40.63, -73.77)).type, 'VOR');
  assert.equal(database.find('JFK', point(40.63, -73.77), true), database.find('KJFK', null, true));
  const route = database.resolveRoute({
    origin: 'HND', dest: 'KJFK', legs: [{ name: 'JFK' }]
  }, point(35.6, 140));
  assert.equal(route.origin.icao, 'RJTT');
  assert.equal(route.destination.iata, 'JFK');
  assert.equal(route.waypoints[0].point, route.destination);
  assert.equal(route.waypoints.length, 1);
});

test('public offline snapshot covers the stated record counts and continents', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(require.resolve('../data/nav-data.js'), 'utf8'), sandbox);
  const data = sandbox.window.MCDU_NAV_DATA;
  const airports = data.points.filter(row => row[3] === 'APT');
  assert.equal(data.airports, airports.length);
  assert.equal(data.icaoAirports, airports.filter(row => row[4]).length);
  assert.equal(data.iataAirports, airports.filter(row => row[5]).length);
  assert.ok(airports.every(row => !row[4] || /^[A-Z]{4}$/.test(row[4])));
  assert.ok(airports.every(row => !row[5] || /^[A-Z]{3}$/.test(row[5])));
  assert.equal(data.navaids, data.points.length - data.airports);
  const database = flight.makeDatabase(data.points);
  const expected = [['RJTT', 'HND'], ['KJFK', 'JFK'], ['EGLL', 'LHR'], ['YSSY', 'SYD'],
    ['FAOR', 'JNB'], ['SBGR', 'GRU'], ['NZAA', 'AKL']];
  for (const [icao, iata] of expected) {
    const airport = database.find(icao, null, true);
    assert.equal(airport?.iata, iata);
    assert.equal(database.find(iata, null, true), airport);
  }
  assert.equal(database.find('OCA', null, true)?.icao, '');
  assert.equal(database.find('OCA', null, true)?.iata, 'OCA');
});

test('worldwide runway ends and FAA terminal records are linked to airport identities', () => {
  const sandbox = { window: {} };
  for (const path of ['../data/nav-data.js', '../data/terminal-data.js']) {
    vm.runInNewContext(fs.readFileSync(require.resolve(path), 'utf8'), sandbox);
  }
  const { MCDU_NAV_DATA, MCDU_TERMINAL_DATA } = sandbox.window;
  const database = flight.makeDatabase(MCDU_NAV_DATA.points);
  const records = MCDU_TERMINAL_DATA.airports;
  const airportRefs = new Set(MCDU_NAV_DATA.points.filter(row => row[3] === 'APT').map(row => String(row[6])));
  const counts = [0, 0, 0, 0];
  for (const [ref, groups] of Object.entries(records)) {
    assert.ok(airportRefs.has(ref));
    groups.forEach((entries, i) => { counts[i] += entries.length; });
  }
  assert.deepEqual(counts, Object.values(MCDU_TERMINAL_DATA.counts));
  const catalog = code => records[database.find(code, null, true).airportRef];
  const [runways, ils, sids, stars] = catalog('JFK');
  assert.ok(runways.some(([name, length]) => name === '04L' && length === 12079));
  assert.ok(ils.some(([runway, localizer, freq]) => runway === '04L' && localizer === 'HIQ' && freq === '110.90'));
  assert.ok(sids.some(([name, ends, transitions]) =>
    name === 'DEEZZ6' && ends.includes('04R') && transitions.includes('CANDR')));
  assert.ok(stars.some(([name, ends]) => name === 'PARCH4' && ends.includes('22L')));
  assert.ok(catalog('SFO')[0].some(([name]) => name === '01L'));
  for (const code of ['HND', 'LHR', 'JNB', 'GRU', 'SYD']) {
    assert.ok(catalog(code)[0].length);
    assert.equal(catalog(code)[1].length, 0);
  }
});
