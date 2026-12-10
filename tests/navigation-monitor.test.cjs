const assert = require('node:assert/strict');
const test = require('node:test');
const nav = require('../navigation');
const flight = require('../flight');
const hardware = require('../systems/hardware');
const radios = require('../systems/radio');
const sensors = require('../systems/navigation-system');
const navPerformance = require('../navigation/navigation-performance');
const predictions = require('../performance/navigation-predictions');
const offset = require('../navigation/lateral-offset');
const air = require('../navigation/air-data');
const plan = require('../systems/flight-plan');
const guidance = require('../systems/guidance');
const profile = require('../guidance/vertical-profile');
const rta = require('../performance/rta');
const acars = require('../systems/acars');

const when = Date.UTC(2026, 11, 9, 23, 55);
const origin = { name:'ORIG', icao:'ORIG', lat:0, lon:0 };
const first = { name:'POINT', lat:0, lon:2 };
const last = { name:'DEST', lat:1, lon:3, icao:'DEST' };
const route = { origin, waypoints:[{ name:'POINT', point:first, constraint:'235/FL230' },
  { name:'DEST', point:last, destination:true }], destination:last };
const source = { lat:0, lon:1, speed:300, alt:12000, track:90 };
const close = (a,b,d = 0.01) => assert.ok(Math.abs(a-b) <= d, `${a} vs ${b}`);

test('D17-24 compares eligible sensor uncertainty with independent range, inhibit and AIR NAV states', () => {
  const position = { lat:0, lon:0, alt:35000, track:90 };
  const dme = [{ id:'DNE', ...nav.advance(position, 45, 10), frequency:115.5 },
    { id:'DSE', ...nav.advance(position, 135, 55), frequency:110.3 }];
  const vor = [{ id:'ABC', ...nav.advance(position, 360, 24.9), frequency:113.9 }];
  const loc = [{ id:'LOC', ...nav.advance(position,90,19.9), bearing:90, frequency:110.5 }];
  const catalog = { dme, vor, loc };
  const check = (options = {}, faults = {}, selection = 'NORMAL', irsStatus = 'NAV') => sensors.estimate({
    aircraft: { position, gps:position, irs:{ lat:0.01,lon:0 }, irsStatus },
    hardware: hardware.read({ power:true, boot:false, ground:false, selector:selection, cdu:'cdu2', faults }),
    catalog, options, drift:{ L:0.9,R:0.7 }, hours:1, corrections:{}, now:when, tuning:{ manual:{L:'ABC'} }
  });
  const nominal = check();
  assert.equal(nominal.mode,'ADIRU/GPS');
  assert.equal(nominal.channels.gps.L.usedForNavigation,true);
  assert.equal(nominal.signals.tunedByFmc,'fmc1');
  assert.equal(nominal.fmc.alt === position.alt,false);
  const noGps = check({ gps:true });
  assert.equal(noGps.channels.gps.R.valid,true);
  assert.equal(noGps.channels.gps.R.inhibited,true);
  assert.equal(noGps.channels.gps.R.usedForNavigation,false);
  assert.equal(noGps.mode,'ADIRU/DME/DME');
  assert.equal(noGps.signals.dmeStatus.filter(sensor => sensor.usedForNavigation).length,2);
  const specific = check({ gps:true, dmeIds:['DSE',null] });
  assert.equal(specific.mode,'ADIRU/DME/VOR');
  assert.equal(specific.signals.dmeStatus.find(sensor => sensor.identifier === 'DSE').valid,true);
  assert.equal(check({ gps:true, loc:true, dmeIds:['DSE',null] }).mode,'ADIRU/DME/VOR');
  assert.equal(check({ gps:true, dme:true, vor:true, loc:true }, {}, 'BOTH ON R').mode,'ADIRU ONLY');
  assert.equal(check({ gps:true }, {}, 'BOTH ON R').signals.tunedByFmc,'fmc2');
  assert.equal(check({ gps:true }, {}, 'NORMAL','ALIGNING').fmc,null);
  const far = radios.observe(position, { dme:[{ id:'OUT', ...nav.advance(position,0,200.2) }], vor:[],loc:[] },
    { power:true, validity:true }, {});
  assert.equal(far.dmeStatus.length,0);
});

