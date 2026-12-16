(function (root) {
  'use strict';

  const link = typeof module === 'object' ? require('./datalink') : root.McduDatalink;
  const pages = typeof module === 'object' ? require('../../display/pages/acars') : root.McduAcarsPages;
  const fields = {
    initFlight: /^(\d{4})(?:\/(0[1-9]|[12]\d|3[01]))?$/,
    initFrom: /^[A-Z0-9]{3,4}$/, initTo: /^[A-Z0-9]{3,4}$/,
    initUtc: /^\d{4}$/, arrivalEtaFuel: /^\d{4}\/\d{1,6}$/,
    wxSta1: /^[A-Z]{4}$/, wxSta2: /^[A-Z]{4}$/, notamSta: /^[A-Z]{4}$/,
    atisAirport: /^[A-Z]{4}$/, fir: /^[A-Z0-9]{1,7}$/, wxSequence: /^\d{1,4}$/,
    toStation: /^[A-Z0-9]{2,7}$/, lineNumber: /^\d{1,3}$/, facility: /^[A-Z0-9]{4}$/,
    atisCode: /^[A-Z]$/, gate: /^[A-Z0-9]{1,6}$/, airline: /^[A-Z0-9]{2}$/,
    icaoAirline: /^[A-Z]{3}$/, address: /^[A-F0-9]{6}$/, registration: /^[A-Z0-9-]{2,8}$/,
    vhfTune: /^(11[89]|12\d|13[0-6])\.\d{2,3}$/,
    pirepAlt: /^(FL)?\d{2,5}$/, pirepSat: /^-?\d{1,2}$/, pirepWind: /^\d{3}\/\d{1,3}$/,
    pirepDur: /^\d{1,3}$/, pirepHeight: /^\d{1,5}$/
  };
  const airports = ['initFrom', 'initTo', 'wxSta1', 'wxSta2', 'notamSta', 'atisAirport'];
  const cfgFields = ['registration','airline','icaoAirline','address'];
  const initial = () => ({ fields: {}, lines: Array(21).fill(''), reasons: [], wxTypes: [], address: '', ack: false,
    messageId: null, logId: null, arrivalReason: '', configPending: null });
  const toggle = (array, value) => array.includes(value) ? array.filter(item => item !== value) : [...array, value];

  function validate(key, raw) {
    if (key.startsWith('oooi-')) return /^\d{3,4}$/.test(raw);
    return fields[key]?.test(raw) ?? (raw.length > 0 && raw.length <= 24);
  }

  function write(ctx, key, raw, deleting) {
    const { linkState: unit, session: ui, utc } = ctx;
    const value = deleting ? '' : raw;
    if (key.startsWith('text-')) {
      const line = Number(key.slice(5));
      if (line < 0 || line >= 21 || !Number.isInteger(line) || value.length > 24) return 'INVALID ENTRY';
      ui.lines[line] = value;
    } else if (key.startsWith('oooi-')) {
      const event = key.slice(5);
      if (deleting) delete unit.oooi[event];
      else {
        const index = link.oooiKeys.indexOf(event);
        const prev = unit.oooi[link.oooiKeys[index - 1]]?.utc;
        let entered = link.timeEntry(raw, prev ?? utc, true);
        if (entered === null) return 'INVALID ENTRY';
        if (prev != null && entered < prev) entered += 86400000;
        if (!link.record(unit, event, entered, true)) return 'INVALID ENTRY';
      }
    } else {
      let replacement = value;
      if (value && airports.includes(key)) {
        const result = ctx.airport(raw);
        if (!result?.icao) return 'NOT IN DATABASE';
        replacement = result.icao;
      }
      if ((key === 'initUtc' || key === 'arrivalEtaFuel') && value && link.timeEntry(value.split('/')[0], utc) === null) return 'INVALID ENTRY';
      if (key === 'vhfTune') {
        if (value && Number(value) > 136.975) return 'INVALID ENTRY';
        unit.vhfTune = value || null;
      }
      if (value && key === 'fir') ui.fields.notamSta = '';
      if (value && key === 'notamSta') ui.fields.fir = '';
      if (deleting) delete ui.fields[key];
      else ui.fields[key] = replacement;
    }
    return true;
  }

  function packet(ctx, kind, options = {}) {
    const { linkState: unit, session: ui, flight, utc, airborne } = ctx;
    const f = ui.fields;
    switch (kind) {
      case 'INITIALIZE': {
        const [number, day] = (f.initFlight || (unit.flight.flight ?
          unit.flight.flight + '/' + unit.flight.day : flight.flight || '')).split('/');
        const from = f.initFrom || unit.flight.from || flight.from;
        const to = f.initTo || unit.flight.to || flight.to;
        if (!/^\d{4}$/.test(number) || !from || !to) return 'REQUIRED DATA MISSING';
        return { flight: number, day: day || String(new Date(utc).getUTCDate()).padStart(2, '0'), from, to,
          utc: f.initUtc ? link.timeEntry(f.initUtc, utc) : utc, registration: unit.config.registration };
      }
      case 'FLT PLAN':
      case 'NXT FLT PLAN': {
        const from = unit.flight.from || flight.from;
        const to = unit.flight.to || flight.to;
        if (!from || !to) return 'REQUIRED DATA MISSING';
        const legs = from === flight.from && to === flight.to ? flight.route?.legs ?? [] : [];
        return { route: { origin: from, dest: to, flt: unit.flight.flight || flight.flight, legs } };
      }
      case 'WT & BLNC': return { zfw: flight.zfw, fuel: flight.fuel };
      case 'WEATHER': {
        if (!ui.wxTypes.length) return 'SELECT WX TYPE';
        if (options.update === 'CANCEL' && unit.wx.payload) return { ...unit.wx.payload, update: 'CANCEL' };
        const stations = [f.wxSta1, f.wxSta2].filter(Boolean);
        if (!stations.length) return 'ENTER STA/FIR';
        return { stations, types: options.update ? ['METAR'] : ui.wxTypes, update: options.update, sequence: f.wxSequence || null };
      }
      case 'ATIS': {
        const service = f.service || (unit.oooi.OFF && !unit.oooi.IN || airborne ? pages.service[2] : pages.service[0]);
        const station = f.atisAirport || (service === pages.service[2] ? flight.to : flight.from);
        const mode = service === pages.service[2] ? f.atisMode || pages.atisModes[0] : pages.atisModes[0];
        if (!station || !ctx.recordedAtis && mode !== pages.atisModes[0] && !unit.config.atisStations.includes(station)) return 'REQUIRED DATA MISSING';
        return { station, service, mode, ...(ctx.summaryRequest||{}) };
      }
      case 'NOTAM': return f.notamSta || f.fir ? { station: f.notamSta, fir: f.fir } : 'ENTER STA/FIR';
      case 'FREE TEXT':
        if (!ui.address && !f.toStation) return 'SELECT MSG ADDRESS';
        if (!ui.lines.some(Boolean)) return 'ENTER FREE TEXT';
        return { address: ui.address || f.toStation, station: f.toStation, lines: ui.lines };
      case 'ARRIVAL': {
        const [eta, fuel] = (f.arrivalEtaFuel || '').split('/');
        if (!Number.isFinite(flight.eta) && !eta && ui.arrivalReason !== 'AT DEST') return 'REQUIRED DATA MISSING';
        return { etaUtc: eta ? link.timeEntry(eta, utc) : flight.eta, fuel: fuel ? Number(fuel) : flight.etaFuel,
          reason: ui.arrivalReason, spot: unit.spot };
      }
      case 'OOOI REPORT': return Object.values(unit.oooi).some(event => event.manual) ?
        summary(unit, flight) : 'ENTER OOOI TIME';
      case 'DEPART CLX':
        if (!f.facility || !flight.flight || !flight.from || !flight.to) return 'REQUIRED DATA MISSING';
        return { flight: flight.flight, from: flight.from, to: flight.to, aircraft: unit.config.aircraft,
          gate: f.gate, facility: f.facility, atis: f.atisCode, remarks: [f.clxRemark0, f.clxRemark1, f.clxRemark2] };
      case 'PIREP': return { utc, flight: flight.flight, alt: flight.alt, sat: flight.sat,
        wind: flight.wind, encounter: Object.fromEntries(Object.entries(f).filter(([key]) => key.startsWith('pirep'))) };
      default: return options;
    }
  }

  const summary = (unit, flight) => ({ flight: unit.flight.flight || flight.flight, from: unit.flight.from || flight.from,
    to: unit.flight.to || flight.to, oooi: unit.oooi, elapsed: link.times(unit), fuel: flight.fuel, flow: flight.flow });
  function printSummary(ctx) {
    const { linkState: unit, flight, now } = ctx;
    const report = summary(unit, flight);
    const lines = ['TRAINING DATA', [report.flight, report.from, report.to].filter(Boolean).join(' '),
      ...link.oooiKeys.map(key => key + ' ' + (report.oooi[key] ? new Date(report.oooi[key].utc).toISOString().slice(11, 16) : '----')),
      'BLK MIN ' + (report.elapsed.block ?? '---'), 'FLT MIN ' + (report.elapsed.flight ?? '---'),
      'REM FUEL KG ' + (Number.isFinite(report.fuel) ? Math.round(report.fuel) : '---')];
    link.print(unit, { title: 'OOOI SUMMARY', payload: report, lines }, now);
  }

  function reportEvent(ctx, event) {
    const { linkState: unit, flight, now, utc, powered } = ctx;
    if (event === 'OUT' && unit.oooi.IN) unit.oooi = {};
    if (!link.record(unit, event, utc)) return false;
    if (event === 'IN') {
      link.send(unit, 'OOOI SUMMARY', summary(unit, flight), now, { automatic: true, powered, utc, expectReply: false });
      printSummary(ctx);
    }
    return true;
  }

  function action(ctx, command, arg) {
    const { linkState: unit, session: ui, now, utc, powered, go, back } = ctx;
    if (command === 'open') {
      if (arg === 'ATS ATIS REVIEW') ui.messageId = link.latestAtis(unit,!!ctx.summaryRequest)?.id??null;
      go(arg);
    } else if (command === 'menu') go('MENU');
    else if (command === 'back') back();
    else if (command === 'log') ui.logId = ui.logId === arg ? null : arg;
    else if (command === 'wx-type') ui.wxTypes = toggle(ui.wxTypes, arg);
    else if (command === 'reason') ui.reasons = toggle(ui.reasons, arg);
    else if (command === 'address') ui.address = arg;
    else if (command === 'ack-toggle') ui.ack = !ui.ack;
    else if (command === 'arrival-reason') ui.arrivalReason = arg;
    else if (command === 'reset-config') {
      cfgFields.forEach(key => delete ui.fields[key]);
      ui.configPending = null;
    } else if (command === 'write-config') {
      ui.configPending = Object.fromEntries(cfgFields.filter(key => ui.fields[key]).map(key => [key, ui.fields[key]]));
      go('ACARS WRITE');
    } else if (command === 'confirm-config') {
      if (!ui.configPending) return 'REQUIRED DATA MISSING';
      Object.assign(unit.config, ui.configPending);
      ui.configPending = null;
      cfgFields.forEach(key => delete ui.fields[key]);
      back();
    } else if (command === 'cycle') {
      const [key, items, current] = arg;
      ui.fields[key] = items[(items.indexOf(current) + 1) % items.length];
      if (key === 'service') delete ui.fields.atisMode;
    } else if (command === 'message') {
      ui.messageId = arg;
      go(unit.rx.some(item => item.id === arg) ? 'RCVD MESSAGE' : 'SENT MESSAGE');
    } else if (command === 'print') link.print(unit, [...unit.rx, ...unit.tx].find(item => item.id === arg), now);
    else if (command === 'oooi-print') printSummary(ctx);
    else if (command === 'advisory') {
      const item = link.top(unit);
      if (!item) return '';
      unit.active = unit.active.filter(entry => entry.sequence !== item.sequence);
      if (item.code === 'CLEAR MSG') {
        unit.inactive = unit.inactive.filter(entry => entry.code !== item.id);
        return '';
      }
      ui.messageId = item.id;
      if (item.target) go(item.target);
    } else if (command === 'reject') {
      const selected = unit.rx.find(item => item.id === ui.logId && item.status === 'CREW_ACTION_REQUIRED');
      if (!selected) return 'SELECT LOG NO';
      go(selected.decision === 'weight' ? 'WB REJECT' : 'FLT PLAN REJECT');
    } else if (command === 'accept' || command === 'crew-ack') {
      return link.acknowledge(unit, arg || ui.logId, true, null, now, utc, powered);
    } else if (command === 'report-reject') {
      const selected = unit.rx.find(item => item.id === ui.logId);
      const reason = selected?.decision === 'weight' ? ui.reasons : ui.fields.rejectText;
      if (!reason?.length || selected?.decision === 'weight' && ui.reasons.includes(pages.wb[0]) && !ui.fields.lineNumber) return 'SELECT REJECT REASON';
      const error = link.acknowledge(unit, ui.logId, false, { reason, line: ui.fields.lineNumber }, now, utc, powered);
      if (!error) back();
      return error;
    } else if (command === 'send' || command === 'wx-update') {
      if (command === 'wx-update' && ['UPDATE_REQUESTED', 'CANCEL_REQUESTED'].includes(unit.wx.status)) return '';
      const [kind, options] = command === 'send' ? arg : ['WEATHER', {
        update: unit.wx.status === 'OFF' ? 'START' : 'CANCEL'
      }];
      const payload = packet(ctx, kind, options);
      if (typeof payload === 'string') return payload;
      const opts = { ...options, utc, powered, ack: ui.ack,
        expectReply: !['ARRIVAL', 'OOOI REPORT', 'PIREP'].includes(kind) };
      if (kind === 'INITIALIZE' && unit.tx.filter(item => link.liveStatuses.includes(item.status)).length >= 19) return 'FULL';
      if (kind === 'INITIALIZE' && !link.inhibit(unit, powered)) {
        link.send(unit, 'UTC UPDATE', { utc: payload.utc }, now, { ...opts, automatic: true });
      }
      const error = link.send(unit, kind, payload, now, opts);
      if (!error && options.update) unit.wx.status = options.update === 'START' ? 'UPDATE_REQUESTED' : 'CANCEL_REQUESTED';
      return error;
    }
    return '';
  }

  const api = { initial, validate, write, action, reportEvent, packet };
  if (typeof module === 'object') module.exports = api;
  else root.McduAoc = api;
})(globalThis);
