(function (root) {
  'use strict';

  const printer = typeof module === 'object' ? require('../printer/spooler') : root.McduPrinter;
  const summaryModel=typeof module==='object'?require('../atis/factual-summary'):root.McduAtisSummary;
  const station = typeof module === 'object' ? require('./virtual-ground-station') : root.McduGroundStation;
  const activeOrder = ['CONFIG', 'SELCAL', 'ATIS', 'F-PLAN ACK RQRD', 'RE-CLRNC ACK RQRD', 'W/B ACK RQRD',
    'CLEAR MSG', 'SPOT NR RECEIVED', 'INIT INCOMPLETE', 'FLT NR DISCREPANCY', 'ACK RQRD/FREE TEXT', 'MESSAGE RECEIVED'];
  const inactiveOrder = ['LINK TEST SUCCESSFUL', 'UTC UPDATED', 'VOICE MODE', 'NO COMM', 'VHF IN PROG',
    'SATCOM IN PROG', 'MESSAGE PRINTING', 'RECEIVED FREE TEXT', 'INIT DATA RECEIVED', 'SELECT REJECT REASON',
    'SELECT MSG ADDRESS', 'SELECT WX TYPE', 'SELECT LOG NO', 'ENTER FUEL & FL', 'ENTER STA/FIR', 'ENTER OOOI TIME',
    'ENTER FREE TEXT', 'REQUIRED DATA MISSING'];
  const liveStatuses = ['VALIDATED', 'QUEUED', 'TRANSMITTING'];
  const oooiKeys = ['OUT', 'OFF', 'ON', 'IN'];
  const types = ['METAR', 'TAF', 'RWY COND'];
  const defaultConfig = () => ({ version: 'TRAINING', registration: 'SIM738', aircraft: 'B738',
    airline: 'JL', icaoAirline: 'JAL', address: null, satcom: false, atisStations: ['RJTT', 'RJAA', 'KJFK', 'KSFO'] });
  const vhfStates = ['NO LINK','POA COMM','AOA COMM','POA SCAN','VDL SCAN','VDL LINK','VOICE'];
  const satStates = ['NO LINK','LINK UP','POA COMM'];
  const defaults = () => ({ mu: true, vhf: true, sat: true, voice: false, vhfState: 'VDL LINK', satState: 'LINK UP', delay: 1600, full: false,
    invalid: false, printerFail: false, silence: false, autoFmc: false });
  const initial = () => ({
    sequence: 0, config: defaultConfig(), training: defaults(), tx: [], rx: [], printer: [], active: [], inactive: [],
    flight: {}, wx: { status: 'OFF' }, atis: null, oooi: {}, spot: null, vhfTune: null
  });
  function restore(saved) {
    const base = initial();
    return { ...base, ...saved, config: { ...base.config, ...saved?.config },
      training: { ...base.training, ...saved?.training } };
  }

  function vhfStatus(state, powered = true) {
    if (!powered || !state.training.mu) return 'NO LINK';
    if (state.training.voice) return 'VOICE';
    return state.training.vhf ? state.training.vhfState : 'NO LINK';
  }
  function satStatus(state, powered = true) {
    return powered && state.training.mu && state.config.satcom && state.training.sat ? state.training.satState : 'NO LINK';
  }
  const vhfLinked = state => ['POA COMM','AOA COMM','VDL LINK'].includes(vhfStatus(state));
  const satLinked = state => satStatus(state) !== 'NO LINK';

  function link(state, powered = true) {
    if (!state.training.mu || !powered) return { media: null, status: 'NO COMM', inhibit: 'FAIL' };
    if (vhfLinked(state)) return { media: 'VHF', status: 'VHF COMM', inhibit: '' };
    if (satLinked(state)) return { media: 'SATCOM', status: 'SAT COMM', inhibit: '' };
    if (state.training.voice) return { media: null, status: 'VOX MODE', inhibit: 'VOICE' };
    return { media: null, status: 'NO COMM', inhibit: 'NO COMM' };
  }

  const priority = (order, entries) => [...entries].sort((a, b) => {
    const rank = code => order.includes(code) ? order.indexOf(code) : order.length;
    return rank(a.code) - rank(b.code) || a.sequence - b.sequence;
  });
  const next = state => ++state.sequence;
  const top = state => priority(activeOrder, state.active)[0] ?? null;

  function active(state, code, target, id = null) {
    if (!state.active.some(item => item.code === code && item.id === id)) {
      state.active.push({ code, target, id, sequence: next(state) });
    }
  }

  function advisory(state, code, now, cdu = null) {
    state.inactive = state.inactive.filter(item => item.code !== code || item.cdu !== cdu);
    // A lower priority advisory must have at least two display ticks after earlier
    // higher priority transient items expire. Otherwise a valid entry error may
    // expire entirely before the crew sees it. This is a training timeout.
    const rank = value => inactiveOrder.includes(value) ? inactiveOrder.indexOf(value) : inactiveOrder.length;
    const higher = state.inactive.filter(item=>item.expires>now&&(!cdu||!item.cdu||item.cdu===cdu)&&rank(item.code)<rank(code));
    const expires = Math.max(now+10000,...higher.map(item=>item.expires+2000));
    state.inactive.push({ code, expires, cdu, sequence: next(state) });
  }

  const inactive = (state, now, cdu, powered = true) => {
    const entries = state.inactive.filter(item => item.expires > now && (!item.cdu || item.cdu === cdu));
    const comm = link(state, powered);
    if (comm.inhibit === 'VOICE' || comm.inhibit === 'NO COMM') entries.push({
      code: comm.inhibit === 'VOICE' ? 'VOICE MODE' : 'NO COMM', sequence: 0
    });
    if (state.printer.some(job => job.status === 'PRINTING')) entries.push({ code: 'MESSAGE PRINTING', sequence: 0 });
    const transmitting = state.tx.find(item => item.status === 'TRANSMITTING');
    if (transmitting) entries.push({ code: transmitting.media === 'SATCOM' ? 'SATCOM IN PROG' : 'VHF IN PROG', sequence: 0 });
    return priority(inactiveOrder, entries)[0]?.code ?? '';
  };

  const queueFull = state => state.training.full || state.tx.filter(item => liveStatuses.includes(item.status)).length >= 20;
  const inhibit = (state, powered = true) => link(state, powered).inhibit || (queueFull(state) ? 'FULL' : '');

  function send(state, kind, payload, now, options = {}) {
    const comm = link(state, options.powered);
    if (comm.inhibit) return comm.inhibit;
    if (queueFull(state)) return 'FULL';
    if (options.media === 'SATCOM' && !satLinked(state) || options.media === 'VHF' && !vhfLinked(state)) return 'NO COMM';
    const sequence = next(state);
    state.tx.push({ id: 'DL' + sequence, kind, title: kind, direction: 'DOWNLINK', category: options.category ?? 'AOC',
      status: 'QUEUED', createdAtUtc: options.utc ?? now, validatedAtUtc: options.utc ?? now, createdAt: now, transmittedAtUtc: null, receivedAtUtc: null,
      groundAcknowledged: false, crewAcknowledged: false, read: true, printed: false, simulated: true,
      payload: JSON.parse(JSON.stringify(payload)), media: options.media ?? comm.media,
      expectReply: options.expectReply !== false, automatic: options.automatic === true, ackRequested: options.ack === true,
      correlation: options.correlation ?? null });
    return '';
  }

  const isSummary=message=>message?.payload?.atisRecord?.dataType===summaryModel.type;
  function latestAtis(state,summaryMode=false){return state.rx.findLast(item=>item.atis&&isSummary(item)===!!summaryMode);}
  function printAllowed(message,now=Date.now()){
    if(!message)return false;
    const r=message.payload?.atisRecord;
    if(r?.dataType===summaryModel.type)return summaryModel.usable(r,now)&&r.printExportAllowed===true;
    return r?.dataType!=='RECORDED_REAL_ATIS'||r.printExportAllowed===true;
  }
  function purgeExpiredSummaries(state,now=Date.now()){
    const expired=r=>r?.dataType===summaryModel.type&&!summaryModel.usable(r,now);
    const oldRx=state.rx.length,oldPrint=state.printer.length;
    const removed=new Set(state.rx.filter(m=>expired(m.payload?.atisRecord)).map(m=>m.id));
    state.rx=state.rx.filter(m=>!removed.has(m.id));
    state.printer=state.printer.filter(job=>!expired(job.metadata)&&!removed.has(job.reportId));
    state.active=state.active.filter(item=>!removed.has(item.id));
    return oldRx!==state.rx.length||oldPrint!==state.printer.length;
  }
  function print(state, message, at) {
    if (!printAllowed(message,at)) return null;
    const record=message.payload?.atisRecord;
    const recordedLines = record?.dataType===summaryModel.type?
      ['RECORDED DATA SUMMARY — TRAINING ONLY — NOT ORIGINAL ATIS','NOT FOR FLIGHT OPERATIONS',...summaryModel.lines(record),'SOURCE URL '+record.sourceUrl,'PRINTED '+new Date(at).toISOString(),'STORAGE UNTIL '+record.licenseExpiresAtUtc]:
      record ? [record.dataType==='SYNTHETIC_TRAINING_ATIS'?'SYNTHETIC ATIS — TRAINING ONLY':'RECORDED ATIS — TRAINING ONLY','NOT FOR FLIGHT OPERATIONS',record.airportIcao+' '+record.serviceType+' INFO '+record.informationCode,'ISSUED '+record.issuedAtUtc,'PRINTED '+new Date(at).toISOString(),'DATASET '+record.datasetVersion,'SOURCE '+record.sourceName+' '+record.sourceUrl,'--- ORIGINAL TEXT ---',...record.rawText.split('\n')] : null;
    return printer.enqueue(state.printer, { source: 'ACARS', reportId: message.id, title: message.title,
      lines: recordedLines ?? message.lines ?? ['TRAINING DATA', ...JSON.stringify(message.payload).match(/.{1,24}/g) ?? []],
      utc: at, id: 'PR' + next(state), metadata: message.payload?.atisRecord ?? null }, { failed: state.training.printerFail });
  }

  function receive(state, reply, now, utc = now, category = 'AOC') {
    const id = 'UL' + next(state);
    const message = { ...reply, id, log: String(state.sequence).padStart(4, '0'), direction: 'UPLINK',
      status: reply.decision || reply.ackRequired ? 'CREW_ACTION_REQUIRED' : 'RESPONSE_RECEIVED',
      category, createdAtUtc: utc, transmittedAtUtc: null, receivedAtUtc: utc, groundAcknowledged: false,
      crewAcknowledged: false, read: false, printed: false, pagesSeen: [], simulated: true };
    state.rx.push(message);
    const target = reply.atis ? 'ATS ATIS REVIEW' : reply.decision === 'weight' ? 'WT & BLNC' :
      reply.decision === 'flight' ? 'AOC FLT PLAN' : reply.ackRequired ? 'FREE TEXT' :
      reply.advisory === 'SPOT NR RECEIVED' ? 'ACARS ARRIVAL' : 'RCVD MESSAGE';
    if (reply.advisory || !reply.inactive && category !== 'FMC' && !reply.print) {
      active(state, reply.advisory ?? 'MESSAGE RECEIVED', target, id);
    }
    if (reply.inactive) advisory(state, reply.inactive, now);
    if (reply.title === 'UTC UPDATE') {
      state.flight.updatedUtc = reply.payload.utc;
      state.flight.clockDelta = reply.payload.utc - utc;
      advisory(state, 'UTC UPDATED', now);
    }
    if (reply.title === 'INITIALIZATION') {
      state.flight = { ...state.flight, ...reply.payload, initialized: true };
      state.active = state.active.filter(entry => entry.code !== 'INIT INCOMPLETE');
      advisory(state, 'INIT DATA RECEIVED', now);
    }
    if (reply.payload?.spot) state.spot = reply.payload.spot;
    if (reply.print) print(state, message, now);
    return message;
  }

  function inject(state, kind, payload, now, utc = now) {
    const reply = station.response(kind, payload, utc);
    return reply ? receive(state, reply, now, utc, kind === 'ATIS' ? 'ATS' : 'AOC') : null;
  }

  function tick(state, now, utc, powered = true, printerControls = {}, atisProvider = null) {
    const finished = [];
    const comm = link(state, powered);
    const stale = state.inactive.filter(item => item.expires <= now);
    if (stale.length) state.inactive = state.inactive.filter(item => item.expires > now);
    const expiredSummaries=purgeExpiredSummaries(state,now);
    let changed=stale.length>0||expiredSummaries;
    for (const item of state.tx.filter(item => liveStatuses.includes(item.status) || item.status === 'ACKNOWLEDGED' && !item.settled)) {
      const elapsed = now - item.createdAt;
      const delay = Math.max(300, state.training.delay);
      if (item.status === 'QUEUED' && elapsed < 100) continue;
      if (!comm.media || item.media === 'VHF' && !vhfLinked(state) || item.media === 'SATCOM' && !satLinked(state) ||
          state.training.silence && elapsed >= delay) {
        item.status = 'FAILED';
        item.settled = true;
        if (item.kind === 'INITIALIZE') active(state, 'INIT INCOMPLETE', 'INITIALIZE');
        if (['START', 'CANCEL'].includes(item.payload.update) && item.kind === 'WEATHER') {
          state.wx.status = item.payload.update === 'START' ? 'OFF' : 'IN_PROG';
        }
      } else if (elapsed >= delay) {
        item.transmittedAtUtc ??= utc;
        const result = item.expectReply ? item.kind === 'ATIS' && atisProvider ? atisProvider.response(item.payload, utc) : station.response(item.kind, item.payload, utc) : null;
        item.receivedAtUtc = utc;
        item.settled = true;
        if (item.expectReply && (!result || state.training.invalid)) {
          item.status = 'FAILED';
          if (item.kind === 'INITIALIZE') active(state, 'INIT INCOMPLETE', 'INITIALIZE');
          advisory(state, 'REQUIRED DATA MISSING', now);
          if (item.kind === 'WEATHER' && item.payload.update) state.wx.status = item.payload.update === 'START' ? 'OFF' : 'IN_PROG';
        } else if (result) {
          item.status = 'RESPONSE_RECEIVED';
          if (item.kind === 'WEATHER' && item.payload.update === 'START') {
            state.wx = { status: 'IN_PROG', payload: item.payload, nextAt: now + 120000 };
          } else if (item.kind === 'WEATHER' && item.payload.update === 'CANCEL') state.wx = { status: 'OFF' };
          if (item.kind === 'ATIS' && item.payload.mode === 'START AUTO-UPDATES') {
            state.atis = { payload: item.payload, nextAt: now + 120000, lastIdentity: result.payload?.atisRecord ? atisProvider?.identity(result.payload.atisRecord) : null };
          } else if (item.kind === 'ATIS' && item.payload.mode === 'STOP AUTO-UPDATES') state.atis = null;
          else if (item.kind === 'ATIS' && item.automatic && state.atis && result.payload?.atisRecord) state.atis.lastIdentity = atisProvider?.identity(result.payload.atisRecord);
          if (result.fmc) finished.push({ kind: result.fmc, payload: result.payload, correlation: item.correlation });
          else receive(state, result, now, utc, item.category);
        }
        if (!item.groundAcknowledged) item.groundAcknowledged = item.status !== 'FAILED';
      } else if (elapsed >= delay * 0.6 && item.status !== 'ACKNOWLEDGED') {
        item.status = 'ACKNOWLEDGED';
        item.groundAcknowledged = true;
      } else if (item.status === 'QUEUED') {
        item.status = 'TRANSMITTING';
        item.transmittedAtUtc = utc;
      } else continue;
      if (item.settled && item.status === 'FAILED' && item.correlation) finished.push({
        kind: item.correlation.split('/')[0], correlation: item.correlation, failed: true
      });
      changed = true;
    }
    for (const [kind, update] of [['WEATHER', state.wx.status === 'IN_PROG' && state.wx], ['ATIS', state.atis]]) {
      if (!update || now < update.nextAt || !comm.media) continue;
      update.nextAt = now + 120000;
      let recordIdentity = null;
      if (kind === 'ATIS' && atisProvider?.checkUpdate) { recordIdentity = atisProvider.checkUpdate(update.payload,update.lastIdentity); if (!recordIdentity || recordIdentity === update.lastIdentity) continue; }
      send(state, kind, { ...update.payload, update: null, mode: 'SINGLE REPORT', ...(recordIdentity?{recordIdentity,autoFrom:update.lastIdentity}:{}) }, now,
        { category: kind === 'ATIS' ? 'ATS' : 'AOC', automatic: true, utc });
      changed = true;
    }
    const job = printer.tick(state.printer, now, { ...printerControls, failed: printerControls.failed || state.training.printerFail });
    if (job) {
      if (job.status === 'COMPLETED' && (!job.source || job.source === 'ACARS')) {
        const message = [...state.rx, ...state.tx].find(item => item.id === job.messageId);
        if (message) message.printed = true;
      }
      changed = true;
    }
    return { changed, finished };
  }

  function acknowledge(state, id, accepted, reason, now, utc = now, powered = true) {
    const message = state.rx.find(item => item.id === id && item.status === 'CREW_ACTION_REQUIRED');
    if (!message) return 'SELECT LOG NO';
    const failure = send(state, message.title + (accepted ? ' ACK' : ' REJECT'), { id, reason }, now,
      { expectReply: false, utc, powered, category: message.category });
    if (failure) return failure;
    message.crewAcknowledged = true;
    message.status = accepted ? 'ACCEPTED' : 'REJECTED';
    state.active = state.active.filter(entry => entry.id !== id);
    return '';
  }

  function chunks(message) {
    const lines = message?.lines ?? ['TRAINING DATA', ...(JSON.stringify(message?.payload ?? {}) || '').match(/.{1,24}/g) ?? []];
    const wrapped = lines.flatMap(line => String(line).match(/.{1,24}/g) ?? ['']);
    return Array.from({ length: Math.max(1, Math.ceil(wrapped.length / 3)) }, (_, page) => wrapped.slice(page * 3, page * 3 + 3));
  }
  function readPage(message, page) {
    if (!message || message.pagesSeen.includes(page)) return false;
    message.pagesSeen.push(page);
    message.read = true;
    return true;
  }

  function timeEntry(text, reference, short = false) {
    if (!(short ? /^\d{3,4}$/ : /^\d{4}$/).test(text) || !Number.isFinite(reference)) return null;
    const value = text.padStart(4, '0');
    const hours = Number(value.slice(0, 2));
    const minutes = Number(value.slice(2));
    if (hours > 23 || minutes > 59) return null;
    const day = 86400000;
    const trial = Math.floor(reference / day) * day + (hours * 60 + minutes) * 60000;
    return trial + Math.round((reference - trial) / day) * day;
  }
  const elapsed = (first, last) => Number.isFinite(first) && Number.isFinite(last) && last >= first ?
    Math.floor((last - first) / 60000) : null;
  const times = state => ({
    block: elapsed(state.oooi.OUT?.utc, state.oooi.IN?.utc),
    flight: elapsed(state.oooi.OFF?.utc, state.oooi.ON?.utc)
  });
  function record(state, key, utc, manual = false) {
    const index = oooiKeys.indexOf(key);
    if (index < 0 || !Number.isFinite(utc) || !manual && (state.oooi[key] ||
        index > 0 && !state.oooi[oooiKeys[index - 1]])) return false;
    if (oooiKeys.slice(0, index).some(event => state.oooi[event]?.utc > utc) ||
        oooiKeys.slice(index + 1).some(event => state.oooi[event]?.utc < utc)) return false;
    state.oooi[key] = { utc, manual };
    return true;
  }

  const api = { initial, restore, defaults, link, inhibit, send, tick, print, printAllowed, purgeExpiredSummaries, latestAtis, receive, inject, acknowledge, chunks,
    readPage, active, inactive, advisory, top, activeOrder, inactiveOrder, timeEntry, times, record, oooiKeys, types, liveStatuses, vhfStatus, satStatus, vhfStates, satStates };
  if (typeof module === 'object') module.exports = api;
  else root.McduDatalink = api;
})(globalThis);