test('radio tuning source and DME data, tuning and SSM states are independent', () => {
  const p = { lat:0,lon:0,alt:12000,track:90 };
  const v = { id:'VOR',lat:0.05,lon:0,frequency:114.3 };
  const l = { id:'ILS',lat:0,lon:0.1,bearing:90,frequency:111.5,airportRef:10,runway:'09' };
  const catalog = { dme:[{ ...v,id:'DME' }],vor:[v],loc:[l] };
  const observe = (tuning, status = { power:true, validity:true }) => radios.observe(p,catalog,status,{}, { enabled:true,...tuning },when);
  assert.equal(observe({}).receivers.L.tunedBy,'A');
  assert.equal(observe({ manual:{ L:'VOR' } }).receivers.L.tunedBy,'M');
  assert.equal(observe({ ils:{ airportRef:10,runway:'09' } }).receivers.L.tunedBy,'P');
  assert.equal(observe({ ils:{ airportRef:10,runway:'09' } }, { power:true,validity:false,failure:true }).receivers.L.valid,false);
  const dme = observe({}).dmeStatus[0];
  assert.deepEqual(radios.dmeDisplay(dme),{ identifier:'DME',frequency:114.3,small:false,highlight:false });
  assert.equal(radios.dmeDisplay({ ...dme,usedForNavigation:true }).highlight,true);
  assert.equal(radios.dmeDisplay({ ...dme, valid:false }).small,true);
  assert.equal(radios.dmeDisplay({ ...dme, frequencySsm:'FAIL' }).text,'FAIL');
  assert.equal(radios.dmeDisplay({ ...dme, frequencySsm:'NCD' }).identifier,'');
  assert.equal(radios.dmeDisplay({ ...dme, identifier:null }).frequency,114.3);
});

test('ANP is independent of manual RNP and database minima are selected for each axis', () => {
  const snapshot = { uncertainty:0.8,verticalUncertaintyFt:130,mode:'ADIRU ONLY',fmc:{} };
  const procedure = { lateralRnpNm:1, legs:[{ lateralRnpNm:0.4,verticalRnpFt:200 },{ lateralRnpNm:0.6,verticalRnpFt:90 }] };
  assert.deepEqual(Object.values(navPerformance.defaults),[12,2,1,0.5]);
  const automatic = navPerformance.read(snapshot,'APPROACH',{},procedure);
  assert.equal(automatic.lateralRnpNm,0.4);
  assert.equal(automatic.verticalRnpFt,90);
  assert.equal(automatic.rnpSource,'DATABASE');
  const manual = navPerformance.read(snapshot,'APPROACH',{ rnp:1.2,rnpVertical:200 },procedure);
  assert.equal(manual.rnpSource,'MANUAL');
  assert.equal(manual.verticalRnpSource,'MANUAL');
  assert.equal(manual.lateralAnpNm,automatic.lateralAnpNm);
  assert.equal(manual.verticalAnpFt,automatic.verticalAnpFt);
  assert.equal(automatic.exceeded,true);
  assert.equal(manual.exceeded,false);
  assert.equal(navPerformance.read(snapshot,'CRUISE',{ navRegion:'OCEANIC' },null).lateralRnpNm,12);
  assert.equal(navPerformance.read(snapshot,'APPROACH',{},null).approachLateralRnpNm,null);
});

