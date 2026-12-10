(function (root) {
  'use strict';

  const nav = root.McduNavigation;
  const weight = root.McduWeight;
  const reference = root.McduReferenceData;
  const fix = root.McduFixReference;
  const hold = root.McduHolding;
  const finite = Number.isFinite;
  const utc = value => finite(value) ? new Date(value).toISOString().slice(11, 16) + 'Z' : '';
  const ft = value => finite(value) ? Math.round(value) + ' FT' : '';
  const nm = value => finite(value) ? value.toFixed(1) : '';
  const brg = value => finite(value) ? String(Math.round(value) % 360).padStart(3, '0') : '';

  function render(page, ctx, { T, L, A, P }) {
    const { db, state, system } = ctx;
    const index = L('<INDEX', 'INIT/REF INDEX');
    const input = (label, key, value, blank = '', options) => ({
      label, obj: 'arrivalReference', key, v: value, blank, ...options
    });
    const points = (name, key) => input(name, 'ref-ident-' + key, '', '□□□□□□', { copy: false });
    const target = ctx.holdingSelected;
    const selected = system.approach;
    const summary = (suppOnly = false) => {
      const items = suppOnly ? db.navLayers.supplemental : [...db.navLayers.temporary, ...db.navLayers.supplemental];
      const total = Math.max(1, Math.ceil(items.length / 5));
      const current = Math.min(state.catalog, total - 1);
      const rows = items.slice(current * 5, current * 5 + 5).map(record => [
        A('<' + record.name, 'ref-open-item', record), T('TYPE', record.layer.toUpperCase().slice(0, 4) + ' ' + record.type)
      ]);
      rows.length = 5;
      return { total, indicator: (current + 1) + '/' + total,
        rows: P(...rows, [L('<INDEX', suppOnly ? 'SUPP NAV DATA' : 'NAVIGATION REFERENCE'),
          suppOnly ? A('ADD (SIM)>', 'ref-supp-add') : null]) };
    };

    switch (page) {
      case 'APPROACH REF': {
        const chosen = selected.selected;
        const candidates = selected.candidates.map(item => item.vrefKt === null ? null : {
          ...A(item.flapSetting + '°/' + item.vrefKt, 'app-vref', item.flapSetting), label: 'VREF (SIM)',
          smallValue: chosen?.source !== 'TRAINING_DATA' || chosen.flapSetting !== item.flapSetting
        });
        const ils = selected.ils;
        return { rows: P([
          input('GROSS WT ' + db.perfConfig.weightUnit, 'app-weight',
            weight.display(selected.referenceGrossWeightKg, db.perfConfig.weightUnit), '□□□□□'), candidates[0]],
        [null, candidates[1]],
        [T('RUNWAY LENGTH', finite(selected.runwayLengthFt)
          ? selected.runwayLengthFt + 'FT/' + Math.round(selected.runwayLengthM) + 'M' : ''), candidates[2]],
        [{ ...T(ils ? ils.identifier : '', ils ? [ils.localizer, ils.frequencyMHz, finite(ils.frontCourseDeg) ? brg(ils.frontCourseDeg) + '°M' : null]
          .filter(item => item != null).join(' ') : '') },
        input('FLAP/SPD', 'app-speed', chosen ? chosen.flapSetting + '/' + chosen.vrefKt : '', '---/---')],
        [{ ...A('', 'app-gs'), label: 'G/S ENABLE', parts: ['ON', 'OFF'].map((text, i) => ({
          text: i ? ' / ' + text : text, small: selected.glideslopeEnabled !== !i, selected: selected.glideslopeEnabled === !i, option: true
        })) }, input('WIND CORR', 'app-wind', String(selected.windCorrectionKt).padStart(2, '0'))],
        [index, L('ALTN DEST>', 'ALTERNATE DESTINATION')]) };
      }

      case 'NAVIGATION REFERENCE':
      case 'TEMP NAV DATA': {
        const temp = page === 'TEMP NAV DATA';
        const summaryExists = db.navLayers.temporary.length || db.navLayers.supplemental.length;
        return { rows: P([points('WPT IDENT', 'WAYPOINT'), points('NAVAID IDENT', 'NAVAID')],
          [points('AIRPORT IDENT', 'AIRPORT'), summaryExists ? L('SUMMARY>', 'NAV SUMMARY') : null],
          [temp ? null : L('<TEMP NAV DATA', 'TEMP NAV DATA')],
          [null, L('NAV STATUS>', 'NAV STATUS')],
          [temp ? null : L('<COMPANY RTE', 'COMPANY ROUTE'),
            ctx.configuredComm ? L('FMC COMM>', 'FMC COMM') : null],
          [temp ? L('<INDEX', 'NAVIGATION REFERENCE') : index, L('NAV OPTIONS>', 'NAV OPTIONS')]) };
      }

      case 'SUPP NAV DATA':
        return { rows: P([], [],
          [null, input('EFFECTIVITY DATE', 'ref-date', db.navLayers.supplementalEffectiveDate, '□□□□□□□□')],
          [db.customer.acars ? { ...A('<REQUEST DATA', 'comm-request', 'supplemental'),
            label: db.perfAcars.supplemental.status.replaceAll('_', ' ') } : null,
          db.customer.acars ? A('SEND DATA>', 'comm-send-supp') : null],
          [db.perfAcars.supplemental.status === 'REVIEW_PENDING' ? A('<ACCEPT UPLINK', 'comm-load-supp') : null,
            db.perfAcars.supplemental.status === 'REVIEW_PENDING' ? A('REJECT>', 'comm-reject', 'supplemental') : null],
          [null, db.navLayers.supplemental.length ? A(state.confirmSupplementalDelete ? 'CONFIRM DELETE>' : 'DELETE ALL SUPP DATA>', 'ref-delete-all') : null]) };

      case 'NAV SUMMARY': return summary();
      case 'SUPP SUMMARY': return summary(true);
      case 'WAYPOINT REFERENCE':
      case 'NAVAID REFERENCE':
      case 'AIRPORT REFERENCE':
      case 'RUNWAY REFERENCE': {
        const record = state.navDetail;
        const type = page.split(' ')[0];
        const source = record?.layer || (state.navEditLayer || 'temporary');
        const identifier = record?.name;
        const writable = !!record && source !== 'permanent' && type !== 'RUNWAY';
        const field = (label, key, value, blank = '□□□□') => writable
          ? input(label, 'ref-edit-' + key, value, blank)
          : T(label, value);
        const coords = finite(record?.lat) && finite(record?.lon) ? nav.coordinateParts(record) : ['', ''];
        const variation = finite(record?.variationDeg) ? record.variationDeg + '°' : '';
        const idx = L('<INDEX', state.navReturn || 'NAVIGATION REFERENCE');
        const deleteRecord = writable && record.layer ? input('RECORD', 'ref-delete-one', 'DEL (SIM)', '', { copy: false }) : null;
        const save = writable && !record.layer ? A('STORE (SIM)>', 'ref-save') : null;
        const info = T(type + ' IDENT', identifier || '');
        const label = identifier ? T('DB LAYER', source.toUpperCase()) : null;
        if (type === 'RUNWAY') return { rows: P([info, T('AIRPORT', record?.airport)], [T('THRESHOLD LAT', coords[0] || (!record?.layer ? '□□□□' : '')), T('LON', coords[1] || (!record?.layer ? '□□□□' : ''))],
          [T('ELEVATION', ft(record?.elevationFt) || (!record?.layer ? '□□□□' : ''))], [T('LENGTH', ft(record?.lengthFt)),
            T('', finite(record?.lengthFt) ? Math.round(record.lengthFt * 0.3048) + ' M' : '')],
          [], [idx]) };
        const coordinates = [field('LAT / LON ENTRY', 'coordinates', coords.join(''), '□□□□□□□□')];
        if (type === 'NAVAID') return { rows: P([info, label], coordinates,
          [field('CLASSIFICATION', 'classification', record?.classification),
            field('FREQUENCY', 'frequency', finite(record?.frequency) ? record.frequency + ' ' + reference.frequencyUnit(record.classification) : '')],
          [field('ELEVATION', 'elevationFt', ft(record?.elevationFt)), field('MAG VAR', 'variationDeg', variation)],
          [deleteRecord], [idx, save]) };
        if (type === 'AIRPORT') return { rows: P([info, label], coordinates,
          [field('ELEVATION', 'elevationFt', ft(record?.elevationFt)), field('MAG VAR', 'variationDeg', variation)], [],
          [deleteRecord], [idx, save]) };
        const polar = record?.reference;
        return { rows: P([info, label], coordinates, [field('MAG VAR', 'variationDeg', variation)],
          [field('REF/RAD/DIST', 'reference', polar ? polar.referenceIdentifier + '/' + brg(polar.radialDeg) + '/' + nm(polar.distanceNm) : '')],
          [deleteRecord], [idx, save]) };
      }

      case 'HOLD AT': {
        const points = system.resolved?.waypoints || [];
        const total = Math.max(1, Math.ceil(Math.max(0, points.length - db.sim.sequence) / 5));
        const current = Math.min(state.catalog, total - 1);
        const start = db.sim.sequence + current * 5;
        const rows = Array.from({ length: 5 }, (_, i) => {
          const leg = points[start + i];
          const previous = points[start + i - 1]?.point || system.resolved?.origin;
          const segment = nav.course(previous, leg?.point);
          return leg?.point ? [{ ...A(leg.name, 'hold-select', start + i),
            label: segment ? brg(segment.bearing) + '°T ' + nm(segment.distance) + ' NM' : '' },
          T('SPD/ALT', leg.constraint || '')] : [];
        });
        return { title: 'RTE LEGS HOLD AT', indicator: (current + 1) + '/' + total, total,
          rows: P(...rows, [input('HOLD AT', 'hold-at', '', '□□□□□□', { copy: false }), A('PPOS>', 'hold-ppos')]) };
      }

      case 'HOLD': {
        const armed = Object.hasOwn(db.pending, 'holdExit');
        const pending = db.pending.hold;
        const active = !!db.holding.flying && db.holding.flying.hold.id === target?.id;
        const actual = system.holdingData;
        const i = (label, key, val, initial = '-----', options) =>
          target ? input(label, 'hold-' + key, val, initial, options) : null;
        const committed = active && db.holding.flying.status.startsWith('EXIT');
        const left = pending || armed ? A('<ERASE', 'hold-erase') : L('<NEXT HOLD', 'HOLD AT');
        const total = Math.max(1, ctx.holdingPages);
        return { title: pending ? 'MOD RTE HOLD' : active ? 'ACT RTE HOLD' : 'RTE HOLD',
          indicator: (Math.min(state.catalog, total - 1) + 1) + '/' + total, total,
          rows: P([T('FIX', target?.fix.name || ''),
            i('SPD/TGT ALT', 'target', finite(target?.targetSpeedKt) ? target.targetSpeedKt + '/' + target.targetAltitudeFt : '')],
          [i('QUAD/RADIAL', 'quad', target?.quadrant ? target.quadrant + '/' + brg(target.radialDeg) : ''),
            T('FIX ETA', utc(actual.etaUtc))],
          [i('INBD CRS/DIR °T', 'course', target ? brg(target.inboundCourseDeg) + '/' + target.turnDirection[0] : '',
            '-----', { smallValue: target?.courseSource === 'DEFAULT' }),
          i('EFC TIME', 'efc', utc(target?.efcTimeUtc))],
          [i('LEG TIME', 'time', finite(target?.legTimeMin) ? target.legTimeMin.toFixed(1) : '',
            '-----', { smallValue: target?.legSource === 'DEFAULT' || target?.legMode !== 'TIME' }),
          T('HOLD AVAIL (SIM)', finite(actual.availableMin) ? Math.floor(actual.availableMin) + ' MIN' : '')],
          [i('LEG DIST', 'distance', nm(target?.legDistanceNm), '-----', { smallValue: target?.legMode !== 'DISTANCE' }),
            T('BEST SPEED (SIM)', finite(actual.bestSpeedKt) ? actual.bestSpeedKt + ' KT' : '')],
          [left, active ? armed || committed ? T('', 'EXIT ARMED>') : A('EXIT HOLD>', 'hold-exit') : null]) };
      }

      case 'FIX INFO': {
        const pageIndex = Math.min(1, state.catalog);
        const item = db.fixInfo[pageIndex];
        const current = fix.current(item.fix, system.snapshot.fmc);
        const prediction = entry => fix.predict(item.fix, entry, system.fixContext);
        const detail = point => point ? [utc(point.etaUtc), nm(point.dtg), finite(point.altitudeFt) ? Math.round(point.altitudeFt) : '---'].join('/') : '';
        const rows = item.entries.map((entry, scr) => {
          const hit = prediction(entry);
          return item.fix ? [input('RADIAL/DIST °T', 'fix-entry-' + scr,
            entry ? brg(entry.radialDeg) + '/' + nm(entry.distanceNm) : '', '---/----',
            { selectAction: hit ? { action: 'fix-transfer', arg: scr } : undefined, copy: false }),
          T(hit ? 'ETA/DTG/ALT' : '', detail(hit))] : [];
        });
        const abeam = item.abeam ? prediction({ abeam: true }) : null;
        return { variant: 'FIX INFO#' + (pageIndex + 1), indicator: (pageIndex + 1) + '/2', total: 2,
          rows: P([input('FIX', 'fix-ident', item.fix?.name, '□□□□□□'),
            T(finite(current.distanceNm) ? 'RADIAL / DIST °T' : '',
              finite(current.distanceNm) ? brg(current.fromFixTrueDeg) + ' / ' + nm(current.distanceNm) : '')],
          ...rows, [item.fix ? input('ABM', 'fix-abeam', abeam ? brg(abeam.fromFix.bearing) + '/' + nm(abeam.fromFix.distance) : '<ABM',
            '', { selectAction: { action: abeam ? 'fix-transfer' : 'fix-abeam', arg: 'abeam' } }) : null,
          T(abeam ? 'ETA/DTG/ALT' : '', detail(abeam))], []) };
      }

      case 'FMC COMM': {
        const { flightPlan, winds } = db.perfAcars;
        const request = (title, kind, data) => ctx.configuredComm ? ctx.comm.blocked ?
          T('DATALINK', ctx.comm.blocked) : { ...A(title, 'comm-request', kind), label: data.status.replaceAll('_', ' ') } : null;
        const operator = db.customer.operatorPrompts || {};
        return { rows: P([request('<FLT PLAN REQUEST', 'flightPlan', flightPlan)],
          [request('<WINDS REQUEST', 'winds', winds)],
          [operator.flightReport ? A('<FLT REPORT (SIM)', 'comm-flight-report') : null,
            db.pending.windLoad ? A('ERASE>', 'comm-erase-winds') :
              winds.status === 'REVIEW_PENDING' ? A('LOAD WINDS>', 'comm-winds-accept') : null],
          [operator.perfReport ? A('<PERF REPORT (SIM)', 'comm-perf-report') : null,
            winds.status === 'REVIEW_PENDING' ? A('REJECT WINDS>', 'comm-reject', 'winds') : null],
          [], [index]) };
      }
      default: return null;
    }
  }
  root.McduArrivalReferencePages = { render };
})(globalThis);
