(function (root) {
  'use strict';
  const nav = typeof module === 'object' ? require('../../navigation') : root.McduNavigation;
  const sides = ['L','R'];
  const detents = ['OFF','ALIGN','NAV','ATT'];
  const initialSide = () => ({ selectedMode: 'NAV', actualIrMode: 'WAITING_FOR_POSITION', explicit: false, enteredPosition: null,
    alignmentStartedAt: null, alignmentRemainingSeconds: null, manualHeadingDeg: null, maintenanceCodes: [], dcVoltage: 28 });
  const initial = () => ({ profile: 'FAST', L: initialSide(), R: initialSide() });
  function restore(saved) {
    return { profile: saved?.profile === 'REAL' ? 'REAL' : 'FAST', ...Object.fromEntries(sides.map(side => [side, { ...initialSide(), ...saved?.[side] }])) };
  }
  function duration(latitude, profile) {
    const abs = Math.abs(latitude);
    if (!Number.isFinite(abs) || abs >= 78.25) return null;
    if (profile === 'FAST') return 5;
    return abs <= 60 ? 300 + 5 * abs : abs <= 70.2 ? 600 : 1020;
  }
  function rotate(unit, step, pulled, now) {
    const index = detents.indexOf(unit.selectedMode);
    const next = detents[index + Math.sign(step)];
    if (!next || !step || !pulled && (unit.selectedMode === 'NAV' && next === 'ATT' || unit.selectedMode === 'ALIGN' && next === 'OFF')) return false;
    const old = unit.selectedMode;
    unit.explicit = true;
    unit.selectedMode = next;
    unit.maintenanceCodes = [];
    if (next === 'OFF' || next === 'ATT' || old === 'OFF' || old === 'ATT') unit.motionUntil = null;
    if (next === 'OFF') Object.assign(unit, { actualIrMode: 'OFF', enteredPosition: null, anchor: null, manualHeadingDeg: null, alignmentStartedAt: null, alignmentRemainingSeconds: null });
    else if (next === 'ATT') Object.assign(unit, { actualIrMode: 'ATT_ALIGN', started: now, manualHeadingDeg: null, anchor: null });
    else if (old === 'OFF' || old === 'ATT' || next === 'ALIGN' && unit.actualIrMode === 'NAV' || unit.started == null && unit.alignmentStartedAt == null) {
      Object.assign(unit, { actualIrMode: 'POWER_CHECK', started: now, alignmentStartedAt: null, alignmentRemainingSeconds: null, enteredPosition: null, anchor: null });
    }
    return true;
  }
  function enter(state, point, now) {
    for (const side of sides) {
      const unit = state[side];
      if (['ALIGN','NAV'].includes(unit.selectedMode) && unit.actualIrMode !== 'NAV') {
        unit.enteredPosition = point && { ...point };
        if (point && unit.actualIrMode === 'WAITING_FOR_POSITION' && unit.alignmentStartedAt != null) unit.readyAt = now;
      }
    }
  }
  function heading(state, value) {
    if (!Number.isFinite(value) || value < 0 || value > 359) return false;
    let accepted = false;
    for (const side of sides) if (state[side].selectedMode === 'ATT') { state[side].manualHeadingDeg = value; accepted = true; }
    return accepted;
  }
  function anchorPosition(unit, position, now) {
    return unit.anchor && nav.advance(unit.anchor, position.track, position.speed * Math.max(0, now - unit.anchor.at) / 3600000);
  }
  function read(state, { position, now, hardware, faults = {}, legacyPosition, legacyMode, power }) {
    const result = {};
    for (const side of sides) {
      const unit = state[side];
      const component = hardware.components['adiru' + side];
      const ac = power && component.power && !faults['adiruAc' + side];
      const dc = power && !faults['adiruDc' + side];
      const volts = dc ? faults['adiruLowDc' + side] ? 16 : 28 : 0;
      const energized = ac || volts >= 18;
      const irFault = component.failure || !!faults['adiruIr' + side];
      const adrValid = energized && !faults['adiruAdr' + side];
      let fix = null;
      if (!unit.explicit) {
        unit.actualIrMode = !ac ? 'OFF' : legacyMode === 'NAV' ? 'NAV' : legacyMode === 'ALIGNING' ? 'ALIGNING' : 'WAITING_FOR_POSITION';
        fix = energized && !irFault && unit.actualIrMode === 'NAV' ? legacyPosition : null;
      } else if (!energized || unit.selectedMode === 'OFF' || irFault) {
        unit.actualIrMode = 'OFF'; unit.started = null; unit.alignmentStartedAt = null; unit.anchor = null;
      } else if (unit.selectedMode === 'ATT') {
        if (unit.started == null) unit.started = now;
        unit.actualIrMode = now - unit.started < 2000 ? 'ATT_ALIGN' : now - unit.started < 32000 || unit.manualHeadingDeg == null ? 'ATT_ALIGN' : 'ATT';
      } else {
        if (unit.actualIrMode === 'OFF') { unit.actualIrMode = 'POWER_CHECK'; unit.started = now; }
        if (unit.actualIrMode === 'POWER_CHECK' && now - unit.started >= 5000) {
          unit.actualIrMode = 'ALIGNING'; unit.alignmentStartedAt = now; unit.readyAt = null;
        }
        if (unit.actualIrMode === 'ALIGNING') {
          const moving = position.speed > 1 || faults['irsMotion' + side];
          if (moving) unit.motionUntil = now + 30000;
          else if (unit.motionUntil != null && now >= unit.motionUntil) { unit.alignmentStartedAt = now; unit.motionUntil = null; }
          const seconds = duration(position.lat, state.profile);
          unit.alignmentRemainingSeconds = seconds == null || unit.motionUntil != null ? null : Math.max(0, seconds - Math.floor((now - unit.alignmentStartedAt) / 1000));
          if (unit.alignmentRemainingSeconds === 0 && unit.motionUntil == null) unit.actualIrMode = 'WAITING_FOR_POSITION';
        }
        if (unit.actualIrMode === 'WAITING_FOR_POSITION' && unit.enteredPosition && unit.selectedMode === 'NAV' && duration(position.lat, state.profile) !== null) {
          unit.actualIrMode = 'NAV'; unit.anchor = { ...unit.enteredPosition, at: now }; unit.navigationSince = now;
        }
        if (unit.actualIrMode === 'NAV') fix = anchorPosition(unit, position, now);
      }
      const codes = [];
      if (unit.explicit && unit.motionUntil != null) codes.push('03');
      if (unit.explicit && unit.actualIrMode === 'WAITING_FOR_POSITION' && !unit.enteredPosition) codes.push('08');
      if (unit.explicit && unit.selectedMode === 'ATT' && now - unit.started >= 32000 && unit.manualHeadingDeg == null) codes.push('09');
      unit.maintenanceCodes = codes;
      const navValid = energized && !irFault && !!fix && unit.actualIrMode === 'NAV';
      const attValid = energized && !irFault && (navValid || unit.actualIrMode === 'ATT');
      const align = energized && !irFault && ['ALIGNING','WAITING_FOR_POSITION','ATT_ALIGN'].includes(unit.actualIrMode);
      result[side] = { ...unit, acPowerAvailable: ac, dcPowerAvailable: dc, dcVoltage: volts, irValid: navValid, adrValid,
        positionValid: navValid, position: navValid ? fix : null, attitudeValid: attValid,
        headingValid: unit.explicit ? attValid : !irFault, trackValid: unit.explicit ? navValid : !irFault,
        faultActive: irFault, maintenanceCodes: codes, lamps: { align, flash: codes.length > 0, onDc: energized && (!ac || unit.actualIrMode === 'POWER_CHECK'), fault: irFault && energized, dcFail: power && volts < 18 } };
    }
    return result;
  }
  function reanchor(state, previous, now, reposition) {
    for (const side of sides) {
      const unit = state[side];
      if (!unit.explicit || !unit.anchor) continue;
      if (reposition) { unit.actualIrMode = 'POWER_CHECK'; unit.started = now; unit.anchor = null; unit.enteredPosition = null; }
      else unit.anchor = { ...anchorPosition(unit, previous, now), at: now };
    }
  }
  const api = { sides, detents, initial, restore, duration, rotate, enter, heading, read, reanchor };
  if (typeof module === 'object') module.exports = api; else root.McduAdirs = api;
})(globalThis);