test('PROGRESS records a passage snapshot and computes route distance rather than direct destination distance', () => {
  const db = { sim:{sequence:0}, waypointHistory:[] };
  const old = { passedAtUtc:when,altitudeFt:24500,headingDeg:51,fuelWeightKg:18000 };
  assert.equal(plan.sequence(db,route,false,old),'');
  assert.equal(db.sim.sequence,1);
  assert.deepEqual(db.waypointHistory[0],{ waypointId:'POINT',...old });
  const estim = (active, next, passage) => predictions.flightProgress({
    route:active, progress:flight.routeProgress(active,next,source,300,when), metrics:profile.routeMetrics(active,next,source),
    sequence:next, position:source, speed:300, now:when, wind:null,
    performance:{ actualFuelWeightKg:15000, grossWeightKg:62000,costIndex:35 }, passage,
    vertical:{ cruise:{ predictedFuelKg:10000 }, profile:{},flightPhase:'CRUISE' }
  });
  const progress = estim(route,0,db.waypointHistory[0]);
  assert.equal(progress.to.id,'POINT');
  assert.equal(progress.next.id,'DEST');
  assert.ok(progress.destination.distanceNm > nav.course(source,last).distance + 5);
  assert.equal(progress.from.fuelWeightKg,18000);
  assert.equal(progress.currentFuelKg,15000);
  assert.equal(progress.destination.predictedFuelKg,10000);
  assert.ok(progress.next.etaUtc > progress.to.etaUtc);
  const broken = { ...route, waypoints:[route.waypoints[0],{ name:'DISCO',kind:'discontinuity' },route.waypoints[1]] };
  assert.equal(estim(broken,0).destination.distanceNm,undefined);
  assert.equal(estim(broken,0).next.etaUtc,undefined);
  const headingRoute = { ...route,waypoints:[{ ...route.waypoints[0],pathType:'HEADING',headingDeg:90 },route.waypoints[1]] };
  const heading = flight.routeProgress(headingRoute,0,{ ...source,lat:0.1 },300,when);
  assert.equal(heading.course,90);
  assert.ok(heading.crossTrack < 0);
  assert.equal(heading.remaining,null);
});

test('wind vectors, ground SAT blanking, airspeed isolation and weather request states', () => {
  const a = air.read({ aircraft:{ altitudeFt:9000, groundSpeedKt:420, ias:250, mach:0.75,
    track:90,wind:{ direction:270,speed:40 } }, airData:{ satC:-10,tasKt:330,casKt:251 },gpsLTrack:90,onGround:true,tat:-2 });
  close(a.windComponents.tailwindKt,40);
  assert.equal(a.displayedSatC,null);
  assert.equal(a.tasKt,330);
  assert.equal(a.casKt,251);
  assert.equal(a.tatC,-2);
  assert.notEqual(a.isaDeviationC,null);
  assert.equal(air.windComponents({ direction:180,speed:20 },90).crosswindFrom,'RIGHT');
  assert.equal(air.windComponents({ direction:0,speed:20 },90).crosswindFrom,'LEFT');
  close(air.windComponents({ direction:90,speed:20 },90).headwindKt,20);
  const state = acars.initial();
  assert.equal(acars.weatherRequest(state,true,['DEST','DEST','ALT'],when),'');
  assert.equal(state.weather.status,'REQUESTED');
  acars.advanceWeather(state,()=>null);
  assert.equal(state.weather.status,'RESPONSE_PENDING');
  acars.advanceWeather(state,id=>id === 'ALT' ? 'TRAINING' : null);
  assert.equal(state.weather.status,'RESPONSE_AVAILABLE');
  assert.deepEqual(state.weather.airports,['DEST','ALT']);
  acars.weatherRequest(state,true,['DEST'],when);
  acars.advanceWeather(state,()=>null);
  acars.advanceWeather(state,()=>null);
  assert.equal(state.weather.status,'FAILED');
});

test('RTA has one UTC target, supports next-day times and bounds arrival and takeoff windows', () => {
  const metrics = profile.routeMetrics(route,0,source);
  const utc = rta.time('0010',when);
  assert.equal(utc,Date.UTC(2026,11,10,0,10));
  assert.equal(rta.time('0010N',Date.UTC(2026,11,9,0,5)),utc);
  assert.equal(rta.time('2460',when),null);
  const target = { waypoint:'POINT',utc };
  const result = rta.predict(target,metrics,when,300,30);
  assert.equal(result.status,'EARLY');
  assert.ok(result.errorSeconds < 0);
  const model = { ias:250,max:255 };
  const airborne = rta.window(result,target,when,300,model,{ min:245 },false);
  assert.ok(airborne.early < airborne.late);
  assert.equal(airborne.recommended,null);
  const departure = rta.window(result,target,when,0,model,{ min:245 },true);
  assert.ok(departure.early <= departure.recommended && departure.recommended <= departure.late);
  assert.equal(rta.predict({ waypoint:'POINT',utc:null },metrics,when,300,30).errorSeconds,null);
});

