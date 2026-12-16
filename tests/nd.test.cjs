const assert = require('node:assert/strict');
const test = require('node:test');
const projection = require('../display/nd/projection');
const bus = require('../systems/nd-bus');
const nav = require('../navigation');
const navigator = require('../ui/screen-navigator');
const fqis = require('../systems/fqis');

const at = (lat, lon) => ({ lat, lon });
const center = { x: 200, y: 300, radius: 80 };

test('ND projection uses range as nose-to-arc distance and crosses the dateline and poles', () => {
  const near = { lat: 0, lon: 179.9 };
  assert.equal(projection.polar(80, 0, center, 0, 80).y, 220);
  assert.equal(projection.polar(20, 0, center, 0, 80).y, 280);
  assert.equal(projection.polar(40, 90, center, 90, 80).y, 260);
  const result = projection.project({ lat: 0, lon: -179.9 }, near, center, 90, 20);
  assert.ok(result.distance > 11 && result.distance < 13);
  assert.equal(result.x, center.x);
  assert.ok(result.y < center.y);
  assert.ok(Number.isFinite(projection.project(at(89.99, -63), at(89.99, 110), center, 0, 10).x));
  assert.equal(projection.project(near, null, center, 0, 20), null);
  assert.equal(projection.polar(20, 0, center, 0, 0), null);

  const origin = at(0, -20);
  const project = point => projection.project(point, origin, center, 90, 5);
  assert.match(projection.linePath([at(0, -110), at(0, 60)], project, 5, origin), /L/,
    'a long leg passing near a small display range is visible');
  assert.equal(projection.linePath([at(0, -110), null, at(0, 60)], project, 5, origin), '');
  assert.deepEqual(projection.routePoints({ origin, waypoints: [{ point: near, pathType: 'HEADING' }, { point: origin }] }),
    [origin, null, near, origin]);
});

test('ND range filters spatially indexed records, covers poles, and caps symbol density', () => {
  const wpt = Array.from({ length: 80 }, (_, i) => ['F' + i, 0.0001 * i, -179.9, 'FIX']);
  const catalog = projection.makeIndex({
    airports: [['APX', 0, -179.99, 'APT', 'KJFK'], ['FAR', 5, 5, 'APT']],
    navaids: [['POLAR', 89.97, -170, 'VOR']], waypoints: wpt
  });
  assert.deepEqual(projection.query(catalog, 'ARPT', at(0, 179.99), 5).map(item => item.name), ['KJFK']);
  assert.equal(projection.query(catalog, 'STA', at(89.99, 30), 5)[0].name, 'POLAR');
  assert.equal(projection.query(catalog, 'WPT', at(0, -179.9), 5).length, 22);
  const excluded = new Set(wpt.map(([name, lat, lon]) => projection.pointKey({ name, lat, lon })));
  assert.equal(projection.query(catalog, 'WPT', at(0, -179.9), 5, excluded).length, 0);
  assert.equal(projection.query(catalog, 'WPT', at(0, -179.9), 5, excluded,
    [{ name: 'LOCAL', lat: 0.001, lon: -179.89, kind: 'WPT' }])[0].name, 'LOCAL');
});

test('trend segments have 30/60/90 second endpoints and a training turn rate bends the path', () => {
  const position = at(0, 0);
  for (const [range, count] of [[5, 1], [10, 1], [20, 2], [40, 3], [640, 3]]) {
    const sections = projection.trend(position, 90, 120, 0, range);
    assert.equal(sections.length, count);
    sections.forEach((section, index) => {
      assert.ok(Math.abs(nav.course(position, section.at(-1)).distance - (index + 1)) < 0.0001);
      if (index) assert.deepEqual(section[0], sections[index - 1].at(-1));
    });
  }
  const turning = projection.trend(position, 90, 120, 2, 80).at(-1).at(-1);
  assert.ok(turning.lat < 0);
  assert.deepEqual(projection.trend(position, 90, 0, 0, 20), []);
});

const duplicateRoute = { origin: at(0, 0), waypoints: [
  { name: 'DUPE', point: at(0, 1) }, { name: 'DISCO' }, { name: 'DUPE', point: at(0, 2) }
] };

function fixture() {
  const position = at(0, 0);
  const input = { hardware: { source: 'fmc1', components: { cds: { power: true, validity: true } } },
    snapshot: { position: { ...position, heading: 42, track: 45, speed: 240 },
      channels: { fmc: { fmc1: { validity: true, position, mode: 'GPS ONLY (SIM)' },
        fmc2: { validity: true, position: at(0, 0.2), mode: 'GPS ONLY (SIM)' } } }, signals: { receivers: {} } },
    vertical: { flightPhase: 'DESCENT', distanceToTodNm: 0, profile: { valid: true, verticalDeviationFt: -100 } },
    monitoring: { performance: { lateralAnpNm: 0.1, lateralRnpNm: 0.05 },
      summary: { to: { id: 'DUPE', etaUtc: 17280000, distanceNm: 6 } },
      air: { tasKt: 233, wind: { direction: 12, speed: 10 }} }, now: 0 };
  const route = { reviewRoute: duplicateRoute, reviewKey: '7|ACT|test', reviewActiveIndex: 0,
    revision: 7, activeIndex: 0, review: { revision: '7|ACT|test', index: 0 }, databaseValid: true,
    variationDeg: 5, selectedHeadingTrue: 50, turnRateDegPerSec: 0 };
  const config = bus.initial();
  const transport = bus.transport();
  return { input, route, config, transport,
    frame: (faults = {}, acknowledgement = true) => bus.read(transport, config, input, route, faults, acknowledgement) };
}

