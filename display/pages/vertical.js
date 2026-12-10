(function (root) {
  'use strict';

  const fmtWind = root.McduPerfInputs.displayWind;
  const fmtWeight = root.McduWeight.display;
  const finite = Number.isFinite;
  const integer = (number, suffix = '') => finite(number) ? Math.round(number) + suffix : '-----';
  const signed = (number, suffix = '') => finite(number) ? (number > 0 ? '+' : '') + Math.round(number) + suffix : '-----';
  const angle = number => finite(number) ? number.toFixed(1) + '°' : '---';
  const clock = (utc, seconds = false) => finite(utc) ? new Date(utc).toISOString().slice(11, seconds ? 19 : 16) + 'Z' : '-----';
  const distance = number => finite(number) ? number.toFixed(1) + ' NM' : '-----';
  const pair = (nm, time) => finite(nm) ? distance(nm) + '/' + clock(time) : '-----';
  const speed = ({ ias, mach }) => ias !== null ? ias + ' KT' : mach === null ? '-----' : 'M' + mach.toFixed(3).slice(1);
  const restriction = item => item ? item.ias + '/' + item.altitudeFt : '-----';
  const saving = number => finite(number) ? (number > 0 ? '+' : '') + number.toFixed(1) + '%' : '-----';
  const timeError = predicted => signed(predicted.errorSeconds, ' S');
  const altitude = ft => finite(ft) ? String(Math.round(ft)) : '';
  const variant = (page, name) => page + '#' + name;

  function render(page, ctx, { F, T, L, A, P }) {
    const { vertical: v, performance, stored, state, snapshot } = ctx;
    const plan = stored.verticalPlan;
    const field = (label, key, text, blank = '-----', options = {}) => ({
      ...F(label, 'vertical', key, blank, key), v: text, ...options
    });
    const perfField = (label, key, text, blank = '-----') => ({ ...F(label, 'performance', key, blank, key), v: text });
    const modeLink = phase => A('<' + phase + ' MODES', 'vertical-modes', phase);
    const modeKey = (phase, mode) => A('<' + mode, 'vertical-mode', [phase, mode]);
    const altitudeEntry = label => field(label, 'cruiseAltitude', altitude(plan.requestedCruiseAltitudeFt ??
      performance.cruiseAltitudeFt), '□□□□□');
    const target = (phase, selected = v.schedules[phase]) => field('TGT SPD (SIM)', 'spd-' + phase, speed(selected),
      '-----', { emphasis: true, copyValue: selected.ias !== null ? String(selected.ias)
        : selected.mach !== null ? selected.mach.toFixed(3).slice(1) : '' });
    const limit = phase => perfField('SPD LIMIT', 'phase-' + phase + '-max', stored.perf.phaseLimits[phase].max);
    const route = ctx.progress?.next?.name || '-----';
    const top = v.profile.topOfClimb;
    const tod = v.profile.topOfDescent;
    const step = v.profile.stepPoint;
    const winds = stored.verticalAircraft.wind;
    const rta = phaseMode => phaseMode === 'RTA';
    const clbMode = v.schedules.CLB.mode;
    const crzMode = v.schedules.CRZ.mode;
    const desMode = v.schedules.DES.mode;
    const crzClb = v.changePage === 'CLB';
    const crzDes = v.changePage === 'DES';
    const active = v.activeWaypointId || route;

    if (page === 'CLB') {
      const title = crzClb ? 'CRZ CLB' : clbMode + ' CLB';
      return { title, variant: variant('CLB', crzClb ? 'CRZ' : clbMode), rows: P(
        [altitudeEntry(crzClb ? 'NEW CRZ ALT' : 'CRZ ALT'), T('ACT WPT', active)],
        [target('CLB', crzClb ? v.schedules.CRZ : v.schedules.CLB), rta(clbMode) && !crzClb ?
          T('RTA TIME ERROR', timeError(v.rta)) : T('WPT DTG / ETA', pair(v.activeDistance, v.activeTimeUtc))],
        [limit('CLB'), crzClb ? T('ACT WIND', fmtWind(winds) || '-----') : T('UNDERSHOOT (SIM)', integer(v.undershoot, ' FT'))],
        [modeLink('CLB'), crzClb ? T('SAVING / PENALTY', saving(v.cruise.savingPercent)) :
          T(clbMode === 'ENG OUT' ? 'CON N1 (ADVISORY)' : 'TGT N1 (SIM)',
            integer(clbMode === 'ENG OUT' ? performance.thrust.result('CON').value : performance.n1Target, '%'))],
        [T('T/C DTG / ETA', top ? pair(top.distanceAheadNm, top.predictedTimeUtc) : '-----'),
          T('ALT SPD RESTR', restriction(v.schedules.CLB.restriction))],
        [L('<PERF INIT','PERF INIT'), crzClb ? A('CANCEL>', 'vertical-cancel-alt') : null]
      ) };
    }

    if (page === 'CRZ') {
      const engineOut = crzMode === 'ENG OUT';
      return { title: crzMode + ' CRZ', variant: variant('CRZ', crzMode), rows: P(
        [altitudeEntry('CRZ ALT'), engineOut ? T('T/D DTG / ETA', tod ? pair(tod.distanceAheadNm, tod.predictedTimeUtc) : '-----') :
          T('OPT / MAX (SIM)', integer(v.cruise.optimumFt) + '/' + integer(v.cruise.maxFt))],
        [target('CRZ'), rta(crzMode) ? T('RTA TIME ERROR', timeError(v.rta)) :
          T('TURB N1 ADVISORY', engineOut ? '-----' : integer(v.cruise.turbulenceN1, '%'))],
        [engineOut ? A('ENG ' + plan.advisoryEngine, 'vertical-engine') :
          field('STEP TO', 'stepAltitudeFt', altitude(plan.stepAltitudeFt)),
          engineOut ? T('T/D DIST', tod ? distance(tod.distanceAheadNm) : '-----') :
            T('STEP DTG / ETA', step ? pair(step.distanceAheadNm, step.predictedTimeUtc) : '-----')],
        [modeLink('CRZ'), engineOut ? T('MAX CONT N1', integer(performance.thrust.result('CON').value, '%')) :
          T(v.cruise.fuelBelowReserve ? 'DEST FUEL BELOW RSV' : 'DEST FUEL (SIM)',
            fmtWeight(v.cruise.predictedFuelKg, performance.config.weightUnit) || '-----')],
        [limit('CRZ'), T('ACT WIND', fmtWind(winds) || '-----')],
        [L('<PERF INIT','PERF INIT'), T('STEP SAVING', saving(v.cruise.savingPercent))]
      ) };
    }

    if (page === 'DES') {
      const title = crzDes ? 'CRZ DES' : desMode === 'MANUAL SPD' ?
        speed(v.schedules.DES) + ' DES' : (desMode === 'RTA' ? 'RTA' : 'ECON ' + plan.descentStrategy) + ' DES';
      return { title, variant: variant('DES', crzDes ? 'CRZ' : desMode === 'ECON' ? plan.descentStrategy : desMode), rows: P(
        [crzDes ? altitudeEntry('NEW CRZ ALT') : field('E/D ALT', 'endAltitudeFt',
          altitude(v.profile.endOfDescent?.altitudeFt ?? plan.endAltitudeFt), '-----', { enabled: !ctx.arrivalRunwayValid }),
        rta(desMode) && !crzDes ? T('RTA TIME ERROR', timeError(v.rta)) :
          T('T/D DTG / ETA', tod ? pair(Math.max(0, tod.distanceAheadNm), tod.predictedTimeUtc) : '-----')],
        [target('DES', crzDes ? v.schedules.CRZ : v.schedules.DES), T('VERT DEV (SIM)', signed(v.profile.verticalDeviationFt, ' FT'))],
        [limit('DES'), crzDes ? T('ACT WIND', fmtWind(winds) || '-----') :
          T('WPT / TARGET', v.bearingTarget ? v.bearingTarget.name + '/' + integer(v.bearingTarget.altitudeFt) : active)],
        [modeLink('DES'), crzDes ? T('SAVING / PENALTY', saving(v.cruise.savingPercent)) :
          T('FPA / V/B (SIM)', angle(v.actualFpaDeg) + '/' + angle(v.verticalBearingDeg))],
        [crzDes ? A('<CANCEL', 'vertical-cancel-alt') : A(ctx.earlyDescent ? '<CANCEL DES NOW' : '<DES NOW', 'vertical-early'),
          T('ACT / REQD V/S', signed(snapshot.position.verticalSpeed) + '/' + signed(v.requiredVsFpm))],
        [L('<FORECASTS','DES FORECASTS'), T('ALT SPD RESTR', restriction(v.schedules.DES.restriction))]
      ) };
    }

    if (page === 'DES FORECASTS') {
      const forecast = plan.forecast;
      const wind = i => {
        const layer = forecast.windLayers['wind-' + i];
        return field('ALT/WIND ' + i, 'wind-' + i, layer ? layer.altitudeFt + '/' + fmtWind(layer) : '');
      };
      return { rows: P(
        [field('TRANS LVL', 'transitionLevel', forecast.transitionLevel === null ? '' : 'FL' + forecast.transitionLevel),
          field('CABIN RATE', 'cabinDescentRateFpm', altitude(forecast.cabinDescentRateFpm))],
        [wind(1),field('TAI ON ALT', 'taiOnAltitudeFt', altitude(forecast.taiOnAltitudeFt))],
        [wind(2),field('TAI OFF ALT', 'taiOffAltitudeFt', altitude(forecast.taiOffAltitudeFt))],
        [wind(3),field('ISA DEV', 'isaDeviationC', forecast.isaDeviationC == null ? '' : String(forecast.isaDeviationC))],
        [wind(4),field('QNH HPA', 'qnhHpa', forecast.qnhHpa == null ? '' : String(forecast.qnhHpa))],
        [stored.pending.windLoad ? A('<ERASE', 'comm-erase-winds') : L('<DES','DES'),
          !ctx.comm?.configured ? T('', 'FORECAST (SIM)') : stored.pending.windLoad ? null :
            stored.perfAcars.winds.status === 'REVIEW_PENDING' ? A('LOAD>', 'comm-winds-accept') :
              ctx.comm.blocked ? T('DATALINK', ctx.comm.blocked) : A('REQUEST>', 'comm-request', 'winds')]
      ) };
    }

    if (page === 'VERT MODES') {
      const phase = state.verticalPage || 'CRZ';
      const req = plan.rta ? plan.rta.waypoint + '/' + clock(plan.rta.utc, true).replaceAll(':','').slice(0,-1) : '';
      return { title: phase + ' MODES', variant: variant(page, phase), rows: P(
        [modeKey(phase, 'ECON'), modeKey(phase, 'RTA')],
        [phase === 'DES' ? A('<PATH','vertical-strategy','PATH') : modeKey(phase, phase === 'CLB' ? 'MAX ANGLE' : 'LRC'),
          field('RTA WPT/UTC', 'rta', req)],
        [phase === 'DES' ? A('<SPEED','vertical-strategy','SPD') : phase === 'CLB' ? modeKey('CLB','MAX RATE') : null,
          phase !== 'DES' ? modeKey(phase,'ENG OUT') : null],
        [phase === 'DES' ? field('V/B WPT/ALT', 'bearingTarget', plan.bearingTarget ?
          plan.bearingTarget.name + '/' + plan.bearingTarget.altitudeFt : '') :
          phase === 'CLB' ? field('SPD/ALT RESTR', 'climbRestriction', plan.climbRestriction ?
            restriction(plan.climbRestriction) : '') : null,
          L('PERF LIMITS>','PERF LIMITS')],
        [T('MODE', v.schedules[phase].mode),T('RTA TOL (S)', String(performance.rtaToleranceSeconds))],
        [L('<' + phase, phase)]
      ) };
    }
    return null;
  }

  root.McduVerticalPages = { render };
})(globalThis);
