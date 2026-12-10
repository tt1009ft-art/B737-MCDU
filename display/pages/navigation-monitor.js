(function (root) {
  'use strict';

  const radio = root.McduRadio;
  const wind = root.McduPerfInputs.displayWind;
  const weight = root.McduWeight.display;
  const offset = root.McduOffset;
  const finite = Number.isFinite;
  const dash = '-----';
  const number = (value, decimals = 0) => finite(value) ? value.toFixed(decimals) : dash;
  const dtg = value => finite(value) ? number(Math.max(0, value), 1) + ' NM' : dash;
  const clock = (value, detail = false) => finite(value) && Number.isFinite(new Date(value).getTime())
    ? new Date(value).toISOString().slice(11, detail ? 19 : 16) + 'Z' : dash;
  const track = value => finite(value) ? String(Math.round(value) % 360).padStart(3, '0') + '°T' : '---';
  const xtrack = value => finite(value) ? (value > 0 ? 'R ' : value < 0 ? 'L ' : '') + dtg(Math.abs(value)) : dash;
  const signed = (value, suffix) => finite(value) ? (value > 0 ? '+' : '') + Math.round(value) + suffix : dash;
  const frequency = value => finite(value) ? value.toFixed(2) : '';
  const copyUtc = (value, now) => finite(value) ? clock(value, true).replaceAll(':', '').slice(0, -1) +
    (Math.floor(value / 86400000) > Math.floor(now / 86400000) ? 'N' : '') : '';

  function render(page, ctx, cells) {
    const { T, F, L, A, P } = cells;
    const { monitoring: m, stored, state, progress, guidance, snapshot, vertical, performance, offsetStatus } = ctx;
    const review = stored.navReview;
    const weather = () => ({ ...A('<WEATHER REQUEST', 'nav-weather'), label: stored.perfAcars.weather?.status || 'IDLE' });
    const fuel = value => weight(value, performance.config.weightUnit) || dash;
    const entry = (label, key, value, blank = dash, extra) =>
      ({ ...F(label, 'navReview', key, blank, key), v: value, ...extra });
    const showParts = (label, parts, extra) => ({ ...T(label, parts.map(part => part.text).join('')), parts, ...extra });
    const titleProgress = stored.active?.flt ? 'PROGRESS ' + stored.active.flt : 'PROGRESS';
    const rawXtk = progress?.crossTrack ?? null;

    if (page === 'PROGRESS') {
      const index = state.catalog;
      const { summary, air, rta, approach } = m;
      let rows;
      if (index === 0) {
        const record = (label, waypoint, emphasis = false) => waypoint ? [
          { ...T(label + ' ' + track(waypoint.headingDeg), waypoint.id), emphasis },
          T('DTG / ETA / FUEL', finite(waypoint.distanceNm) ?
            number(waypoint.distanceNm, 1) + '/' + clock(waypoint.etaUtc) + '/' + fuel(waypoint.predictedFuelKg) : dash)
        ] : [T(label, dash)];
        const from = summary.from;
        const point = summary.profilePoint;
        rows = P(from ? [T('FROM ' + track(from.headingDeg), from.waypointId),
          T('ALT / ATA / FUEL', number(from.altitudeFt) + '/' + clock(from.passedAtUtc) + '/' + fuel(from.fuelWeightKg))] :
          [T('FROM', dash)], record('TO', summary.to, true), record('NEXT', summary.next),
          record('DEST', summary.destination), [T('TO ' + (point?.id || 'PROFILE'), point ?
            dtg(point.distanceAheadNm) + '/' + clock(point.predictedTimeUtc) : dash),
          T('FUEL ' + performance.config.weightUnit, fuel(summary.currentFuelKg))],
          [T('WIND', wind(air.wind) || dash), L('NAV STATUS>', 'NAV STATUS')]);
      } else if (index === 1) {
        const component = air.windComponents;
        const tail = component?.tailwindKt > 0;
        const showsDescent = ['DESCENT', 'CRUISE_DESCENT', 'APPROACH'].includes(vertical.flightPhase);
        rows = P([T(tail ? 'TAILWIND' : 'HEADWIND', number(tail ? component?.tailwindKt : component?.headwindKt)),
          T('CROSSWIND', component ? (component.crosswindFrom?.[0] || '') + number(component.crosswindKt) : dash)],
          [T('WIND', wind(air.wind) || dash), T('SAT / ISA DEV', air.displayedSatC === null && air.isaDeviationC === null ? '' :
            signed(air.displayedSatC, '°C') + '/' + signed(air.isaDeviationC, '°C'))],
          [T('XTK ERROR', xtrack(rawXtk)), showsDescent && vertical.profile.valid ?
            T('VERT DEV', signed(vertical.profile.verticalDeviationFt, ' FT')) : null],
          [T('GPS-L TRK', finite(air.gpsLTrack) ? track(air.gpsLTrack) : ''), T('TAS', finite(air.tasKt) ? number(air.tasKt) + ' KT' : dash)],
          [A('<PRE-FLIGHT REPORT', 'nav-flight-report')], [weather()]);
      } else if (index === 2) {
        const active = stored.verticalPlan.rta;
        const isMod = Object.hasOwn(stored.pending, 'rta');
        const edit = isMod ? stored.pending.rta : active;
        const takeoff = vertical.actual.onGround;
        const windowLabel = takeoff ? 'T/O WINDOW' : 'RTA WINDOW';
        const limits = isMod ? A('<ERASE', 'nav-erase', 'rta') : stored.customer.acars && stored.perfAcars.rtaUplink ?
          A('<LOAD', 'nav-load-rta') : L('<LIMITS', 'PERF LIMITS');
        const schedule = m.rtaSchedule;
        const speedText = finite(schedule.ias) ? number(schedule.ias) + ' KT' :
          finite(schedule.mach) ? 'M' + schedule.mach.toFixed(3).slice(1) : dash;
        rows = P([entry('RTA WPT', 'rta-wpt', edit?.waypoint),
          edit?.waypoint ? entry('RTA', 'rta-time', finite(edit.utc) ? clock(edit.utc, true) : '',
            dash, { copyValue: copyUtc(edit.utc, rta.now) }) : null],
          active ? [T('RTA SPD (SIM)', speedText), T('TIME ERROR', signed(rta.errorSeconds, ' S'))] : [],
          active ? [takeoff ? T('RECMD T/O (SIM)', clock(rta.recommended, true)) :
            m.restriction ? T('SPD REST', m.restriction.ias + '/' + m.restriction.altitudeFt) : null,
          T('GMT', clock(rta.now, true))] : [],
          active ? [T('DIST TO', dtg(rta.distance)), T('ALT / ETA', number(rta.targetAltitudeFt) + '/' + clock(rta.etaUtc))] : [],
          active ? [T(windowLabel + ' EARLY', clock(rta.early, true)), T(windowLabel + ' LATE', clock(rta.late, true))] : [],
          [limits]);
      } else {
        const navPerf = m.performance;
        const formatRnp = (label, key, requirement, uncertainty, digits, source) => {
          const display = number(requirement, digits) + '/' + number(uncertainty, digits);
          const value = entry(label, key, display, dash, { copyValue: source === 'MANUAL' ? String(requirement) : '' });
          return { ...value, parts: [{ text: number(requirement, digits), small: source !== 'MANUAL' },
            { text: '/' + number(uncertainty, digits) }] };
        };
        rows = P([T(track(m.nextCourse) + ' / ' + dtg(summary.to?.distanceNm), summary.to?.id || dash),
          T(finite(approach.glidePathAngleDeg) ? 'GPA ' + number(approach.glidePathAngleDeg, 2) + '°' : 'GLIDE PATH ---',
            number(approach.constraint.speed) + '/' + number(approach.constraint.altitude))],
          [formatRnp('RNP / ACTUAL NM', 'rnp-lateral', navPerf.approachLateralRnpNm ?? navPerf.lateralRnpNm, navPerf.lateralAnpNm, 2, navPerf.rnpSource),
            formatRnp('VERT RNP / ANP FT', 'rnp-vertical', navPerf.approachVerticalRnpFt ?? navPerf.verticalRnpFt, navPerf.verticalAnpFt, 0, navPerf.verticalRnpSource)],
          [T('XTK ERROR', xtrack(rawXtk)), T('VERT DEV', signed(vertical.profile.verticalDeviationFt, ' FT'))],
          [], [],
          [T('APPR LAT RNP', number(navPerf.approachLateralRnpNm, 2)),
            T('APPR VERT RNP', number(navPerf.approachVerticalRnpFt))]);
      }
      return { title: titleProgress, variant: 'PROGRESS#' + (index + 1), total: 4, indicator: (index + 1) + '/4', rows };
    }

    if (page === 'NAV STATUS') {
      const receiver = (side, data) => {
        if (!data || !data.tuned) return T('VOR / ILS ' + side, '');
        return data.valid ? showParts('VOR / ILS ' + side, [
          { text: (data.identifier || '') + ' ' }, { text: data.tunedBy, small: true }, { text: frequency(data.frequencyMHz) }
        ]) : data.tunedBy === 'M' && !data.station ? showParts('VOR / ILS ' + side, [
          { text: data.ssm + ' ' }, { text: 'M', small: true }, { text: frequency(data.frequencyMHz) }
        ]) : T('VOR / ILS ' + side, 'FAIL');
      };
      const dme = (number, sensor) => {
        const item = radio.dmeDisplay(sensor);
        const label = sensor?.id?.startsWith('DME:FAILED:') ? 'DME ' + (sensor.receiverUnit === 'L' ? '1' : '2') + ' UNIT' : 'DME ' + number;
        return showParts(label, [{ text: item.text ?? (item.identifier || ''), small: item.small, emphasis: item.highlight },
          { text: item.frequency === '' || item.frequency == null ? '' : ' ' + frequency(item.frequency), small: item.small }]);
      };
      const used = type => Object.values(snapshot.channels[type]).filter(sensor => sensor.usedForNavigation && !sensor.inhibited)
        .map(sensor => sensor.identifier + (sensor.integrity === 'DETECTED_DEGRADATION' ? ' DEGRADED' : '')).join(' ');
      return { title: 'NAV STATUS ' + ctx.hardware.source.toUpperCase(),
        rows: P([receiver('L', snapshot.signals.receivers.L), receiver('R', snapshot.signals.receivers.R)],
        ...Array.from({ length: 3 }, (_, index) => [dme(index * 2 + 1, snapshot.signals.dmeStatus[index * 2]),
          dme(index * 2 + 2, snapshot.signals.dmeStatus[index * 2 + 1])]),
        [T(snapshot.mode, ctx.options.gps ? '' : used('gps')), T('SEL IRS', used('adiru'))],
        [L('<INDEX','INIT/REF INDEX'), L('POS SHIFT>','POS SHIFT')]) };
    }

    if (page === 'NAV OPTIONS') {
      const listed = (kind, index) => entry(kind.toUpperCase() + ' INHIBIT', kind + '-inhibit-' + index,
        ctx.options[kind + 'Ids']?.[index], dash);
      const toggle = kind => {
        const off = !!ctx.options[kind];
        return showParts(kind.toUpperCase() + ' UPDATE', [
          { text: 'ON', small: off }, { text: '/', small: true }, { text: 'OFF', small: !off }
        ], { action: 'inhibit', arg: kind });
      };
      return { rows: P([listed('dme', 0), listed('dme', 1)], [listed('vor', 0), listed('vor', 1)],
        [toggle('dme'), toggle('gps')], [toggle('vor'), toggle('loc')], [], [L('<INDEX', 'INIT/REF INDEX')]) };
    }

    if (page === 'ALTERNATE DESTINATION') {
      return { rows: P(...ctx.alternates.map((item, index) => [
        entry('ALTN ' + (index + 1), 'alternate-' + index, item?.id),
        item ? A(item.id + '>', 'nav-alternate', { index, nearest: false }) : null
      ]), [weather(), L('NEAREST AIRPORTS>', 'NEAREST AIRPORTS')]) };
    }
    if (page === 'NEAREST AIRPORTS') {
      return { rows: P(...Array.from({ length: 5 }, (_, index) => {
        const item = ctx.nearest[index];
        if (!item) return [T('NEAREST ' + (index + 1), dash)];
        const estimate = ctx.predictAlternate(item);
        return [A(item.id, 'nav-alternate', { index, nearest: true, target: item }),
          T('VIA / DTG / ETA / FUEL', 'DIR ' + number(estimate.distanceNm, 1) + '/' + clock(estimate.etaUtc) +
            '/' + fuel(estimate.predictedFuelKg))];
      }), [weather(), A('PREVIOUS>', 'nav-previous-alternate')]) };
    }
    if (page === 'ALTN DETAIL') {
      const target = state.alternateReview?.nearest ? state.alternateReview.target :
        ctx.alternates[state.alternateReview?.index ?? 0];
      const item = target ? ctx.predictAlternate(target) : {};
      return { centers: { 1: target?.via || '' }, rows: P(
        [T('ALTN', target?.id || dash), T('TRIP ALT', number(item.tripAltitudeFt))],
        [T('DTG', dtg(item.distanceNm)), T('WIND', wind(m.air.wind) || dash)],
        [T('ETA', clock(item.etaUtc)), target?.via === 'MISAPP' ? T('DEST-ALTN', dtg(item.destinationToAlternateNm)) : null],
        [T('FUEL (SIM)', fuel(item.predictedFuelKg))],
        [target ? { ...A(target.via === 'MISAPP' ? '<DIRECT-TO' : '<MISSED APP', 'nav-alternate-via'),
          label: target.via === 'MISAPP' && !item.predictionValid ? 'NO MISSED DATA' : '' } : null],
        [L('<INDEX','ALTERNATE DESTINATION'), L('NEAREST AIRPORTS>', 'NEAREST AIRPORTS')]) };
    }
    if (page === 'LATERAL OFFSET') {
      const effective = offsetStatus.pending || offsetStatus.active;
      const hasPending = !!offsetStatus.pending || Object.hasOwn(stored.pending, 'offset');
      return { rows: P([], [entry('OFFSET DIST', 'offset-distance', offset.format(effective)), T('STATUS (SIM)', offsetStatus.status)],
        effective ? [entry('START WAYPOINT', 'offset-start', effective.startWaypointId, '□□□□□□')] : [],
        effective ? [entry('END WAYPOINT', 'offset-end', effective.endWaypointId, '□□□□□□')] : [],
        [], [hasPending ? A('<ERASE', 'nav-erase', 'offset') : null]) };
    }
    return null;
  }

  root.McduNavigationMonitorPages = { render };
})(globalThis);