test('ND bus separates range, MAP/VTK validity, and RNP alert from the background map', () => {
  const test = fixture();
  const { config, input, frame } = test;
  let display = frame();
  assert.equal(display.sourceFmc, 'fmc1');
  assert.equal(display.headingMagnetic, 37);
  assert.equal(display.trackMagnetic, 40);
  assert.equal(display.orientationTrue, 45);
  assert.equal(display.tasKt, 233);
  assert.equal(display.activePrediction, input.monitoring.summary.to);
  assert.deepEqual(display.alerts, ['UNABLE REQD NAV PERF - RNP']);
  assert.equal(display.mapHidden, false);

  config.rangeNm = 80;
  display = frame({ range: true });
  assert.equal(display.mapHidden, true);
  assert.equal(display.receivedMapRangeNm, 40);
  assert.equal(display.verticalDeviationValid, true);
  assert.ok(display.alerts.includes('MAP RANGE DISAGREE'));
  config.rangeNm = 20;
  assert.equal(frame({}, false).rangeDataValid, false);
  display = frame({ vertical: true });
  assert.equal(display.mapHidden, false);
  assert.equal(display.verticalDeviationValid, false);
  assert.ok(display.alerts.includes('VTK'));
  assert.equal(frame({ mapInvalid: true }).mapDataStatus, 'INVALID');
  assert.equal(frame({ mapNcd: true }).mapDataStatus, 'NCD');
  assert.equal(frame({ mapNcd: true }).mapHidden, true);
  assert.ok(frame({ mapNcd: true }).alerts.includes('MAP'));
  assert.equal(frame().mapHidden, false);
  input.hardware.source = 'fmc2';
  display = frame();
  assert.deepEqual(display.position, at(0, 0.2));
  assert.equal(display.sourceFmc, 'fmc2');
});

test('PLAN keeps an indexed and revision-bound review center separate from active sequencing', () => {
  const { config, route, frame, input } = fixture();
  config.mode = 'PLAN';
  let result = frame();
  assert.equal(result.orientationTrue, 0);
  assert.equal(result.northReference, 'TRUE');
  assert.equal(result.wind, input.monitoring.air.wind);
  assert.equal(result.centeredWaypointId, '7/ACT/0');
  const activePrediction = result.activePrediction;
  route.review = bus.step(route.review, duplicateRoute, route.reviewKey, route.activeIndex);
  input.snapshot.channels.fmc.fmc1.position = at(12, -5);
  result = frame();
  assert.equal(result.centeredWaypointId, '7/ACT/2');
  assert.deepEqual(result.center, at(0, 2));
  assert.notDeepEqual(result.position, result.center);
  assert.equal(result.activePrediction, activePrediction);
  assert.equal(route.activeIndex, 0);
  assert.equal(bus.step(route.review, duplicateRoute, route.reviewKey, 0).index, 0);
  assert.equal(bus.selection(route.review, duplicateRoute, '8|ACT|test', 0), 0);
  assert.equal(bus.reviewMode(config, null), false);
});

test('screen gesture and training fuel use independent thresholds and elapsed simulation time', () => {
  assert.equal(navigator.swipe(-60, 40, 300), 'nd');
  assert.equal(navigator.swipe(79, -7, 385), 'mcdu');
  assert.equal(navigator.swipe(58, 9, 200), null);
  assert.equal(navigator.swipe(73, 50, 200), null);
  assert.equal(navigator.swipe(130, 0, 700), null);
  assert.equal(bus.preferences({ mode: 'PLAN', rangeNm: 640, TERR: true }).rangeNm, 640);
  assert.equal(bus.preferences({ mode: 'INVALID', rangeNm: 3, brightness: 0 }).mode, 'MAP');
  assert.equal(Object.hasOwn(bus.preferences({ brightness: 0 }), 'brightness'), false);
  const inputs = fqis.defaultInputs();
  assert.equal(fqis.consume(inputs, 60000), false);
  inputs.fuelFlowKgPerHour = 900;
  assert.equal(fqis.consume(inputs, 60000), true);
  assert.equal(fqis.read(inputs).weightKg, 4985);
  assert.equal(fqis.consume(inputs, 0), false);
  assert.equal(fqis.consume(inputs, 108000000), true);
  assert.equal(fqis.read(inputs).weightKg, 0);
});
test('ADIRS direction NCD preserves valid air data, ATT heading does not become true track',()=>{
  const {input,route,config,frame}=fixture();
  input.snapshot.adirs={L:{headingValid:false,trackValid:false,irValid:false,adrValid:true,selectedMode:'NAV'}};
  let result=frame();assert.ok(result.alerts.includes('TRK'));assert.equal(result.mapDataStatus,'VALID');assert.equal(result.tasKt,233);assert.equal(result.groundSpeedKt,null);
  config.mode='APP';result=frame();assert.ok(result.alerts.includes('HDG'));
  Object.assign(input.snapshot.adirs.L,{selectedMode:'ATT',actualIrMode:'ATT',headingValid:true,manualHeadingDeg:120,irOutputs:{magneticHeading:120}});
  route.variationDeg=null;result=frame();assert.equal(result.orientationDisplay,120);assert.equal(result.northReference,'MAG');assert.equal(result.orientationTrue,null);assert.equal(result.trackTrue,null);assert.ok(!result.alerts.includes('HDG'));
  config.mode='PLAN';result=frame();assert.ok(result.alerts.includes('TRK'));assert.equal(result.orientationTrue,0);
});
