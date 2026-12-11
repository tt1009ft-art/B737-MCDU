(function (root) {
  'use strict';

  const nav = root.McduNavigation;
  const ident = root.McduIdent;
  const preflight = root.McduPreflight;

  const utcTime = time => new Date(time).toISOString().slice(11, 16) + 'Z';
  const coordinate = point => point ? nav.coordinateParts(point).join('') : '';
  const date = time => new Date(time).toISOString().slice(5, 10);
  const validity = bank => Number.isFinite(bank?.from) && Number.isFinite(bank?.until)
    ? date(bank.from) + '/' + date(bank.until) : '';

  function render(page, ctx, { F, T, L, A, P }) {
    const { ground, hardware, snapshot, stored, active, inactive, state, reference, gates,
      completion, fmcClock, modelVisible, configuredAcars } = ctx;
    const goto = (text, target) => L(text, target);
    const model = () => modelVisible ? [T('MODEL', '737-800'), T('ENG RATING', 'CFM56-7B')] : [];
    const details = [goto('<INDEX', 'INIT/REF INDEX'), goto('POS INIT>', 'POS INIT')];

    switch (page) {
      case 'MENU': {
        const primary = hardware.components[hardware.source];
        const status = (item, request) => T('', ctx.subsystemStatus?.(item, request) || (state.sub === item ? '<ACT>' : ''));
        const fmcStatus = primary.programInvalid || !primary.validity ? '<REQ>' : state.sub === 'FMC' ? '<ACT>' : '';
        return { rows: P([primary.validity ? A('<FMC', 'connect') : null, T('', fmcStatus)],
          [configuredAcars ? L('<ACARS', 'ACARS') : null, status('ACARS', ctx.acarsRequest && state.sub !== 'ACARS')],
          [L('<ACMS', 'ACMS MAIN MENU'), status('ACMS')], [L('<CDS', 'CDS'), status('CDS')],
          [configuredAcars && ctx.satcom ? L('<SATCOM', 'SATCOM STATUS') : null, status('SATCOM')]) };
      }

      case 'IDENT':
        if (state.catalog === 1) return { variant: 'IDENT#2', indicator: '2/2', total: 2, rows: P(
          [goto('<PERF DEFAULTS', 'PERF DEFAULTS')], [goto('<SW OPTIONS', 'SW OPTIONS')], [],
          [goto('<DATALINK CONFIG', 'DATALINK CONFIG')], [goto('<MODEL/ENGINE DATA', 'MODEL/ENGINE DATA')], details) };
        return { variant: 'IDENT#1', indicator: '1/2', total: 2, rows: P(model(),
          [active ? T('NAV DATA', active.id) : null, validity(active) ? T('ACTIVE NAV DATA', validity(active)) : null],
          [null, { ...F('INACTIVE NAV DATA', 'ident', 'swap', '', 'swap'),
            v: validity(inactive), visible: !!validity(inactive), copy: false, deletable: false,
            acceptWhileBlank: !!inactive, enabled: !!inactive }],
          [T('OP PROGRAM', ''), null],
          [{ ...F('SIPART', 'ident', 'sipart', '', 'sipart'), visible: false,
            acceptWhileBlank: true, copy: false, deletable: false }, stored.navLayers?.supplementalEffectiveDate ?
            T('SUPP DATA', stored.navLayers.supplementalEffectiveDate) : null],
          details) };

      case 'INIT/REF INDEX': {
        const next = preflight.nextIndex(ground, snapshot.position.speed);
        return { rows: P([goto('<IDENT', 'IDENT'), goto('NAV DATA>', 'NAVIGATION REFERENCE')],
          [goto('<POS', 'POS INIT')], [goto('<PERF', 'PERF INIT'), goto('ALTN DEST>', 'ALTERNATE DESTINATION')],
          [goto('<TAKEOFF', 'TAKEOFF REF'), configuredAcars ? goto('ACARS>', 'ACARS') : null],
          [goto('<APPROACH', 'APPROACH REF'), ground ? goto('SEL CONFIG>', 'SELECTABLE CONFIGURATION') : null],
          [goto('<OFFSET', 'LATERAL OFFSET'), next ? goto(next === 'MAINT INDEX' ? 'MAINT>' : 'NAV STATUS>', next) : null]) };
      }

      case 'POS INIT': {
        const [latitude] = nav.coordinateParts(stored.sim);
        const [gpsLat, gpsLon] = nav.coordinateParts(snapshot.gps);
        const gate = preflight.gate(gates, reference, stored.pos.gate);
        const attitude = Object.values(snapshot.adirs || {}).filter(unit => unit.attLatched || ['ATT_DELAY','ATT_ALIGN','ATT'].includes(unit.actualIrMode));
        const heading = attitude.find(unit => unit.headingValid && Number.isFinite(unit.manualHeadingDeg))?.manualHeadingDeg;
        const irsField = attitude.length
          ? {...F('SET IRS HDG', 'pos', 'irs', '□□□', 'irsHeading'), v:Number.isFinite(heading)?String(heading).padStart(3,'0'):null, deletable:false}
          : F('SET IRS POS', 'pos', 'irs', '□□□□□□□□', 'irs');
        return { rows: P(
          [T('SET POSITION', latitude), stored.pos.last?{...A(coordinate(stored.pos.last),'last-position'),label:'LAST POS'}:T('LAST POS','')],
          [F('REF AIRPORT', 'pos', 'ref', '□□□□', 'airport'),
            reference ? { ...A(coordinate(reference), 'ref'), label: 'AIRPORT POSITION' } : T('AIRPORT POSITION', '')],
          [F('GATE', 'pos', 'gate', '-----', 'gate'),
            gate ? { ...A(coordinate(gate), 'gate'), label: 'GATE POSITION' } : T('GATE POSITION', '')],
          [snapshot.gps ? { ...A(gpsLat, 'gps'), label: 'GPS POS' } : T('GPS POS', gpsLat), T('', gpsLon)],
          [{ ...F('TIME / ' + fmcClock.source, 'position', 'time', '', 'time'), v: utcTime(fmcClock.utc),
            copy: false, deletable: false }, irsField],
          [goto('<INDEX', 'INIT/REF INDEX'), goto('ROUTE>', 'RTE 1')]) };
      }

      case 'SELECTABLE CONFIGURATION':
        return { rows: P([A('ACARS ' + (configuredAcars ? 'ON' : 'OFF'), 'configure-acars')],
          [T('PREFLIGHT', completion.complete ? 'COMPLETE' : 'INCOMPLETE')], [], [], [], [goto('<INDEX', 'INIT/REF INDEX')]) };

      case 'PERF DEFAULTS':
        return { rows: P([T('PERFORMANCE DATA', modelVisible ? 'SIMULATED' : 'UNAVAILABLE')],
          [T('PREFLIGHT', completion.performanceData ? 'COMPLETE' : 'INCOMPLETE')], [], [], [], [goto('<IDENT', 'IDENT')]) };

      case 'SW OPTIONS':
        return { rows: P([T('SOFTWARE', 'SIMULATOR')], [T('OPTIONS SOURCE', 'TRAINING CONFIG')], [], [], [], [goto('<IDENT', 'IDENT')]) };

      case 'DATALINK CONFIG':
        return { rows: P([T('ACARS CONFIG', configuredAcars ? 'ENABLED' : 'DISABLED')],
          [T('LINK STATE', 'OFFLINE')], [], [], [], [goto('<IDENT', 'IDENT')]) };

      case 'MODEL/ENGINE DATA':
        return { rows: P(model(), [], [], [], [], [goto('<IDENT', 'IDENT')]) };

      default: return null;
    }
  }

  root.McduPreflightPages = { render };
})(globalThis);
