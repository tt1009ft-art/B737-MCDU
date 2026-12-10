(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const copy = value => JSON.parse(JSON.stringify(value));
  const navigation = window.McduNavigation;
  const flight = window.McduFlight;
  const navigationData = window.MCDU_NAV_DATA;
  const terminalData = window.MCDU_TERMINAL_DATA;
  const fmcData = window.McduFmcDatabase.build({
    world: navigationData, terminal: terminalData, enroute: window.MCDU_ENROUTE_DATA,
    approach: window.MCDU_APPROACH_DATA, buildDatabase: window.McduDatabase.build, buildRadio: window.McduRadio.catalog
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
  const faultInjection = window.McduFaultInjection;
  const plan = window.McduFlightPlan;
  const registry = window.McduPageRegistry;
  const navPages = window.McduNavigationPages;
  const perfEngine = window.McduPerformance;
  const perfState = window.McduPerfState;
  const fqis = window.McduFqis;
  const acars = window.McduAcars;
  const takeoff = window.McduTakeoff;
  const verticalPerf = window.McduVerticalPerformance;
  const verticalNav = window.McduVerticalNavigation;
  const storageKey = 'mcdu-v3';
  const freshCdu = () => ({ page: 'MENU', pad: pad.create(), sub: '', result: '', leg: 0, route: 0, catalog: 0 });
  let cduId = 'cdu';
  let cdus = { cdu: freshCdu(), cdu2: freshCdu() };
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
      perf: perfState.initial(), aircraftInputs: fqis.defaultInputs(), perfAcars: acars.initial(),
      perfConfig: { ...perfState.config }, pos: {}, hold: {}, fix: {}, history: [], logs: [],
      faults: {}, drift: { L: 0, R: 0 }, options: {}, corrections: {}, settings: {},
      navBanks: ident.bankState(), fmcClocks: {}, customer: { acars: true },
      reference: {}, companyRoutes: {}, requests: { lnav: false, vnav: false },
      routeRevision: 0, verticalPlan: verticalPerf.initial(), verticalAircraft: verticalNav.aircraftInputs(),
      mcp: verticalNav.initialMcp(), cduStyle: 'DOMESTIC'
    };
  }

  let db = initialState();
  let hadVerticalPlan = false;
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    hadVerticalPlan = !!stored?.verticalPlan;
    if (stored) db = { ...db, ...stored, sim: { ...db.sim, ...stored.sim },
      drift: { ...db.drift, ...stored.drift }, draft: null, pending: {} };
  } catch {}
  db.perf = perfState.migrate(db.perf);
  if (!hadVerticalPlan) db.verticalPlan = verticalPerf.initial(db.perf.speedTargets);
  function refreshBank() {
    const wanted = failed('navDatabase') ? 'missing' : db.navBanks.active;
    ({ database, radio } = fmcData.load(wanted));
  }

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(db)); } catch {}
  }

  const simTime = () => clock.now(db.clock, Date.now());
  function log(message) {
    db.logs.unshift(new Date(simTime()).toISOString() + ' ' + message);
    db.logs = db.logs.slice(0, 40);
  }

  const R = () => plan.route(db);
  const ground = () => $('ground').value === 'ground';
  const fault = () => $('fault').value;
  const failed = id => hardware.failed(db.faults, id, fault());
  const primary = () => hardware.source(cduId, $('source').value);
  const secondary = () => primary() === 'fmc1' ? 'fmc2' : 'fmc1';
  const physical = () => hardware.read({
    power, boot, faults: db.faults, selector: $('source').value, cdu: cduId, legacy: fault(), ground: ground()
  });
  const available = () => physical().components[primary()].validity;
  const live = () => physical().components[cduId].validity;
  const notify = (text, kind = 'ERROR', category = kind) => pad.message(cdu().pad, text, kind, category);
  const findAirport = (name, position) => database.find(name, position, true);
  const activeBank = () => !failed('navDatabase') ? fmcData.banks[db.navBanks.active] : null;
  refreshBank();

  const F = (label, obj, key, blank = '-----', type = 'text') => ({ label, obj, key, blank, type });
  const T = (label, v) => ({ label, v });
  const L = (v, to) => ({ v, to });
  const A = (v, action, arg) => ({ v, action, arg });
  const P = (...rows) => Array.from({ length: 6 }, (_, i) => rows[i] || []);
  const cells = { F, T, L, A, P };
  const encoded = point => point ? navigation.coordinateParts(point).join('') : '';

  function readAircraft(now = simTime(), state = physical()) {
    const aircraft = flight.readFlight(db.sim, now, { powered: power, fmcAvailable: true });
    const snapshot = window.McduNavSystem.estimate({
      aircraft, hardware: state, catalog: radio, options: db.options, drift: db.drift,
      hours: db.sim.irs ? Math.max(0, now - (db.sim.irs.driftAt ?? db.sim.irs.ready)) / 3600000 : 0,
      corrections: db.corrections
    });
    return { ...snapshot, gpsEnabled: db.sim.gps, autoTrack: db.sim.track === null,
      simTime: now, rate: db.clock.rate, paused: db.clock.paused };
  }

  function readSystem() {
    const now = simTime();
    const state = physical();
    const snapshot = readAircraft(now, state);
    const fmcClock = ident.fmcTime(now, !!snapshot.gps, db.fmcClocks[state.source]);
    if (snapshot.gps) db.fmcClocks = {};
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
      config: db.perfConfig, fqis: fqis.read(db.aircraftInputs), onGround: ground(),
      altitudeFt: snapshot.position.alt, route: perfRoute, engineOut: db.aircraftInputs.engineOut,
      runway: perfRoute.rwy ? { id: perfRoute.rwy, airport: path.origin?.airportRef, heading: runway?.[3] } : null,
      routeDistance: distance?.distance, routeBearing: distance?.bearing,
      positionComplete: !!snapshot.fmc && !!db.pos.irs,
      page: cdu().page
    };
    const aircraft = {
      ...db.verticalAircraft, ...snapshot.position, groundSpeedKt: snapshot.position.speed,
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
    const prepareVertical = (route, runway, sequence) => verticalNav.prepare({
      plan: db.verticalPlan, runtime: verticalRuntime, mcp: db.mcp, aircraft, position: snapshot.fmc,
      route, runway, sequence, departureElevationFt, activeCruiseFt: db.perf.cruiseAltitudeFt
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
    const { model: vertical, guidanceInputs } = verticalNav.read({
      preparation: prepared, flightRuntime: verticalRuntime, plan: db.verticalPlan, activePerf: performance,
      storedPerf: db.perf, aircraft, mcp: db.mcp, now, routeRevision: db.routeRevision,
      constraint: perfEngine.constraint, adiru: { mode: snapshot.irsStatus,
        valid: Object.values(snapshot.channels.adiru).some(channel => channel.validity) },
      fmcValid: state.components[state.source].validity && state.components.fcc.validity, perfDatabaseValid: ident.modelVisible(failed),
      armed: db.requests.vnav, modified: modification
    });
    vertical.actual = aircraft;
    vertical.lastInputEvent = verticalRuntime.lastInputEvent ?? null;
    verticalRuntime.phase = vertical.flightPhase;
    const off = db.settings.offset;
    const offset = off ? Number(off.slice(1)) * (off[0] === 'R' ? 1 : -1) : 0;
    const guidance = window.McduGuidance.evaluate(guidanceState, db.requests, {
      progress, fmcPosition: snapshot.fmc, speed: snapshot.position.speed, offset,
      fccAvailable: state.components.fcc.validity, verticalInput: guidanceInputs
    });
    guidanceState = guidance;
    verticalRuntime.capture = guidance.vertical.capture;
    guidance.position = snapshot.fmc;
    guidance.flightPlanPath = resolved?.waypoints.map(item => item.point) ?? [];
    guidance.profilePoints = [vertical.profile.topOfClimb, vertical.profile.topOfDescent, vertical.profile.endOfDescent,
      vertical.profile.stepPoint, ...vertical.profile.constraints].filter(Boolean);
    guidance.lastFccRequest = verticalRuntime.lastFccRequest ?? null;
    const completion = preflight.completion(db, {
      position: snapshot.fmc, navigationReady: !!activeBank(), performanceReady: ident.modelVisible(failed),
      performanceComplete: performance.perfInitComplete
    });
    return { now, hardware: state, snapshot, resolved, progress, guidance, performance, fmcClock,
      anp: snapshot.uncertainty, rnp: Number(db.settings.rnp) || null, completion, perfEnv, vertical,
      arrivalRunwayValid: Number.isFinite(arrivalRunway?.alt), earlyDescent: verticalRuntime.earlyDescent,
      interfaces: window.McduInterfaces.read(state, guidance, performance) };
  }

  function pageRows(system) {
    const { page, catalog, leg, route } = cdu();
    const active = activeBank();
    const modelVisible = ident.modelVisible(failed);
    const initial = window.McduPreflightPages.render(page, {
      ...system, ground: ground(), stored: db, state: cdu(), active,
      inactive: fmcData.banks[db.navBanks.inactive],
      reference: findAirport(db.pos.ref, system.snapshot.position), gates, modelVisible,
      configuredAcars: db.customer.acars
    }, cells);
    if (initial) return initial;
    const perfPage = {
      'PERF INIT': window.McduPerfInitPage, 'PERF LIMITS': window.McduPerfLimitsPage,
      'N1 LIMIT': window.McduN1LimitPage, 'TAKEOFF REF': window.McduTakeoffPage
    }[page];
    if (perfPage) return perfPage.render({ ...system, stored: db, catalog, onGround: ground() }, cells);
    const verticalPage = window.McduVerticalPages.render(page, { ...system, stored: db, state: cdu() }, cells);
    if (verticalPage) return verticalPage;
    const terminal = window.McduTerminalPages.render(page, {
      route: R(), database, position: system.snapshot.position, pageIndex: catalog
    }, cells);
    if (terminal) return terminal;
    const expanded = window.McduSystemPages.render(page, {
      ...system, options: db.options, stored: db, db: database, messagePage: catalog
    }, cells);
    if (expanded) return expanded;
    const nav = navPages.render(page, {
      route: R(), database, flight: db.sim, stored: db, snapshot: system.snapshot,
      now: system.now, legPage: leg, routePage: route, guidance: system.guidance, performance: system.performance
    }, cells);
    return { rows: nav || legacyRows(page, system) };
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
case'APPROACH REF':return P([T('GROSS WT',window.McduWeight.display(system.performance.grossWeightKg,db.perfConfig.weightUnit)||'-----'),T('FLAP/SPD','NOT CALC')],[],[],[],[],[L('<INDEX','INIT/REF INDEX')]);
case'DEP/ARR INDEX':return P([L('<'+(r.origin||'DEP'),'DEPARTURES'),L((r.dest||'ARR')+'>','ARRIVALS')],[],[],[],[],[L('<ROUTE','RTE 1')]);
case'HOLD':return P([F('HOLD AT','hold','name','-----','wp')],[F('INBD CRS','hold','course','---','course')],[A('<TURN '+(db.hold.turn||'R'),'turn')]);
case'ACARS':return P([T('TRANSPORT','LOCAL TRAINING ONLY')], [T('PERF INIT',db.perfAcars.init.status)],
  [T('TAKEOFF DATA',db.perfAcars.takeoff.status)], [T('PERF LIMITS REPORT',db.perfAcars.report?.status||'NONE')],
  [], [L('<MENU','MENU')]);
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
    if (obj === 'performance' || obj === 'vertical') return field.v === '' || field.v == null ? field.blank : String(field.v);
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

  function displayLine(className, left, right, styles = []) {
    const element = document.createElement('div');
    element.className = className;
    for (const [index, value] of [left, right].entries()) {
      const side = document.createElement('span');
      side.textContent = value || '';
      if (styles[index]) side.className = styles[index];
      element.append(side);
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

  function renderDisplay(title, indicator = '', slots = {}, scratchText = '') {
    const rows = [displayLine('cdu-title', title, indicator)];
    const style = slot => slot?.cell?.emphasis ? 'perf-target' : slot?.cell?.smallValue ? 'perf-candidate' : '';
    for (let i = 1; i <= 6; i++) {
      const left = slots[i + 'L'];
      const right = slots[i + 'R'];
      rows.push(
        displayLine('cdu-label', left?.visible ? left.cell.label : '', right?.visible ? right.cell.label : ''),
        displayLine('cdu-data', left?.visible ? value(left.cell) : '', right?.visible ? value(right.cell) : '',
          [style(left), style(right)])
      );
    }
    const scratch = document.createElement('div');
    scratch.className = 'cdu-scratchpad';
    scratch.textContent = scratchText;
    const display = $('display');
    display.classList.toggle('display-blank', !title);
    display.replaceChildren(...rows, scratch);
  }

  function draw(persist = true, system = readSystem()) {
    const state = cdu();
    const components = system.hardware.components;
    if (components[cduId].validity) {
      const screen = view(system);
      const prefix = ['RTE 1', 'RTE 2', 'LEGS'].includes(state.page)
        ? db.draft ? 'MOD ' : db.active ? 'ACT ' : '' : '';
      renderDisplay(prefix + (screen.title || registry.definitions[state.page].title), pageNumber(state, screen),
        screen.slots, pad.display(state.pad));
    } else {
      renderDisplay(boot && components[cduId].power && !components[cduId].failure ? 'SELF TEST' : '');
    }
    $('msg').className = power && (boot || pad.notice(state.pad)) ? 'on' : '';
    $('fail').className = power && boot ? 'on' : '';
    $('ofst').className = power && (boot || db.settings.offset) ? 'on' : '';
    $('execbar').className = 'execbar' + (power && (boot || plan.pending(db)) ? ' on' : '');
    $('status').textContent = ['fmc1', 'fmc2', 'cdu', 'cdu2']
      .map(id => id.toUpperCase() + ': ' + (components[id].dataStatus === 'READY' ? 'OK' : components[id].dataStatus)).join('   ');
    const sourceWarning = components.fmc1.programInvalid && primary() === 'fmc1' && components.fmc2.validity
      ? ' — BOTH ON RIGHT' : '';
    $('warning').textContent = power && !boot && (!components[primary()].validity ||
      !components[secondary()].validity && $('source').value === 'NORMAL') ? 'FMC WARNING (SIM)' + sourceWarning : '';
    $('power').textContent = power ? 'POWER OFF' : 'POWER ON';
    const performanceDisplay = system.interfaces.cds.performance;
    $('perf-display').textContent = !power || !performanceDisplay ? '' :
      'SIM: N1 REF ' + (performanceDisplay.n1Bug ?? '---') + ' · V1/VR/V2 ' +
      [performanceDisplay.v1, performanceDisplay.vr, performanceDisplay.v2].map(value => value ?? '---').join('/');
    if ($('state').parentElement.open) {
      $('state').textContent = JSON.stringify({
        ...db, hardware: system.hardware, navigation: system.snapshot.channels,
        guidance: system.guidance, verticalNavigation: system.vertical, interfaces: system.interfaces, startupTests,
        performance: { ...system.performance, aircraftInputs: db.aircraftInputs },
        pendingTransactions: plan.transactionList(db), fmcClock: system.fmcClock, anp: system.anp, rnp: system.rnp,
        scratchpad: state.pad, messageCategory: state.pad.categories[pad.notice(state.pad)] || null,
        preflight: system.completion
      }, null, 2);
    }
    panel?.refresh(system.snapshot);
    verticalControls?.refresh(system);
    if (persist) save();
  }

  function go(page) {
    const state = cdu();
    if (registry.definitions[page].access === 'FMC' && !available()) {
      notify(physical().components[primary()].programInvalid ? 'OP PROGRAM INVALID' : 'FMC NOT AVAILABLE', 'SYSTEM');
      draw();
      return;
    }
    if (page === 'MAINT INDEX' && preflight.nextIndex(ground(), db.sim.speed) !== 'MAINT INDEX' ||
        page === 'SELECTABLE CONFIGURATION' && !ground() || page === 'ACARS' && !db.customer.acars) {
      notify('PAGE NOT AVAILABLE', 'ERROR', 'CONDITION');
      draw();
      return;
    }
    stopBite();
    pad.clearTransient(state.pad);
    if (state.page === 'PERF INIT' && !['PERF INIT','PERF LIMITS'].includes(page)) db.perf.initUndo = null;
    Object.assign(state, { page, catalog: 0, result: '' });
    if (page === 'RTE 1') state.route = 0;
    if (page === 'LEGS') state.leg = 0;
    if (['CDS', 'ACARS', 'DFDAU'].includes(page)) state.sub = page;
    draw();
  }

  function connect() {
    if (!available()) {
      notify(physical().components[primary()].programInvalid ? 'OP PROGRAM INVALID' : 'FMC NOT AVAILABLE', 'SYSTEM');
      draw();
      return;
    }
    cdu().sub = 'FMC';
    go('IDENT');
    if (!physical().components[secondary()].validity) notify('SINGLE FMC OPERATION', 'ADVISORY');
    draw();
  }

  function valid(field, input) {
    const n = Number(input);
    const numeric = /^\d+(\.\d+)?$/.test(input);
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
      case 'radial': return !!navPages.parseRadial(input);
      case 'offset': return /^[LR]\d{1,2}(?:\.\d)?$/.test(input) && Number(input.slice(1)) > 0 && Number(input.slice(1)) <= 20;
      default: return input.length <= 24;
    }
  }

  function writeVertical(field, input, deleting) {
    const { key } = field;
    const value = deleting ? null : verticalPerf.parse(key, input);
    if (!deleting && value === null) return false;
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
    const { obj, key } = field;
    if (obj === 'vertical') return writeVertical(field, input, deleting);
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
    if (['route', 'leg', 'constraint', 'via'].includes(obj)) {
      if (obj === 'via' && !deleting && input !== 'DIRECT') {
        const current = R();
        const previous = key ? current.legs[key - 1]?.name : current.origin;
        const next = current.legs[key]?.name;
        if (!database.indexAirway(input).some(([first, second]) =>
          first === previous && second === next || first === next && second === previous)) return false;
      }
      if (!plan.edit(db, field, input, deleting)) return false;
    } else if (obj === 'transaction') {
      const raw = deleting ? null : input;
      plan.stage(db, key, key === 'posShift' ? { value: raw, fmc: primary() } : raw);
    } else {
      if (deleting) delete db[obj][key];
      else db[obj][key] = input;
      if (obj === 'pos' && key === 'irs') {
        flight.align(db.sim, deleting ? null : navigation.readCoordinate(input), simTime());
        db.corrections = {};
      }
    }
    log('SET ' + obj + '.' + key);
    return true;
  }

  function execute() {
    if (!plan.pending(db) || !available()) return;
    const { snapshot } = readSystem();
    const routeChanged = !!db.draft;
    let shift;
    const error = plan.commit(db, {
      position: snapshot.fmc || snapshot.position,
      validate: pending => {
        if (pending.alternate && !database.find(pending.alternate, snapshot.position, true)) return 'AIRPORT NOT IN DB';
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
        for (const key of ['alternate', 'offset']) {
          if (Object.hasOwn(pending, key)) db.settings[key] = pending[key];
        }
      }
    });
    notify(error);
    if (!error) {
      if (routeChanged) db.routeRevision++;
      log('EXEC');
    }
  }

  function stopBite() {
    clearTimeout(biteTimer);
    biteTimer = 0;
  }

  function bite(action, color) {
    const state = cdu();
    if (!ground()) { notify('TEST INHIBITED', 'ERROR', 'CONDITION'); return; }
    if (action === 'optical') {
      state.result = color.toUpperCase();
      $('du').textContent = '';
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
    switch (cell.action) {
      case 'connect': connect(); return;
      case 'gps': pad.data(state.pad, encoded(snapshot().gps)); break;
      case 'ref': pad.data(state.pad, encoded(findAirport(db.pos.ref, snapshot().position))); break;
      case 'gate': pad.data(state.pad, encoded(preflight.gate(gates, findAirport(db.pos.ref, snapshot().position), db.pos.gate))); break;
      case 'configure-acars': if (ground()) db.customer.acars = !db.customer.acars; break;
      case 'terminal-choice':
        write({ obj: 'route', key: cell.arg.field }, cell.arg.value, false);
        pad.data(state.pad);
        go(cell.arg.section);
        return;
      case 'sequence':
        {
          const error = plan.sequence(db, readSystem().resolved);
          if (error) notify(error, 'ERROR', error === 'WAYPOINT NOT IN DB' ? 'DATABASE' : 'CONDITION');
          else log('NEXT LEG');
        }
        break;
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
      case 'turn': db.hold.turn = db.hold.turn === 'L' ? 'R' : 'L'; break;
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
    if (!live()) return;
    const state = cdu();
    const key = row + 1 + (side === 0 ? 'L' : 'R');
    const slot = view(readSystem()).slots[key];
    lskEngine.operate(slot, state.pad.entry, {
      dismissMessage: () => pad.clearNotice(state.pad),
      open: page => {
        if (page === 'GROUND TESTS' && !ground()) notify('TEST INHIBITED', 'ERROR', 'CONDITION');
        else go(page);
      },
      action, value, valid, write,
      copy: text => pad.data(state.pad, text),
      error: (text, category) => notify(text, 'ERROR', category)
    });
    if (slot.enabled) draw();
  }

  function changePage(direction) {
    const state = cdu();
    const max = Math.floor(R().legs.length / 5);
    if (state.page === 'PERF INIT' && direction === 1) go('PERF LIMITS');
    else if (state.page === 'PERF LIMITS' && direction === -1) go('PERF INIT');
    else if (state.page === 'RTE 1' && direction === 1) go('RTE 2');
    else if (state.page === 'RTE 2') {
      if (direction === -1 && state.route === 0) go('RTE 1');
      else state.route = Math.max(0, Math.min(max, state.route + direction));
    } else if (state.page === 'LEGS') state.leg = Math.max(0, Math.min(max, state.leg + direction));
    else {
      const screen = view(readSystem());
      if (screen.total) state.catalog = Math.max(0, Math.min(screen.total - 1, state.catalog + direction));
    }
  }

  function key(name) {
    if (!live()) return;
    const state = cdu();
    if (name === 'MENU') { go('MENU'); return; }
    if (registry.keys[name]) {
      if (!available()) { connect(); return; }
      if (state.sub !== 'FMC') { connect(); return; }
      if (name === 'INIT REF' && ['INIT/REF INDEX','TAKEOFF REF'].includes(state.page) &&
          ground() && readAircraft().irs) go('PERF INIT');
      else go(registry.keys[name]);
      return;
    }
    if (name === 'EXEC') execute();
    else if (name === 'NEXT PAGE' || name === 'PREV PAGE') changePage(name === 'NEXT PAGE' ? 1 : -1);
    else pad.press(state.pad, name);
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
  }

  function verifyNavDate() {
    if (ident.validity(activeBank(), readSystem().fmcClock.utc) === 'OUTDATED') {
      notify('NAV DATA OUT DATE', 'SYSTEM', 'DATABASE');
    } else if (cdu().pad.messages.SYSTEM === 'NAV DATA OUT DATE') notify('', 'SYSTEM');
  }

  function on(cold = false) {
    clearTimeout(bootTimer);
    stopBite();
    if (!cold) {
      flight.align(db.sim, null, simTime());
      delete db.pos.irs;
      db.corrections = {};
    }
    cdus = { cdu: freshCdu(), cdu2: freshCdu() };
    guidanceState = { lnav: 'OFF', vnav: 'OFF' };
    verticalRuntime = verticalNav.runtime();
    lastCalculated = {};
    startupTests = {};
    power = true;
    boot = true;
    plan.erase(db);
    log('Power up / BITE');
    draw();
    bootTimer = setTimeout(() => {
      boot = false;
      const current = physical().components;
      startupTests = ident.bite(failed, {
        activeBank: activeBank(), ownFmc: current[primary()].validity,
        otherFmc: current[secondary()].validity, cdu: current[cduId].validity
      });
      if (current[primary()].programInvalid) notify('OP PROGRAM INVALID', 'SYSTEM');
      else verifyNavDate();
      draw();
    }, 1100);
  }

  function off() {
    clearTimeout(bootTimer);
    stopBite();
    if (power && lastCalculated[primary()]) db.pos.last = lastCalculated[primary()];
    power = false;
    boot = false;
    draw();
  }

  function faultsChanged() {
    stopBite();
    cdu().result = '';
    refreshBank();
    if (boot) { draw(); return; }
    if (!available()) {
      if (cdu().sub === 'FMC') Object.assign(cdu(), freshCdu());
      if (physical().components[primary()].programInvalid) notify('OP PROGRAM INVALID', 'SYSTEM');
    } else {
      if (cdu().pad.messages.SYSTEM === 'OP PROGRAM INVALID') notify('', 'SYSTEM');
      if (!physical().components[secondary()].validity && cdu().sub === 'FMC') notify('SINGLE FMC OPERATION', 'ADVISORY');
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
    cdu().sub = '';
    notify('', 'SYSTEM');
    go('MENU');
    if (physical().components[primary()].programInvalid) notify('OP PROGRAM INVALID', 'SYSTEM');
    draw();
  };
  $('cdu-source').onchange = () => {
    stopBite();
    if (cdu().result === 'IN PROGRESS') cdu().result = '';
    cduId = $('cdu-source').value;
    faultsChanged();
  };
  $('ground').onchange = () => {
    if (boot) { draw(); return; }
    stopBite();
    cdu().result = '';
    perfState.environmentEvent(db.perf, 'AIR_GROUND', ground());
    if (ground()) {
      verticalRuntime.earlyDescent = false;
      verticalRuntime.descentSelected = false;
      verticalRuntime.intervention = false;
    }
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
    perfControls.sync();
    refreshBank();
    cduId = 'cdu';
    for (const control of faultControls) control.checked = false;
    $('drift-L').value = 0;
    $('drift-R').value = 0;
    $('fault').value = 'normal';
    $('source').value = 'NORMAL';
    $('cdu-source').value = 'cdu';
    $('ground').value = 'ground';
    $('du').style.background = '#050a07';
    $('du').textContent = 'DU STANDBY';
    on();
    panel.sync();
  };

  function configureClock(options) {
    db.clock = clock.configure(db.clock, Date.now(), options);
    draw();
  }

  panel = window.McduAircraftPanel.mount({
    read: readAircraft, data: navigationData, land: window.MCDU_LAND,
    locate: (code, runway) => database.initialPosition(code, runway, readAircraft().position),
    apply: (values, reposition) => {
      const previousIrs = db.sim.irs;
      if (!flight.setAircraft(db.sim, values, reposition, simTime())) return false;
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
      db.clock = clock.configure(db.clock, Date.now(), { paused: false, rate: 1 });
      db.corrections = {};
      delete db.pos.irs;
      log('AIRCRAFT RESET');
      draw();
    }
  });

  function handlePerfAcars(command) {
    const [action, kind] = command.split('-');
    let error;
    if (action === 'request') error = acars.request(db.perfAcars, kind, db.customer.acars);
    else if (action === 'reject') error = acars.finish(db.perfAcars, kind, false);
    else if (action === 'report') {
      error = acars.report(db.perfAcars, db.customer.acars, { ...db.perf.phaseLimits, tolerance: db.perf.rtaTolerance }, simTime());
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
    else log('LOCAL ACARS ' + command.toUpperCase());
    perfControls.refresh();
  }

  function receiveTraining(kind, payload) {
    if (!db.customer.acars) return 'ACARS NOT AVAILABLE';
    if (!perfEngine.validateUplink(kind, payload)) return 'INVALID UPLINK';
    readSystem();
    const error = acars.receive(db.perfAcars, kind, payload, kind === 'takeoff' ? db.perf.takeoffRevision : null);
    if (error) return error;
    log('LOCAL UPLINK RECEIVED ' + kind.toUpperCase());
    acars.review(db.perfAcars, kind);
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
      if (kind === 'config') db.perfConfig[key] = value;
      else if (kind === 'aircraft') db.aircraftInputs[key] = value;
      else db.perf[key] = value;
      draw();
    },
    event: event => { perfState.environmentEvent(db.perf, event, ground()); log(event); draw(); },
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
  on(true);
  setInterval(() => {
    const system = readSystem();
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
    const canSequence = !db.clock.paused && system.guidance.lnav === 'ACTIVE' &&
      system.progress?.direct?.distance <= 0.5;
    if (canSequence) {
      plan.sequence(db, system.resolved, true);
      log('AUTO SEQUENCE');
      draw();
    } else if (live() && ['CLB','CRZ','DES','DES FORECASTS','VERT MODES','POS INIT', 'POS REF', 'POS SHIFT', 'FIX INFO', 'PROGRESS', 'NAV STATUS', 'NAV OPTIONS', 'FMC COMM', 'LATERAL OFFSET'].includes(cdu().page)) {
      draw(false, system);
    } else {
      panel.refresh(system.snapshot);
      verticalControls.refresh(system);
    }
  }, 1000);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then(() => navigator.serviceWorker.ready)
      .then(() => { $('offline').textContent = 'Offline cache ready'; })
      .catch(() => { $('offline').textContent = 'Offline setup failed'; });
  } else $('offline').textContent = 'Local preview — PWA requires HTTPS hosting';
})();
