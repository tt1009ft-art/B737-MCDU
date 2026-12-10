(function (root) {
  'use strict';

  const mass = root.McduWeight.display;
  const wind = root.McduPerfInputs.displayWind;
  const text = value => value == null ? '' : String(value);
  function field(F, label, key, value, blank = '-----') {
    return { ...F(label, 'performance', key, blank, key), v: text(value) };
  }

  function render({ performance: m, stored: db }, { F, T, L, A, P }) {
    const p = db.perf;
    const uplink = db.perfAcars.init;
    const unit = m.config.weightUnit;
    const ready = uplink.status === 'REVIEW_PENDING';
    const left = ready ? A('<LOAD', 'perf-acars', 'load-init') :
      p.initUndo ? A('<ERASE', 'perf-erase-init') : L('<INDEX', 'INIT/REF INDEX');
    const gw = mass(m.grossWeightKg, unit);
    const cg = text(m.cruiseCgPercentMac);
    const plan = mass(m.plannedFuelWeightKg, unit);
    const actual = mass(m.actualFuelWeightKg, unit);
    const trip = text(m.tripAltitudeFt);
    return { indicator: '1/2', rows: P(
      [field(F, 'GW/CRZ CG ' + unit, 'gwcg', gw || cg ? (gw || '□□□.□') + '/' + (cg || '---') : '', '□□□.□/---'),
        { ...field(F, 'TRIP/CRZ ALT ' + (m.tripAltitudeSource === 'ACARS' ? 'LOCAL' : 'SIM'), 'crzAlt',
          trip || m.cruiseAltitudeFt !== null ? (trip || '-----') + '/' + (m.cruiseAltitudeFt ?? '□□□□□') : '', '-----/□□□□□'),
          copyValue: text(m.cruiseAltitudeFt) }],
      [{ ...field(F, 'PLAN/FUEL ' + unit, 'plan', (plan || '-----') + '/' + (actual || '-----')), copyValue: plan || actual },
        field(F, 'CRZ WIND', 'crzWind', wind(p.cruiseWind))],
      [field(F, 'ZFW ' + unit, 'zfw', mass(m.zeroFuelWeightKg, unit), '□□□.□'),
        field(F, 'T/C OAT C', 'tcOat', m.topOfClimbOatC)],
      [field(F, 'RESERVES ' + unit, 'reserve', mass(m.reserveFuelWeightKg, unit)),
        field(F, 'TRANS ALT', 'transAlt', m.transitionAltitudeFt)],
      [field(F, 'COST INDEX', 'ci', m.costIndex, '□□□'),
        db.customer.acars ? { ...A('REQUEST>', 'perf-acars', 'request-init'), label: ready ? 'UPLINK READY' : 'PERF INIT' }
          : T('PERF INIT REQUEST', 'OFFLINE')],
      [left, L('N1 LIMIT>', 'N1 LIMIT')]
    ) };
  }

  root.McduPerfInitPage = { render, field };
})(globalThis);
