(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const copy = value => JSON.parse(JSON.stringify(value));
  const navigation = window.McduNavigation;
  const flight = window.McduFlight;
  const navigationData = window.MCDU_NAV_DATA;
  const terminalData = window.MCDU_TERMINAL_DATA;
  const referenceData = window.McduReferenceData;
  const approachModel = window.McduApproach;
  const holding = window.McduHolding;
  const fixReference = window.McduFixReference;
  const messageManager = window.McduMessages;
  const fmcData = window.McduFmcDatabase.build({
    world: navigationData, terminal: terminalData, enroute: window.MCDU_ENROUTE_DATA,
    approach: window.MCDU_APPROACH_DATA, buildDatabase: window.McduDatabase.build, buildRadio: window.McduRadio.catalog, radioDetails: window.MCDU_RADIO_DETAILS,
    lookup: (name, airportOnly) => referenceData.point(db.navLayers, name, airportOnly)
  });
  let { database, radio } = fmcData.load('world');
  const ident = window.McduIdent;
  const preflight = window.McduPreflight;
  const pad = window.McduScratchpad;
  const lskEngine = window.McduLsk;
  const pageSpec = window.MCDU_PAGE_SPEC;
  const gates = new Map();
  const clock = window.McduClock;
  const hardware = window.McduHardware;
  const maintenance = window.McduMaintenance;
  const printer = window.McduPrinter;
  const adirs = window.McduAdirs;
  let atisManager;
  const recorder = window.McduAcms;
  const acmsPages = window.McduAcmsPages;
  const maintBite = window.McduMaintenanceBite;
  const maintPages = window.McduMaintPages;
  const isAcms = page => Object.hasOwn(acmsPages.maps, page);
  let printerPanel, adirsPanel;
  const faultInjection = window.McduFaultInjection;
  const plan = window.McduFlightPlan;
  const registry = window.McduPageRegistry;
  const navPages = window.McduNavigationPages;
  const perfEngine = window.McduPerformance;
  const perfState = window.McduPerfState;
  const fqis = window.McduFqis;
  const acars = window.McduAcars;
  const datalink = window.McduDatalink;
  const aoc = window.McduAoc;
  const acarsPages = window.McduAcarsPages;
  const subsystem = window.McduSubsystem;
  const isAcars = page => Object.hasOwn(acarsPages.maps, page);
  let uplinkLoading = null;
  const takeoff = window.McduTakeoff;
  const verticalPerf = window.McduVerticalPerformance;
  const verticalNav = window.McduVerticalNavigation;
  const navigationMonitor = window.McduNavigationMonitor;
  const navigationPredictions = window.McduNavigationPredictions;
  const offsetEngine = window.McduOffset;
  const rtaEngine = window.McduRta;
  const trainingStorage = window.McduTrainingStorage;
  const ndBus = window.McduNdBus;
  const navRadio = window.McduNavRadio;
  const efisModel = window.McduEfisState;
  let radioRuntime = navRadio.runtime();
  let navPanel;
  let brightnessPanel;
  let ndReview = ndBus.review();
  let ndTransport = ndBus.transport();
  let screenNavigator;
  let ndRenderer;
  let efisControls;
  let fuelSample = null;
  let messages = messageManager.create();
  const freshCdu = (id = cduId) => ({ page: 'MENU', pad: pad.create(messages, id), sub: '', subsystem: subsystem.initial(), acars: aoc.initial(), acmsUI: acmsPages.initial(), result: '', leg: 0, route: 0, catalog: 0 });
  let cduId = 'cdu';
  let cdus = { cdu: freshCdu('cdu'), cdu2: freshCdu('cdu2') };
  const cdu = () => cdus[cduId];
  let power = true;
  let boot = false;
  let bootTimer = 0;
  let biteTimer = 0;
  let panel;
  let lastCalculated = {};
  let startupTests = {};
  let guidanceState = { lnav: 'OFF', vnav: 'OFF' };
  let verticalRuntime = verticalNav.runtime();
  let verticalControls;

  function initialState(wall = Date.now()) {
    return {
      sim: flight.initialFlight(wall), clock: clock.create(wall),
      initial: { legs: [] }, active: null, draft: null, pending: {},
      perf: perfState.initial(), aircraftInputs: fqis.defaultInputs(), perfAcars: { ...acars.initial(), link: datalink.initial() },
      perfConfig: { ...perfState.config }, pos: {}, hold: {}, fix: {}, history: [], logs: [],
      faults: {}, drift: { L: 0, R: 0 }, options: {}, corrections: {}, settings: {},
      navBanks: ident.bankState(), fmcClocks: {}, customer: { acars: true },
      reference: {}, companyRoutes: {}, requests: { lnav: false, vnav: false },
      routeRevision: 0, waypointHistory: [], navReview: navigationMonitor.initial(),
      offsetDraft: null, offsetActive: null, verticalPlan: verticalPerf.initial(), verticalAircraft: verticalNav.aircraftInputs(),
      mcp: verticalNav.initialMcp(), cduStyle: 'DOMESTIC', approach: approachModel.initial(),
      navLayers: referenceData.initial(), holding: holding.initial(), fixInfo: [fixReference.initial(), fixReference.initial()],
      nextFixId: 1, efis: ndBus.initial(), ndLight: { brightness: 100 },
      navRadio: window.McduNavRadio.initial(), printer: printer.initial(), adirs: { ...adirs.initial(), isdu: window.McduIsdu.initial() }, acms: recorder.initial(), maint: maintBite.initial(), maintTraining: { hydraulic: false, apEngaged: false, enginesStopped: true }, atisMockTraining: false, atisSummaryTraining:false
    };
  }

  let db = initialState();
  const storageSession = trainingStorage.open(() => localStorage, db);
  let hadVerticalPlan = false;
  let hadFixInfo = false;
  let hadStoredEfis = false;
  let storedNdLight, storedAdirs;
  {
    const stored = storageSession.stored;
    storedAdirs = stored?.adirs;
    hadVerticalPlan = !!stored?.verticalPlan;
    hadFixInfo = !!stored?.fixInfo;
    hadStoredEfis = !!stored?.efis;
    storedNdLight = stored?.ndLight?.brightness ?? stored?.efis?.brightness;
    if (stored) db = { ...db, ...stored, sim: { ...db.sim, ...stored.sim },
      drift: { ...db.drift, ...stored.drift }, clock: { ...db.clock, ...stored.clock }, draft: null, pending: {} };
  }
  if (Number.isFinite(storedNdLight)) db.ndLight.brightness = Math.max(15, Math.min(100, storedNdLight));
  db.navRadio = navRadio.preferences(db.navRadio);
  db.printer = { ...printer.initial(), ...db.printer };
  const migrationNow=clock.now(db.clock,Date.now());
  const legacyIrs=flight.readFlight(db.sim,migrationNow,{powered:true,fmcAvailable:true});
  db.adirs=adirs.restore(storedAdirs,{now:migrationNow,fix:legacyIrs.irs,entry:db.sim.irs});
  db.adirs.isdu=window.McduIsdu.restore(db.adirs.isdu);
  db.sim.irs=null;

  db.acms = recorder.restore(db.acms);
  db.maint = { ...maintBite.initial(), ...db.maint };
  db.efis = ndBus.preferences(hadStoredEfis ? db.efis : { rangeNm: db.settings.ndDefaultRange });
  db.perf = perfState.migrate(db.perf);
  db.perfAcars = { ...acars.initial(), ...db.perfAcars, link: datalink.restore(db.perfAcars?.link) };
  datalink.purgeExpiredSummaries(db.perfAcars.link,Date.now());
  const acarsState = () => db.perfAcars.link;
  const acarsPower = () => db.customer.acars && power && !boot &&
    (physical().components.electricalL.validity || physical().components.electricalR.validity) && !failed('acarsMu');
  const datalinkBlocked = () => datalink.inhibit(acarsState(), acarsPower());
  const datalinkMessage = () => datalink.inactive(acarsState(), Date.now(), cduId, acarsPower());
  const transferInProgress = () => uplinkLoading && Date.now() < uplinkLoading.until;
  const uplinkValue = kind => db.perfAcars[kind];
  const windDescent = system => ['DESCENT','CRUISE_DESCENT','APPROACH'].includes(system.vertical.flightPhase);
  const windAvailable = (system, target) => Number.isFinite(system.performance.cruiseAltitudeFt) &&
    !!system.resolved?.waypoints.some(leg => leg.point) && (target === 'DES' || !windDescent(system));
  const acarsRouteAllowed = () => db.customer.acars && configuredComm();
  db.holding.flying = null;
  if (!hadFixInfo && db.fix?.name) {
    const legacyFix = database.findPermanent(db.fix.name, db.sim);
    if (legacyFix) db.fixInfo[0].fix = legacyFix;
    const legacyRadial = fixReference.parse(db.fix.rad || '');
    if (legacyRadial) db.fixInfo[0].entries[0] = legacyRadial;
  }
  if (!hadVerticalPlan) db.verticalPlan = verticalPerf.initial(db.perf.speedTargets);
  function refreshBank() {
    const wanted = failed('navDatabase') ? 'missing' : db.navBanks.active;
    ({ database, radio } = fmcData.load(wanted));
  }

  function save() {
    storageSession.save(db);
    const status = $('training-storage-status');
    if (status.textContent !== storageSession.warning) status.textContent = storageSession.warning;
  }

  const simTime = () => clock.now(db.clock, Date.now());
  function accountFuel(now = simTime()) {
    const elapsed = fuelSample === null ? 0 : now - fuelSample;
    fuelSample = now;
    const before = db.aircraftInputs.fuelKg;
    const changed = power && fqis.consume(db.aircraftInputs, elapsed);
    if(changed && before>0 && db.aircraftInputs.tanks && Object.values(db.aircraftInputs.tanks).every(Number.isFinite)) {
      for (const key of Object.keys(db.aircraftInputs.tanks)) db.aircraftInputs.tanks[key] *= db.aircraftInputs.fuelKg/before;
    }
    return changed;
  }
  function log(message) {
    db.logs.unshift(new Date(simTime()).toISOString() + ' ' + message);
    db.logs = db.logs.slice(0, 40);
  }

  const R = () => plan.route(db);
  const ground = () => $('ground').value === 'ground';
  const fault = () => $('fault').value;
  const failed = id => hardware.failed(db.faults, id, fault());
  const primary = () => hardware.sources($('source').value).primary;
  const physical = () => hardware.read({
    power, boot, faults: db.faults, selector: $('source').value, cdu: cduId, legacy: fault(), ground: ground()
  });
  const available = () => physical().components[primary()].validity;
  const syncFmcAlerts = state => {
    const selected = state.components[state.routing.primary];
    const active = !state.boot && selected.power;
    const alerts = [
      ['single-fmc', state.singleFmc, 'SINGLE FMC OPERATION', 'ADVISORY'],
      ['invalid-program', active && selected.programInvalid && !selected.failure, 'OP PROGRAM INVALID', 'ALERTING']
    ];
    for (const [id, enabled, text, category] of alerts) {
      const conditionId = id + '-' + state.routing.primary;
      messageManager.resolve(messages, id + '-' + state.routing.secondary);
      if (enabled) messageManager.add(messages, { text, category, conditionId,
        createdAtUtc: simTime(), sourceFmc: state.routing.primary });
      else messageManager.resolve(messages, conditionId);
    }
    messageManager.resolve(messages, 'fmc-unavailable-' + state.routing.secondary);
    if (!active || selected.validity) messageManager.resolve(messages, 'fmc-unavailable-' + state.routing.primary);
  };
  const live = () => physical().components[cduId].validity;
  const notify = (text, kind = 'ERROR', category = kind, policy = {}) =>
    pad.message(cdu().pad, text, kind, category, { createdAtUtc: simTime(), sourceFmc: primary(), ...policy });
  const configuredComm = () => db.cduStyle === 'INTERNATIONAL' && db.customer.acars;
  const syncPinMessage = () => {
    if (power && !boot && (failed('airframePin') || failed('enginePin'))) {
      messageManager.add(messages, { code: 'PROGRAM_PIN_ERROR', text: 'PROGRAM PIN ERROR',
        conditionId: 'pin-parity', category: 'ALERTING', createdAtUtc: simTime(), verification: 'DOCUMENTED' });
    } else messageManager.resolve(messages, 'pin-parity');
  };
  const findAirport = (name, position) => database.find(name, position, true);
  const activeBank = () => !failed('navDatabase') ? fmcData.banks[db.navBanks.active] : null;
  refreshBank();
  if (db.settings.alternate && !db.navReview.alternates.some(Boolean)) {
    const id = db.settings.alternate;
    db.navReview.alternates[0] = navigationMonitor.alternateEntry(id, database, db.sim) ||
      { id, type: 'AIRPORT', point: null, via: 'DIRECT' };
  }
  db.offsetDraft = null;

  const F = (label, obj, key, blank = '-----', type = 'text') => ({ label, obj, key, blank, type });
  const T = (label, v) => ({ label, v });
  const L = (v, to) => ({ v, to });
  const A = (v, action, arg) => ({ v, action, arg });
  const P = (...rows) => Array.from({ length: 6 }, (_, i) => rows[i] || []);
  const cells = { F, T, L, A, P };
  const encoded = point => point ? navigation.coordinateParts(point).join('') : '';

  function readAircraft(now = simTime(), state = physical()) {
    const aircraft = flight.readFlight(db.sim, now, { powered: power, fmcAvailable: true });
    const irUnits = adirs.read(db.adirs, { position: aircraft.position, now, hardware: state, faults: db.faults,
      power, onGround:ground() });
    for(const side of adirs.sides){const unit=irUnits[side], pos=aircraft.position;
      const tas=db.navReview.air.tasKt,rad=Math.PI/180;
      const windEast=Number.isFinite(tas)?pos.speed*Math.sin(pos.track*rad)-tas*Math.sin(pos.heading*rad):null;
      const windNorth=Number.isFinite(tas)?pos.speed*Math.cos(pos.track*rad)-tas*Math.cos(pos.heading*rad):null;
      const calculatedWind=unit.irValid&&unit.adrValid&&windEast!==null?{speed:Math.hypot(windEast,windNorth),direction:Math.hypot(windEast,windNorth)>.001?navigation.normalizeHeading(Math.atan2(-windEast,-windNorth)/rad):null}:null;
      unit.irOutputs={ pitch:unit.attitudeValid?db.adirs.trainingAttitude.pitchDeg:null,roll:unit.attitudeValid?db.adirs.trainingAttitude.rollDeg:null,yaw:null,latitude:unit.position?.lat??null,longitude:unit.position?.lon??null,
        trueHeading:unit.irValid?pos.heading:null,magneticHeading:unit.actualIrMode==='ATT'&&unit.headingValid?unit.manualHeadingDeg:null,
        trackAngle:unit.trackValid?pos.track:null,groundSpeed:unit.irValid?pos.speed:null,inertialAltitude:unit.irValid?pos.alt:null,
        verticalSpeed:unit.irValid?pos.verticalSpeed:null,velocity:unit.irValid?pos.speed:null,windDirection:calculatedWind?.direction??null,windSpeed:calculatedWind?.speed??null,angularRate:null,linearAcceleration:unit.attitudeValid?db.adirs.trainingAttitude.verticalAccelerationG:null,driftAngle:unit.irValid?((pos.track-pos.heading+540)%360)-180:null,flightPathAngle:unit.irValid&&pos.speed>0?Math.atan2(pos.verticalSpeed,pos.speed*6076.12/60)*180/Math.PI:null };
      const surface = ground() ? db.recordedWeather?.weather : null;
      const pressure = surface?.qnhHpa??(Number.isFinite(surface?.altimeterInHg)?surface.altimeterInHg*33.8638866667:db.verticalAircraft.actualPressureHpa);
      unit.adrOutputs={altitude:unit.adrValid?pos.alt:null,actualAtmosphericPressureHpa:unit.adrValid?pressure??null:null,pressureAltitude:unit.adrValid&&Number.isFinite(pressure)?pos.alt+(1013.25-pressure)*27:null,altitudeRate:unit.adrValid?pos.verticalSpeed:null,
        cas:unit.adrValid?db.navReview.air.casKt??null:null,mach:unit.adrValid?db.verticalAircraft.mach??null:null,
        tas:unit.adrValid?db.navReview.air.tasKt??null:null,sat:unit.adrValid?db.navReview.air.satC??null:null,
        baroCorrectedAltitude:unit.adrValid&&Number.isFinite(pressure)?efisModel.displayState(db.efis,{actualAltitudeFt:pos.alt,actualPressureHpa:pressure}).correctedAltitudeFt??null:null,
        baroSettingHpa:unit.adrValid?efisModel.displayState(db.efis,{}).effectivePressureHpa:null,maximumAllowableAirspeed:null,tat:unit.adrValid?db.aircraftInputs.actualOatC:null,impactPressure:null,staticPressure:null,totalPressure:null};
    }
    aircraft.adirs = irUnits;
    const snapshot = window.McduNavSystem.estimate({
      aircraft, hardware: state, catalog: radio, options: db.options, drift: db.drift,
      hours: db.sim.irs ? Math.max(0, now - (db.sim.irs.driftAt ?? db.sim.irs.ready)) / 3600000 : 0,
      corrections: db.corrections, now, tuning: { manual: db.navReview.manualRadio,
        frequencies: Object.fromEntries(navRadio.sides.map(side => [side, db.navRadio[side].manual ? db.navRadio[side].activeKHz : null])),
        adfKHz: db.settings.adfKHz,
        onGround: ground(),
        ils: db.active?.arrRwy && /\bILS\b/.test(db.active?.app || '') ? {
          airportRef: database.find(db.active.dest, aircraft.position, true)?.airportRef, runway: db.active.arrRwy
        } : null }
    });
    for(const side of adirs.sides){
      const unit=irUnits[side],channel=snapshot.channels.adiru[side];
      if(unit.positionValid&&channel.position){
        unit.position=channel.position;unit.calculatedLatitude=channel.position.lat;unit.calculatedLongitude=channel.position.lon;
        unit.irOutputs.latitude=channel.position.lat;unit.irOutputs.longitude=channel.position.lon;
      }
      const signal=(key,value,source)=>({source:source+' '+side,sourceSide:side,sourceKind:'SIMULATED_'+source,value,unit:({latitude:'deg',longitude:'deg',trueHeading:'deg',magneticHeading:'deg',trackAngle:'deg',groundSpeed:'kt',altitude:'ft',baroCorrectedAltitude:'ft',verticalSpeed:'ft/min',cas:'kt',tas:'kt',sat:'C',tat:'C',pitch:'deg',roll:'deg',yaw:'deg',windDirection:'deg',windSpeed:'kt',linearAcceleration:'g',driftAngle:'deg',flightPathAngle:'deg',inertialAltitude:'ft',pressureAltitude:'ft',altitudeRate:'ft/min',velocity:'kt',mach:'ratio',baroSettingHpa:'hPa',actualAtmosphericPressureHpa:'hPa'})[key]||null,validity:value==null?(unit.powerSource!=='NONE'&&(source==='IR'?unit.irFailure:!unit.adrValid)?'FAIL':'NCD'):'VALID',timestamp:now});
      unit.outputBus={IR:Object.fromEntries(Object.entries(unit.irOutputs).map(([key,value])=>[key,signal(key,value,'IR')])),ADR:Object.fromEntries(Object.entries(unit.adrOutputs).map(([key,value])=>[key,signal(key,value,'ADR')]))};
    }
    const adirsSystem=adirs.outputs(db.adirs,irUnits,{L:state.components.gpsL.failure,R:state.components.gpsR.failure});
    const isdu=window.McduIsdu;
    isdu.synchronize(db.adirs.isdu,adirsSystem.isduPowered,{test:v=>adirs.testDiscrete(db.adirs,v,now)});
    if(db.adirs.isdu.mode==='TEST'&&db.adirs.isdu.testSent&&adirs.sides.some(side=>irUnits[side].powerSource!=='NONE'&&!irUnits[side].irFailure&&!db.adirs[side].isduTestRequested))adirs.testDiscrete(db.adirs,true,now);
    return { ...snapshot, adirs: irUnits, adirsSystem, gpsEnabled: db.sim.gps, autoTrack: db.sim.track === null,
      simTime: now, rate: db.clock.rate, paused: db.clock.paused };
  }

  function readSystem() {
    const now = simTime();
    const state = physical();
    const snapshot = readAircraft(now, state);
    const gpsClockValid = Object.values(snapshot.channels.gps).some(channel => channel.valid);
    const fmcClock = ident.fmcTime(now, gpsClockValid, db.fmcClocks[state.source]);
    if (gpsClockValid) db.fmcClocks = {};
    for (const [id, item] of Object.entries(snapshot.channels.fmc)) {
      if (item.position) lastCalculated[id] = item.position;
    }
    const resolved = db.active ? database.resolveRoute(db.active, snapshot.position) : null;
    const progress = resolved ? flight.routeProgress(resolved, db.sim.sequence, snapshot.fmc, snapshot.position.speed, now) : null;
    const perfRoute = db.active || db.initial;
    const path = resolved || database.resolveRoute(perfRoute, snapshot.position);
    const distance = navigation.course(path.origin, path.destination);
    const runway = path.origin && database.catalog.runways[path.origin.airportRef]
      ?.find(row => row[0] === perfRoute.rwy);
    const perfEnv = {
      config: db.perfConfig, fqis: fqis.read({...db.aircraftInputs,actualOatC:ground()&&Number.isFinite(db.recordedWeather?.weather?.temperatureC)?db.recordedWeather.weather.temperatureC:db.aircraftInputs.actualOatC,fuelValid:db.aircraftInputs.fuelValid&&!failed('fqis')}), onGround: ground(),
      altitudeFt: snapshot.position.alt, route: perfRoute, engineOut: db.aircraftInputs.engineOut,
      runway: perfRoute.rwy ? { id: perfRoute.rwy, airport: path.origin?.airportRef, heading: runway?.[3] } : null,
      routeDistance: distance?.distance, routeBearing: distance?.bearing,
      positionComplete: !!snapshot.fmc && !!db.pos.irs,
      page: cdu().page
    };
    const aircraft = {
      ...db.verticalAircraft, ...snapshot.position, ...(ground() && Number.isFinite(db.recordedWeather?.weather?.windDirectionDeg) && Number.isFinite(db.recordedWeather?.weather?.windSpeedKt) ? {wind:{direction:db.recordedWeather.weather.windDirectionDeg,speed:db.recordedWeather.weather.windSpeedKt}} : {}), groundSpeedKt: snapshot.position.speed,
      altitudeFt: snapshot.position.alt, verticalSpeedFpm: snapshot.position.verticalSpeed, onGround: ground(),
      grossWeightKg: null, fuelWeightKg: perfEnv.fqis.weightKg, oatC: perfEnv.fqis.oatC,
      engineOut: db.aircraftInputs.engineOut,
      engineN1: { L: db.aircraftInputs.actualEngine1N1, R: db.aircraftInputs.actualEngine2N1 }
    };
    const arrival = (route, resolvedRoute) => route?.arrRwy
      ? database.initialPosition(route.dest, route.arrRwy, resolvedRoute?.destination || snapshot.position) : null;
    const arrivalRunway = arrival(db.active, resolved);
    const departureElevationFt = perfRoute.rwy
      ? database.initialPosition(perfRoute.origin, perfRoute.rwy, path.origin)?.alt : null;
    const prepareVertical = (route, runway, sequence, position = snapshot.fmc) => verticalNav.prepare({
      plan: db.verticalPlan, runtime: verticalRuntime, mcp: db.mcp, aircraft, position,
      route, runway, sequence, departureElevationFt, activeCruiseFt: db.perf.cruiseAltitudeFt,
      uploaded: route === resolved && uploadedWinds(fmcClock.utc, sequence, route)
    });
    const prepared = prepareVertical(resolved, arrivalRunway, db.sim.sequence);
    const thrustPhase = prepared.flightPhase === 'GO_AROUND' ? 'GA' : prepared.phasePage;
    const performance = perfEngine.read(db.perf, thrustPhase, progress?.next, perfEnv);
    aircraft.grossWeightKg = performance.grossWeightKg;
    let modification = null;
    if (db.draft) {
      const modified = database.resolveRoute(db.draft, snapshot.position);
      const pending = prepareVertical(modified, arrival(db.draft, modified), db.sim.sequence);
      modification = { metrics: pending.metrics, endFt: pending.endFt, source: pending.endSource, angle: pending.angle };
    }
    const verticalInputs = {
      preparation: prepared, flightRuntime: verticalRuntime, plan: db.verticalPlan, activePerf: performance,
      storedPerf: db.perf, aircraft, mcp: db.mcp, now: fmcClock.utc, routeRevision: db.routeRevision,
      constraint: perfEngine.constraint, adiru: { mode: snapshot.irsStatus,
        valid: Object.values(snapshot.channels.adiru).some(channel => channel.validity) },
      fmcValid: state.components[state.routing.dfcs].validity && state.components.fcc.validity, perfDatabaseValid: ident.modelVisible(failed),
      armed: db.requests.vnav, modified: modification
    };
    const { model: vertical, guidanceInputs } = verticalNav.read(verticalInputs);
    vertical.actual = aircraft;
    vertical.lastInputEvent = verticalRuntime.lastInputEvent ?? null;
    verticalRuntime.phase = vertical.flightPhase;
    const modifiedRoute = db.draft ? database.resolveRoute(db.draft, snapshot.position) : resolved;
    const offsetStatus = offsetEngine.state(db.offsetActive, db.offsetDraft, db.pending, db.routeRevision,
      db.sim.sequence, resolved, modifiedRoute);
    const offsetReference = offsetEngine.reference(offsetStatus.active, db.sim.sequence, snapshot.fmc);
    const holdReference = holding.reference(db.holding, snapshot.fmc, db.routeRevision);
    const guidance = window.McduGuidance.evaluate(guidanceState, db.requests, {
      progress, fmcPosition: snapshot.fmc, speed: snapshot.position.speed, offsetReference, holdReference,
      fccAvailable: state.components.fcc.validity, verticalInput: guidanceInputs
    });
    guidanceState = guidance;
    verticalRuntime.capture = guidance.vertical.capture;
    guidance.position = snapshot.fmc;
    guidance.offsetGeometry = offsetStatus.active?.geometry ?? null;
    guidance.pendingOffsetGeometry = offsetStatus.pendingGeometry;
    guidance.originalRouteGeometry = offsetStatus.originalGeometry;
    guidance.offsetReference = offsetReference;
    guidance.holdGeometry = db.holding.flying?.hold.revision === db.routeRevision ? db.holding.flying.path : null;
    guidance.flightPlanPath = resolved?.waypoints.map(item => item.point) ?? [];
    guidance.profilePoints = [vertical.profile.topOfClimb, vertical.profile.topOfDescent, vertical.profile.endOfDescent,
      vertical.profile.stepPoint, ...vertical.profile.constraints].filter(Boolean);
    guidance.lastFccRequest = verticalRuntime.lastFccRequest ?? null;
    const monitoring = navigationMonitor.read({ snapshot, vertical, aircraft, progress, resolved, prepared, performance, flight: db.sim,
      now, clockUtc: fmcClock.utc, settings: db.settings, review: db.navReview, database, route: db.active,
      passage: db.waypointHistory.at(-1), constraint: perfEngine.constraint, rtaLimits: db.perf.phaseLimits[vertical.phasePage] });
    monitoring.rtaSchedule = verticalPerf.schedule({ ...db.verticalPlan, selected: { ...db.verticalPlan.selected,
      [vertical.phasePage]: 'RTA' } }, vertical.phasePage, performance, aircraft.altitudeFt,
      db.perf.phaseLimits[vertical.phasePage], perfEngine.constraint(progress?.next?.constraint), vertical.rta);
    // The FO display reads its own FMC in NORMAL. When it is displaying a
    // different solution, project the common route and forecast from that solution.
    let ndData = { vertical, monitoring };
    const ndSource = state.routing.nd[db.efis.side];
    if (ndSource !== state.source && screenNavigator?.active() === 'nd') {
      const channel = snapshot.channels.fmc[ndSource];
      const ndSnapshot = { ...snapshot, fmc: channel.position, mode: channel.mode,
        uncertainty: channel.uncertainty, verticalUncertaintyFt: channel.verticalUncertaintyFt };
      const ndClock = ident.fmcTime(now, gpsClockValid, db.fmcClocks[ndSource]);
      const ndPrepared = prepareVertical(resolved, arrivalRunway, db.sim.sequence, channel.position);
      const ndVertical = verticalNav.read({ ...verticalInputs, preparation: ndPrepared,
        flightRuntime: { ...verticalRuntime }, now: ndClock.utc, fmcValid: channel.validity, modified: null }).model;
      ndVertical.actual = aircraft;
      const ndProgress = resolved ? flight.routeProgress(resolved, db.sim.sequence, channel.position, snapshot.position.speed, now) : null;
      const ndMonitoring = navigationMonitor.read({ snapshot: ndSnapshot, vertical: ndVertical, aircraft, progress: ndProgress,
        resolved, prepared: ndPrepared, performance, flight: db.sim, now, clockUtc: ndClock.utc, settings: db.settings,
        review: db.navReview, database, route: db.active, passage: db.waypointHistory.at(-1), constraint: perfEngine.constraint,
        rtaLimits: db.perf.phaseLimits[ndVertical.phasePage] });
      ndData = { vertical: ndVertical, monitoring: ndMonitoring };
    }
    const completion = preflight.completion(db, {
      position: snapshot.fmc, navigationReady: !!activeBank(), performanceReady: ident.modelVisible(failed),
      performanceComplete: performance.perfInitComplete
    });
    const approach = approachModel.read(db.approach, { performance, route: db.active, resolved, database,
      prediction: { fuelKg: monitoring.summary.destination?.predictedFuelKg }, perfValid: ident.modelVisible(failed),
      aircraft, guidance, glideslopeActive: db.mcp.operative && db.mcp.glideslope });
    guidance.approach = approach;
    const fixContext = { route: resolved, sequence: db.sim.sequence, position: snapshot.fmc, now: fmcClock.utc,
      speed: snapshot.position.speed, altitudeAt: dtg => window.McduVerticalProfile.altitudeAt(vertical.profile,
        (prepared.metrics?.positionNm ?? 0) + dtg) };
    guidance.fixOverlays = db.fixInfo.flatMap(page => fixReference.overlays(page, fixContext));
    snapshot.displayRoutes = { original: offsetStatus.originalGeometry, active: offsetStatus.active?.geometry ?? null,
      pending: offsetStatus.pendingGeometry, hold: guidance.holdGeometry, fixes: guidance.fixOverlays };
    const selectedHold = selectedHolding();
    const holdDistance = !selectedHold ? null : selectedHold.ppos || db.holding.flying
      ? navigation.course(snapshot.fmc, selectedHold.fix)?.distance
      : (() => {
        const leg = prepared.metrics?.legs[selectedHold.routeIndex];
        return leg ? Math.max(0, leg.startNm + leg.course.distance - prepared.metrics.positionNm) : null;
      })();
    const fuel = performance.actualFuelWeightKg;
    const destinationFuel = monitoring.summary.destination?.predictedFuelKg;
    const holdingData = { etaUtc: Number.isFinite(holdDistance) && snapshot.position.speed > 0 ?
      fmcClock.utc + holdDistance / snapshot.position.speed * 3600000 : null,
      availableMin: holding.available({ fuelKg: fuel, reserveKg: performance.reserveFuelWeightKg,
        tripFuelKg: Number.isFinite(fuel) && Number.isFinite(destinationFuel) ? fuel - destinationFuel : null,
        flowKgHour: 2200 }),
      bestSpeedKt: ident.modelVisible(failed) ? holding.bestSpeed(performance.grossWeightKg, snapshot.position.alt,
        db.navReview.air.satC ?? perfEnv.fqis.oatC, db.aircraftInputs.actualFlaps) : null };
    return { now, onGround: aircraft.onGround, hardware: state, snapshot, resolved, modifiedRoute: db.draft ? modifiedRoute : null,
      inactiveRoute: !db.active && !db.draft ? path : null, progress, guidance, performance, fmcClock, approach, fixContext, holdingData,
      holdingStatus: holding.status(db.holding, db.pending.hold, Object.hasOwn(db.pending, 'holdExit')),
      anp: snapshot.uncertainty, rnp: monitoring.performance.lateralRnpNm, completion, perfEnv, vertical, monitoring, offsetStatus,
      ndData, arrivalRunwayValid: Number.isFinite(arrivalRunway?.alt), earlyDescent: verticalRuntime.earlyDescent,
      interfaces: window.McduInterfaces.read(state, guidance, performance, snapshot, db.efis.side) };
  }

  function planReview(system) {
    const route = system.modifiedRoute || system.resolved || system.inactiveRoute;
    const variant = system.modifiedRoute ? 'MOD' : system.resolved ? 'ACT' : 'INACTIVE';
    const activeIndex = variant === 'ACT' ? db.sim.sequence : 0;
    const key = [db.routeRevision, variant, ...(route?.waypoints ?? []).map(leg =>
      leg.point ? leg.name + ':' + leg.point.lat + ',' + leg.point.lon : '-')].join('|');
    const source = system.hardware.routing.nd[db.efis.side];
    const hasReviewFix = route?.waypoints.some(leg => leg.point);
    if (db.efis.mode === 'PLAN' && (ndReview.revision !== key || !hasReviewFix && (!ndReview.anchor || ndReview.source !== source))) {
      ndReview = { revision: key, index: ndBus.selection(ndReview, route, key, activeIndex), source,
        anchor: system.snapshot.channels.fmc[source].position };
    }
    return { route, activeIndex, key,
      index: ndBus.reviewMode(db.efis, route) ? ndBus.selection(ndReview, route, key, activeIndex) : null };
  }

  function offsetEnds(offset, route) {
    if (!offset || !route) return [];
    return [['startWaypointId', 'START'], ['endWaypointId', 'END']].flatMap(([key, role]) => {
      const name = offset[key];
      const item = [route.origin && { name: route.origin.name, point: route.origin }, ...route.waypoints].find(leg => leg?.point &&
        [leg.name, leg.point.name, leg.point.icao, leg.point.iata].includes(name));
      return item ? [{ role, name, point: item.point }] : [];
    });
  }

  function ndFrame(system, review) {
    const { offsetStatus, guidance, ndData } = system;
    const profile = ndData.vertical.profile;
    const profilePoints = [profile.topOfClimb, profile.topOfDescent, profile.endOfDescent, profile.stepPoint,
      ...profile.constraints].filter(Boolean);
    const committed = db.holding.entries.filter(hold => hold.revision === db.routeRevision && !hold.completed &&
      hold.id !== db.holding.flying?.hold.id && (hold.ppos || hold.routeIndex >= db.sim.sequence));
    const pending = db.pending.hold;
    const holds = pending ? [...committed.filter(hold => hold.id !== pending.id), pending] : committed;
    const extras = window.McduReferenceData.supplementalValid(db.navLayers)
      ? [...db.navLayers.temporary, ...db.navLayers.supplemental] : db.navLayers.temporary;
    return {
      activeRoute: system.resolved, modRoute: system.modifiedRoute, inactiveRoute: system.inactiveRoute, catalog: database.catalog,
      radioDetails: window.MCDU_RADIO_DETAILS,
      extraPoints: extras.map(point => ({ ...point, kind: { AIRPORT: 'ARPT', NAVAID: 'STA', WAYPOINT: 'WPT' }[point.type] })),
      profile: profilePoints, legTimes: ndData.monitoring.summary.legTimes, fixes: guidance.fixOverlays,
      holdPath: guidance.holdGeometry, holdStatus: system.holdingStatus,
      reviewHolds: holds.map(hold => ({ path: holding.geometry(hold, hold.targetSpeedKt ?? Math.max(100, system.snapshot.position.speed)) })),
      activeOffset: guidance.offsetGeometry, pendingOffset: guidance.pendingOffsetGeometry,
      activeOffsetEnds: offsetEnds(offsetStatus.active, system.resolved),
      pendingOffsetEnds: offsetEnds(offsetStatus.pending, system.modifiedRoute || review.route)
    };
  }

  function publishNd(system, acknowledge = false) {
    if (!ndRenderer) return;
    const review = planReview(system);
    const visible = screenNavigator.active() === 'nd';
    const onside = db.efis.side === 'FO' ? 'R' : 'L';
    const receiver = system.snapshot.signals.receivers[onside];
    const mode = db.efis.mode === 'APP' ? 'ILS' : 'VOR';
    const type = mode === 'ILS' ? 'LOC' : mode;
    const radioInstrument = receiver?.type === type ?
      navRadio.instruments(receiver, system.snapshot.position, db.navRadio[onside].courseDeg) : { state: 'NCD' };
    const activeTest = navRadio.testAt(radioRuntime.tests[onside], system.now);
    const radioTest = system.hardware.components['navPanel' + onside].validity && activeTest?.type === mode ? activeTest : null;
    const frame = ndBus.read(ndTransport, db.efis, { ...system, ...system.ndData }, {
      active: system.resolved, reviewRoute: review.route, reviewKey: review.key, reviewActiveIndex: review.activeIndex,
      review: ndReview, revision: db.routeRevision, activeIndex: db.sim.sequence, databaseValid: !!activeBank(),
      variationDeg: db.settings.ndVariation, radioInstrument, radioTest, selectedHeadingTrue: db.mcp.selectedHeadingTrue,
      turnRateDegPerSec: db.verticalAircraft.turnRateDegPerSec ?? 0, layers: visible ? ndFrame(system, review) : {}
    }, { mapInvalid: failed('ndMap'), mapNcd: failed('ndMapNcd'), range: failed('ndRange'), vertical: failed('ndVertical') }, acknowledge);
    if (visible) {
      ndRenderer.publish(frame);
      updateNavPanel(system, frame);
    }
  }

  function mountNd() {
    ndRenderer = window.McduNdRenderer.mount($('nd-svg'));
    screenNavigator = window.McduScreenNavigator.mount({ onChange: screen => {
      ndRenderer.visible(screen === 'nd');
      if(screen!=='adirs')adirsPanel?.deactivate();
      draw(false);
    } });
    const change = next => {
      if (next.mode && db.efis.mode !== next.mode) ndReview = ndBus.review();
      Object.assign(db.efis, next);
      efisControls.sync();
      save();
      publishNd(readSystem());
    };
    efisControls = window.McduEfis.mount({ read: () => db.efis, change, now: simTime });
    brightnessPanel = window.McduBrightnessPanel.mount({
      read: () => db.ndLight.brightness,
      change: value => {
        db.ndLight.brightness = value;
        brightnessPanel.sync();
        save();
      }
    });
    navPanel = window.McduNavPanel.mount({
      turn: (ring, steps) => operateNav((record, panel) => navRadio.tuneStandby(record, ring, steps, panel)),
      transfer: () => operateNav((record, panel, side) => {
        if (!navRadio.transfer(record, panel)) return false;
        radioRuntime.tests[side] = null;
        return true;
      }),
      test: () => operateNav((record, panel, side) => {
        const receiver = readAircraft().signals.receivers[side];
        return navRadio.startTest(radioRuntime, side, record, panel, simTime(), receiver);
      })
    });
    $('nav-side').onchange = event => {
      db.settings.navPanelSide = event.target.value;
      syncNdInputs();
      draw();
    };
    $('nav-course').onchange = ({ target }) => {
      if (!target.checkValidity()) { target.reportValidity(); return; }
      db.navRadio[navSide()].courseDeg = target.value ? navigation.normalizeHeading(target.valueAsNumber) : null;
      draw();
    };
    $('nav-adf').onchange = ({ target }) => {
      if (!target.checkValidity()) { target.reportValidity(); return; }
      db.settings.adfKHz = { ...db.settings.adfKHz, [navSide()]: target.value ? target.valueAsNumber : null };
      draw();
    };
    $('nav-auto').onclick = () => operateNav((record, panel, side) => {
      record.manual = false;
      db.navReview.manualRadio[side] = '';
      return true;
    });
    $('nav-dim-test').onclick = () => {
      radioRuntime.dimAt = radioRuntime.dimAt === null ? simTime() : null;
      draw(false);
    };
    $('efis-backlight').onchange = event => change({ backlight: event.target.checked });

    for (const range of ndBus.ranges) {
      const option = document.createElement('option');
      option.value = range;
      option.textContent = range;
      $('efis-default-range').append(option);
    }
    $('efis-default-range').onchange = event => {
      const range = Number(event.target.value);
      db.settings.ndDefaultRange = range;
      change({ rangeNm: range });
    };
    for (const [id, store, key] of [['nd-variation', () => db.settings, 'ndVariation'],
      ['nd-turn', () => db.verticalAircraft, 'turnRateDegPerSec'],
      ['nd-atmosphere', () => db.verticalAircraft, 'pressureHpa']]) {
      $(id).onchange = ({ target }) => {
        if (!target.checkValidity()) {
          target.reportValidity();
          return;
        }
        store()[key] = target.value ? target.valueAsNumber : null;
        save();
        publishNd(readSystem());
      };
    }
    syncNdInputs();
  }

  function syncNdInputs() {
    $('efis-default-range').value = db.settings.ndDefaultRange ?? 40;
    $('nd-variation').value = db.settings.ndVariation ?? '';
    $('nd-turn').value = db.verticalAircraft.turnRateDegPerSec ?? '';
    $('nd-atmosphere').value = db.verticalAircraft.pressureHpa ?? '';
    $('nav-side').value = navSide();
    $('nav-course').value = db.navRadio[navSide()].courseDeg ?? '';
    $('nav-adf').value = db.settings.adfKHz?.[navSide()] ?? '';
    $('efis-backlight').checked = db.efis.backlight;
    efisControls?.sync();
    brightnessPanel?.sync();
  }

  function navSide() {
    return db.settings.navPanelSide === 'R' ? 'R' : 'L';
  }

  function operateNav(action) {
    const side = navSide();
    const panel = physical().components['navPanel' + side];
    if (action(db.navRadio[side], panel, side)) draw();
  }

  function updateNavPanel(system, frame) {
    const side = navSide();
    const panel = system.hardware.components['navPanel' + side];
    if (!panel.power || panel.failure) radioRuntime.tests[side] = null;
    const test = navRadio.testAt(radioRuntime.tests[side], system.now);
    navPanel?.render({ side, record: db.navRadio[side], panel, now: system.now, test, dimAt: radioRuntime.dimAt });
    $('nav-dim-test').setAttribute('aria-pressed', String(radioRuntime.dimAt !== null));
    const pfd = efisModel.displayState(db.efis, { actualAltitudeFt: system.snapshot.position.alt,
      selectedAltitudeFt: db.mcp.altitudeFt, actualPressureHpa: db.verticalAircraft.pressureHpa });
    $('nd-debug').textContent = [frame.displayFormat, frame.navigationMode, test ?
      test.type + ' TEST ' + test.state + (test.dme ? ' · DME ' + test.dme : '') : null,
      pfd.fpv ? 'FPV / HEADING SCALE REQUESTED' : null,
      pfd.altitudeMeters !== null ? pfd.altitudeMeters + ' m · MCP ' + (pfd.selectedAltitudeMeters ?? '—') : null,
      pfd.correctedAltitudeFt === null ? null : 'CORRECTED ALT (SIM) ' + Math.round(pfd.correctedAltitudeFt) + ' FT'
    ].filter(Boolean).join(' · ');
  }

  function uploadedWinds(utc, sequence, route) {
    const source = db.verticalPlan.enrouteWind;
    if (!route || source?.revision !== db.routeRevision) return [];
    const entries = source.entries.filter(item => item.validFromUtc <= utc && utc <= item.validUntilUtc);
    const waypoint = route.waypoints[sequence]?.name;
    const upcoming = route.waypoints.slice(sequence).find(leg => entries.some(item => item.waypoint === leg.name));
    const target = entries.some(item => item.waypoint === waypoint) ? waypoint : upcoming?.name;
    return entries.filter(item => item.waypoint === target).map(item => ({
      altitudeFt: item.altitudeFt, direction: item.directionDeg, speed: item.speedKt, valid: true
    }));
  }

  function acarsContext(system = readSystem()) {
    const route = db.active || db.initial;
    const point = system.snapshot.position;
    const airport = name => findAirport(name, point);
    const prediction = system.monitoring.summary.destination;
    const state = cdu();
    return {
      state, session: state.acars, linkState: acarsState(), now: Date.now(), utc: system.fmcClock.utc, captainUtc: system.now,
      powered: acarsPower(), recordedAtis:true, summaryRequest:atisManager?.summaryRequest(), configuredComm: configuredComm(), airborne: !system.onGround, airport, go,
      back: acarsBack, flight: {
        route, flight: route.flt || '', from: airport(route.origin)?.icao || '', to: airport(route.dest)?.icao || '',
        eta: prediction?.etaUtc, etaFuel: prediction?.predictedFuelKg, fuel: system.performance.actualFuelWeightKg,
        zfw: system.performance.zeroFuelWeightKg, alt: point.alt, position: point,
        wind: system.monitoring.air.wind, sat: system.monitoring.air.satC, flow: db.aircraftInputs.fuelFlowKgPerHour
      }
    };
  }

  function acarsBack() {
    const state = cdu();
    const previous = state.subsystem.acarsHistory.pop();
    if (!previous) { go('MENU'); return; }
    go(previous.page, { returning: true, catalog: previous.catalog });
  }

  function acarsMessage() {
    const state = cdu();
    const unit = acarsState();
    return unit.rx.find(item => item.id === state.acars.messageId &&
      (state.page !== 'ATS ATIS REVIEW' || item.atis)) ||
      (state.page === 'ATS ATIS REVIEW' ? datalink.latestAtis(unit,!!db.atisSummaryTraining) : null);
  }

  function pageRows(system) {
    const { page, catalog, leg, route } = cdu();
    if (isAcars(page)) return acarsPages.render(page, acarsContext(system), cells);
    if (isAcms(page)) return acmsPages.render(page, { db: db.acms, ui: cdu().acmsUI, state: cdu(), system,
      params: recorder.parameters(db.acms, acmsContext(system)), faults: db.faults,
      printerOK: db.printer.power && !db.printer.failed && !acarsState().training.printerFail, acarsOK: acarsPower() }, cells);
    if (Object.hasOwn(maintPages.maps, page)) return maintPages.render(page, { system, db, state: cdu(), fault: failed }, cells);
    const comm = { configured: configuredComm(), blocked: datalinkBlocked() };
    const active = activeBank();
    const modelVisible = ident.modelVisible(failed);
    const initial = window.McduPreflightPages.render(page, {
      ...system, ground: ground(), stored: db, state: cdu(), active,
      inactive: fmcData.banks[db.navBanks.inactive],
      reference: findAirport(db.pos.ref, system.snapshot.position), gates, modelVisible,
      configuredAcars: db.customer.acars, satcom: acarsState().config.satcom,
      acarsRequest: acarsState().active.length > 0, subsystemStatus: (id, request) => subsystem.status(cdu().subsystem, id, request)
    }, cells);
    if (initial) return initial;
    const perfPage = {
      'PERF INIT': window.McduPerfInitPage, 'PERF LIMITS': window.McduPerfLimitsPage,
      'N1 LIMIT': window.McduN1LimitPage, 'TAKEOFF REF': window.McduTakeoffPage
    }[page];
    if (perfPage) return perfPage.render({ ...system, stored: db, catalog, onGround: ground() }, cells);
    const verticalPage = window.McduVerticalPages.render(page, { ...system, stored: db, state: cdu(), comm }, cells);
    if (verticalPage) return verticalPage;
    const reviewed = window.McduNavigationMonitorPages.render(page, {
      ...system, state: cdu(), options: db.options, stored: db,
      alternates: navigationMonitor.alternateSlots(db.navReview, database, !!activeBank()),
      nearest: page === 'NEAREST AIRPORTS' ? nearestAlternates(system.snapshot.fmc) : [],
      predictAlternate: target => navigationPredictions.alternate({ target, ...system.monitoring.alternateContext })
    }, cells);
    if (reviewed) return reviewed;
    const arrivalReference = window.McduArrivalReferencePages.render(page, {
      db, state: cdu(), system, route: R(), onGround: ground(), configuredComm: configuredComm(), comm,
      holdingSelected: selectedHolding(), holdingPages: holdEntries().length
    }, cells);
    if (arrivalReference) return arrivalReference;
    const terminal = window.McduTerminalPages.render(page, {
      route: R(), database, position: system.snapshot.position, pageIndex: catalog
    }, cells);
    if (terminal) return terminal;
    const expanded = window.McduSystemPages.render(page, {
      ...system, options: db.options, stored: db, db: database, messagePage: catalog
    }, cells);
    if (expanded) return expanded;
    const review = page === 'LEGS' ? planReview(system) : null;
    const nav = navPages.render(page, {
      route: R(), database, flight: db.sim, stored: db, snapshot: system.snapshot,
      legPage: leg, routePage: route, performance: system.performance, comm, catalog, windUtc: system.fmcClock.utc,
      ndReview: review?.index != null ? review : null
    }, cells);
    return Array.isArray(nav) || !nav ? { rows: nav || legacyRows(page, system) } : nav;
  }

  function view(system) {
    const screen = pageRows(system);
    const page = cdu().page;
    const cduReady = system.hardware.components[cduId].validity;
    const pageReady = registry.definitions[page].access !== 'FMC' || system.hardware.components[primary()].validity;
    return { ...screen, slots: lskEngine.bind(pageSpec, screen.variant || page, screen.rows, cduReady && pageReady) };
  }

  function legacyRows(page, system) {
    const r = R();
    const result = cdu().result;
    const components = system.hardware.components;
    const status = id => components[id].dataStatus;
    switch(page){
case'DEP/ARR INDEX':return P([L('<'+(r.origin||'DEP'),'DEPARTURES'),L((r.dest||'ARR')+'>','ARRIVALS')],[],[],[],[],[L('<ROUTE','RTE 1')]);
case'DFDAU':return P([T('','OFFLINE / NOT IMPLEMENTED')],[],[],[],[],[L('<MENU','MENU')]);
case'MAINT INDEX':return P([L('<CDS','CDS')],[L('<FMCS STATUS','FMCS STATUS')],[],[],[],[L('<INDEX','INIT/REF INDEX')]);
case'FMCS STATUS':return P([T('FMC 1',status('fmc1')),T('CDU 1',status('cdu'))],[T('FMC 2',status('fmc2')),T('CDU 2',status('cdu2'))],[T('SOURCE',$('source').value)],[],[],[L('<INDEX','MAINT INDEX')]);
case'CDS':return P([L('<CURRENT STATUS','CURRENT STATUS')],[L('<FAULT HISTORY','FAULT HISTORY')],[L('<GROUND TESTS','GROUND TESTS')],[],[],[L('<MENU','MENU')]);
case'CURRENT STATUS':return P([T('DEU 1',failed('deu')?'FAULT':'NORMAL')],[T('CAPT OUTBD DU',failed('du')?'FAULT':'NORMAL')],[],[],[],[L('<INDEX','CDS')]);
case'FAULT HISTORY':return P(...Array.from({length:5},(_,i)=>[T(i===0?'STORED FAULTS':'',db.history[i]||(i===0?'NO FAULT':''))]),[L('<INDEX','CDS')]);
case'GROUND TESTS':return P([L('<DU OPTICAL TEST','DU OPTICAL TEST')],[L('<DU LOOP TEST','DU LOOP TEST')],[L('<DEU SELF-TEST','DEU SELF-TEST')],[],[],[L('<INDEX','CDS')]);
case'DU OPTICAL TEST':return P(...['red','green','blue','stripe'].map(x=>[A('<'+x.toUpperCase(),'optical',x)]),[T('PATTERN',result||'SELECT TEST')],[L('<INDEX','GROUND TESTS')]);
case'DU LOOP TEST':case'DEU SELF-TEST':return P([A('<START TEST','test')],[],[T('TEST RESULT',result||'READY')],[],[],[L('<INDEX','GROUND TESTS')]);default:return P()}}

  function value(field) {
    if (!field) return '';
    const { obj, key } = field;
    if (field.type === 'irsHeading') return field.v ?? field.blank;
    if (obj === 'performance' || obj === 'vertical' || obj === 'navReview' || obj === 'arrivalReference' || obj === 'acars') return field.v === '' || field.v == null ? field.blank : String(field.v);
    if (!obj || obj === 'ident' || obj === 'position') return field.v || '';
    let stored;
    if (obj === 'route') stored = R()[key];
    else if (obj === 'leg') stored = R().legs[key]?.name;
    else if (obj === 'via') stored = R().legs[key]?.via;
    else if (obj === 'constraint') stored = R().legs[key]?.constraint;
    else if (obj === 'transaction') {
      stored = Object.hasOwn(db.pending, key) ? db.pending[key] : db.settings[key];
      if (key === 'posShift') stored = stored?.value;
    } else stored = db[obj][key];
    return String(stored || field.blank);
  }

  function displayLine(className, left, right, styles = [], parts = [], center = '') {
    const element = document.createElement('div');
    element.className = className;
    for (const [index, value] of [left, right].entries()) {
      const side = document.createElement('span');
      if (parts[index]) {
        for (const part of parts[index]) {
          const text = document.createElement('span');
          text.textContent = part.text;
          text.className = [part.small ? 'perf-candidate' : '', part.emphasis ? 'perf-target' : '', part.option ? part.selected ? 'cdu-option-selected' : 'cdu-option-unselected' : ''].filter(Boolean).join(' ');
          side.append(text);
        }
      } else side.textContent = value || '';
      if (styles[index]) side.className = styles[index];
      element.append(side);
    }
    if (center) {
      element.classList.add('cdu-line-centered');
      const middle = document.createElement('span');
      middle.textContent = center;
      element.insertBefore(middle, element.lastChild);
    }
    return element;
  }

  function pageNumber(state, screen) {
    if (screen.indicator) return screen.indicator;
    const additional = Math.floor(R().legs.length / 5);
    if (state.page === 'RTE 1') return '1/' + (2 + additional);
    if (state.page === 'RTE 2') return (state.route + 2) + '/' + (2 + additional);
    if (state.page === 'LEGS') return (state.leg + 1) + '/' + (1 + additional);
    return '1/1';
  }

  function renderDisplay(title, indicator = '', slots = {}, scratchText = '', centers = {}) {
    const rows = [displayLine('cdu-title', title, indicator)];
    const style = slot => slot?.cell?.emphasis ? 'perf-target' : slot?.cell?.smallValue ? 'perf-candidate' : '';
    for (let i = 1; i <= 6; i++) {
      const left = slots[i + 'L'];
      const right = slots[i + 'R'];
      rows.push(
        displayLine('cdu-label', left?.visible ? left.cell.label : '', right?.visible ? right.cell.label : ''),
        displayLine('cdu-data', left?.visible ? value(left.cell) : '', right?.visible ? value(right.cell) : '',
          [style(left), style(right)], [left?.cell?.parts, right?.cell?.parts], centers[i])
      );
    }
    const scratch = document.createElement('div');
    scratch.className = 'cdu-scratchpad';
    scratch.textContent = scratchText;
    const display = $('display');
    display.classList.toggle('display-blank', !title);
    display.replaceChildren(...rows, scratch);
  }

  function syncAdirsMessages(system) {
    for (const [code, text] of [['03','IRS MOTION'],['04/08','ENTER IRS POSITION'],['RECHECK','SET IRS POSITION'],['09','ENTER IRS HEADING']]) {
      const condition = 'adirs-' + code;
      if (power && Object.values(system.snapshot.adirs || {}).some(unit => code==='RECHECK'?unit.latitudeWarning:code.split('/').some(c=>unit.maintenanceCodes.includes(c)))) messageManager.add(messages, {text,category:'ADVISORY',conditionId:condition,createdAtUtc:system.now});
      else messageManager.resolve(messages,condition);
    }
  }

  function draw(persist = true, system = readSystem()) {
    if(datalink.purgeExpiredSummaries(acarsState(),Date.now()))save();
    syncPinMessage();
    syncAdirsMessages(system);
    const state = cdu();
    syncFmcAlerts(system.hardware);
    const alerts = messageManager.displayState(messages, cduId);
    const components = system.hardware.components;
    const cduVisible = !screenNavigator || screenNavigator.active() === 'mcdu';
    if (cduVisible && components[cduId].validity) {
      if (['RCVD MESSAGE','ATS ATIS REVIEW'].includes(state.page)) {
        const record = acarsMessage();
        if (datalink.readPage(record, state.catalog)) {
          acarsState().active = acarsState().active.filter(item => item.id !== record.id || item.code !== 'MESSAGE RECEIVED');
          if (!persist) save();
        }
      }
      const screen = view(system);
      const prefix = ['RTE 1', 'RTE 2', 'LEGS'].includes(state.page)
        ? db.draft ? 'MOD ' : db.active ? 'ACT ' : '' : '';
      renderDisplay(prefix + (screen.title || registry.definitions[state.page].title), pageNumber(state, screen),
        screen.slots, isAcars(state.page) ? state.acars.entryError ||
          (state.pad.entry.kind === 'EMPTY' ? datalinkMessage() : pad.display(state.pad)) : pad.display(state.pad), screen.centers);
    } else if (cduVisible) {
      renderDisplay(boot && components[cduId].power && !components[cduId].failure ? 'SELF TEST' : '');
    }
    $('msg').className = power && (boot || components[cduId].validity && alerts.msg) ? 'on' : '';
    $('fail').className = power && boot ? 'on' : '';
    $('ofst').className = power && !boot && system.offsetStatus.ofstAnnunciator ? 'on' : '';
    $('execbar').className = 'execbar' + (power && (boot || plan.pending(db)) ? ' on' : '');
    $('status').textContent = ['fmc1', 'fmc2', 'cdu', 'cdu2']
      .map(id => id.toUpperCase() + ': ' + (components[id].dataStatus === 'READY' ? 'OK' : components[id].dataStatus)).join('   ');
    const sourceWarning = components.fmc1.programInvalid && primary() === 'fmc1' && components.fmc2.validity
      ? ' — BOTH ON RIGHT' : '';
    $('warning').textContent = (system.hardware.fmcWarning || power && !boot && alerts.warning) ?
      'FMC WARNING (SIM)' + sourceWarning : '';
    $('acars-annunciation').textContent = power && !boot && acarsState().rx.some(item => !item.read && item.category !== 'FMC') ?
      'ACARS MESSAGE' : '';
    $('acars-call').textContent = power && !boot && (acarsState().active.length || cdu().subsystem.held.ACARS) ? 'CALL' : '';
    refreshAcarsMonitor();
    atisManager?.update();
    $('comm-open').hidden = !configuredComm();
    $('power').textContent = power ? 'POWER OFF' : 'POWER ON';
    const performanceDisplay = system.interfaces.cds.performance;
    $('perf-display').textContent = !power || !performanceDisplay ? '' :
      'SIM: N1 REF ' + (performanceDisplay.n1Bug ?? '---') + ' · V1/VR/V2 ' +
      [performanceDisplay.v1, performanceDisplay.vr, performanceDisplay.v2].map(value => value ?? '---').join('/');
    if ($('state').parentElement.open) {
      $('state').textContent = JSON.stringify({
        ...db, atisDatabase: atisManager?.statusText(), hardware: system.hardware, navigation: system.snapshot.channels,adirsOutputs:system.snapshot.adirs,adirsSystem:system.snapshot.adirsSystem,
        navigationMonitoring: system.monitoring, offsetStatus: system.offsetStatus, radio: system.snapshot.signals,
        guidance: system.guidance, verticalNavigation: system.vertical, interfaces: system.interfaces, startupTests,
        performance: { ...system.performance, aircraftInputs: db.aircraftInputs },
        pendingTransactions: plan.transactionList(db), fmcClock: system.fmcClock, anp: system.anp, rnp: system.rnp,
        scratchpad: { entry: state.pad.entry, visible: pad.notice(state.pad) }, messageCategory: pad.notice(state.pad)?.detail ?? null,
        fmcMessages: messages.messages, holdingStatus: system.holdingStatus, approachReference: system.approach,
        fixReferenceStatus: db.fixInfo.map(page => fixReference.current(page.fix, system.snapshot.fmc)),
        navigationReferenceStatus: { supplementalValid: referenceData.supplementalValid(db.navLayers),
          capacity: Object.fromEntries(referenceData.types.map(type => [type, { used: referenceData.usage(db.navLayers, type),
            max: referenceData.limit(type, db.customer.newWaypointSoftware) }])) },
        preflight: system.completion
      }, null, 2);
    }
    if (cduVisible) {
      panel?.refresh(system.snapshot);
      verticalControls?.refresh(system);
      refreshNavigationControls(system);
    }
    publishNd(system);
    if (screenNavigator?.active() === 'adirs') adirsPanel?.update();
    if (screenNavigator?.active() === 'printer') printerPanel?.update();
    if (persist) save();
  }

  function go(page, options = {}) {
    const state = cdu();
    if (registry.definitions[page].access === 'FMC' && !available()) {
      if (!physical().components[primary()].programInvalid) {
        notify('FMC NOT AVAILABLE', 'SYSTEM', 'SYSTEM', { conditionId: 'fmc-unavailable-' + primary() });
      }
      draw();
      return;
    }
    if (Object.hasOwn(maintPages.maps, page) && page !== 'MAINT INDEX' && !ground() || page === 'MAINT INDEX' && preflight.nextIndex(ground(), db.sim.speed) !== 'MAINT INDEX' ||
        page === 'SELECTABLE CONFIGURATION' && !ground() || isAcars(page) && (!db.customer.acars || page === 'SATCOM STATUS' && !acarsState().config.satcom) ||
        page === 'FMC COMM' && !configuredComm()) {
      notify('PAGE NOT AVAILABLE', 'ERROR', 'CONDITION');
      draw();
      return;
    }
    const current = state.page;
    const outgoing = { page: current, catalog: state.catalog, pad: state.pad };
    const targetSystem = page === 'SATCOM STATUS' ? 'SATCOM' : isAcars(page) ? 'ACARS' : isAcms(page) ? 'ACMS' :
      ['FMC','MAINT'].includes(registry.definitions[page].access) && page !== 'CDS' ? 'FMC' : page === 'MENU' ? null : page;
    if (targetSystem && targetSystem !== state.subsystem.current) {
      const previous = subsystem.select(state.subsystem, targetSystem, outgoing);
      if (isAcars(page)) {
        if (page === 'ACARS' && previous && isAcars(previous.page) && previous.page !== 'SATCOM STATUS' && !options.returning) {
          page = previous.page;
          options.catalog = previous.catalog;
        }
        state.fmcPad ??= state.pad;
        state.acarsPad ??= pad.create(messageManager.create(), cduId);
        state.pad = state.acarsPad;
        state.sub = targetSystem;
      } else if (isAcms(page)) {
        state.fmcPad ??= state.pad;
        state.acmsPad ??= pad.create(messageManager.create(), cduId);
        state.pad = state.acmsPad;
        state.sub = 'ACMS';
        if (page === 'ACMS MAIN MENU' && previous && isAcms(previous.page) && !options.returning) { page = previous.page; options.catalog = previous.catalog; }
      } else if (state.fmcPad) state.pad = state.fmcPad;
    }
    if (isAcars(current) && isAcars(page) && current !== page && !options.returning) {
      state.subsystem.acarsHistory.push({ page: current, catalog: state.catalog });
    }
    if (page === 'MENU' && state.fmcPad) state.pad = state.fmcPad;
    stopBite();
    state.confirmSupplementalDelete = false;
    if (page !== 'TEMP NAV DATA' && !page.endsWith(' REFERENCE')) state.navEditLayer = null;
    if (state.page !== page) pad.clearTransient(state.pad);
    if (state.page === 'PERF INIT' && !['PERF INIT','PERF LIMITS'].includes(page)) db.perf.initUndo = null;
    if (page === 'NEAREST AIRPORTS') {
      state.nearestReturn = state.page === 'ALTN DETAIL' ? 'ALTN DETAIL' : 'ALTERNATE DESTINATION';
      state.previousAlternateReview = state.alternateReview;
    }
    Object.assign(state, { page, catalog: options.catalog ?? 0, result: '' });
    if (page === 'RTE 1') state.route = 0;
    if (page === 'LATERAL OFFSET' && !db.offsetActive && !db.offsetDraft && typeof db.settings.offset === 'string') {
      const saved = offsetEngine.parse(db.settings.offset);
      if (saved) db.offsetDraft = { ...saved, startWaypointId: null, endWaypointId: null };
    }
    if (page === 'LEGS') state.leg = 0;
    if (['CDS', 'DFDAU'].includes(page)) state.sub = page;
    if (isAcms(page)) state.sub = 'ACMS';
    if (page === 'MENU') {
      const currentSystem = state.subsystem.current;
      if (currentSystem === 'FMC' && current !== 'MENU') state.fmcReturn = outgoing;
      if (currentSystem && currentSystem !== 'FMC') {
        state.subsystem.held[currentSystem] = outgoing;
        state.subsystem.current = null;
      }
    }
    draw();
  }

  function connect() {
    if (!available()) {
      if (!physical().components[primary()].programInvalid) {
        notify('FMC NOT AVAILABLE', 'SYSTEM', 'SYSTEM', { conditionId: 'fmc-unavailable-' + primary() });
      }
      draw();
      return;
    }
    const held = cdu().subsystem.held.FMC;
    const resume = held?.page === 'MENU' ? cdu().fmcReturn : held;
    cdu().sub = 'FMC';
    go(resume?.page || 'IDENT', { returning: true, catalog: resume?.catalog });
    draw();
  }

  function valid(field, input) {
    const n = Number(input);
    const numeric = /^\d+(\.\d+)?$/.test(input);
    if (field.obj === 'acars') return aoc.validate(field.key, input);
    if (field.obj === 'arrivalReference') return validArrivalEntry(field.key, input);
    if (field.obj === 'navReview') return validNavigationEntry(field.key, input);
    if (field.obj === 'route' && field.key === 'flt') return /^[A-Z0-9]{1,8}$/.test(input);
    if (field.obj === 'vertical') {
      const accepted = verticalPerf.parse(field.key, input) !== null;
      verticalRuntime.lastInputEvent = accepted ? null : field.key.startsWith('spd-') ? 'INVALID_SPEED_ENTRY' :
        field.key.endsWith('Altitude') || field.key.endsWith('AltitudeFt') ? 'INVALID_ALTITUDE_ENTRY' : 'INVALID_VERTICAL_ENTRY';
      return accepted;
    }
    if (field.obj === 'performance') return perfEngine.parse(field.key, input, db.perfConfig.weightUnit) !== null;
    switch (field.type) {
      case 'time': return !!ident.timeEntry(input, simTime());
      case 'swap': return input === 'SWAP';
      case 'sipart': return input === 'SIPART';
      case 'gate': return /^[A-Z0-9]{1,6}$/.test(input);
      case 'rnp': return numeric && n >= 0.1 && n <= 20;
      case 'airport': return /^[A-Z]{3,4}$/.test(input);
      case 'wp': return /^[A-Z0-9]{2,7}$/.test(input);
      case 'airway': return input === 'DIRECT' || database.indexAirway(input).length > 0;
      case 'rwy': return /^(0[1-9]|[12]\d|3[0-6])[LRC]?$/.test(input);
      case 'weight': return numeric && n > 0 && n < 100;
      case 'reserve': return numeric && n < 30;
      case 'ci': return /^\d+$/.test(input) && n <= 999;
      case 'alt': return /^(FL\d{2,3}|\d{3,5})$/.test(input);
      case 'speed': return /^\d{2,3}$/.test(input) && n > 0 && n <= 400;
      case 'n1': return numeric && n > 0 && n <= 110;
      case 'flaps': return ['1', '5', '10', '15', '25'].includes(input);
      case 'cg': return numeric && n > 0 && n < 100;
      case 'course': return /^\d{1,3}$/.test(input) && n <= 360;
      case 'constraint': return /^(\d{2,3})?\/(FL\d{2,3}|\d{3,5})[AB]?$/.test(input);
      case 'wind': return /^\d{3}\/\d{1,3}$/.test(input);
      case 'temp': return /^-?\d{1,2}$/.test(input);
      case 'irs': return !!navigation.readCoordinate(input);
      case 'irsHeading': return /^\d{3}$/.test(input) && Number(input) < 360;
      default: return input.length <= 24;
    }
  }

  function writeVertical(field, input, deleting) {
    const { key } = field;
    const value = deleting ? null : verticalPerf.parse(key, input);
    if (!deleting && value === null) return false;
    if (key === 'rta') {
      const target = value ? { waypoint: value.waypoint, utc: rtaEngine.time(input.split('/')[1], readSystem().fmcClock.utc) } : null;
      return stageRta(target);
    }
    if (key === 'cruiseAltitude') {
      const active = db.perf.cruiseAltitudeFt;
      const page = verticalPerf.cruiseChange(active, value);
      if (deleting && db.verticalPlan.requestedCruiseAltitudeFt !== null) {
        db.verticalPlan.requestedCruiseAltitudeFt = null;
        verticalRuntime.intervention = false;
        go('CRZ');
        return true;
      }
      if (!ground() && page !== 'CRZ') {
        db.verticalPlan.requestedCruiseAltitudeFt = value;
        verticalRuntime.intervention = false;
        log('CRUISE ALTITUDE REQUESTED');
        go(page);
        return true;
      }
      const system = readSystem();
      const error = perfEngine.entry(db.perf, 'crzAlt', input, deleting, system.performance, system.perfEnv);
      if (error) return { text: error, category: 'CONDITION' };
      db.verticalPlan.requestedCruiseAltitudeFt = null;
      verticalRuntime.intervention = false;
      return true;
    }
    const error = verticalPerf.update(db.verticalPlan, key, value, simTime());
    if (error) return { text: error, category: 'CONDITION' };
    log('VERTICAL ' + key.toUpperCase());
    return true;
  }

  function selectEarlyDescent() {
    if (verticalRuntime.earlyDescent) {
      verticalRuntime.earlyDescent = false;
      verticalRuntime.capture = 'INACTIVE';
      return;
    }
    const system = readSystem();
    if (ground() || db.verticalPlan.descentStrategy !== 'PATH' || !system.vertical.profile.valid ||
        !Number.isFinite(db.mcp.altitudeFt) || db.mcp.altitudeFt >= system.snapshot.position.alt) {
      notify('DES NOW INHIBITED', 'ADVISORY', 'CONDITION');
      return;
    }
    verticalRuntime.earlyDescent = true;
    log('EARLY DESCENT REQUESTED');
  }

  function write(field, input, deleting) {
    if (field.obj === 'acars') return aoc.write(acarsContext(), field.key, input, deleting);
    const { obj, key } = field;
    if (obj === 'arrivalReference') return writeArrivalEntry(key, input, deleting);
    if (obj === 'vertical') return writeVertical(field, input, deleting);
    if (obj === 'navReview') return writeNavigationEntry(key, input, deleting);
    if (obj === 'performance') {
      const system = readSystem();
      const error = perfEngine.entry(db.perf, key, input, deleting, system.performance, system.perfEnv);
      if (error) return { text: error, category: 'CONDITION' };
      log('PERFORMANCE ' + key.toUpperCase());
      return true;
    }
    if (obj === 'ident') {
      if (key === 'sipart') {
        notify('SIPART NOT AVAILABLE', 'ADVISORY', 'DATABASE');
        return true;
      }
      const error = ident.swap(db.navBanks, ground(), fmcData.banks, failed('navDatabase'));
      if (error) return { text: error, category: 'CONDITION' };
      refreshBank();
      verifyNavDate();
      log('NAV DATABASE SWAPPED');
      return true;
    }
    if (obj === 'position') {
      const { fmcClock } = readSystem();
      if (fmcClock.source === 'GPS') return { text: 'CLOCK SET INHIBITED', category: 'CONDITION' };
      db.fmcClocks[primary()] = ident.timeEntry(input, simTime());
      log('FMC INTERNAL CLOCK SET');
      return true;
    }
    if (obj === 'pos' && ['ref', 'gate'].includes(key)) {
      const near = readAircraft().position;
      if (!deleting) {
        const result = preflight.setPositionEntry({ key, input, reference: findAirport(db.pos.ref, near),
          findAirport: id => findAirport(id, near), gates });
        if (result.error) return { text: result.error, category: result.category };
      }
      if (key === 'ref' && (deleting || findAirport(db.pos.ref, near)?.airportRef !== findAirport(input, near)?.airportRef)) {
        delete db.pos.gate;
      }
    }
    if (obj === 'pos' && key === 'irs' && field.type === 'irsHeading') {
      if(deleting)return false;
      const system=readAircraft(); // refresh actual receiver mode and power before command acceptance
      return adirs.heading(db.adirs, Number(input),'CDU_KEYBOARD',system.simTime);
    }
    const alignmentSender = obj === 'pos' && key === 'irs' && !deleting ? physical() : null;
    if (alignmentSender && !alignmentSender.components[alignmentSender.navigationPrimary].validity) {
      return { text: 'FMC ALIGN INHIBITED (SIM)', category: 'CONDITION' };
    }
    if (['route', 'leg', 'constraint', 'via'].includes(obj)) {
      if (obj === 'via' && !deleting && input !== 'DIRECT') {
        const current = R();
        const previous = key ? current.legs[key - 1]?.name : current.origin;
        const next = current.legs[key]?.name;
        if (!database.indexAirway(input).some(([first, second]) =>
          first === previous && second === next || first === next && second === previous)) return false;
      }
      const generated = obj === 'leg' && !deleting && cdu().generatedFix?.name === input ? cdu().generatedFix : null;
      if (!plan.edit(db, field, input, deleting, generated)) return false;
    } else if (obj === 'transaction') {
      const raw = deleting ? null : input;
      plan.stage(db, key, key === 'posShift' ? { value: raw, fmc: primary() } : raw);
    } else {
      if (obj === 'pos' && key === 'irs') {
        if(!adirs.enter(db.adirs,deleting?null:navigation.readCoordinate(input),simTime(),cdu().positionEntrySource||'CDU_KEYBOARD'))return {text:'IRS ENTRY INHIBITED (SIM)',category:'CONDITION'};
        cdu().positionEntrySource=null;
        db.corrections = {};
        if (db.sim.irs) db.sim.irs.sourceFmc = alignmentSender?.navigationPrimary ?? null;
      }
      if (deleting) delete db[obj][key];
      else db[obj][key] = input;
    }
    log('SET ' + obj + '.' + key);
    return true;
  }

  function sendFmc(kind, system) {
    const channel = uplinkValue(kind);
    const delay = acarsState().training.autoFmc;
    const isRoute = kind === 'flightPlan';
    const route = db.active || db.initial;
    const payload = isRoute ? { route } : {
      winds: [...new Set(system.resolved.waypoints.filter(item => item.point).map(item => item.name))]
        .slice(0, 200).map(waypoint => ({
          waypoint, altitudeFt: system.performance.cruiseAltitudeFt, directionDeg: 250, speedKt: 30,
          forecastUtc: system.fmcClock.utc, validFromUtc: system.fmcClock.utc,
          validUntilUtc: system.fmcClock.utc + 3600000
        }))
    };
    return datalink.send(acarsState(), isRoute ? 'FMC FLT PLAN' : 'FMC WINDS', payload, Date.now(), {
      utc: system.fmcClock.utc, powered: acarsPower(), category: 'FMC', correlation: channel.id, expectReply: delay
    });
  }

  function interruptUplink() {
    const route = db.pending.routeLoad;
    const wind = db.pending.windLoad;
    if (route || wind) {
      const selected = uplinkLoading?.kind === 'winds' && wind ? 'winds' : route ? 'flightPlan' : 'winds';
      if (selected === 'flightPlan') {
        db.draft = null;
        delete db.pending.routeLoad;
      } else delete db.pending.windLoad;
      uplinkLoading = null;
    } else if (!acars.interruptReview(db.perfAcars, 'supplemental', Date.now())) return false;
    notify('UPLINK INTERRUPTED (SIM)', 'ACARS');
    return true;
  }

  function communicationAction(action, kind) {
    const state = db.perfAcars;
    const system = readSystem();
    const now = system.fmcClock.utc;
    const target = cdu().page === 'DES FORECASTS' ? 'DES' : 'CRZ';
    let error = '';
    if (action === 'comm-request') {
      const enabled = kind === 'supplemental' ? db.customer.acars : acarsRouteAllowed();
      const route = db.active || db.initial;
      error = !enabled ? 'ACARS NOT AVAILABLE' : datalinkBlocked() ||
        (kind === 'winds' && !windAvailable(system, target) ? 'REQUIRED DATA MISSING' :
          acars.request(state, kind, enabled, {
            createdAtUtc: now, requestRevision: db.routeRevision, target,
            request: { origin: route.origin, destination: route.dest, flightNumber: route.flt, companyRoute: route.companyRoute }
          }));
      if (!error && kind !== 'supplemental') {
        error = sendFmc(kind, system);
        if (error) acars.fail(state, kind);
      }
    } else if (action === 'comm-reject') {
      error = acars.finish(state, kind, false);
      if (!error && kind === 'flightPlan' && db.pending.routeLoad) {
        db.draft = null;
        delete db.pending.routeLoad;
      }
      if (!error && kind === 'winds') delete db.pending.windLoad;
    } else if (action === 'comm-load-route') {
      if (!configuredComm() || state.flightPlan.status !== 'REVIEW_PENDING') error = 'NO UPLINK DATA';
      else if (db.draft) error = 'ERASE ROUTE MOD FIRST (SIM)';
      else if (state.flightPlan.revision !== db.routeRevision) error = 'UPLINK STALE (SIM)';
      else {
        const payload = acars.routeUplink(state.flightPlan.payload, database, system.snapshot.position, db.companyRoutes);
        if (!payload) error = 'UPLINK STALE (SIM)';
        else {
          db.draft = copy(payload);
          plan.stage(db, 'routeLoad', { id: state.flightPlan.id, activated: false });
          if (state.flightPlan.auto) uplinkLoading = { until: Date.now() + 1700, kind: 'flightPlan' };
        }
      }
    } else if (action === 'comm-activate-route') {
      if (db.pending.routeLoad && db.draft) db.pending.routeLoad.activated = true;
    } else if (action === 'comm-winds-accept') {
      if (!configuredComm() || state.winds.status !== 'REVIEW_PENDING') error = 'NO UPLINK DATA';
      else if (!windAvailable(system, target) || state.winds.revision !== db.routeRevision ||
        !state.winds.payload.some(item => item.validFromUtc <= now && now <= item.validUntilUtc)) error = 'UPLINK STALE (SIM)';
      else if (db.pending.windLoad) error = 'ERASE WINDS FIRST (SIM)';
      else {
        plan.stage(db, 'windLoad', { id: state.winds.id, target });
        if (state.winds.auto) uplinkLoading = { until: Date.now() + 1700, kind: 'winds' };
      }
    } else if (action === 'comm-erase-winds') {
      delete db.pending.windLoad;
    } else if (action === 'comm-load-supp') {
      if (state.supplemental.status !== 'REVIEW_PENDING') error = 'NO UPLINK DATA';
      else {
        error = referenceData.importSupplement(db.navLayers, state.supplemental.payload, database, db.customer.newWaypointSoftware);
        if (!error) acars.finish(state, 'supplemental', true);
      }
    } else if (action === 'comm-send-supp') {
      const payload = copy(db.navLayers.supplemental);
      error = fmcDownlink('SUPPLEMENTAL NAV DATA', payload, now);
      if (!error) state.supplementalDownlink = { id: 'SUPP/' + now, direction: 'DOWNLINK', status: 'RECORDED LOCALLY',
        simulated: true, createdAtUtc: now, source: 'USER ENTRY', payload };
    } else if (action === 'comm-flight-report') {
      handleNavigationAction('nav-flight-report');
      return;
    } else if (action === 'comm-perf-report') {
      handlePerfAcars('report');
      return;
    }
    notify(error || (action === 'comm-request' ? 'REQUESTED (SIM)' : 'ACARS UPDATED (SIM)'), 'ACARS');
  }

  function trainingUplink(kind, raw, source, failRequest) {
    if (!db.customer.acars || kind !== 'supplemental' && !configuredComm()) return 'ACARS NOT AVAILABLE';
    if (failRequest) return acars.fail(db.perfAcars, kind);
    if (!acarsPower() || db.perfAcars.link.training.invalid) return 'INVALID OR STALE UPLINK (SIM)';
    const system = readSystem();
    let payload;
    const channel = db.perfAcars[kind];
    const revision = db.routeRevision;
    if (kind === 'flightPlan' && channel.requestRevision === revision) payload =
      acars.routeUplink(raw, database, system.snapshot.position, db.companyRoutes);
    if (kind === 'winds' && channel.requestRevision === revision) payload = acars.windsUplink(raw, system.resolved);
    if (kind === 'supplemental') {
      const draft = copy(db.navLayers);
      const error = referenceData.importSupplement(draft, { ...raw, source }, database, db.customer.newWaypointSoftware);
      if (error) return error;
      payload = { ...raw, source };
    }
    if (!payload) return 'INVALID OR STALE UPLINK (SIM)';
    const error = acars.receive(db.perfAcars, kind, payload, revision, { source, receivedAtUtc: system.fmcClock.utc, auto: db.perfAcars.link.training.autoFmc && source === 'TRAINING' });
    if (error) return error;
    acars.review(db.perfAcars, kind);
    return '';
  }

  function syncAcarsControls() {
    const unit = acarsState();
    for (const id of ['mu','vhf','sat','voice','full','invalid','printer-fail','silence','auto']) {
      const key = id === 'printer-fail' ? 'printerFail' : id === 'auto' ? 'autoFmc' : id;
      $('acars-' + id).checked = unit.training[key];
    }
    $('acars-delay').value = unit.training.delay;
    $('acars-vhf-state').value = unit.training.vhfState;
    $('acars-sat-state').value = unit.training.satState;
    $('acars-equipped').checked = unit.config.satcom;
  }

  function refreshAcarsMonitor() {
    if (!$('acars-training')?.open) return;
    const unit = acarsState();
    const report = unit.printer.slice(-10).map(job => [job.title + ' / ' + job.status, ...job.lines].join('\n')).join('\n\n');
    const monitor = $('acars-printer');
    if (monitor.textContent !== report) monitor.textContent = report;
    $('acars-link-readout').textContent = datalink.link(unit, acarsPower()).status + ' / ' +
      unit.tx.filter(item => datalink.liveStatuses.includes(item.status)).length + ' QUEUED / ' + unit.rx.length + ' RECEIVED';
  }

  function injectAcars(kind, system = readSystem()) {
    const { linkState: unit, flight, now, utc } = acarsContext(system);
    if (!acarsPower()) return 'FAIL';
    if (unit.training.invalid) return 'INVALID UPLINK (SIM)';
    switch (kind) {
      case 'FMC FLT PLAN': {
        if (!db.perfAcars.flightPlan?.id || !['REQUESTED','REVIEW_PENDING'].includes(db.perfAcars.flightPlan.status)) {
          communicationAction('comm-request', 'flightPlan');
        }
        const fixture = flight.route?.dest === 'RJOO' ? ['RJTT','RJFF'] : ['RJTT','RJOO'];
        return trainingUplink('flightPlan', { origin: fixture[0], dest: fixture[1], flt: '9801', legs: [] }, 'TRAINING', false);
      }
      case 'FMC WINDS': {
        if (db.perfAcars.winds.status !== 'REQUESTED') communicationAction('comm-request', 'winds');
        const altitude = system.performance.cruiseAltitudeFt;
        if (!Number.isFinite(altitude) || !system.resolved) return 'REQUIRED DATA MISSING';
        const distinct = [...new Set(system.resolved.waypoints.filter(leg => leg.point).map(leg => leg.name))];
        return trainingUplink('winds', distinct.map(waypoint => ({
          waypoint, altitudeFt: altitude, directionDeg: 220, speedKt: 40, forecastUtc: utc,
          validFromUtc: utc - 1000, validUntilUtc: utc + 3600000
        })), 'TRAINING', false);
      }
      default: {
        const inputs = {
          'FLT PLAN': { route: flight.route?.dest ? flight.route : { origin: 'RJTT', dest: 'RJOO', flt: '9801', legs: [] } },
          WEATHER: { stations: [flight.to || 'RJTT'], types: ['METAR', 'TAF'] },
          ATIS: { station: flight.to || 'RJTT', service: 'ARRIVAL ATIS' },
          'WT & BLNC': { zfw: flight.zfw, fuel: flight.fuel },
          'FREE TEXT': { replyAck: true, lines: ['CREW ACK EXERCISE'] }, 'SPOT NUMBER': {}
        };
        return datalink.inject(unit, kind, inputs[kind], now, utc) ? '' : 'REQUIRED DATA MISSING';
      }
    }
  }

  function mountAcarsControls() {
    syncAcarsControls();
    const panel = $('acars-training');
    for (const [id, states, setting] of [['acars-vhf-state', datalink.vhfStates.filter(item => item !== 'VOICE'), 'vhfState'],
      ['acars-sat-state', datalink.satStates, 'satState']]) {
      for (const name of states) $(id).append(new Option(name));
      $(id).value = acarsState().training[setting];
    }
    panel.addEventListener('toggle', refreshAcarsMonitor);
    panel.addEventListener('change', event => {
      const { id, checked, value, valueAsNumber } = event.target;
      const unit = acarsState();
      const keys = { 'printer-fail': 'printerFail', auto: 'autoFmc' };
      const key = id.slice('acars-'.length);
      if (key === 'equipped') unit.config.satcom = checked;
      else if (key === 'vhf-state' && datalink.vhfStates.includes(value)) unit.training.vhfState = value;
      else if (key === 'sat-state' && datalink.satStates.includes(value)) unit.training.satState = value;
      else if (key === 'delay' && Number.isFinite(valueAsNumber)) unit.training.delay = Math.max(300, Math.min(30000, valueAsNumber));
      else if (typeof unit.training[keys[key] || key] === 'boolean') unit.training[keys[key] || key] = checked;
      draw();
    });
    const displayResult = value => { $('acars-training-result').textContent = value; draw(); };
    $('acars-inject').onclick = () => displayResult(injectAcars($('acars-inject-kind').value) || 'TRAINING UPLINK RECEIVED');
    $('acars-event').onclick = () => displayResult(aoc.reportEvent(acarsContext(), $('acars-event-kind').value) ?
      'OOOI EVENT RECORDED' : 'EVENT OUT OF SEQUENCE');
    $('acars-scenario').onclick = () => {
      const choice = $('acars-scenario-kind').value;
      const context = acarsContext();
      const unit = acarsState();
      let error = '';
      if (choice === 'preflight') {
        const values = cdu().acars.fields;
        values.initFlight ||= '9801';
        values.initFrom ||= context.flight.from || 'RJTT';
        values.initTo ||= context.flight.to || 'RJOO';
        error = aoc.action(context, 'send', ['INITIALIZE', {}]);
        if (!error) injectAcars('FLT PLAN');
        go('INITIALIZE');
      } else if (choice === 'flight-plan' || choice === 'interrupt') {
        error = injectAcars('FMC FLT PLAN');
        if (!error) go('RTE 1');
      } else if (choice === 'weather') {
        cdu().acars.fields.wxSta1 ||= context.flight.to || 'RJTT';
        if (!cdu().acars.wxTypes.length) cdu().acars.wxTypes.push('METAR');
        go('WEATHER');
      } else if (choice === 'failure') {
        unit.training.vhf = false;
        unit.training.sat = false;
        go('LINK STATUS');
      } else if (choice === 'arrival') {
        injectAcars('SPOT NUMBER');
        go('ACARS ARRIVAL');
      } else {
        injectAcars('FREE TEXT');
        injectAcars('ATIS');
        datalink.advisory(unit, 'SELECT REJECT REASON', Date.now(), cduId);
        datalink.advisory(unit, 'UTC UPDATED', Date.now(), cduId);
        go('ACARS');
      }
      syncAcarsControls();
      displayResult(error || 'TRAINING SCENARIO READY');
    };
  }

  function mountCommunicationControls() {
    $('comm-open').onclick = () => { if (live() && configuredComm()) go('FMC COMM'); };
    $('comm-waypoints').checked = !!db.customer.newWaypointSoftware;
    $('comm-waypoints').onchange = () => {
      db.customer.newWaypointSoftware = $('comm-waypoints').checked;
      draw();
    };
    for (const [id, key] of [['comm-op-flight', 'flightReport'], ['comm-op-perf', 'perfReport']]) {
      $(id).checked = !!db.customer.operatorPrompts?.[key];
      $(id).onchange = () => {
        db.customer.operatorPrompts = { ...db.customer.operatorPrompts, [key]: $(id).checked };
        draw();
      };
    }
    $('comm-import').onsubmit = event => {
      event.preventDefault();
      const kind = $('comm-kind').value;
      const failed = event.submitter?.id === 'comm-fail';
      let raw;
      try {
        if (!failed) raw = JSON.parse($('comm-payload').value);
      } catch {
        $('comm-result').textContent = 'INVALID JSON';
        return;
      }
      const error = trainingUplink(kind, raw, $('comm-origin').value, failed);
      const status = error || (failed ? 'REQUEST FAILED (SIM)' : 'UPLINK RECEIVED (SIM)');
      $('comm-result').textContent = status;
      notify(status, 'ACARS');
      draw();
    };
  }

  function holdEntries() {
    const entries = db.holding.entries.filter(item => !item.completed && item.revision === db.routeRevision);
    const pending = db.pending.hold;
    return pending ? [pending, ...entries.filter(entry => entry.id !== pending.id)] : entries;
  }

  function selectedHolding() {
    const entries = holdEntries();
    return entries[Math.min(cdu().catalog, entries.length - 1)] ?? null;
  }

  function defineHold(system, index, ppos = false) {
    const leg = ppos ? { name: 'PPOS', point: system.snapshot.fmc } : system.resolved?.waypoints[index];
    if (!leg?.point || !system.resolved || index < db.sim.sequence) return 'INVALID HOLD FIX (SIM)';
    const existing = !ppos && db.holding.entries.find(item =>
      item.routeIndex === index && item.revision === db.routeRevision && !item.completed);
    if (db.holding.flying && db.holding.flying.hold.id === existing?.id) return 'HOLD ACTIVE (SIM)';
    const item = holding.definition(leg, index, db.routeRevision, { altitude: system.snapshot.position.alt,
      bearing: system.progress?.course ?? system.snapshot.position.track, ppos, id: existing?.id ?? db.holding.nextId++ });
    plan.stage(db, 'hold', existing || item);
    go('HOLD');
    return '';
  }

  function referenceEdit(type, input, system, supplied) {
    const state = cdu();
    const runway = type === 'WAYPOINT' && referenceData.idValid('RUNWAY', input);
    type = runway ? 'RUNWAY' : type;
    const match = supplied || referenceData.find(db.navLayers, database, type, input, system.snapshot.position,
      db.active?.dest || R().dest || R().origin);
    const fromSupplemental = state.page === 'SUPP SUMMARY' || state.navEditLayer === 'supplemental' && state.page === 'TEMP NAV DATA';
    state.navReturn = fromSupplemental || match?.layer === 'supplemental' ? 'SUPP NAV DATA' : 'NAVIGATION REFERENCE';
    state.navEditLayer = fromSupplemental ? 'supplemental' : 'temporary';
    state.navDetail = match ? copy(match) : { type, name: input };
    go(type + ' REFERENCE');
  }

  function findFix(identifier, system) {
    const airport = db.active?.dest || R().dest || R().origin;
    const runway = referenceData.idValid('RUNWAY', identifier);
    const point = runway ? referenceData.permanent(database, 'RUNWAY', identifier, system.snapshot.position, airport) :
      database.find(identifier, system.snapshot.position);
    return point && Number.isFinite(point.lat) && Number.isFinite(point.lon) ? { ...point, name: identifier } : null;
  }

  function validArrivalEntry(key, input) {
    if (key.startsWith('app-')) return approachModel.parse(key.slice(4), input, db.perfConfig.weightUnit) !== null;
    if (key.startsWith('ref-ident-')) return referenceData.idValid(key.slice(10), input) ||
      key === 'ref-ident-WAYPOINT' && referenceData.idValid('RUNWAY', input);
    if (key.startsWith('ref-edit-')) return referenceData.parse(key.slice(9), input, cdu().navDetail) !== null;
    if (key === 'ref-date') return !!referenceData.date(input);
    if (key === 'ref-delete-one') return false;
    if (key === 'hold-at') return /^(?:HOLD AT )?[A-Z0-9]{1,7}$/.test(input);
    if (key.startsWith('hold-')) return !!holding.parse(key.slice(5), input, simTime());
    if (key === 'fix-ident') return /^[A-Z0-9]{1,7}$/.test(input) || referenceData.idValid('RUNWAY', input);
    if (key.startsWith('fix-entry-')) return fixReference.parse(input) !== null;
    return false;
  }

  function writeArrivalEntry(key, input, deleting) {
    const state = cdu();
    const system = readSystem();
    if (key.startsWith('app-')) {
      const setting = key.slice(4);
      const value = deleting ? null : approachModel.parse(setting, input, db.perfConfig.weightUnit);
      if (setting === 'weight') db.approach.manualWeightKg = value;
      if (setting === 'speed') db.approach.selected = value ? { ...value, referenceWeightKg: system.approach.referenceGrossWeightKg } : null;
      if (setting === 'wind') db.approach.windCorrectionKt = value ?? 5;
      return true;
    }
    if (key.startsWith('ref-ident-') && !deleting) {
      referenceEdit(key.slice(10), input, system);
      return true;
    }
    if (key === 'ref-date') {
      db.navLayers.supplementalEffectiveDate = deleting ? null : referenceData.date(input);
      return true;
    }
    if (key === 'ref-delete-one' && deleting) {
      const record = state.navDetail;
      if (!record?.layer || record.layer === 'permanent') return false;
      db.navLayers[record.layer] = db.navLayers[record.layer].filter(item => item.type !== record.type || item.name !== record.name);
      go(state.navReturn);
      return true;
    }
    if (key.startsWith('ref-edit-')) {
      const attribute = key.slice(9);
      const current = state.navDetail;
      const update = { ...current };
      if (attribute === 'coordinates') Object.assign(update, deleting ? { lat: null, lon: null } : referenceData.parse(attribute, input, current));
      else update[attribute] = deleting ? null : referenceData.parse(attribute, input, current);
      if (attribute === 'classification' && update.frequency !== null &&
          referenceData.frequencyUnit(current.classification) !== referenceData.frequencyUnit(update.classification)) update.frequency = null;
      if (current.layer) {
        if (!db.navLayers[current.layer].some(item => item.type === current.type && item.name === current.name)) {
          return 'NAV RECORD REMOVED (SIM)';
        }
        const error = referenceData.store(db.navLayers, current.layer, update, database, db.customer.newWaypointSoftware);
        if (error) return error;
      }
      state.navDetail = update;
      return true;
    }
    if (key === 'hold-at' && !deleting) {
      const target = input.replace(/^HOLD AT /, '');
      const index = system.resolved?.waypoints.findIndex((item, index) => item.name === target && index >= db.sim.sequence) ?? -1;
      return defineHold(system, index) || true;
    }
    if (key.startsWith('hold-')) {
      const target = selectedHolding();
      if (!target || db.holding.flying?.hold.id === target.id) return 'HOLD ACTIVE (SIM)';
      if (deleting && !['hold-efc', 'hold-target'].includes(key)) return false;
      const patch = deleting ? key === 'hold-efc' ? { efcTimeUtc: null } : { targetAltitudeFt: null, targetSpeedKt: null } :
        holding.parse(key.slice(5), input, system.fmcClock.utc);
      plan.stage(db, 'hold', { ...target, ...patch });
      cdu().catalog = 0;
      return true;
    }
    const fixIndex = Math.min(1, state.catalog);
    const current = db.fixInfo[fixIndex];
    if (key === 'fix-ident') {
      const fix = deleting ? null : findFix(input, system);
      if (!deleting && !fix) return { text: 'FIX NOT IN DATABASE (SIM)', category: 'DATABASE' };
      if (!deleting && fix.type === 'FIX' && input.length > 6) return false;
      db.fixInfo[fixIndex] = { ...fixReference.initial(), fix };
      return true;
    }
    if (key === 'fix-abeam' && deleting) {
      current.abeam = false;
      return true;
    }
    if (key.startsWith('fix-entry-') && current.fix) {
      current.entries[Number(key.at(-1))] = deleting ? null : fixReference.parse(input);
      return true;
    }
    return false;
  }

  function arrivalAction(name, arg) {
    const system = readSystem();
    const state = cdu();
    let error = '';
    if (name === 'app-gs') db.approach.glideslopeEnabled = !db.approach.glideslopeEnabled;
    else if (name === 'app-vref') {
      const candidate = system.approach.candidates.find(item => item.flapSetting === arg && Number.isFinite(item.vrefKt));
      if (candidate) db.approach.selected = { ...candidate };
    } else if (name === 'ref-open-item') referenceEdit(arg.type, arg.name, system, arg);
    else if (name === 'ref-supp-add') {
      go('TEMP NAV DATA');
      state.navEditLayer = 'supplemental';
    } else if (name === 'ref-save') {
      const layer = state.navEditLayer;
      const record = state.navDetail;
      error = referenceData.store(db.navLayers, layer, record, database, db.customer.newWaypointSoftware);
      if (!error) state.navDetail = { ...record, layer };
    } else if (name === 'ref-delete-all') {
      if (!state.confirmSupplementalDelete) state.confirmSupplementalDelete = true;
      else {
        db.navLayers.supplemental = [];
        db.navLayers.supplementalEffectiveDate = null;
        state.confirmSupplementalDelete = false;
      }
    } else if (name === 'hold-select') error = defineHold(system, arg);
    else if (name === 'hold-ppos') error = defineHold(system, db.sim.sequence, true);
    else if (name === 'hold-erase') {
      delete db.pending.hold;
      delete db.pending.holdExit;
    } else if (name === 'hold-exit' && db.holding.flying?.status === 'ACTIVE') {
      plan.stage(db, 'holdExit', db.holding.flying.hold.id);
    } else if (name === 'fix-abeam' || name === 'fix-transfer') {
      const current = db.fixInfo[Math.min(1, state.catalog)];
      const entry = arg === 'abeam' ? { abeam: true } : current.entries[arg];
      const hit = fixReference.predict(current.fix, entry, system.fixContext);
      if (name === 'fix-abeam') current.abeam = true;
      if (name === 'fix-transfer' && hit) {
        let id;
        do {
          id = 'XF' + String(db.nextFixId++).padStart(4, '0');
        } while (database.find(id, null) || R().legs.some(leg => leg.name === id));
        state.generatedFix = { name: id, lat: hit.lat, lon: hit.lon, originalFix: current.fix.name,
          radialDeg: hit.fromFix.bearing, distanceNm: hit.fromFix.distance, source: 'SIMULATED FIX INTERSECTION' };
        pad.data(state.pad, id);
      }
    }
    if (error) notify(error, 'ERROR', 'CONDITION');
  }

  let nearestCache = null;
  let navigationControls;
  function nearestAlternates(position) {
    if (!position || !activeBank()) return [];
    if (nearestCache?.lat === position.lat && nearestCache.lon === position.lon && nearestCache.database === database) {
      return nearestCache.results;
    }
    const results = navigationPredictions.nearest(position, database.catalog.airports).map(point => ({
      id: point.icao || point.name, point, type: 'AIRPORT', via: 'DIRECT'
    }));
    nearestCache = { lat: position.lat, lon: position.lon, database, results };
    return results;
  }

  function validNavigationEntry(key, input) {
    if (key.startsWith('alternate-')) return /^[A-Z0-9]{1,5}$/.test(input);
    if (key.includes('-inhibit-')) return /^[A-Z0-9]{1,7}$/.test(input);
    if (key === 'offset-distance') return !!offsetEngine.parse(input);
    if (key === 'offset-start' || key === 'offset-end') return /^[A-Z0-9]{1,6}$/.test(input);
    if (key === 'rta-wpt') return /^[A-Z0-9]{1,7}$/.test(input);
    if (key === 'rta-time') return rtaEngine.time(input, 0) !== null;
    if (key === 'rnp-lateral') return /^\d{1,2}(?:\.\d{1,2})?$/.test(input) && +input >= 0.01 && +input <= 20;
    return key === 'rnp-vertical' && /^\d{2,4}$/.test(input) && +input >= 10 && +input <= 9999;
  }

  function routeForNavigation(system) {
    return db.draft ? database.resolveRoute(db.draft, system.snapshot.position) : system.resolved;
  }

  function stageRta(target, system = readSystem()) {
    const sequence = db.draft && !plan.sameLegs(db.active, db.draft) ? 0 : db.sim.sequence;
    const error = navigationMonitor.validateRta(target, routeForNavigation(system), sequence);
    if (error) return { text: error, category: 'CONDITION' };
    plan.stage(db, 'rta', target);
    return true;
  }

  function editOffset(key, input, deleting, system) {
    const current = db.offsetDraft || system.offsetStatus.active;
    if (key === 'offset-distance' && deleting) {
      db.offsetDraft = null;
      delete db.settings.offset;
      if (system.offsetStatus.active) plan.stage(db, 'offset', null);
      else delete db.pending.offset;
      return true;
    }
    if (key !== 'offset-distance' && !current) return false;
    const draft = { startWaypointId: current?.startWaypointId ?? null, endWaypointId: current?.endWaypointId ?? null,
      direction: current?.direction, distanceTenthsNm: current?.distanceTenthsNm };
    const route = routeForNavigation(system);
    const sequence = db.draft && !plan.sameLegs(db.active, db.draft) ? 0 : db.sim.sequence;
    if (key === 'offset-distance') Object.assign(draft, offsetEngine.parse(input));
    else {
      const attribute = key === 'offset-start' ? 'startWaypointId' : 'endWaypointId';
      if (!deleting) {
        const exists = database.find(input, system.snapshot.position) || offsetEngine.routeContains(route, input);
        const error = offsetEngine.checkWaypoint(route, input, sequence, exists);
        if (error) return { text: error, category: 'CONDITION' };
      }
      draft[attribute] = deleting ? null : input;
    }
    let geometry;
    if (draft.startWaypointId && draft.endWaypointId) {
      geometry = offsetEngine.build(draft, route, sequence);
      if (geometry.error) return { text: geometry.error, category: 'CONDITION' };
    }
    db.offsetDraft = draft;
    if (geometry) plan.stage(db, 'offset', draft);
    else delete db.pending.offset;
    return true;
  }

  function writeNavigationEntry(key, input, deleting) {
    const system = readSystem();
    if (key.startsWith('alternate-')) {
      const index = Number(key.at(-1));
      const value = deleting ? null : navigationMonitor.alternateEntry(input, database, system.snapshot.fmc || system.snapshot.position);
      if (!deleting && !value) return { text: 'IDENT NOT IN DB (SIM)', category: 'DATABASE' };
      db.navReview.alternates[index] = value;
      delete db.settings.alternate;
      return true;
    }
    if (key.includes('-inhibit-')) {
      const [type, , index] = key.split('-');
      const ids = db.options[type + 'Ids'] || [null, null];
      if (!deleting && !radio[type].some(station => station.id === input)) return { text: 'NAVAID NOT IN DB (SIM)', category: 'DATABASE' };
      if (!deleting && ids.some((id, i) => id === input && i !== Number(index))) return { text: 'ALREADY INHIBITED (SIM)', category: 'CONDITION' };
      ids[Number(index)] = deleting ? null : input;
      db.options[type + 'Ids'] = ids;
      return true;
    }
    if (key.startsWith('offset-')) return editOffset(key, input, deleting, system);
    if (key.startsWith('rnp-')) {
      const setting = key === 'rnp-lateral' ? 'rnp' : 'rnpVertical';
      if (deleting) delete db.settings[setting];
      else db.settings[setting] = Number(input);
      return true;
    }
    const current = Object.hasOwn(db.pending, 'rta') ? db.pending.rta : db.verticalPlan.rta;
    if (key === 'rta-wpt') return stageRta(deleting ? null :
      { waypoint: input, utc: current?.waypoint === input ? current.utc : null }, system);
    if (key === 'rta-time' && current?.waypoint) return stageRta({ waypoint: current.waypoint,
      utc: deleting ? null : rtaEngine.time(input, system.fmcClock.utc) }, system);
    return false;
  }

  function sequenceWaypoint(automatic, system = readSystem()) {
    if (!available() || db.holding.flying?.hold.revision === db.routeRevision) return;
    const before = db.sim.sequence;
    const position = system.snapshot.position;
    const error = plan.sequence(db, system.resolved, automatic, { passedAtUtc: system.fmcClock.utc,
      altitudeFt: position.alt, headingDeg: position.heading, fuelWeightKg: system.performance.actualFuelWeightKg });
    if (error) notify(error, 'ERROR', error === 'WAYPOINT NOT IN DB' ? 'DATABASE' : 'CONDITION');
    if (before !== db.sim.sequence) log(automatic ? 'AUTO SEQUENCE' : 'NEXT LEG (SIM)');
    draw();
  }

  function handleNavigationAction(action, arg) {
    const state = cdu();
    const system = readSystem();
    let error = '';
    if (action === 'nav-alternate') {
      state.alternateReview = arg;
      go('ALTN DETAIL');
      return;
    }
    if (action === 'nav-previous-alternate') {
      state.alternateReview = state.previousAlternateReview;
      go(state.nearestReturn || 'ALTERNATE DESTINATION');
      return;
    }
    if (action === 'nav-alternate-via') {
      const selection = state.alternateReview;
      const chosen = selection?.nearest ? selection.target : db.navReview.alternates[selection?.index ?? 0];
      if (chosen) chosen.via = chosen.via === 'MISAPP' ? 'DIRECT' : 'MISAPP';
    } else if (action === 'nav-erase') {
      delete db.pending[arg];
      if (arg === 'offset') {
        db.offsetDraft = null;
        delete db.settings.offset;
      }
    } else if (action === 'nav-load-rta') {
      const result = stageRta(db.perfAcars.rtaUplink, system);
      if (result === true) acars.acceptRta(db.perfAcars);
      else error = result.text;
    } else if (action === 'nav-flight-report') {
      const report = {
        flightNumber: db.active?.flt || db.initial.flt || '', origin: db.active?.origin || db.initial.origin,
        destination: db.active?.dest || db.initial.dest, fuelWeightKg: system.performance.actualFuelWeightKg
      };
      error = fmcDownlink('FLIGHT REPORT', report, system.fmcClock.utc) ||
        acars.flightReport(db.perfAcars, db.customer.acars, report, system.fmcClock.utc);
    } else if (action === 'nav-weather') {
      const targets = state.page === 'NEAREST AIRPORTS' ? nearestAlternates(system.snapshot.fmc) : db.navReview.alternates.filter(Boolean);
      const destination = findAirport(db.active?.dest || db.initial.dest, system.snapshot.position);
      const airports = targets.filter(target => target.type === 'AIRPORT')
        .map(target => findAirport(target.id, system.snapshot.position)).filter(Boolean).map(airport => airport.icao || airport.name);
      const stations = destination ? [destination.icao || destination.name, ...airports] : airports;
      error = !db.customer.acars ? 'ACARS NOT AVAILABLE' : datalinkBlocked() ||
        acars.weatherRequest(db.perfAcars, true, stations, system.fmcClock.utc);
      if (!error) fmcDownlink('WEATHER REQUEST', { stations }, system.fmcClock.utc);
    }
    if (error) notify(error, 'ADVISORY', 'CONDITION');
    else if (action === 'nav-flight-report' || action === 'nav-weather') {
      notify('ACARS UPDATED (SIM)', 'ACARS', 'ACARS', { clearableByPageChange: true });
    }
    draw();
  }

  function refreshNavigationControls(system) {
    navigationControls?.refresh(system);
  }

  function mountNavigationControls() {
    navigationControls = window.McduNavigationControls.mount({
      read: () => ({ review: db.navReview, region: db.settings.navRegion, acars: db.perfAcars }),
      setAir: (key, value) => { db.navReview.air[key] = value; draw(); },
      setRegion: value => { db.settings.navRegion = value; draw(); },
      tune: (side, value) => {
        const parsed = window.McduRadio.parseManual(value);
        const stations = parsed?.type ? radio[parsed.type] : [...radio.vor, ...radio.loc];
        if (value && (!parsed || !stations.some(station => station.id === parsed.identifier))) return 'NAVAID NOT IN DATABASE (SIM)';
        db.navReview.manualRadio[side] = value;
        db.navRadio[side].manual = false;
        draw();
        return value ? side + ' RADIO MANUAL (SIM)' : side + ' RADIO AUTO (SIM)';
      },
      storeWeather: (id, value) => {
        const airport = findAirport(id, db.sim);
        if (!airport || !value) return 'ENTER AIRPORT AND TRAINING WEATHER';
        db.navReview.trainingWeather[airport.icao || airport.name] = value;
        save();
        return 'TRAINING WEATHER SAVED LOCALLY';
      },
      storeRta: value => {
        if (!db.customer.acars) return 'ACARS NOT AVAILABLE';
        const parsed = verticalPerf.parse('rta', value);
        if (!parsed) return 'USE IDENT/HHMM[SS] FOR LOCAL RTA';
        const system = readSystem();
        acars.receiveRta(db.perfAcars, { waypoint: parsed.waypoint,
          utc: rtaEngine.time(value.split('/')[1], system.fmcClock.utc) }, system.fmcClock.utc);
        notify('RTA UPLINK (SIM)', 'ACARS');
        draw();
        return 'LOCAL RTA UPLINK AVAILABLE';
      },
      sequence: () => sequenceWaypoint(false)
    });
  }

  function execute() {
    if (!plan.pending(db) || !available() || db.pending.routeLoad && !db.pending.routeLoad.activated) return;
    const { snapshot } = readSystem();
    const routeChanged = !!db.draft;
    const previousRoute = db.active;
    const revisedRoute = db.draft ? database.resolveRoute(db.draft, snapshot.position) : db.active ?
      database.resolveRoute(db.active, snapshot.position) : null;
    const sequence = db.draft && !plan.sameLegs(db.active, db.draft) ? 0 : db.sim.sequence;
    let shift;
    let activatedOffset;
    const error = plan.commit(db, {
      position: snapshot.fmc || snapshot.position,
      validate: pending => {
        if (pending.routeLoad && (!routeChanged || db.perfAcars.flightPlan.status !== 'REVIEW_PENDING' ||
            db.perfAcars.flightPlan.id !== pending.routeLoad.id || db.perfAcars.flightPlan.revision !== db.routeRevision ||
            !acars.routeUplink(db.draft, database, snapshot.position, db.companyRoutes) || !revisedRoute?.origin || !revisedRoute.destination ||
            revisedRoute.waypoints.some(item => !item.point))) return 'UPLINK STALE (SIM)';
        if (pending.windLoad) {
          const pendingWind = db.perfAcars.winds;
          const now = readSystem().fmcClock.utc;
          if (routeChanged || pendingWind.status !== 'REVIEW_PENDING' || pendingWind.id !== pending.windLoad.id ||
              pendingWind.revision !== db.routeRevision || !pendingWind.payload.some(item =>
                item.validFromUtc <= now && now <= item.validUntilUtc)) return 'UPLINK STALE (SIM)';
        }
        if (pending.hold) {
          const error = routeChanged ? 'EXEC ROUTE BEFORE HOLD (SIM)' :
            holding.validate(pending.hold, revisedRoute, db.routeRevision, sequence);
          if (error) return error;
        }
        if (pending.holdExit && (routeChanged || db.holding.flying?.hold.id !== pending.holdExit ||
            db.holding.flying?.status !== 'ACTIVE')) return 'HOLD EXIT NOT AVAILABLE (SIM)';
        if (routeChanged && db.holding.flying) return 'EXIT ACTIVE HOLD FIRST (SIM)';
        if (Object.hasOwn(pending, 'rta')) {
          const error = navigationMonitor.validateRta(pending.rta, revisedRoute, sequence);
          if (error) return error;
        }
        if (pending.offset) {
          activatedOffset = offsetEngine.build(pending.offset, revisedRoute, sequence);
          if (activatedOffset.error) return activatedOffset.error;
        }
        if (!pending.posShift?.value) return '';
        const current = snapshot.channels.fmc[pending.posShift.fmc].rawPosition;
        if (!current) return 'NO FMC POSITION';
        shift = navigation.course(current, navigation.readCoordinate(pending.posShift.value));
        return shift.distance > 10 ? 'POS SHIFT LIMIT' : '';
      },
      apply: pending => {
        if (pending.posShift) {
          if (shift) db.corrections[pending.posShift.fmc] = { distance: shift.distance, bearing: shift.bearing || 0 };
          else delete db.corrections[pending.posShift.fmc];
        }
        if (pending.hold) {
          db.holding.entries = [...db.holding.entries.filter(item => item.id !== pending.hold.id), pending.hold];
        }
        if (pending.holdExit) db.holding.flying.status = 'EXIT_COMMITTED';
        if (pending.routeLoad) {
          acars.finish(db.perfAcars, 'flightPlan', true);
          notify('FLT PLAN LOADED (SIM)', 'ACARS');
        }
        if (pending.windLoad) {
          const uplink = db.perfAcars.winds;
          db.verticalPlan.enrouteWind = { revision: db.routeRevision, entries: copy(uplink.payload), source: uplink.source };
          if (pending.windLoad.target === 'DES') {
            const destination = revisedRoute.destination;
            const layers = uplink.payload.filter(item => item.waypoint === destination.name || item.waypoint === destination.icao);
            const unique = [...new Map(layers.sort((a,b) => b.altitudeFt - a.altitudeFt)
              .map(item => [item.altitudeFt, item])).values()].slice(0, 4);
            if (unique.length) db.verticalPlan.forecast.windLayers = Object.fromEntries(unique.map((item, i) =>
              ['wind-' + (i + 1), { altitudeFt: item.altitudeFt, direction: item.directionDeg, speed: item.speedKt, valid: true }]));
          }
          acars.finish(db.perfAcars, 'winds', true);
        }
        if (Object.hasOwn(pending, 'rta')) db.verticalPlan.rta = pending.rta;
        if (Object.hasOwn(pending, 'offset')) {
          db.offsetActive = activatedOffset ? { ...pending.offset, ...activatedOffset,
            sourceRouteRevision: db.routeRevision + Number(routeChanged) } : null;
          delete db.settings.offset;
        }
      }
    });
    if (error) notify(error);
    if (!error) {
      if (routeChanged) {
        db.routeRevision++;
        if (previousRoute?.origin !== db.active.origin ||
            approachModel.runwayKey(previousRoute) !== approachModel.runwayKey(db.active) || db.active.flt && !previousRoute?.flt) {
          db.approach.completedRunway = null;
        }
      }
      log('EXEC');
    }
  }

  function stopBite() {
    clearTimeout(biteTimer);
    biteTimer = 0;
    if ($('nd-bite-pattern')) $('nd-bite-pattern').hidden = true;
  }

  function bite(action, color) {
    const state = cdu();
    if (!ground()) { notify('TEST INHIBITED', 'ERROR', 'CONDITION'); return; }
    if (action === 'optical') {
      state.result = color.toUpperCase();
      $('du').textContent = '';
      $('nd-bite-pattern').hidden = false;
      $('nd-bite-pattern').style.background = color === 'stripe' ? 'repeating-linear-gradient(90deg,white 0 10px,black 10px 20px)' : color;
      $('du').style.background = color === 'stripe' ? 'repeating-linear-gradient(90deg,white 0 10px,black 10px 20px)' : color;
    } else if (!biteTimer) {
      state.result = 'IN PROGRESS';
      biteTimer = setTimeout(() => {
        biteTimer = 0;
        if (state !== cdu() || !live()) return;
        state.result = maintenance.result(state.page, failed, ground());
        log(state.page + ' ' + state.result);
        draw();
      }, 1800);
    }
  }

  function action(cell) {
    const state = cdu();
    const snapshot = () => readAircraft();
    if (/^(app|ref|hold|fix)-/.test(cell.action)) {
      arrivalAction(cell.action, cell.arg);
      draw();
      return;
    }
    if (cell.action === 'acms') { acmsAction(...cell.arg); draw(); return; }
    if (cell.action === 'maint') { maintAction(...cell.arg); draw(); return; }
    if (cell.action === 'aoc') {
      const error = aoc.action(acarsContext(), ...cell.arg);
      if (error) datalink.advisory(acarsState(), error, Date.now(), cduId);
      draw();
      return;
    }
    if (cell.action?.startsWith('comm-')) {
      communicationAction(cell.action, cell.arg);
      draw();
      return;
    }
    switch (cell.action) {
      case 'nd-review-step': {
        const system = readSystem();
        const review = planReview(system);
        if (review.index !== null) {
          ndReview = { ...ndReview, ...ndBus.step(ndReview, review.route, review.key, review.activeIndex) };
          state.leg = Math.floor(ndReview.index / 5);
        }
        break;
      }
      case 'connect': connect(); return;
      case 'gps': pad.data(state.pad, encoded(snapshot().gps)); state.positionEntrySource='CDU_GPS'; break;
      case 'last-position': pad.data(state.pad,encoded(db.pos.last)); state.positionEntrySource='CDU_LAST_POS'; break;
      case 'ref': pad.data(state.pad, encoded(findAirport(db.pos.ref, snapshot().position))); state.positionEntrySource='CDU_REF_AIRPORT'; break;
      case 'gate': pad.data(state.pad, encoded(preflight.gate(gates, findAirport(db.pos.ref, snapshot().position), db.pos.gate))); break;
      case 'nav-flight-report':
      case 'nav-weather':
      case 'nav-alternate':
      case 'nav-previous-alternate':
      case 'nav-alternate-via':
      case 'nav-erase':
      case 'nav-load-rta':
        handleNavigationAction(cell.action, cell.arg);
        return;
      case 'configure-acars': if (ground()) db.customer.acars = !db.customer.acars; break;
      case 'terminal-choice':
        write({ obj: 'route', key: cell.arg.field }, cell.arg.value, false);
        pad.data(state.pad);
        go(cell.arg.section);
        return;
      case 'activate': notify(plan.activate(db), 'ERROR', 'CONDITION'); break;
      case 'erase': plan.erase(db); break;
      case 'erase-system': for (const key of cell.arg) delete db.pending[key]; break;
      case 'perf-erase-init': perfState.eraseInit(db.perf); break;
      case 'perf-thrust': {
        const error = perfEngine.selectThrust(db.perf, cell.arg.type, cell.arg.mode, db.perfConfig);
        if (error) notify(error, 'ERROR', 'CONDITION');
        else log('THRUST ' + cell.arg.mode);
        break;
      }
      case 'perf-qrh': db.perf.qrhMode = !db.perf.qrhMode; break;
      case 'perf-confirm-speed': notify(takeoff.confirmSpeed(db.perf, cell.arg), 'ERROR', 'CONDITION'); break;
      case 'perf-acars': handlePerfAcars(cell.arg); break;
      case 'optical':
      case 'test': bite(cell.action, cell.arg); break;
      case 'inhibit':
        db.options[cell.arg] = !db.options[cell.arg];
        log(cell.arg.toUpperCase() + ' ' + (db.options[cell.arg] ? 'INHIBIT' : 'AUTO'));
        break;
      case 'guidance':
        db.requests[cell.arg] = !db.requests[cell.arg];
        break;
      case 'vertical-modes':
        state.verticalPage = cell.arg;
        go('VERT MODES');
        return;
      case 'vertical-mode':
        verticalPerf.setMode(db.verticalPlan, ...cell.arg);
        go(cell.arg[0]);
        return;
      case 'vertical-strategy':
        db.verticalPlan.descentStrategy = cell.arg;
        verticalRuntime.descentSelected = !ground();
        if (cell.arg === 'SPD') {
          verticalRuntime.earlyDescent = false;
          verticalRuntime.capture = 'INACTIVE';
        }
        go('DES');
        return;
      case 'vertical-early':
        selectEarlyDescent();
        break;
      case 'vertical-cancel-alt':
        db.verticalPlan.requestedCruiseAltitudeFt = null;
        verticalRuntime.intervention = false;
        go('CRZ');
        return;
      case 'vertical-engine':
        db.verticalPlan.advisoryEngine = db.verticalPlan.advisoryEngine === 'L' ? 'R' : 'L';
        break;
      case 'company-save':
        db.companyRoutes[db.reference.company] = copy(db.active);
        log('COMPANY ROUTE SAVED');
        break;
      case 'company-load':
        db.draft = copy(db.companyRoutes[db.reference.company]);
        go('RTE 1');
        return;
    }
    draw();
  }

  function lsk(row, side) {
    if (!live() || !isAcars(cdu().page) && transferInProgress()) return;
    if (!isAcars(cdu().page)) acars.deferReview(db.perfAcars, 'supplemental', Date.now());
    const state = cdu();
    const key = row + 1 + (side === 0 ? 'L' : 'R');
    const slot = view(readSystem()).slots[key];
    if (state.acars.entryError && isAcars(state.page)) return;
    lskEngine.operate(slot, state.pad.entry, {
      dismissMessage: () => pad.notice(state.pad)?.category === 'ENTRY_ERROR',
      open: page => {
        if (state.page === 'INIT/REF INDEX' && page === 'NAVIGATION REFERENCE' && state.pad.entry.text === 'SUPP') {
          pad.data(state.pad);
          go('SUPP NAV DATA');
        } else if (page === 'GROUND TESTS' && !ground()) notify('TEST INHIBITED', 'ERROR', 'CONDITION');
        else go(page);
      },
      action, value, valid, write,
      copy: text => pad.data(state.pad, text),
      error: (text, category) => {
        if (isAcars(state.page)) state.acars.entryError = text;
        else notify(text, 'ERROR', category);
      }
    });
    if (slot.enabled) draw();
  }

  function changePage(direction) {
    const state = cdu();
    const max = Math.floor(R().legs.length / 5);
    if (state.page === 'PERF INIT' && direction === 1) go('PERF LIMITS');
    else if (state.page === 'PERF LIMITS' && direction === -1) go('PERF INIT');
    else if (state.page === 'POS INIT' && direction === 1) go('POS REF');
    else if (state.page === 'POS REF') go(direction === 1 ? 'POS SHIFT' : 'POS INIT');
    else if (state.page === 'POS SHIFT' && direction === -1) go('POS REF');
    else if (state.page === 'SUPP NAV DATA' && direction === 1) go('SUPP SUMMARY');
    else if (state.page === 'SUPP NAV DATA' && direction === -1) go('INIT/REF INDEX');
    else if (state.page === 'SUPP SUMMARY' && direction === -1 && state.catalog === 0) go('SUPP NAV DATA');
    else if (state.page === 'RTE 1' && direction === 1) go('RTE 2');
    else if (state.page === 'RTE 2') {
      if (direction === -1 && state.route === 0) go('RTE 1');
      else state.route = Math.max(0, Math.min(max, state.route + direction));
    } else if (state.page === 'LEGS') state.leg = Math.max(0, Math.min(max, state.leg + direction));
    else {
      const screen = view(readSystem());
      if (screen.total) {
        const next = Math.max(0, Math.min(screen.total - 1, state.catalog + direction));
        if (next !== state.catalog) pad.clearTransient(state.pad);
        state.catalog = next;
      }
    }
  }

  function key(name) {
    if (!live()) return;
    const state = cdu();
    if (isAcars(state.page)) {
      if (name === 'CLR' && state.acars.entryError) { state.acars.entryError = null; draw(); return; }
      if (name === 'EXEC') return;
    } else {
      if (transferInProgress()) return;
      acars.deferReview(db.perfAcars, 'supplemental', Date.now());
    }
    if (name === 'MENU') { go('MENU'); return; }
    if (registry.keys[name]) {
      if (!available()) { connect(); return; }
      if (state.sub !== 'FMC') { connect(); return; }
      if (name === 'HOLD' && state.page === 'LEGS') go('HOLD AT');
      else if (name === 'INIT REF' && !ground() && state.page !== 'APPROACH REF') go('APPROACH REF');
      else if (name === 'INIT REF' && ['INIT/REF INDEX','TAKEOFF REF'].includes(state.page) &&
          ground() && readAircraft().irs) go('PERF INIT');
      else go(registry.keys[name]);
      return;
    }
    if (name === 'EXEC' && pad.notice(state.pad)?.category !== 'ENTRY_ERROR') execute();
    else if (name === 'NEXT PAGE' || name === 'PREV PAGE') changePage(name === 'NEXT PAGE' ? 1 : -1);
    else { state.positionEntrySource=null; pad.press(state.pad, name); }
    draw();
  }

  function button(parent, title, click) {
    const element = document.createElement('button');
    element.textContent = title;
    element.onclick = click;
    $(parent).append(element);
    return element;
  }
  for (let i = 0; i < 6; i++) {
    button('l', '—', () => lsk(i, 0)).setAttribute('aria-label', 'LSK ' + (i + 1) + 'L');
    button('r', '—', () => lsk(i, 1)).setAttribute('aria-label', 'LSK ' + (i + 1) + 'R');
  }
  function renderFunctionKey(parent, name) {
    if (name === 'BRT') {
      $(parent).append($('brt-control').content.cloneNode(true));
      return;
    }
    const element = button(parent, name.replace(' ', '\n'), () => key(name));
    if (name === 'EXEC') {
      const bar = document.createElement('div');
      bar.id = 'execbar';
      bar.className = 'execbar';
      element.prepend(bar);
    }
  }
  for (const name of [
    'INIT REF', 'RTE', 'CLB', 'CRZ', 'DES', 'BRT',
    'MENU', 'LEGS', 'DEP ARR', 'HOLD', 'PROG', 'EXEC'
  ]) {
    renderFunctionKey('f', name);
  }
  for (const name of ['N1 LIMIT', 'FIX', 'PREV PAGE', 'NEXT PAGE']) {
    renderFunctionKey('f-lower', name);
  }
  for (const name of [...'123456789.0', '+/-']) button('n', name, () => key(name));
  for (const name of [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'SP', 'DEL', '/', 'CLR']) {
    const element = button('a', name, () => key(name));
    if (name.length > 1) element.className = 'special';
    if (name === 'DEL') {
      let timer, held = false;
      const cancel = () => clearTimeout(timer);
      element.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        held = false;
        timer = setTimeout(() => {
          if (isAcars(cdu().page) || !live()) return;
          held = interruptUplink();
          if (held) draw();
        }, 1000);
      });
      for (const type of ['pointerup','pointercancel','pointerleave']) element.addEventListener(type, cancel);
      element.onclick = () => { if (!held) key('DEL'); held = false; };
    }
  }

  function verifyNavDate() {
    if (ident.validity(activeBank(), readSystem().fmcClock.utc) === 'OUTDATED') {
      notify('NAV DATA OUT DATE', 'SYSTEM', 'DATABASE', { conditionId: 'nav-date-' + primary() });
    } else messageManager.resolve(messages, 'nav-date-' + primary());
  }

  function on(cold = false) {
    uplinkLoading = null;
    clearTimeout(bootTimer);
    stopBite();
    if (!cold) {
      flight.align(db.sim, null, simTime());
      adirs.powerCycle(db.adirs);
      delete db.pos.irs;
      db.corrections = {};
    }
    messages = messageManager.create();
    cdus = { cdu: freshCdu('cdu'), cdu2: freshCdu('cdu2') };
    guidanceState = { lnav: 'OFF', vnav: 'OFF' };
    verticalRuntime = verticalNav.runtime();
    lastCalculated = {};
    startupTests = {};
    power = true;
    fuelSample = simTime();
    boot = true;
    plan.erase(db);
    log('Power up / BITE');
    draw();
    bootTimer = setTimeout(() => {
      boot = false;
      const state = physical();
      const current = state.components;
      startupTests = ident.bite(failed, {
        activeBank: activeBank(), ownFmc: current[state.routing.primary].validity,
        otherFmc: current[state.routing.secondary].validity, cdu: current[cduId].validity
      });
      if (current[state.routing.primary].validity) verifyNavDate();
      draw();
    }, 1100);
  }

  function off() {
    uplinkLoading = null;
    radioRuntime = navRadio.runtime();
    accountFuel();
    clearTimeout(bootTimer);
    stopBite();
    if (power && lastCalculated[primary()]) db.pos.last = lastCalculated[primary()];
    if (power) { readAircraft(); adirs.powerCycle(db.adirs); }
    power = false;
    boot = false;
    recorder.tick(db.acms, acmsContext());
    draw();
  }

  function releaseUnavailableFmc() {
    if (available()) return;
    for (const [id, state] of Object.entries(cdus)) {
      if (registry.definitions[state.page].access === 'FMC') Object.assign(state, freshCdu(id));
    }
  }

  function faultsChanged() {
    stopBite();
    cdu().result = '';
    maintBite.update(db.maint, failed, db.acms.legId, simTime());
    refreshBank();
    if (!boot) {
      releaseUnavailableFmc();
      if (available()) verifyNavDate();
    }
    draw();
  }

  function logFault(message) {
    db.history = maintenance.retain(db.history, message);
  }

  $('power').onclick = () => power ? off() : on();
  $('cycle').onclick = () => { off(); on(); };
  const brightness = $('brt');
  function updateBrightness() {
    const value = brightness.valueAsNumber;
    const range = (value - Number(brightness.min)) / (Number(brightness.max) - Number(brightness.min));
    $('display').style.opacity = value / 100;
    brightness.parentElement.style.setProperty('--cdu-brt-angle', (range * 270 - 135) + 'deg');
  }
  brightness.addEventListener('input', updateBrightness);
  $('brt-toggle').onclick = () => {
    brightness.value = brightness.value === '100' ? 50 : 100;
    updateBrightness();
  };
  updateBrightness();
  $('night').onchange = () => $('unit').classList.toggle('backlit', $('night').checked);
  $('state').parentElement.addEventListener('toggle', () => draw(false));
  $('fault').onchange = () => {
    if (failed('deu')) logFault('DEU 1 FAULT');
    if (failed('du')) logFault('CAPT OUTBD DU FAULT');
    faultsChanged();
  };
  $('source').onchange = () => {
    if (boot) { draw(); return; }
    releaseUnavailableFmc();
    cdu().sub = '';
    go('MENU');
  };
  $('cdu-source').onchange = () => {
    stopBite();
    if (cdu().result === 'IN PROGRESS') cdu().result = '';
    cduId = $('cdu-source').value;
    faultsChanged();
  };
  $('ground').onchange = () => {
    if (boot) { draw(); return; }
    if (acarsPower()) aoc.reportEvent(acarsContext(), ground() ? 'ON' : 'OFF');
    stopBite();
    cdu().result = '';
    perfState.environmentEvent(db.perf, 'AIR_GROUND', ground());
    if (ground()) {
      verticalRuntime.earlyDescent = false;
      verticalRuntime.descentSelected = false;
      verticalRuntime.intervention = false;
    }
    if (!ground()) maintBite.abort(db.maint);
    if (!ground() && cdu().page.includes('TEST')) {
      cdu().page = 'CDS';
      notify('TEST INHIBITED', 'ERROR', 'CONDITION');
    }
    draw();
  };
  const faultControls = Object.entries(hardware.faultLabels).map(([id, name]) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = 'fault-' + id;
    input.checked = !!db.faults[id];
    input.onchange = () => {
      db.faults[id] = input.checked;
      if (input.checked) logFault(name.toUpperCase() + ' FAIL');
      log(name.toUpperCase() + (input.checked ? ' FAIL' : ' RESTORED'));
      faultsChanged();
    };
    label.append(input, ' ' + name);
    $('system-faults').append(label);
    return input;
  });
  for (const side of ['L', 'R']) {
    const input = $('drift-' + side);
    input.value = db.drift[side];
    input.onchange = () => {
      const rate = input.valueAsNumber;
      db.drift[side] = faultInjection.driftRate(rate, db.drift[side]);
      input.value = db.drift[side];
      draw();
    };
  }

  $('reset').onclick = () => {
    db = initialState();
    radioRuntime = navRadio.runtime();
    ndReview = ndBus.review();
    ndTransport = ndBus.transport();
    syncNdInputs();
    perfControls.sync();
    refreshBank();
    cduId = 'cdu';
    mountCommunicationControls();
    syncAcarsControls();
    for (const control of faultControls) control.checked = false;
    $('drift-L').value = 0;
    $('drift-R').value = 0;
    $('fault').value = 'normal';
    $('source').value = 'NORMAL';
    $('cdu-source').value = 'cdu';
    $('ground').value = 'ground';
    $('du').style.background = '#050a07';
    $('du').textContent = 'DU STANDBY';
    storageSession.reset();
    on();
    panel.sync();
  };

  function configureClock(options) {
    accountFuel();
    db.clock = clock.configure(db.clock, Date.now(), options);
    draw();
  }

  panel = window.McduAircraftPanel.mount({
    read: readAircraft, data: navigationData, land: window.MCDU_LAND,
    locate: (code, runway) => database.initialPosition(code, runway, readAircraft().position),
    apply: (values, reposition) => {
      const previousIrs = db.sim.irs;
      const previous = flight.readFlight(db.sim, simTime(), { powered: power }).position;
      if (!flight.setAircraft(db.sim, values, reposition, simTime())) return false;
      adirs.reanchor(db.adirs, previous, simTime(), reposition);
      if (db.sim.irs && previousIrs) db.sim.irs.driftAt = previousIrs.driftAt ?? previousIrs.ready;
      if (reposition) {
        delete db.pos.irs;
        db.corrections = {};
      }
      log('AIRCRAFT SETTINGS');
      draw();
      return true;
    },
    setGps: enabled => { db.sim.gps = enabled; log('GPS ' + (enabled ? 'AVAILABLE' : 'UNAVAILABLE')); draw(); },
    pause: () => configureClock({ paused: !db.clock.paused }),
    rate: rate => configureClock({ rate }),
    reset: () => {
      const now = simTime();
      db.sim = flight.initialFlight(now);
      db.adirs = adirs.initial(); db.adirs.isdu=window.McduIsdu.initial();
      db.clock = clock.configure(db.clock, Date.now(), { paused: false, rate: 1 });
      db.corrections = {};
      delete db.pos.irs;
      log('AIRCRAFT RESET');
      draw();
    }
  });

  function fmcDownlink(kind, data, utc = simTime()) {
    return !db.customer.acars ? 'ACARS NOT AVAILABLE' :
      datalink.send(acarsState(), kind, data, Date.now(), { expectReply: false, powered: acarsPower(), utc, category: 'FMC' });
  }

  function handlePerfAcars(command) {
    const [action, kind] = command.split('-');
    let error;
    if (action === 'request') {
      error = !db.customer.acars ? 'ACARS NOT AVAILABLE' : datalinkBlocked() || acars.request(db.perfAcars, kind, true);
      if (!error) fmcDownlink(kind === 'init' ? 'PERF INIT REQUEST' : 'TAKEOFF DATA REQUEST', {});
    } else if (action === 'reject') error = acars.finish(db.perfAcars, kind, false);
    else if (action === 'report') {
      const limits = { ...db.perf.phaseLimits, tolerance: db.perf.rtaTolerance };
      error = fmcDownlink('PERFORMANCE LIMIT REPORT', limits) ||
        acars.report(db.perfAcars, db.customer.acars, limits, simTime());
    } else {
      if (db.perfAcars[kind].status !== 'REVIEW_PENDING') error = 'NO UPLINK DATA';
      else {
        const system = readSystem();
        const message = db.perfAcars[kind];
        error = kind === 'takeoff' && message.revision !== db.perf.takeoffRevision ? 'UPLINK STALE' :
          perfEngine.loadUplink(kind, db.perf, message.payload, system.vertical.phasePage, system.progress?.next, system.perfEnv);
        if (!error) acars.finish(db.perfAcars, kind, true);
      }
    }
    if (error) notify(error, 'ERROR', 'CONDITION');
    else {
      log('LOCAL ACARS ' + command.toUpperCase());
      notify('ACARS UPDATED (SIM)', 'ACARS', 'ACARS', { clearableByPageChange: true });
    }
    perfControls.refresh();
  }

  function receiveTraining(kind, payload) {
    if (!db.customer.acars) return 'ACARS NOT AVAILABLE';
    if (!acarsPower() || acarsState().training.invalid || !perfEngine.validateUplink(kind, payload)) return 'INVALID UPLINK';
    readSystem();
    const error = acars.receive(db.perfAcars, kind, payload, kind === 'takeoff' ? db.perf.takeoffRevision : null);
    if (error) return error;
    log('LOCAL UPLINK RECEIVED ' + kind.toUpperCase());
    acars.review(db.perfAcars, kind);
    notify('UPLINK RECEIVED (SIM)', 'ACARS', 'ACARS', { clearableByPageChange: true });
    draw();
    return '';
  }

  function trainTakeoff(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return 'INVALID CANDIDATES';
    const { trim, ...speeds } = payload;
    if (!Object.keys(payload).length || Object.keys(speeds).some(key => !takeoff.speedNames.includes(key) ||
        !Number.isFinite(speeds[key]) || perfEngine.parse(key, String(speeds[key]), 'KG') === null)) return 'INVALID CANDIDATES';
    const model = readSystem().performance;
    if (trim !== undefined && (!Number.isFinite(trim) || trim < 0 || trim > 20 ||
        model.grossWeightKg === null || model.takeoffCgPercentMac === null)) return 'TRIM INPUT INCOMPLETE OR INVALID';
    for (const [name, value] of Object.entries(speeds)) takeoff.entry(db.perf, name, value, 'FMC', model.grossWeightKg, false);
    if (trim !== undefined) db.perf.trainingTrim = { value: trim, revision: db.perf.takeoffRevision };
    log('TRAINING TAKEOFF CANDIDATES');
    draw();
    return '';
  }

  const perfControls = window.McduPerformanceControls.mount({
    read: () => ({ config: db.perfConfig, aircraft: db.aircraftInputs, perf: db.perf, acars: db.perfAcars }),
    configure: (kind, key, value) => {
      if (kind === 'aircraft' && (key === 'fuelKg' || key === 'fuelFlowKgPerHour')) accountFuel();
      if(kind === 'aircraft' && key === 'fuelKg') delete db.aircraftInputs.tanks;
      if (kind === 'config') db.perfConfig[key] = value;
      else if (kind === 'aircraft') db.aircraftInputs[key] = value;
      else db.perf[key] = value;
      draw();
    },
    event: event => {
      perfState.environmentEvent(db.perf, event, ground());
      if (event === 'FLIGHT_COMPLETE') window.McduFlightCompletion.complete(db, simTime());
      log(event);
      draw();
    },
    receiveTraining, trainTakeoff,
    rejectTraining: kind => {
      const error = acars.finish(db.perfAcars, kind, false);
      if (!error) { log('LOCAL UPLINK DISCARDED ' + kind.toUpperCase()); draw(); }
      return error;
    },
    setTrainingN1: (mode, value, thrust) => {
      const error = perfEngine.trainN1(db.perf, mode, value, thrust, readSystem().performance);
      if (!error) draw();
      return error;
    }
  });
  function requestGuidance(mode) {
    if (!power || boot) return;
    const requested = !db.requests[mode];
    const transmitted = physical().components.fcc.validity;
    verticalRuntime.lastFccRequest = { mode, requested, transmitted, utc: simTime() };
    if (transmitted) db.requests[mode] = requested;
    if (!db.requests.vnav) verticalRuntime.capture = 'INACTIVE';
    log('MCP ' + mode.toUpperCase() + (!transmitted ? ' FCC INOP' : requested ? ' REQUEST' : ' CANCEL'));
    draw();
  }

  function altitudeIntervention() {
    const active = db.perf.cruiseAltitudeFt;
    const requested = db.verticalPlan.requestedCruiseAltitudeFt ?? db.mcp.altitudeFt;
    if (ground() || !power || boot || !db.requests.vnav || !Number.isFinite(active) ||
        !Number.isFinite(db.mcp.altitudeFt) || !Number.isFinite(requested) || requested === active ||
        (requested > active ? db.mcp.altitudeFt <= active : db.mcp.altitudeFt >= active)) return 'ALT INTV INHIBITED (SIM)';
    db.verticalPlan.requestedCruiseAltitudeFt = requested;
    verticalRuntime.intervention = true;
    log('MCP ALTITUDE INTERVENTION');
    draw();
    return 'ALT INTV REQUESTED (SIM)';
  }

  verticalControls = window.McduVerticalControls.mount({
    read: () => ({ mcp: db.mcp, aircraft: db.verticalAircraft, style: db.cduStyle, requests: db.requests }),
    request: requestGuidance,
    setMcp: (key, value) => { db.mcp[key] = value; draw(); },
    setAircraft: (key, value) => { db.verticalAircraft[key] = value; draw(); },
    setConfig: value => { db.cduStyle = value; draw(); },
    intervene: altitudeIntervention,
    openVnavPage: () => {
      if (!live() || db.cduStyle !== 'INTERNATIONAL') return;
      if (cdu().sub !== 'FMC') connect();
      if (available()) go(readSystem().vertical.phasePage);
    }
  });
  mountNavigationControls();
  mountCommunicationControls();
  mountAcarsControls();
  function acmsContext(system = readSystem()) { return { system, db, now: system.now, powered: power && !boot && !failed('fdau') }; }
  function maintContext(system = readSystem()) {
    return { ground: system.onGround, adirs:system.snapshot.adirs, fmcValid: available(), apEngaged: db.maintTraining.apEngaged,
      enginesStopped: db.maintTraining.enginesStopped && ['L','R'].every(side => db.acms.inputs['N2-'+side] == null || db.acms.inputs['N2-'+side] <= 50), hydraulic: db.maintTraining.hydraulic };
  }
  function outputReport(report, destination, selection = null) {
    if (!report) { notify('NO REPORT GENERATED'); return; }
    if (destination === 'LOADER') {
      if (!db.acms.loader.includes(report.id)) db.acms.loader.push(report.id);
      report.markedForLoader = true; notify('MARK COMPLETE (SIM)', 'ADVISORY'); return;
    }
    let output = report;
    if (selection) {
      const ids = selection.map(key => key === 'ISFC' || key === 'GSPD' ? key : key + '-' + report.engineSide);
      const subset = values => Object.fromEntries(ids.map(id => [id, values[id] ?? 'NCD']));
      output = { ...report, snapshot: subset(report.snapshot), samples: report.samples.map(s => ({...s,values:subset(s.values)})) };
    }
    const lines = recorder.format(output, db.acms);
    if (destination === 'ACARS') {
      const error = datalink.send(acarsState(), 'ACMS REPORT', { reportId: report.id, lines }, Date.now(), { utc: simTime(), powered: acarsPower(), expectReply: false });
      if (error) notify(error); else report.downlinked = true;
    } else {
      const job = enqueuePrint('ACMS', report.id, report.reportType, lines);
      if (job.status === 'FAILED') notify('PRINTER FAIL (SIM)');
    }
  }
  function downloadText(name, content) {
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([content], {type:'application/json'})); link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  function acmsAction(command, arg) {
    const state=cdu(), ui=state.acmsUI, model=db.acms, entry=state.pad.entry.text;
    const context=acmsContext();
    if (command==='list') { [ui.reportType,ui.side,ui.returnPage]=arg; go('ACMS REPORT LIST'); }
    else if(command==='select'){ui.selected=arg;go('ACMS REPORT OUTPUT');}
    else if(command==='filter')ui.filter=arg;
    else if(command==='maint-print'){
      const report=recorder.store(model,recorder.header(model,context,'MAINTENANCE REPORT',{maintenance:{qar:copy(model.qar),events:copy(model.reports.filter(r=>r.peak!=null).slice(0,15)),blocks:copy(model.blocks)}}));outputReport(report,'PRINTER');
    }else if(command==='output')outputReport(model.reports.find(r=>r.id===ui.selected),arg);
    else if(command==='rmr-output'){
      const report=model.reports.find(r=>r.replayBlockId===ui.block&&r.engineSide===ui.rmrSide&&r.reportType==='ENGINE EXCEEDANCE RMR');
      outputReport(report,arg,recorder.parameterSets[model.options.parameterProfile]?.[ui.rmrSet-1]);
    }else if(command==='qar-toggle')model.qar.manualUntil=model.qar.manualUntil==null?context.now+model.options.qarMinutes*60000:null;
    else if(command==='page-print'){
      const lines=[state.page,...Array.from($('display').querySelectorAll('.cdu-label,.cdu-data'),row=>row.textContent)];enqueuePrint('ACMS',null,state.page+' HARDCOPY (SIM)',lines);
    }else if(command==='data-report'){
      const params=recorder.parameters(model,context), report=recorder.store(model,recorder.header(model,context,recorder.reportTypes[arg],{snapshot:arg===20?recorder.compact(params):{},reason:arg===20?'PARAMETER REGISTRY':'NO VERIFIED ADDRESS MAPPING'}));outputReport(report,'PRINTER');
    }else if(command==='fault-page'){ui.faultView='CURRENT';go('ACMS FDAU FAULTS');}
    else if(command==='fault-view'){ui.faultView=arg;state.catalog=0;}
    else if(command==='dump')downloadText('acms-training-export.json',JSON.stringify(model.reports.filter(r=>model.loader.includes(r.id)),null,2));
    else {
      if(!entry){notify('ENTER DATA');return;}
      let accepted=true;
      if(command==='option'){
        if(arg==='qarMinutes'&&/^\d{1,3}$/.test(entry)&&Number(entry)>=1)model.options[arg]=Number(entry);
        else if(arg==='remotePrint'&&['DEF','ENG','FLY','PER'].includes(entry))model.options[arg]=entry;
        else if(['serialL','serialR','fdauSerial'].includes(arg)&&/^[A-Z0-9]{1,12}$/.test(entry)&&(arg!=='fdauSerial'||/^\d{4}$/.test(entry))){model.options[arg]=entry;log('ACMS TRAINING SERIAL CHANGE '+arg);}
        else accepted=false;
      }else if(command==='mnemonic'){const params=recorder.parameters(model,context);if(Object.hasOwn(params,entry))ui.mnemonic=entry;else accepted=false;}
      else if(command==='rmr-side'&&['1','2'].includes(entry))ui.rmrSide=entry==='1'?'L':'R';
      else if(command==='rmr-set'&&/^\d$/.test(entry)&&Number(entry)>=1&&Number(entry)<=recorder.parameterSets[model.options.parameterProfile].length)ui.rmrSet=Number(entry);
      else if(command==='rmr-block'&&/^\d+$/.test(entry))ui.block=Number(entry);
      else if(command==='rmr-reason'){ui.reason=entry;if(entry==='LO OIQ')ui.rmrSet=3;}
      else if(command==='dits'&&/^[A-Z0-9]{1,6}$/.test(entry))ui.dits[arg]=entry;
      else if(command==='qar-address'&&/^\d+$/.test(entry)&&Number(entry)>0&&Number(entry)<=(arg==='subframe'?4:512))ui.qar[arg]=Number(entry);
      else accepted=false;
      if(accepted)pad.data(state.pad);else notify('INVALID ENTRY');
    }
  }
  function maintAction(command, arg) {
    const state=cdu(), system=state.maintSystem||'FMCS';
    if(!ground()){notify('TEST INHIBITED','ERROR','CONDITION');return;}
    if(command==='select'){state.maintSystem=arg;state.maintTest='GROUND';go('MAINT SYSTEM');}
    else if(command==='start')maintBite.request(db.maint,system,state.maintTest||'GROUND',maintContext(),simTime());
    else if(command==='abort')maintBite.abort(db.maint);
    else if(command==='category'){const types=['GROUND','AUTO','INTERACTIVE','SURFACE'];state.maintTest=types[(types.indexOf(state.maintTest||'GROUND')+1)%types.length];}
    else if(command==='erase'){if(state.confirmMaintErase){maintBite.erase(db.maint,system);state.confirmMaintErase=false;}else {state.confirmMaintErase=true;notify('SELECT ERASE AGAIN','ADVISORY');}}
    else if(command==='print')enqueuePrint('BITE',null,system+' BITE (SIM)',[system+' / '+(db.maint.session?.status||'STATUS'),...maintBite.catalog[system].map(id=>id+' '+(failed(id)?'FAULT':'NORMAL (SIM)'))]);
  }
  function mountAcmsTraining(){
    const parent=$('acms-training');
    const field=(label,element)=>{const wrapper=document.createElement('label');wrapper.append(label+' ',element);parent.append(wrapper);return element;};
    const btn=(label,run)=>{const el=document.createElement('button');el.type='button';el.textContent=label;el.onclick=()=>{run();draw();};parent.append(el);};
    for(const key of ['N2-L','N2-R','EGT-L','EGT-R','FF-L','FF-R','OILQ-L','OILQ-R','OILP-L','OILP-R','OILT-L','OILT-R','G','RA','APU-EGT','APU-RPM']){
      const input=document.createElement('input');input.type='number';input.step='any';input.value=db.acms.inputs[key]??'';input.id='acms-param-'+key;input.onchange=()=>{db.acms.inputs[key]=input.value===''?null:Number(input.value);draw();};field(key,input);
    }
    for(const side of ['L','R'])btn('ENGINE '+side+' START EVENT',()=>recorder.event(db.acms,acmsContext(),'ENGINE START',side));
    const param=field('Training trigger parameter',document.createElement('select'));
    for(const key of Object.keys(recorder.parameters(db.acms,acmsContext())))param.add(new Option(key,key));
    const direction=field('Direction',document.createElement('select'));direction.add(new Option('HIGH','HIGH'));direction.add(new Option('LOW','LOW'));
    const limit=field('Training threshold (not aircraft limit)',document.createElement('input'));limit.type='number';limit.step='any';
    const min=field('Minimum seconds',document.createElement('input'));min.type='number';min.min='0';min.value='2';
    const reportType=field('Training category',document.createElement('select'));for(const name of ['ENGINE EXCEEDANCE REPORT','MAX SPEED REPORT','TURBULENCE INSPECTION REPORT','OVERWEIGHT LANDING REPORT'])reportType.add(new Option(name,name));
    btn('SET TRAINING RULE',()=>{if(limit.value===''||!Number.isFinite(Number(limit.value))||!Number.isFinite(Number(min.value))||Number(min.value)<0)return;const id='RULE-'+param.value;db.acms.rules=db.acms.rules.filter(r=>r.id!==id);delete db.acms.violations[id];db.acms.rules.push({id,parameterId:param.value,direction:direction.value,threshold:Number(limit.value),minimumDurationSeconds:Number(min.value),eligibleFlightModes:[],reportType:reportType.value,reason:param.value,replayRequired:true,configurationId:'TRAINING',verification:'SIMULATED'});});
    btn('CLEAR TRAINING RULES',()=>{db.acms.rules=[];db.acms.violations={};});
    const profile=field('Parameter set profile',document.createElement('select'));for(const name of ['ACMS_6','SG_5'])profile.add(new Option(name,name));profile.value=db.acms.options.parameterProfile;profile.onchange=()=>{db.acms.options.parameterProfile=profile.value;draw();};
    for(const key of ['hydraulic','apEngaged','enginesStopped']){const input=document.createElement('input');input.type='checkbox';input.checked=db.maintTraining[key];input.onchange=()=>{db.maintTraining[key]=input.checked;draw();};field('BITE '+key,input);}
    for(const key of ['L','C','R']){const input=document.createElement('input');input.type='number';input.min='0';input.value=db.aircraftInputs.tanks?.[key]??'';input.onchange=()=>{const value=input.value===''?null:Number(input.value);if(value!==null&&(!Number.isFinite(value)||value<0))return;db.aircraftInputs.tanks??={L:null,C:null,R:null};db.aircraftInputs.tanks[key]=value;if(Object.values(db.aircraftInputs.tanks).every(Number.isFinite))db.aircraftInputs.fuelKg=Object.values(db.aircraftInputs.tanks).reduce((a,b)=>a+b,0);draw();};field('FQIS '+key+' tank kg',input);}
    for(const key of ['installed','writeFail']){const input=document.createElement('input');input.type='checkbox';input.checked=db.acms.qar[key];input.onchange=()=>{db.acms.qar[key]=input.checked;draw();};field('QAR '+key,input);}
  }

  function enqueuePrint(source, reportId, title, lines, metadata = null) {
    return printer.enqueue(acarsState().printer, { source, reportId, title, lines, metadata, utc: simTime(), id: 'PR' + ++acarsState().sequence },
      { ...db.printer, failed: db.printer.failed || acarsState().training.printerFail });
  }
  printerPanel = window.McduPrinterPanel.mount({ read: () => ({ jobs: acarsState().printer, controls: db.printer }),
    change: (key, value) => {
      if (key === 'cut') db.printer.cutAt = simTime();
      else if (key === 'test') enqueuePrint('BITE', null, 'PRINTER TEST (SIM)', ['TRAINING TEST PATTERN', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '0123456789']);
      else if (key === 'reprint') printer.reprint(acarsState().printer, acarsState().printer.find(job => job.id === value), 'PR' + ++acarsState().sequence, simTime(), db.printer);
      else if (key === 'reset') { db.printer.jam = false; }
      else db.printer[key] = value;
      draw();
    }, remote: command => { if (command === 'event') recorder.event(db.acms, acmsContext(), 'EVENT'); else { const report = recorder.manual(db.acms, acmsContext()); outputReport(report, 'PRINTER'); } draw(); } });
  adirsPanel = window.McduAdirsPanel.mount({ now:()=>simTime(), read: () => { const snapshot=readAircraft(); return { units:snapshot.adirs,
    outputs:snapshot.adirsSystem, commands:db.adirs.commandHistory, profile:db.clock.rate>1?'ACCELERATED':'REAL', isdu:db.adirs.isdu, batteryVoltage:db.adirs.batteryVoltage, backlight:db.adirs.backlight, trainingAttitude:db.adirs.trainingAttitude, latitudeBias:Object.fromEntries(adirs.sides.map(s=>[s,db.adirs[s].trainingLatitudeBiasDeg||0])) }; },
    select:(side,step,pulled)=>{const snapshot=readAircraft();if(adirs.rotate(db.adirs[side],step,pulled,simTime(),snapshot.position))draw();},
    profile:value=>configureClock({rate:value==='REAL'?1:120}),
    isduChange:(key,value)=>{const snapshot=readAircraft();window.McduIsdu.change(db.adirs.isdu,key,value,{test:v=>adirs.testDiscrete(db.adirs,v,simTime())},snapshot.adirsSystem.isduPowered);draw();},
    isduKey:key=>{const snapshot=readAircraft(),isdu=window.McduIsdu;
      isdu.key(db.adirs.isdu,key,{field:(field,value)=>{
        const event=adirs.commandPositionField(db.adirs,field,value,simTime(),'ISDU_KEYBOARD');
        const accepted=adirs.sides.map(side=>event?.results[side]).find(result=>result?.accepted&&result.complete);
        if(accepted){db.pos.irs=encoded(accepted.position);db.corrections={};}
        return event;
      },heading:v=>adirs.heading(db.adirs,v,'ISDU_KEYBOARD',simTime())},isdu.read(db.adirs.isdu,snapshot.adirs,snapshot.adirsSystem));draw();},
    training:(key,value)=>{if(key==='batteryVoltage')db.adirs.batteryVoltage=value;else if(key==='annunciatorPush'){if(db.adirs.annunciatorPush===value)return;db.adirs.annunciatorPush=value;}else if(key==='acknowledge')db.adirs.cautionAcknowledged=true;else if(key==='recall')db.adirs.cautionAcknowledged=false;else if(key==='backlight')db.adirs.backlight=value;else if(key==='latitudeBiasL'||key==='latitudeBiasR')db.adirs[key.at(-1)].trainingLatitudeBiasDeg=value;else if(Object.hasOwn(db.adirs.trainingAttitude,key))db.adirs.trainingAttitude[key]=value;draw();}
  });
  atisManager = window.McduAtisManager.mount({onChange:()=>{if(screenNavigator)draw(false);},readMock:()=>!!db.atisMockTraining,
    setMock:value=>{db.atisMockTraining=value;save();},readSummary:()=>!!db.atisSummaryTraining,setSummary:value=>{db.atisSummaryTraining=value;save();},onRemoveSummary:()=>{const unit=acarsState();datalink.purgeExpiredSummaries(unit,Infinity);if(unit.atis?.payload?.dataMode==='RECORDED_FACTUAL_SUMMARY')unit.atis=null;save();printerPanel?.update();}, onWeather:(record,weather)=>{db.recordedWeather={airport:record.airportIcao,issuedAtUtc:record.issuedAtUtc,source:record.sourceName,datasetVersion:record.datasetVersion,weather};save();}});
  mountAcmsTraining();
  mountNd();
  on(true);
  atisManager.initialize();
  function tickSimulation() {
    const expiredCopies=datalink.purgeExpiredSummaries(acarsState(),Date.now()),expiredDataset=atisManager?.expire();
    if(expiredCopies){save();printerPanel?.update();}
    if(expiredDataset)atisManager.update();
    if (accountFuel()) save();
    const system = readSystem();
    syncAdirsMessages(system);
    recorder.tick(db.acms, acmsContext(system));
    maintBite.update(db.maint, failed, db.acms.legId, system.now);
    const biteChanged = maintBite.tick(db.maint, maintContext(system), system.now, failed);
    if (screenNavigator.active() === 'mcdu' && (isAcms(cdu().page) || biteChanged || Object.hasOwn(maintPages.maps, cdu().page))) draw(false, system);
    save();
    publishNd(system, true);
    const acarsNow = Date.now();
    const update = datalink.tick(acarsState(), acarsNow, system.fmcClock.utc, acarsPower(), db.printer, atisManager);
    for (const item of update.finished) {
      if (db.perfAcars[item.kind]?.id !== item.correlation || db.perfAcars[item.kind]?.status !== 'REQUESTED') continue;
      if (item.failed || trainingUplink(item.kind, item.payload, 'TRAINING', false)) acars.fail(db.perfAcars, item.kind);
    }
    if (uplinkLoading && acarsNow >= uplinkLoading.until) uplinkLoading = null;
    if (acars.resumeReview(db.perfAcars, 'supplemental', acarsNow)) save();
    if (update.changed) { for (const job of acarsState().printer) if (job.source === 'ACMS' && job.status === 'COMPLETED') { const report = db.acms.reports.find(r=>r.id===job.reportId); if(report)report.printed=true; } save(); }
    if (screenNavigator.active() === 'adirs') adirsPanel.update();
    else adirsPanel.sound(document.getElementById('msu-horn-audio').checked&&system.snapshot.adirsSystem.horn.active);
    if (screenNavigator.active() === 'printer') printerPanel.update();
    const requested = db.verticalPlan.requestedCruiseAltitudeFt;
    const arrivalAtCruise = !db.clock.paused && verticalRuntime.intervention && system.guidance.vertical.active &&
      Number.isFinite(requested) && Math.abs(system.snapshot.position.alt - requested) <= 150;
    if (arrivalAtCruise) {
      db.perf.cruiseAltitudeFt = requested;
      db.perf.sources.cruiseAltitudeFt = 'SIM ALT INTV';
      db.verticalPlan.requestedCruiseAltitudeFt = null;
      verticalRuntime.intervention = false;
      log('CRUISE ALTITUDE CAPTURED');
      draw();
      return;
    }
    const holdEvent = !db.clock.paused && holding.tick(db.holding, {
      route: system.resolved, revision: db.routeRevision, sequence: db.sim.sequence, position: system.snapshot.fmc,
      speed: system.snapshot.position.speed, now: system.fmcClock.utc, eligible: system.guidance.lnav === 'ACTIVE'
    });
    if (holdEvent?.event === 'EXIT') {
      if (!holdEvent.ppos) sequenceWaypoint(true, system);
      db.sim.sequence = holdEvent.resume;
      log('HOLD EXIT AT FIX (SIM)');
      draw();
      return;
    }
    if (holdEvent === 'ENTRY') log('HOLD ACTIVE (SIM)');
    const distanceToSequence = system.guidance.offsetReference?.sequencingDistance ?? system.progress?.direct?.distance;
    const canSequence = !db.clock.paused && system.guidance.lnav === 'ACTIVE' &&
      Number.isFinite(distanceToSequence) && distanceToSequence <= 0.5 &&
      !['HEADING', 'VA', 'VI', 'VM'].includes(system.progress?.pathType);
    const weatherChanged = acars.advanceWeather(db.perfAcars, id => db.navReview.trainingWeather[id]);
    if (holdEvent) draw();
    else if (canSequence && !db.holding.flying) sequenceWaypoint(true, system);
    else if (weatherChanged) {
      notify('WX ' + db.perfAcars.weather.status.replaceAll('_', ' ') + ' (SIM)', 'ACARS', 'ACARS',
        { clearableByPageChange: true });
      draw();
    }
    else if (live() && (isAcars(cdu().page) || ['RTE DATA','RTE 1','CLB','CRZ','DES','DES FORECASTS','VERT MODES','HOLD','APPROACH REF','POS INIT', 'POS REF', 'POS SHIFT', 'FIX INFO', 'PROGRESS', 'NAV STATUS', 'NAV OPTIONS', 'FMC COMM', 'LATERAL OFFSET', 'ALTERNATE DESTINATION', 'NEAREST AIRPORTS', 'ALTN DETAIL'].includes(cdu().page))) {
      draw(false, system);
    } else if (screenNavigator.active() === 'mcdu') {
      panel.refresh(system.snapshot);
      verticalControls.refresh(system);
      refreshNavigationControls(system);
    }
  }
  setInterval(tickSimulation, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { tickSimulation(); atisManager.check(); }
  });
  // The launcher alone manages the Service Worker and both status displays.
  // Written only after all synchronous simulator initialization has succeeded.
  document.getElementById('training-simulator').dataset.appInitialized = 'true';
})();
