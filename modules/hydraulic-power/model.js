(function (root, create) {
  'use strict';
  if (typeof module === 'object') module.exports = create();
  else root.HydraulicModel = create();
})(globalThis, function () {
  'use strict';

  const PUMPS = ['eng1', 'elec2', 'elec1', 'eng2', 'standby'];
  const SIDES = ['a', 'b'];
  const GEOMETRY = {
    a: { full: 5.7, refill: 4.7, standpipe: 2.3, capacity: 6.8 },
    b: { full: 8.2, refill: 6.9, standpipe: 1.3, capacity: 10.7, balance: 6.5 },
    standby: { full: 3.6, capacity: 3.6 }
  };
  const defaults = {
    air: false, noseGround: true, wheel: 0, groundSpeed: 0, teUp: true, teLever: 'UP', tePosition: 0,
    gear: 'DOWN', leftGearUp: false, rightGearUp: false, leftN2: 60, postLandingTaxi: false,
    boundary: 'SG FIGURE', rfSource: 'SG',
    engine1: true, engine2: true, fire1: false, fire2: false, bleed1: true, bleed2: true, apuBleed: false,
    ac1: true, ac2: true, dc1: true, dc2: true, battery: true, lamps: true, deu1: true, deu2: true, duPower: true,
    ptuStartCb: true, ptuHoldCb: true, standbyPumpCb: true, rudderCb: true, flapsCb: true,
    dimTest: false, inboard: false, steering: 'NORM', normalRetract: false, ffmValid: true, ffmPsi: 0,
    groundAir: null, cartA: null, cartB: null, aDemand: false, bDemand: false, fuel1Lb: 3000, fuel2Lb: 3000,
    elec2FluidF: 150, elec1FluidF: 150, elec2MotorF: 150, elec1MotorF: 150,
    eng1Psi: null, eng2Psi: null, elec1Psi: null, elec2Psi: null, standbyPsi: null,
    branchAPsi: null, branchBPsi: null, aPressureValid: true, bPressureValid: true, aQuantityValid: true, bQuantityValid: true
  };
  const faults = {
    eng1Loss: false, eng2Loss: false, elec2Trip: false, elec1Trip: false, standbyLoss: false,
    eng1Switch: 'NORMAL', elec2Switch: 'NORMAL', elec1Switch: 'NORMAL', eng2Switch: 'NORMAL', standbySwitch: 'NORMAL',
    aSupply: 'NORMAL', bSupply: 'NORMAL', rudderValve: 'NORMAL', leValve: 'NORMAL', ptuValve: 'NORMAL',
    aEdpLeak: false, aCommonLeak: false, bMainLeak: false, standbyLeak: false, airLeak: false, aeration: false,
    leLineLeak: false, trLineLeak: false
  };
  const switchDefaults = {
    eng1: true, elec2: true, elec1: true, eng2: true, fltA: 'ON', fltB: 'ON', alt: false,
    guardA: false, guardB: false, guardAlt: false, position: 'OFF', sys: false, fill: 'CLOSED'
  };
  const LEAK_RATES = { aEdpLeak: 0.35, aCommonLeak: 0.48, bMainLeak: 0.58, standbyLeak: 0.10, balance: 0.14 };
  const FUSES = { le: { limitIn3: 310, rateGpm: 2.1 }, tr: { limitIn3: 175, rateGpm: 1.5 } };

  const known = (value, compare) => value == null ? null : compare(value);
  const and = (...values) => values.includes(false) ? false : values.includes(null) ? null : true;
  const or = (...values) => values.includes(true) ? true : values.includes(null) ? null : false;
  const not = value => known(value, x => !x);
  const choose = (condition, yes, no) => condition === true ? yes : condition === false ? no : yes === no ? yes : null;
  const max = (...values) => values.includes(null) ? null : Math.max(...values);
  const available = value => known(value, psi => psi > 1600);
  const lr = (pressure, prior) => pressure == null ? null : pressure <= 1300 ? true : pressure >= 1600 ? false : prior;
  const hot = (temperature, trip, prior) => temperature == null ? null : temperature >= trip ? true : temperature <= 185 ? false : prior;
  const valve = (command, fault) => fault === 'CLOSED' ? false : fault === 'OPEN' ? true : command;
  const perc = (side, gallons) => {
    const { full, refill, standpipe } = GEOMETRY[side];
    if (side === 'standby') return gallons / full * 100;
    if (gallons <= standpipe) return gallons / standpipe * 20;
    if (gallons <= refill) return 20 + (gallons - standpipe) / (refill - standpipe) * 56;
    return Math.min(106, 76 + (gallons - refill) / (full - refill) * 24);
  };
  const gallonsAt = (side, percent) => {
    const { full, refill, standpipe } = GEOMETRY[side];
    if (side === 'standby') return full * percent / 100;
    if (percent <= 20) return standpipe * percent / 20;
    if (percent <= 76) return standpipe + (refill - standpipe) * (percent - 20) / 56;
    return refill + (full - refill) * (percent - 76) / 24;
  };
  const lamp = (powered, requested, test) => and(powered, or(requested, test));
  const hydIds = ['eng1Low', 'eng2Low', 'elec1Low', 'elec2Low', 'elec1Hot', 'elec2Hot'];
  const fltIds = ['fltALow', 'fltBLow', 'standbyQty', 'standbyLow', 'standbyRudOn'];

  function init() {
    const state = {
      revision: 0, simTimeMs: 0, inputs: { ...defaults }, faults: { ...faults }, switches: { ...switchDefaults },
      memory: {
        gallons: { a: 5.7, b: 8.2, standby: GEOMETRY.standby.full }, headPsi: 47.5, edpResidual: { eng1: 3000, eng2: 3000 },
        low: Object.fromEntries(PUMPS.map(id => [id, id === 'standby'])),
        hot: { elec2FluidF: false, elec2MotorF: false, elec1FluidF: false, elec1MotorF: false },
        k3: false, ffmTrip: false, ffmMs: 0, ptuLatched: false, ptuMs: 0, steeringLow: false,
        shuttle: { left: 'NORMAL', right: 'NORMAL' }, fuseVolumeIn3: { le: 0, tr: 0 }, flap: 0, slat: 0, teTravel: 0, acknowledged: []
      }
    };
    return state;
  }

  function mainSystem(state, side) {
    const { inputs: i, switches: s, faults: f, memory: m } = state;
    const isA = side === 'a';
    const { standpipe } = GEOMETRY[side];
    const suffix = isA ? 'A' : 'B';
    const edp = isA ? 'eng1' : 'eng2';
    const electric = isA ? 'elec2' : 'elec1';
    const engine = isA ? 'engine1' : 'engine2';
    const fire = isA ? i.fire1 : i.fire2;
    const dc = isA ? i.dc2 : i.dc1;
    const ac = isA ? i.ac2 : i.ac1;
    const supply = valve(not(fire), f[side + 'Supply']);
    const edpFluid = and(supply, m.gallons[side] > standpipe + 1e-8);
    const electricFluid = m.gallons[side] > (isA ? 1e-8 : standpipe + 1e-8);
    const depress = and(!s[edp], dc);
    const motor = and(s[electric], dc, ac, !f[electric + 'Trip']);
    const edpDriven = and(i[engine], edpFluid, not(depress), !f[edp + 'Loss']);
    const electricDriven = and(motor, electricFluid);
    const edpPsi = i[edp + 'Psi'] ?? choose(edpDriven, 3000, 0);
    const aerationDrop = f.aeration && m.headPsi < 20 && Math.floor(state.simTimeMs / 500) % 2 === 0;
    const loadPressure = choose(or(i[side + 'Demand'], aerationDrop), 1100, 3000);
    const electricPsi = i[electric + 'Psi'] ?? choose(electricDriven, loadPressure, 0);
    const residualPsi = i[edp + 'Psi'] == null && and(depress, i[engine], edpFluid, available(electricPsi)) === true ?
      m.edpResidual[edp] : 0;
    const monitoredEdp = edpPsi == null ? null : Math.max(edpPsi, residualPsi);
    const cart = choose(not(i.air), i['cart' + suffix] ?? 0, 0);
    const incoming = max(edpPsi, electricPsi, cart);
    const psi = incoming == null ? null : Math.min(3500, Math.max(incoming, m.headPsi));
    const flowValve = s['flt' + suffix] === 'ON';
    const branch = i['branch' + suffix + 'Psi'] ?? choose(flowValve, psi, 0);
    const overheated = or(m.hot[electric + 'FluidF'], m.hot[electric + 'MotorF']);
    return {
      psi, branch, cart, flowValve, headPsi: m.headPsi, gallons: m.gallons[side],
      quantity: Math.round(perc(side, m.gallons[side]) * 1e8) / 1e8, relief: known(incoming, value => value >= 3500),
      edp: { id: edp, psi: edpPsi, pressureSource: i[edp + 'Psi'] == null ? 'MODEL' : 'FIXTURE', monitorPsi: monitoredEdp, rotation: i[engine], shutoff: supply, supplyCommand: not(fire),
        depress, caseDrain: and(i[engine], edpFluid), arm: not(fire), fluid: edpFluid },
      electric: { id: electric, psi: electricPsi, pressureSource: i[electric + 'Psi'] == null ? 'MODEL' : 'FIXTURE', monitorPsi: electricPsi, command: s[electric], rotation: motor,
        caseDrain: and(motor, electricFluid), fluid: electricFluid, arm: true, overheated, trip: f[electric + 'Trip'] }
    };
  }

  function compute(state) {
    const { inputs: i, switches: s, faults: f, memory: m } = state;
    const a = mainSystem(state, 'a');
    const b = mainSystem(state, 'b');
    const fltOn = s.fltA === 'ON' || s.fltB === 'ON';
    const inclusive = i.boundary === 'SG TEXT';
    const flightLow = { a: known(a.branch, psi => inclusive ? psi <= 1300 : psi < 1300),
      b: known(b.branch, psi => inclusive ? psi <= 1300 : psi < 1300) };
    const manual = s.fltA === 'STBY RUD' || s.fltB === 'STBY RUD';
    const automatic = and(fltOn, !s.alt, not(i.teUp), or(i.air, known(i.wheel, speed => inclusive ? speed >= 60 : speed > 60)), or(flightLow.a, flightLow.b));
    const ffmEligible = and(i.ffmValid, known(i.ffmPsi, pressure => inclusive ? Math.abs(pressure) >= 3600 : Math.abs(pressure) > 3600));
    const ffm = and(fltOn, m.ffmTrip);
    const rudderRequest = or(manual, automatic, ffm);
    const standbyRequest = or(rudderRequest, s.alt);
    const standbyRelay = and(standbyRequest, i.dc2, i.standbyPumpCb);
    const standbyMotor = and(standbyRelay, i.ac2, !f.standbyLoss);
    const rudderCommand = and(rudderRequest, i.battery, i.rudderCb);
    const leCommand = and(m.k3, i.dc2, i.flapsCb);
    const rudderActual = valve(rudderCommand, f.rudderValve);
    const leActual = valve(leCommand, f.leValve);
    const standbyPsi = i.standbyPsi ?? choose(and(standbyMotor, m.gallons.standby > 1e-8), 3000, 0);
    const standby = {
      pressureSource: i.standbyPsi == null ? 'MODEL' : 'FIXTURE',
      id: 'standby', psi: standbyPsi, monitorPsi: standbyPsi, quantity: perc('standby', m.gallons.standby),
      gallons: m.gallons.standby, headPsi: m.headPsi, balanceOpen: m.gallons.b > GEOMETRY.b.balance, manual, automatic, ffm, ffmEligible,
      leOpen: m.fuseVolumeIn3.le < FUSES.le.limitIn3, trOpen: m.fuseVolumeIn3.tr < FUSES.tr.limitIn3,
      leFuseIn3: m.fuseVolumeIn3.le, trFuseIn3: m.fuseVolumeIn3.tr, request: standbyRequest, relay: standbyRelay,
      rotation: standbyMotor, arm: standbyRequest, rudderRequest, rudderCommand, rudderActual, leCommand, leActual,
      caseDrain: and(standbyMotor, m.gallons.standby > 1e-8),
      teBypassClosed: and(s.alt, i.dc2, i.flapsCb),
      teMotion: choose(and(s.alt, i.dc2, i.flapsCb), s.position, 'OFF')
    };
    const ptuDomain = and(i.air, not(i.teUp), !m.k3);
    const ptuStart = and(i.dc1, i.ptuStartCb);
    const ptuHold = and(i.dc1, i.ptuHoldCb);
    const ptuPower = or(ptuStart, ptuHold);
    const s855Low = known(b.edp.psi, pressure => inclusive ? pressure <= 2350 : pressure < 2350);
    const ptuEligible = and(ptuDomain, ptuPower, s855Low);
    const ptuCommand = and(ptuDomain, m.ptuLatched, ptuPower);
    const ptuActual = valve(ptuCommand, f.ptuValve);
    const ptuDriven = and(ptuActual, available(a.psi));
    const ptuFluid = m.gallons.b > 1e-8;
    const ptu = {
      s855Low, startPower: ptuStart, holdPower: ptuHold, eligible: ptuEligible, command: ptuCommand, actual: ptuActual,
      driven: ptuDriven, fluid: ptuFluid, psi: choose(and(ptuDriven, ptuFluid), Math.min(3000, a.psi), 0), fluidTransferGal: 0
    };
    return { a, b, standby, ptu, ptuDomain, flightLow, automatic, ffmEligible };
  }

  function updateMemory(state) {
    const { switches: s, inputs: i, faults: f, memory: m } = state;
    const k3Power = and(i.dc2, i.flapsCb);
    if (!s.alt || k3Power === false) m.k3 = false;
    else if (s.position === 'DOWN' && k3Power === true) m.k3 = true;
    let d = compute(state);
    if (d.ffmEligible !== true) m.ffmMs = 0;
    if (d.ptu.eligible !== true) m.ptuMs = 0;
    if (d.ptuDomain === false || or(d.ptu.startPower, d.ptu.holdPower) === false) m.ptuLatched = false;
    for (const side of SIDES) {
      const edp = d[side].edp;
      if (edp.shutoff === false || f[edp.id + 'Loss'] || d[side].electric.psi <= 1600) m.edpResidual[edp.id] = 0;
      else if (edp.depress === false && edp.psi != null) m.edpResidual[edp.id] = edp.psi;
    }
    d = compute(state);
    for (const pump of [d.a.edp, d.a.electric, d.b.electric, d.b.edp, d.standby]) {
      const pressure = lr(pump.monitorPsi, m.low[pump.id]);
      if (pressure != null) m.low[pump.id] = pressure;
    }
    for (const id of Object.keys(m.hot)) {
      const contact = hot(i[id], id.endsWith('FluidF') ? 225 : 235, m.hot[id]);
      if (contact != null) m.hot[id] = contact;
    }
    if (i.steering === 'NORM') m.steeringLow = false;
    else if (d.b.quantity < 21 && i.dc1 === true) m.steeringLow = true;
    for (const [side, primary] of [['left', d.a.edp.psi], ['right', d.b.psi]]) {
      const standbyInlet = choose(d.standby.trOpen, d.standby.psi, 0);
      if (primary == null || standbyInlet == null) continue;
      const difference = standbyInlet - primary;
      if (difference > 125) m.shuttle[side] = 'STANDBY';
      if (difference < -125) m.shuttle[side] = 'NORMAL';
    }
    const active = reasons(state, compute(state));
    m.acknowledged = m.acknowledged.filter(id => active[id] === true);
  }

  function pumpLow(state, pump) {
    const failure = state.faults[pump.id + 'Switch'];
    return failure === 'LOW' ? true : failure === 'NORMAL_PRESSURE' ? false :
      known(pump.monitorPsi, () => state.memory.low[pump.id]);
  }

  function reasons(state, d) {
    const { inputs: i, switches: s, memory: m } = state;
    const standby = d.standby;
    const signals = {};
    for (const pump of [d.a.edp, d.a.electric, d.b.electric, d.b.edp, standby]) {
      signals[pump.id + 'Low'] = and(pump.arm, pumpLow(state, pump));
    }
    for (const [system, name] of [[d.a, 'a'], [d.b, 'b']]) {
      const reading = system.electric;
      signals[reading.id + 'Hot'] = or(...['FluidF', 'MotorF'].map(suffix =>
        known(i[reading.id + suffix], () => m.hot[reading.id + suffix])));
      signals['flt' + name.toUpperCase() + 'Low'] = and(d.flightLow[name],
        not(and(s['flt' + name.toUpperCase()] === 'STBY RUD', standby.rudderActual)));
    }
    signals.standbyQty = and(i.dc2, standby.quantity <= 50);
    signals.standbyRudOn = standby.rudderCommand;
    return signals;
  }

  function snapshot(state, { recall = false } = {}) {
    const d = compute(state);
    const { inputs: i, switches: s, memory: m } = state;
    const signals = reasons(state, d);
    const lamps = Object.fromEntries(Object.entries(signals).map(([id, request]) =>
      [id, lamp(id === 'standbyQty' ? and(i.lamps, i.dc2) : i.lamps, request, i.dimTest)]));
    const pending = id => lamp(i.lamps, !m.acknowledged.includes(id) && signals[id], i.dimTest);
    const p7 = { hyd: lamp(i.lamps, or(...hydIds.map(pending)), recall),
      flt: lamp(i.lamps, or(...fltIds.map(pending)), recall),
      master: or(...Object.keys(lamps).map(pending)), test: and(i.lamps, or(recall, i.dimTest)) };
    const noEngines = and(not(i.engine1), not(i.engine2));
    const rf = and(not(i.air), or(i.teUp, noEngines));
    const aomRf = and(not(i.air), or(noEngines, and(i.postLandingTaxi, i.teUp)));
    const destination = !s.sys || i.duPower !== true ? null : i.inboard === true ? 'INBOARD' : i.inboard === false ? 'LOWER' : null;
    const sys = { selected: s.sys, destination, powered: i.duPower,
      a: readSide('a', i.deu1), b: readSide('b', i.deu2) };
    function readSide(side, deu) {
      const { psi, quantity } = d[side];
      const pressValue = choose(and(i[side + 'PressureValid'], deu, known(psi, value => value >= 0 && value <= 4000)), psi, null);
      const qtyValue = choose(and(i[side + 'QuantityValid'], or(i.deu1, i.deu2)), quantity, null);
      const sgRefill = and(qtyValue !== null, quantity <= 76, rf);
      const aomRefill = and(qtyValue !== null, quantity < 76, aomRf);
      return { psi: pressValue, quantity: qtyValue, rf: i.rfSource === 'AOM' ? aomRefill : sgRefill,
        sgRf: sgRefill, aomRf: aomRefill };
    }
    const altGear = and(i.air, known(i.gear, gear => gear !== 'DOWN'),
      or(not(i.leftGearUp), not(i.rightGearUp)), known(i.leftN2, n2 => n2 < 50), available(d.b.psi));
    const altSteering = and(i.noseGround, known(i.steering, x => x === 'ALT'), !m.steeringLow,
      d.b.quantity >= 21, available(d.b.psi), i.dc1);
    const users = {};
    function feed(id, source, psi, actual = true) {
      users[id] = { source, psi, available: available(psi), actual, valid: psi != null, revision: state.revision };
    }
    const steering = choose(altSteering, 'B', 'A');
    const gear = choose(altGear, 'B', 'A');
    feed('steering', steering, choose(altSteering, d.b.psi, d.a.psi), altSteering);
    feed('gear', gear, choose(altGear, d.b.psi, d.a.psi), altGear);
    const trSide = { left: d.a.edp.psi, right: d.b.psi };
    for (const side of ['left', 'right']) {
      const selection = m.shuttle[side];
      const standbyInlet = choose(d.standby.trOpen, d.standby.psi, 0);
      const pressure = selection === 'STANDBY' ? standbyInlet : trSide[side];
      feed(side + 'Tr', selection === 'STANDBY' ? 'STANDBY' : side === 'left' ? 'A EDP' : 'B', pressure);
      Object.assign(users[side + 'Tr'], { normalPsi: trSide[side], standbyPsi: standbyInlet });
    }
    feed('rudderStandby', 'STANDBY', choose(d.standby.rudderActual, d.standby.psi, 0), d.standby.rudderActual);
    const leStandby = choose(and(d.standby.leActual, d.standby.leOpen), d.standby.psi, 0);
    const leSource = available(leStandby) ? 'STANDBY' : available(d.ptu.psi) ? 'PTU' : 'B';
    feed('le', leSource, max(d.b.psi, d.ptu.psi, leStandby));
    feed('autoslats', available(d.ptu.psi) ? 'PTU' : 'B', max(d.b.psi, d.ptu.psi));
    feed('te', 'B', choose(d.standby.teBypassClosed, 0, d.b.psi));
    for (const [side, ids] of [['a', ['altBrake', 'groundSpoiler', 'flightSpoilerA', 'autopilotA', 'tailSkid']],
      ['b', ['normalBrake', 'yawDamper', 'flightSpoilerB', 'autopilotB']]]) {
      for (const id of ids) feed(id, side.toUpperCase(), d[side].psi);
    }
    for (const id of ['ailerons', 'elevators', 'elevatorFeel', 'rudderMain']) {
      const source = [available(d.a.branch) && 'A', available(d.b.branch) && 'B'].filter(Boolean).join(' / ');
      feed(id, source || null, max(d.a.branch, d.b.branch));
    }
    return { ...d, revision: state.revision, signals, lamps, p7, sys, users, altGear, altSteering,
      gearRetractCommand: known(i.gear, value => value === 'UP'), steeringLow: m.steeringLow };
  }

  function integrate(state, elapsed, d) {
    const { memory: m, faults: f, inputs: i } = state;
    const seconds = elapsed / 1000;
    const drain = (side, floor, rate) => {
      if (m.gallons[side] > floor) m.gallons[side] = Math.max(floor, m.gallons[side] - rate * seconds);
    };
    if (f.aEdpLeak) drain('a', GEOMETRY.a.standpipe, LEAK_RATES.aEdpLeak);
    if (f.aCommonLeak) drain('a', 0, LEAK_RATES.aCommonLeak);
    if (f.bMainLeak) drain('b', GEOMETRY.b.standpipe, LEAK_RATES.bMainLeak);
    if (f.standbyLeak) {
      drain('standby', 0, LEAK_RATES.standbyLeak);
      drain('b', GEOMETRY.b.balance, LEAK_RATES.balance);
    }
    if (available(d.standby.psi) === true) {
      for (const [id, fuse] of Object.entries(FUSES)) {
        if (!f[id + 'LineLeak'] || m.fuseVolumeIn3[id] >= fuse.limitIn3 || (id === 'le' && d.standby.leActual !== true)) continue;
        const volume = Math.min(fuse.limitIn3 - m.fuseVolumeIn3[id], fuse.rateGpm * 231 * seconds / 60);
        m.fuseVolumeIn3[id] += volume;
        drain('standby', 0, volume / 231 / seconds);
      }
    }
    if (f.airLeak) m.headPsi = Math.max(0, m.headPsi - 3 * seconds);
    for (const side of SIDES) {
      const { edp, electric } = d[side];
      if (edp.depress === true && edp.caseDrain === true && available(electric.psi) === true) {
        m.edpResidual[edp.id] = Math.max(0, m.edpResidual[edp.id] - 10 * seconds);
      } else if (edp.psi !== null) {
        m.edpResidual[edp.id] = edp.psi;
      }
    }
    if (and(d.standby.leActual, d.standby.leOpen, available(d.standby.psi)) === true) {
      m.flap = Math.min(1, m.flap + seconds / 32);
      m.slat = Math.min(1, m.slat + seconds / 58);
    } else if (and(i.normalRetract, available(d.b.psi), not(d.standby.leActual)) === true) {
      m.flap = Math.max(0, m.flap - seconds / 15);
      m.slat = Math.max(0, m.slat - seconds / 15);
    }
    if (d.standby.teMotion === 'DOWN') m.teTravel = Math.min(1, m.teTravel + seconds / 60);
    if (d.standby.teMotion === 'UP') m.teTravel = Math.max(0, m.teTravel - seconds / 60);
  }

  function pressurize(state) {
    const { inputs: i, memory: m, faults: f } = state;
    if (f.airLeak) return;
    if (i.air === false && i.groundAir != null) m.headPsi = Math.min(62.5, i.groundAir);
    else if (or(i.bleed1, i.bleed2, i.apuBleed) === true) m.headPsi = 47.5;
  }

  function advance(state, milliseconds) {
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) return state;
    const next = structuredClone(state);
    const m = next.memory;
    let remaining = milliseconds;
    while (remaining > 1e-6) {
      const d = compute(next);
      const ffmCounting = d.ffmEligible === true && !m.ffmTrip;
      const ptuCounting = d.ptu.eligible === true && !m.ptuLatched;
      const interval = Math.min(remaining, 100, ffmCounting ? 5000 - m.ffmMs : Infinity,
        ptuCounting ? 500 - m.ptuMs : Infinity);
      integrate(next, interval, d);
      next.simTimeMs += interval;
      remaining -= interval;
      if (ffmCounting) {
        m.ffmMs += interval;
        if (m.ffmMs >= 5000 - 1e-6) {
          m.ffmMs = 5000;
          m.ffmTrip = true;
        }
      }
      if (ptuCounting) {
        m.ptuMs += interval;
        if (m.ptuMs >= 500 - 1e-6) {
          m.ptuMs = 500;
          m.ptuLatched = true;
        }
      }
      updateMemory(next);
    }
    next.revision += 1;
    return next;
  }

  const enums = {
    boundary: ['SG FIGURE', 'SG TEXT'], rfSource: ['SG', 'AOM'],
    gear: ['DOWN', 'OFF', 'UP'], teLever: ['UP', 'OTHER'], steering: ['NORM', 'ALT'],
    eng1Switch: ['NORMAL', 'LOW', 'NORMAL_PRESSURE'], elec2Switch: ['NORMAL', 'LOW', 'NORMAL_PRESSURE'],
    elec1Switch: ['NORMAL', 'LOW', 'NORMAL_PRESSURE'], eng2Switch: ['NORMAL', 'LOW', 'NORMAL_PRESSURE'],
    standbySwitch: ['NORMAL', 'LOW', 'NORMAL_PRESSURE'], aSupply: ['NORMAL', 'OPEN', 'CLOSED'],
    bSupply: ['NORMAL', 'OPEN', 'CLOSED'], rudderValve: ['NORMAL', 'OPEN', 'CLOSED'],
    leValve: ['NORMAL', 'OPEN', 'CLOSED'], ptuValve: ['NORMAL', 'OPEN', 'CLOSED'],
    fltA: ['ON', 'OFF', 'STBY RUD'], fltB: ['ON', 'OFF', 'STBY RUD'], position: ['OFF', 'UP', 'DOWN'], fill: ['A', 'B', 'CLOSED']
  };
  const ranges = Object.fromEntries([
    ['wheel', [0, 300]], ['groundSpeed', [0, 700]], ['leftN2', [0, 120]], ['tePosition', [0, 100]],
    ['ffmPsi', [-12000, 12000]], ['groundAir', [0, 100]], ['cartA', [0, 4000]], ['cartB', [0, 4000]],
    ['fuel1Lb', [0, 15000]], ['fuel2Lb', [0, 15000]],
    ...['elec2FluidF', 'elec1FluidF', 'elec2MotorF', 'elec1MotorF'].map(key => [key, [-70, 400]]),
    ...['eng1Psi', 'eng2Psi', 'elec1Psi', 'elec2Psi', 'standbyPsi', 'branchAPsi', 'branchBPsi'].map(key => [key, [0, 4200]])
  ]);
  function acceptable(group, key, value) {
    if (!Object.hasOwn(group, key)) return false;
    if (value === null) return group === defaults;
    if (enums[key]) return enums[key].includes(value);
    if (typeof group[key] === 'boolean') return typeof value === 'boolean';
    const range = ranges[key];
    return !!range && Number.isFinite(value) && value >= range[0] && value <= range[1];
  }

  function setSwitch(next, id, value) {
    const s = next.switches;
    if (!acceptable(switchDefaults, id, value)) return false;
    const guard = { fltA: 'guardA', fltB: 'guardB', alt: 'guardAlt' }[id];
    if (guard && !s[guard]) return false;
    const protectedControl = { guardA: 'fltA', guardB: 'fltB', guardAlt: 'alt' }[id];
    if (protectedControl && value === false) {
      s[protectedControl] = switchDefaults[protectedControl];
      if (id === 'guardAlt') s.position = 'OFF';
    }
    if (id === 'position' && !s.alt && value !== 'OFF') return false;
    s[id] = value;
    if (id === 'alt' && !value) s.position = 'OFF';
    return true;
  }

  function dispatch(state, action) {
    const next = structuredClone(state);
    const { inputs: i, faults: f, memory: m, switches: s } = next;
    switch (action.type) {
      case 'switch':
        if (!setSwitch(next, action.id, action.value)) return state;
        break;
      case 'inputs':
      case 'faults': {
        const template = action.type === 'inputs' ? defaults : faults;
        const values = Object.entries(action.values);
        if (!values.every(([key, value]) => acceptable(template, key, value))) return state;
        Object.assign(action.type === 'inputs' ? i : f, action.values);
        break;
      }
      case 'clear-faults':
        next.faults = { ...faults, elec2Trip: f.elec2Trip, elec1Trip: f.elec1Trip };
        break;
      case 'reset-gfd':
        if (!['elec2', 'elec1'].includes(action.id)) return state;
        f[action.id + 'Trip'] = false;
        break;
      case 'reset-fuses':
        if (f.leLineLeak || f.trLineLeak) return state;
        m.fuseVolumeIn3 = { le: 0, tr: 0 };
        break;
      case 'reset-ffm':
        m.ffmTrip = false;
        m.ffmMs = 0;
        break;
      case 'quantity':
      case 'quantities': {
        const quantities = Object.entries(action.type === 'quantity' ? { [action.side]: action.percent } : action.values);
        if (!quantities.length || !quantities.every(([side, percent]) => Object.hasOwn(GEOMETRY, side) &&
          Number.isFinite(percent) && percent >= 0 && percent <= (side === 'standby' ? 100 : 106))) return state;
        for (const [side, percent] of quantities) m.gallons[side] = gallonsAt(side, percent);
        break;
      }
      case 'fill':
        if (i.air !== false || s.fill === 'CLOSED' || !Number.isFinite(action.gallons) || action.gallons <= 0) return state;
        {
          const side = s.fill.toLowerCase();
          m.gallons[side] = Math.min(GEOMETRY[side].capacity, m.gallons[side] + action.gallons);
          if (side === 'b' && m.gallons.b > GEOMETRY.b.balance && m.gallons.standby < GEOMETRY.standby.capacity) {
            const balance = Math.min(m.gallons.b - GEOMETRY.b.balance, GEOMETRY.standby.capacity - m.gallons.standby, action.gallons);
            m.gallons.b -= balance;
            m.gallons.standby += balance;
          }
        }
        break;
      case 'ack':
        m.acknowledged = Object.entries(reasons(next, compute(next))).filter(([, value]) => value === true).map(([id]) => id);
        break;
      case 'recall':
        m.acknowledged = [];
        break;
      default:
        return state;
    }
    pressurize(next);
    updateMemory(next);
    next.revision += 1;
    return next;
  }

  return { init, dispatch, advance, snapshot, acceptable, defaults, faults, switchDefaults, enums, ranges, PUMPS, LEAK_RATES, FUSES, GEOMETRY };
});
