(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const copy = value => JSON.parse(JSON.stringify(value));
  const navigation = window.McduNavigation;
  const flight = window.McduFlight;
  const navigationData = window.MCDU_NAV_DATA;
  const terminalData = window.MCDU_TERMINAL_DATA;
  const database = window.McduDatabase.build(navigationData, terminalData, window.MCDU_ENROUTE_DATA, window.MCDU_APPROACH_DATA);
  const radio = window.McduRadio.catalog(database.catalog.navaids, terminalData.airports, database.catalog.airports);
  const clock = window.McduClock;
  const hardware = window.McduHardware;
  const maintenance = window.McduMaintenance;
  const faultInjection = window.McduFaultInjection;
  const plan = window.McduFlightPlan;
  const registry = window.McduPageRegistry;
  const navPages = window.McduNavigationPages;
  const storageKey = 'mcdu-v3';
  const freshCdu = () => ({ page: 'MENU', scratch: '', err: '', sub: '', result: '', leg: 0, route: 0, catalog: 0 });
  let cduId = 'cdu';
  let cdus = { cdu: freshCdu(), cdu2: freshCdu() };
  const cdu = () => cdus[cduId];
  let power = true;
  let boot = false;
  let bootTimer = 0;
  let biteTimer = 0;
  let panel;
  let guidanceState = { lnav: 'OFF', vnav: 'OFF' };

  function initialState(wall = Date.now()) {
    return {
      sim: flight.initialFlight(wall), clock: clock.create(wall),
      initial: { legs: [] }, active: null, draft: null, pending: {},
      perf: {}, pos: {}, hold: {}, fix: {}, history: [], logs: [],
      faults: {}, drift: { L: 0, R: 0 }, options: {}, corrections: {}, settings: {},
      reference: {}, companyRoutes: {}, requests: { lnav: false, vnav: false }, perfMode: 'CRZ'
    };
  }

  let db = initialState();
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (stored) db = { ...db, ...stored, sim: { ...db.sim, ...stored.sim },
      drift: { ...db.drift, ...stored.drift }, draft: null, pending: {} };
  } catch {}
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
    const resolved = db.active ? database.resolveRoute(db.active, snapshot.position) : null;
    const progress = resolved ? flight.routeProgress(resolved, db.sim.sequence, snapshot.fmc, snapshot.position.speed, now) : null;
    const performance = window.McduPerformance.read(db.perf, db.perfMode, progress?.next);
    const off = db.settings.offset;
    const offset = off ? Number(off.slice(1)) * (off[0] === 'R' ? 1 : -1) : 0;
    const guidance = window.McduGuidance.evaluate(guidanceState, db.requests, {
      progress, fmcPosition: snapshot.fmc, performance, speed: snapshot.position.speed, offset
    });
    guidanceState = guidance;
    return { now, hardware: state, snapshot, resolved, progress, guidance, performance,
      interfaces: window.McduInterfaces.read(state, guidance, performance) };
  }

  function view(system) {
    const { page, catalog, leg, route } = cdu();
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
      now: system.now, navDate: navigationData.updated, legPage: leg, routePage: route, guidance: system.guidance
    }, cells);
    return { rows: nav || legacyRows(page, system) };
  }

  function legacyRows(page, system) {
    const r = R();
    const result = cdu().result;
    const components = system.hardware.components;
    const status = id => components[id].dataStatus;
    switch(page){
    case'MENU':return P([available()?A('<FMC','connect'):null,T('',cdu().sub==='FMC'?'<ACT>':'')],[L('<ACARS','ACARS')],[L('<DFDAU','DFDAU')],[L('<CDS','CDS'),T('',cdu().sub==='CDS'?'<ACT>':'')]);
case'INIT/REF INDEX':return P([L('<IDENT','IDENT'),L('NAV STATUS>','NAV STATUS')],[L('<POS','POS INIT'),L('POS REF>','POS REF')],[L('<PERF','PERF INIT'),L('NAV OPTIONS>','NAV OPTIONS')],[L('<TAKEOFF','TAKEOFF REF')],[L('<APPROACH','APPROACH REF')],[L('<MAINT','MAINT INDEX'),L('FMC COMM>','FMC COMM')]);
case'PERF INIT':return P([F('GR WT','perf','gw','□□□.□','weight'),F('CRZ ALT','perf','alt','□□□□□','alt')],[T('FUEL','5.0 DEMO'),F('CRZ WIND','perf','wind','---/---','wind')],[F('ZFW','perf','zfw','□□□.□','weight'),F('ISA DEV','perf','isa','---','temp')],[F('RESERVES','perf','res','□□.□','reserve')],[F('COST INDEX','perf','ci','□□□□','ci')],[L('<INDEX','INIT/REF INDEX'),L('N1 LIMIT>','N1 LIMIT')]);
case'N1 LIMIT':return P([F('SEL/OAT','perf','oat'),T('N1','NOT CALC')],[A('<TO','mode','TO')],[A('<TO-1','mode','TO-1')],[A('<TO-2','mode','TO-2'),F('SIM N1 TGT','perf','n1Target','-----','n1')],[T('MODE',db.perf.mode||'TO'),F('SIM N1 LIMIT','perf','n1Limit','-----','n1')],[L('<PERF INIT','PERF INIT'),L('TAKEOFF>','TAKEOFF REF')]);
case'TAKEOFF REF':return P([F('FLAPS','perf','flaps','□□','flaps'),F('V1','perf','v1','---','speed')],[null,F('VR','perf','vr','---','speed')],[F('CG','perf','cg','--.-%','cg'),F('V2','perf','v2','---','speed')],[T('TRIM','NOT CALC')],[],[L('<INDEX','INIT/REF INDEX')]);
case'APPROACH REF':return P([T('GROSS WT',db.perf.gw||'-----'),T('FLAP/SPD','NOT CALC')],[],[],[],[],[L('<INDEX','INIT/REF INDEX')]);
case'DEP/ARR INDEX':return P([L('<'+(r.origin||'DEP'),'DEPARTURES'),L((r.dest||'ARR')+'>','ARRIVALS')],[],[],[],[],[L('<ROUTE','RTE 1')]);
case'CLB':case'CRZ':case'DES':return P([F('CRZ ALT','perf','alt','-----','alt')],[F('TGT SPD','perf',page+'spd','---','speed'),F('SPD LIMIT','perf',page+'lim','---','speed')],[T('MODE',db.perfMode),T('N1 TGT (SIM)',String(system.interfaces.autothrottle.n1Target??'-----'))],[],[],[L('<PERF INIT','PERF INIT')]);
case'HOLD':return P([F('HOLD AT','hold','name','-----','wp')],[F('INBD CRS','hold','course','---','course')],[A('<TURN '+(db.hold.turn||'R'),'turn')]);
case'ACARS':case'DFDAU':return P([T('','OFFLINE / NOT IMPLEMENTED')],[],[],[],[],[L('<MENU','MENU')]);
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
    if (!obj) return field.v || '';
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

  function line(left, right, small = false) {
    const element = document.createElement('div');
    element.className = small ? 'line small' : 'line';
    for (const value of [left, right]) {
      const side = document.createElement('span');
      side.textContent = value || '';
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

  function draw(persist = true, system = readSystem()) {
    const state = cdu();
    const display = $('display');
    const components = system.hardware.components;
    display.replaceChildren();
    if (boot && components[cduId].power && !components[cduId].failure) display.append(line('SELF TEST', ''));
    if (components[cduId].validity) {
      const screen = view(system);
      const prefix = ['RTE 1', 'RTE 2', 'LEGS'].includes(state.page)
        ? db.draft ? 'MOD ' : db.active ? 'ACT ' : '' : '';
      display.append(line(prefix + registry.definitions[state.page].title, pageNumber(state, screen)));
      for (const [left, right] of screen.rows) {
        const row = document.createElement('div');
        row.className = 'drow';
        row.append(line(left?.label, right?.label, true), line(value(left), value(right)));
        display.append(row);
      }
      const scratch = document.createElement('div');
      scratch.className = 'scratch';
      scratch.textContent = state.err || state.scratch;
      display.append(scratch);
    }
    $('msg').className = power && (boot || state.err) ? 'on' : '';
    $('fail').className = power && boot ? 'on' : '';
    $('ofst').className = power && (boot || db.settings.offset) ? 'on' : '';
    $('execbar').className = 'execbar' + (power && (boot || plan.pending(db)) ? ' on' : '');
    $('status').textContent = ['fmc1', 'fmc2', 'cdu', 'cdu2']
      .map(id => id.toUpperCase() + ': ' + (components[id].dataStatus === 'READY' ? 'OK' : components[id].dataStatus)).join('   ');
    $('warning').textContent = power && (!components[primary()].validity ||
      !components[secondary()].validity && $('source').value === 'NORMAL') ? 'FMC WARNING (SIM)' : '';
    $('power').textContent = power ? 'POWER OFF' : 'POWER ON';
    if ($('state').parentElement.open) {
      $('state').textContent = JSON.stringify({
        ...db, hardware: system.hardware, navigation: system.snapshot.channels,
        guidance: system.guidance, interfaces: system.interfaces
      }, null, 2);
    }
    panel?.refresh(system.snapshot);
    if (persist) save();
  }

  function go(page) {
    const state = cdu();
    if (registry.definitions[page].access === 'FMC' && !available()) {
      state.err = 'FMC NOT AVAILABLE';
      draw();
      return;
    }
    stopBite();
    Object.assign(state, { page, catalog: 0, err: '', result: '' });
    if (page === 'RTE 1') state.route = 0;
    if (page === 'LEGS') state.leg = 0;
    if (['CDS', 'ACARS', 'DFDAU'].includes(page)) state.sub = page;
    draw();
  }

  function connect() {
    if (!available()) {
      cdu().err = 'FMC NOT AVAILABLE';
      draw();
      return;
    }
    cdu().sub = 'FMC';
    go('IDENT');
    if (!physical().components[secondary()].validity) cdu().err = 'SINGLE FMC OPERATION';
    draw();
  }

  function valid(field, input) {
    const n = Number(input);
    const numeric = /^\d+(\.\d+)?$/.test(input);
    switch (field.type) {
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

  function write(field, input, deleting) {
    const { obj, key } = field;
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
      if (obj === 'perf' && !deleting) {
        if (key === 'zfw') db.perf.gw = (Number(input) + 5).toFixed(1);
        if (key === 'gw' && Number(input) > 5) db.perf.zfw = (Number(input) - 5).toFixed(1);
      }
    }
    log('SET ' + obj + '.' + key);
    return true;
  }

  function execute() {
    if (!plan.pending(db) || !available()) return;
    const { snapshot } = readSystem();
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
    cdu().err = error;
    if (!error) log('EXEC');
  }

  function stopBite() {
    clearTimeout(biteTimer);
    biteTimer = 0;
  }

  function bite(action, color) {
    const state = cdu();
    if (!ground()) { state.err = 'TEST INHIBITED'; return; }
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
      case 'gps': state.scratch = encoded(snapshot().gps); break;
      case 'ref': state.scratch = encoded(database.find(db.pos.ref, snapshot().position, true)); break;
      case 'terminal-choice':
        write({ obj: 'route', key: cell.arg.field }, cell.arg.value, false);
        state.scratch = '';
        go(cell.arg.section);
        return;
      case 'sequence':
        state.err = plan.sequence(db, readSystem().resolved);
        if (!state.err) log('NEXT LEG');
        break;
      case 'activate': state.err = plan.activate(db); break;
      case 'erase': plan.erase(db); break;
      case 'erase-system': for (const key of cell.arg) delete db.pending[key]; break;
      case 'mode': db.perf.mode = cell.arg; break;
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
    if (state.err) { state.err = ''; draw(); return; }
    const cell = view(readSystem()).rows[row][side];
    if (!cell) return;
    if (cell.to) {
      if (cell.to === 'GROUND TESTS' && !ground()) { state.err = 'TEST INHIBITED'; draw(); return; }
      go(cell.to);
      return;
    }
    if (!cell.obj) { action(cell); return; }
    if (!state.scratch) {
      const current = value(cell);
      state.scratch = current === cell.blank ? '' : current;
    } else if ((state.scratch === 'DELETE' || valid(cell, state.scratch)) &&
        write(cell, state.scratch, state.scratch === 'DELETE')) state.scratch = '';
    else state.err = 'INVALID ENTRY';
    draw();
  }

  function changePage(direction) {
    const state = cdu();
    const max = Math.floor(R().legs.length / 5);
    if (state.page === 'RTE 1' && direction === 1) go('RTE 2');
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
      if (!available()) { state.err = 'FMC NOT AVAILABLE'; draw(); return; }
      if (state.sub !== 'FMC') { connect(); return; }
      if (['CLB', 'CRZ', 'DES'].includes(name)) db.perfMode = name;
      go(registry.keys[name]);
      return;
    }
    if (name === 'EXEC') execute();
    else if (name === 'NEXT PAGE' || name === 'PREV PAGE') changePage(name === 'NEXT PAGE' ? 1 : -1);
    else if (name === 'CLR') {
      if (state.err) state.err = '';
      else state.scratch = state.scratch === 'DELETE' ? '' : state.scratch.slice(0, -1);
    } else if (name === 'DEL') {
      state.scratch = 'DELETE';
      state.err = '';
    } else {
      state.err = '';
      if (state.scratch === 'DELETE') state.scratch = '';
      if (name === '+/-') state.scratch = state.scratch.startsWith('-') ? state.scratch.slice(1) : '-' + state.scratch;
      else if (state.scratch.length < 24) state.scratch += name === 'SP' ? ' ' : name;
    }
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
  for (const name of ['INIT REF','RTE','CLB','CRZ','DES','BRT','MENU','LEGS','DEP ARR','HOLD','PROG','EXEC','N1 LIMIT','FIX','PREV PAGE','NEXT PAGE']) {
    const element = button('f', name.replace(' ', '\n'), () => {
      if (name !== 'BRT') { key(name); return; }
      $('brt').value = $('brt').value === '100' ? 50 : 100;
      $('brt').oninput();
    });
    if (name === 'EXEC') {
      const bar = document.createElement('div');
      bar.id = 'execbar';
      bar.className = 'execbar';
      element.prepend(bar);
    }
  }
  for (const name of [...'123456789.0', '+/-']) button('n', name, () => key(name));
  for (const name of [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'SP', 'DEL', '/', 'CLR']) {
    const element = button('a', name, () => key(name));
    if (name.length > 1) element.className = 'special';
  }

  function on() {
    clearTimeout(bootTimer);
    stopBite();
    flight.align(db.sim, null, simTime());
    delete db.pos.irs;
    db.corrections = {};
    cdus = { cdu: freshCdu(), cdu2: freshCdu() };
    power = true;
    boot = true;
    plan.erase(db);
    log('Power up / BITE');
    draw();
    bootTimer = setTimeout(() => { boot = false; draw(); }, 1100);
  }

  function off() {
    clearTimeout(bootTimer);
    stopBite();
    power = false;
    boot = false;
    draw();
  }

  function faultsChanged() {
    stopBite();
    cdu().result = '';
    if (boot) { draw(); return; }
    if (!available() && cdu().sub === 'FMC') Object.assign(cdu(), freshCdu());
    else if (!physical().components[secondary()].validity && cdu().sub === 'FMC') cdu().err = 'SINGLE FMC OPERATION';
    draw();
  }

  function logFault(message) {
    db.history = maintenance.retain(db.history, message);
  }

  $('power').onclick = () => power ? off() : on();
  $('cycle').onclick = on;
  $('brt').oninput = () => { $('display').style.opacity = $('brt').value / 100; };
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
    stopBite();
    cdu().result = '';
    if (!ground() && cdu().page.includes('TEST')) {
      cdu().page = 'CDS';
      cdu().err = 'TEST INHIBITED';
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

  draw();
  setInterval(() => {
    const system = readSystem();
    const canSequence = !db.clock.paused && system.guidance.lnav === 'ACTIVE' &&
      system.progress?.direct?.distance <= 0.5;
    if (canSequence) {
      plan.sequence(db, system.resolved, true);
      log('AUTO SEQUENCE');
      draw();
    } else if (live() && ['POS INIT', 'POS REF', 'POS SHIFT', 'FIX INFO', 'PROGRESS', 'NAV STATUS', 'NAV OPTIONS', 'FMC COMM', 'LATERAL OFFSET'].includes(cdu().page)) {
      draw(false, system);
    } else panel.refresh(system.snapshot);
  }, 1000);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then(() => navigator.serviceWorker.ready)
      .then(() => { $('offline').textContent = 'Offline cache ready'; })
      .catch(() => { $('offline').textContent = 'Offline setup failed'; });
  } else $('offline').textContent = 'Local preview — PWA requires HTTPS hosting';
})();