test('nearest ordering and alternate direct/MISAPP predictions depend on valid public geometry', () => {
  const airports = [['A',1,0],['B',0,0.5],['C',0,0.1],['BAD',NaN,0],['D',0,3],['E',5,1],['F',2,0]];
  assert.deepEqual(predictions.nearest(origin,airports).map(item=>item.name), ['C','B','A','F','D']);
  const alt = { id:'POINT', point:first, type:'WAYPOINT', via:'DIRECT' };
  const context = { position:source,destination:last,routeRemaining:200,now:when,wind:null,speed:300,
    performance:{ grossWeightKg:62000,actualFuelWeightKg:15000,costIndex:30 } };
  const direct = predictions.alternate({ ...context,target:alt });
  close(direct.distanceNm,60.04);
  const missing = predictions.alternate({ ...context,target:{ ...alt,via:'MISAPP' } });
  assert.equal(missing.predictionValid,false);
  assert.ok(missing.destinationToAlternateNm > 80);
  const available = predictions.alternate({ ...context,target:{ ...alt,via:'MISAPP' },
    procedure:{ missedLegs:[{ lat:1.3,lon:3.4 },{ lat:1.5,lon:3.2 }] } });
  assert.equal(available.predictionValid,true);
  assert.ok(available.distanceNm > 290);
  assert.notEqual(available.predictedFuelKg,15000);
});

test('offset geometry is spherical, rejects invalid legs and activates only on a matching EXEC revision', () => {
  for (const [input,n] of [['L0.1',1],['R99.9',999]]) assert.equal(offset.parse(input).distanceTenthsNm,n);
  for (const input of ['R0','L100','R10.05','10','R-1']) assert.equal(offset.parse(input),null);
  const draft = { ...offset.parse('R10.0'), startWaypointId:'ORIG',endWaypointId:'POINT' };
  const geometry = offset.build(draft,route);
  const left = offset.build({ ...draft,direction:'LEFT' },route);
  close(nav.course(origin, geometry.paths[0].vertices[0]).distance,10);
  assert.ok(geometry.paths[0].vertices[0].lat < 0 && left.paths[0].vertices[0].lat > 0);
  const invalid = offset.build(draft, { ...route,waypoints:[{ ...route.waypoints[0],pathType:'HEADING' },route.waypoints[1]] });
  assert.equal(invalid.error,'NO OFFSET AT LEG POINT');
  assert.equal(offset.checkWaypoint(route,'MISSING',0,false),'INVALID ENTRY');
  assert.equal(offset.checkWaypoint(route,'KLAX',0,true),'NOT IN FLIGHT PLAN');
  const committed = { ...draft,...geometry,sourceRouteRevision:3 };
  const pending = offset.state(null,draft,{ offset:draft },3,0,route);
  assert.equal(pending.status,'EXEC_PENDING');
  assert.equal(pending.ofstAnnunciator,false);
  assert.ok(pending.pendingGeometry.length > 2);
  const active = offset.state(committed,null,{},3,0,route);
  assert.equal(active.ofstAnnunciator,true);
  assert.ok(offset.reference(active.active,0,source));
  assert.equal(offset.state(committed,null,{},4,0,route).ofstAnnunciator,false);
  assert.equal(offset.state(committed,null,{},3,1,route).ofstAnnunciator,false);
  assert.deepEqual(active.originalGeometry,[origin,first,last]);
  const sample = flight.routeProgress(route,0,source,300,when);
  const ref = offset.reference(committed,0,source);
  const commands = guidance.evaluate({}, { lnav:true }, { progress:sample,fmcPosition:source,speed:300,offsetReference:ref });
  assert.equal(commands.crossTrack,ref.crossTrack);
  assert.equal(commands.desiredTrack,ref.desiredTrack);
});
