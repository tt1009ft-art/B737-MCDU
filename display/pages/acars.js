(function (root) {
  'use strict';

  const link = typeof module === 'object' ? require('../../systems/acars/datalink') : root.McduDatalink;
  const menus = [
    [['INITIALIZE', 'OOOI SUMRY'], ['WT & BLNC', 'ACARS ARRIVAL'], ['WEATHER', 'NOTAM'],
      ['AOC ATIS', 'PIREP'], ['FREE TEXT', 'T/O DATA']],
    [['AOC FLT PLAN', 'NXT FLT PLAN'], ['L/D DATA', 'MEDICAL'], ['PAX WCHR', 'AMB RQST'],
      ['LINK STATUS', 'GTB'], ['RCVD MSG', 'SENT MSG']],
    [['ACARS TECHNICAL', 'ACARS STATUS']]
  ];
  const maps = {
    ACARS: [['AOC JAL', 'ATS'], ['TECHNICAL', ''], ['', ''], ['', ''], ['FMC COMM', 'SATCOM'], ['MENU', 'ADVISORY']],
    'AOC JAL': [...menus[0], ['RTN','ADVISORY']],
    INITIALIZE: [['FLT NO & SKDL DAY', 'SHIP NO'], ['FROM STATION', 'DATE/UTC'], ['TO STATION', 'COMM'],
      ['REQUEST', 'TRANSMISSION'], [], ['RTN', 'ADVISORY']],
    'AOC FLT PLAN': [['LOG NO', 'ACCEPT'], ['LOG NO', 'REJECT'], ['LOG NO', 'REQUEST'], ['LOG NO', ''], ['LOG NO', ''], ['RTN', 'ADVISORY']],
    'NXT FLT PLAN': [['LOG NO', 'ACCEPT'], ['LOG NO', 'REJECT'], ['LOG NO', 'REQUEST'], ['LOG NO', ''], ['LOG NO', ''], ['RTN', 'ADVISORY']],
    'WT & BLNC': [['LOG NO', 'ACCEPT'], ['LOG NO', 'REJECT'], ['LOG NO', 'REQUEST'], ['LOG NO', ''], ['LOG NO', ''], ['RTN', 'ADVISORY']],
    'FLT PLAN REJECT': [['REASON FREE TEXT'], [], [], [], ['REPORT'], ['RTN', 'ADVISORY']],
    'WB REJECT': [['CHECK LINE NR', 'LINE NR'], ['PAX NR DISAGREE'], ['ORDER FUEL DISAGREE'],
      ['CREW NR DISAGREE'], ['ADTL ITM DISAGREE', 'REPORT'], ['RTN', 'ADVISORY']],
    WEATHER: [['METAR', 'TAF'], ['SEQUENCE', 'RWY COND'], ['WX-UPDATE', 'STATUS'], ['STA-1', 'STA-2'], ['REQUEST'], ['RTN', 'ADVISORY']],
    'FREE TEXT': [['OPS', 'MAINT'], ['TO STA', 'ACK REQ'], ['MSG LINE'], ['MSG LINE'],
      ['SEQ / STA / SEND ACK', 'REPORT'], ['RTN', 'ADVISORY']],
    'ACARS ARRIVAL': [['ETA/FUEL', 'SPOT NO'], ['HOLDING', 'SPOT NR RQST'], ['AT DEST'], [], ['REPORT'], ['RTN', 'ADVISORY']],
    'OOOI SUMRY': [['FLT NO/DAY', 'FROM-TO'], ['OUT', 'OFF'], ['ON', 'IN'], ['BLK TIME', 'FLT TIME'],
      ['REM FUEL', 'AVE WF'], ['RTN', 'ADVISORY']],
    'OOOI REPORT': [['PRINT', 'REPORT'], [], [], [], [], ['RTN', 'ADVISORY']],
    NOTAM: [['STA', 'FIR'], [], [], [], ['REQUEST'], ['RTN', 'ADVISORY']],
    PIREP: [['FLT NO', 'FROM-TO'], ['UTC', 'ALT'], ['POSITION FROM', 'POSITION TO'],
      ['WIND', 'SAT'], ['REPORT'], ['RTN', 'ADVISORY']],
    'RCVD MSG': [['MSG', 'DATE / TYPE'], ['MSG', 'DATE / TYPE'], ['MSG', 'DATE / TYPE'], ['MSG', 'DATE / TYPE'], ['MSG', 'DATE / TYPE'], ['RTN', 'ADVISORY']],
    'SENT MSG': [['MSG', 'TIME / STATUS'], ['MSG', 'TIME / STATUS'], ['MSG', 'TIME / STATUS'], ['MSG', 'TIME / STATUS'], ['MSG', 'TIME / STATUS'], ['RTN', 'ADVISORY']],
    'RCVD MESSAGE': [['TITLE', 'FROM'], ['MSG'], ['MSG'], ['MSG'], ['', 'PRINT'], ['RTN', 'ADVISORY']],
    'SENT MESSAGE': [['TITLE', 'DTG'], ['MSG'], ['MSG'], ['MSG'], ['', 'PRINT'], ['RTN', 'ADVISORY']],
    'ATS MENU': [['ATS ATIS RQ', 'ATS ATIS REVIEW'], ['DEPART CLX RQ', 'ATS LOG'], [], [], [], ['RTN', 'ADVISORY']],
    'AOC ATIS': [['AIRPORT', 'SERVICE TYPE'], ['REPORTING MODE'], [], [], ['SEND', 'REVIEW'], ['RTN', 'ADVISORY']],
    'ATS ATIS RQ': [['AIRPORT', 'SERVICE TYPE'], ['REPORTING MODE'], [], [], ['SEND', 'REVIEW'], ['RTN', 'ADVISORY']],
    'ATS ATIS REVIEW': [['RECEIVED', 'OPEN / VIEWED'], ['MSG'], ['MSG'], ['MSG'], ['', 'PRINT'], ['RTN', 'ADVISORY']],
    'DEPART CLX RQ': [['ATS FLT ID', 'A/C TYPE'], ['ORIG STA', 'DEST STA'], ['GATE', 'FACILITY'],
      ['ATIS'], ['SEND'], ['RTN', 'ADVISORY']],
    'ATS LOG': [['MESSAGE', 'TIME'], ['MESSAGE', 'TIME'], ['MESSAGE', 'TIME'], ['MESSAGE', 'TIME'], ['MESSAGE', 'TIME'], ['RTN', 'ADVISORY']],
    'LINK STATUS': [['VHF TEST', 'VHF ACARS'], ['SAT TEST', 'SAT ACARS'], ['MEDIA', 'MANUAL VHF TUNE'], [], [], ['RTN', 'ADVISORY']],
    'ACARS STATUS': [['IDENT BLK', 'LINK STATUS'], [], [], [], [], ['RTN', 'ADVISORY']],
    'IDENT BLK': [['AOC SOFTWARE', 'SHIP NO'], ['AIRLINE ID', 'ICAO AIRLINE ID'], ['ICAO ADDRESS'],
      [], ['RESET', 'WRITE'], ['RTN', 'ADVISORY']],
    'ACARS WRITE': [['CONFIRM WRITE', 'CANCEL'], [], [], [], [], ['RTN', 'ADVISORY']],
    'SATCOM STATUS': [['SAT ACARS', 'SAT TEST'], [], [], [], [], ['RTN', 'ADVISORY']],
    'ACARS TECHNICAL': [[], [], [], [], [], ['RTN', 'ADVISORY']]
  };
  for (const id of ['PAX WCHR', 'MEDICAL', 'AMB RQST', 'GTB']) maps[id] = [[], [], [], [], [], ['RTN', 'ADVISORY']];
  for (const id of ['T/O DATA', 'L/D DATA']) maps[id] = [[], [], [], [], ['REQUEST'], ['RTN', 'ADVISORY']];
  const variants = {
    'AOC JAL#1': [...menus[0], ['RTN','ADVISORY']],
    'AOC JAL#2': [...menus[1], ['RTN','ADVISORY']],
    'AOC JAL#3': [menus[2][0], [], [], [], [], ['RTN','ADVISORY']],
    'OOOI SUMRY#1': maps['OOOI SUMRY'],
    'OOOI SUMRY#2': maps['OOOI REPORT'],
    'PIREP#1': maps.PIREP,
    'PIREP#2': [['TURB DURATION','TURB INTENSITY'],['CLOUD CONDITION','CLOUD HEIGHT'],['SEAT BELT','SERVICE'],[],['REPORT'],['RTN','ADVISORY']],
    'PIREP#3': [['REPORT REMARKS'],[],[],[],['REPORT'],['RTN','ADVISORY']],
    'DEPART CLX RQ#1': maps['DEPART CLX RQ'],
    'DEPART CLX RQ#2': [['REMARKS'],['REMARKS'],['REMARKS'],[],['SEND'],['RTN','ADVISORY']]
  };
  delete maps['OOOI REPORT'];
  const titles = { 'AOC JAL': 'ACARS MENU', 'AOC ATIS': 'ATIS/AEIS', 'AOC FLT PLAN': 'FLT PLAN', 'ACARS ARRIVAL': 'ARRIVAL',
    'ACARS STATUS': 'STATUS', 'ACARS TECHNICAL': 'TECHNICAL', 'ATS MENU': 'ATS', 'ACARS WRITE': 'WRITE CONFIG' };
  const labels = { ...titles, 'ACARS': 'MENU', 'AOC JAL': 'AOC JAL', 'SATCOM STATUS': 'SATCOM' };
  const wb = ['CHECK LINE NR', 'PAX NR DISAGREE', 'ORDER FUEL DISAGREE', 'CREW NR DISAGREE', 'ADTL ITM DISAGREE'];
  const service = ['DEPARTURE ATIS', 'ENROUTE INFO SERVICE', 'ARRIVAL ATIS'];
  const atisModes = ['SINGLE REPORT', 'START AUTO-UPDATES', 'STOP AUTO-UPDATES'];
  const time = utc => Number.isFinite(utc) ? new Date(utc).toISOString().slice(11, 16).replace(':', '') : '';
  const date = utc => Number.isFinite(utc) ? new Date(utc).toISOString().slice(5, 10) : '';
  const minutes = count => count === null ? '' : Math.floor(count / 60) + ':' + String(count % 60).padStart(2, '0');
  const dec = number => Number.isFinite(number) ? String(Math.round(number)) : '';
  const selected = (value, shown) => (value ? '*' : '') + shown;
  const reports = { 'T/O DATA': 'T/O DATA', 'L/D DATA': 'L/D DATA' };

  function render(page, ctx, cells) {
    if (!Object.hasOwn(maps, page)) return null;
    const { state, linkState: unit, session: ui, utc, captainUtc, flight, powered, configuredComm, airborne } = ctx;
    const { T, A, P } = cells;
    const prompt = (label, command, arg) => A(label, 'aoc', [command, arg]);
    const go = (id, right = false, title = labels[id] ?? id) => prompt(right ? title + '>' : '<' + title, 'open', id);
    const plain = (label, value, smallValue = false) => ({ ...T(label, value), smallValue });
    const field = (key, label, value, blank = '-----', smallValue = false) =>
      ({ obj: 'acars', key, label, v: String(value ?? ''), blank, smallValue });
    const rr = [prompt('<RTN', 'back')];
    const n = state.catalog;
    const pending = link.top(unit);
    const footer = line => [line[0], pending ? prompt(pending.code + '>', 'advisory') : line[1]];
    const unitLink = link.link(unit, powered);
    const show = (rows, total, variant) => {
      const result = P(...rows);
      result[5] = footer(result[5]);
      return { title: titles[page] ?? page, ...(total ? { total, indicator: n + 1 + '/' + total } : {}), variant, rows: result };
    };
    const defaults = unit.flight;
    const data = ui.fields;
    const wx = unit.wx.status;
    const get = key => data[key] ?? '';
    const formatLog = item => item.log + ' ' + item.title.slice(0, 15);
    const request = (name, kind, extra = {}) => prompt(name, 'send', [kind, extra]);
    const message = unit.rx.find(item => item.id === ui.messageId) || unit.tx.find(item => item.id === ui.messageId);
    const sourceField = (key, name, value, empty = '-----') => field(key, name, get(key) || value, empty, !get(key));
    const atisService = get('service') || (unit.oooi.OFF && !unit.oooi.IN || airborne ? service[2] : service[0]);
    const atisStation = get('atisAirport') || (atisService === service[2] ? flight.to : flight.from);
    const atisLatest=link.latestAtis(unit,!!ctx.summaryRequest);
    const stats = link.times(unit);
    const cfg = unit.config;
    const options = (id, name, items, current) => prompt(name || current, 'cycle', [id, items, current]);
    const company = page === 'AOC FLT PLAN' || page === 'NXT FLT PLAN' || page === 'WT & BLNC';
    if (company) {
      const list = unit.rx.filter(item => item.decision && (item.title === (page === 'AOC FLT PLAN' ? 'FLT PLAN' : page)))
        .slice().reverse().slice(n * 5, n * 5 + 5);
      const exists = unit.rx.some(item => item.title === (page === 'AOC FLT PLAN' ? 'FLT PLAN' : page));
      const rows = Array.from({ length: 5 }, (_, i) => [
        list[i] ? { ...prompt(selected(ui.logId === list[i].id, formatLog(list[i])), 'log', list[i].id), label: 'LOG NO' } : null,
        i === 0 && exists ? prompt('ACCEPT>', 'accept') : i === 1 && exists ? prompt('REJECT>', 'reject') :
          i === 2 ? request('REQUEST>', page === 'AOC FLT PLAN' ? 'FLT PLAN' : page) : null
      ]);
      return show([...rows, rr], Math.max(1, Math.ceil(unit.rx.filter(item => item.title === (page === 'AOC FLT PLAN' ? 'FLT PLAN' : page)).length / 5)));
    }
    switch (page) {
      case 'ACARS': return show([[go('AOC JAL'), go('ATS MENU', true)], [go('ACARS TECHNICAL')], [],
        [], [configuredComm ? go('FMC COMM') : null, cfg.satcom ? go('SATCOM STATUS', true) : null],
        [prompt('<MENU', 'menu')]]);
      case 'AOC JAL': {
        const rows = menus[n].map(([left, right]) => [left ? go(left) : null, right ? go(right, true) : null]);
        while (rows.length < 5) rows.push([]);
        return show([...rows, rr], 3, page + '#' + (n + 1));
      }
      case 'INITIALIZE': {
        const tx = unit.tx.findLast(item => item.kind === 'INITIALIZE');
        return show([[sourceField('initFlight', 'FLT NO & SKDL DAY', defaults.flight ? defaults.flight + '/' + defaults.day :
          /^\d{4}$/.test(flight.flight) ? flight.flight + '/' + new Date(utc).getUTCDate().toString().padStart(2, '0') : '', '□□□□/□□'),
        plain('SHIP NO', defaults.registration || cfg.registration, true)],
        [sourceField('initFrom', 'FROM STATION', defaults.from || flight.from, '□□□□'),
          sourceField('initUtc', 'DATE/UTC ' + date(captainUtc), time(Number.isFinite(defaults.updatedUtc) ?
            utc + (defaults.clockDelta || 0) : captainUtc), '□□□□')],
        [sourceField('initTo', 'TO STATION', defaults.to || flight.to, '□□□□'), T('COMM', unitLink.status)],
        [request('<REQUEST', 'INITIALIZE'), T('TRANSMISSION', tx?.groundAcknowledged ? 'ACKD' : tx && link.liveStatuses.includes(tx.status) ? 'QUEUED' : '')],
        [], rr].map((row, i) => i === 1 && Number.isFinite(defaults.updatedUtc) && !get('initUtc') ?
          [row[0], { ...row[1], smallValue: false }] : row));
      }
      case 'FLT PLAN REJECT': return show([[field('rejectText', 'REJECT REASON FREE TEXT', get('rejectText'))], [], [], [],
        [prompt('<REPORT', 'report-reject')], rr]);
      case 'WB REJECT': return show([...wb.map((reason, i) => [
        prompt(selected(ui.reasons.includes(reason), reason), 'reason', reason),
        i === 0 && ui.reasons.includes(wb[0]) ? field('lineNumber', 'LINE NR', get('lineNumber')) :
          i === 4 ? prompt('REPORT>', 'report-reject') : null]), rr]);
      case 'WEATHER': return show([[prompt(selected(ui.wxTypes.includes('METAR'), 'METAR'), 'wx-type', 'METAR'),
        prompt(selected(ui.wxTypes.includes('TAF'), 'TAF'), 'wx-type', 'TAF')],
      [ui.wxTypes.includes('METAR') ? field('wxSequence', 'SEQUENCE', get('wxSequence'), '-') : null,
        prompt(selected(ui.wxTypes.includes('RWY COND'), 'RWY COND'), 'wx-type', 'RWY COND')],
      [ui.wxTypes.includes('METAR') ? prompt(wx === 'OFF' ? '<YES' : '<CANCEL', 'wx-update') : null,
        T('STATUS', wx === 'OFF' ? unitLink.status : wx.replaceAll('_', ' '))],
      [field('wxSta1', 'STA-1', get('wxSta1')), field('wxSta2', 'STA-2', get('wxSta2'))],
      [request('<REQUEST', 'WEATHER')], rr]);
      case 'FREE TEXT': {
        const ack = unit.rx.find(item => item.id === ui.messageId && item.ackRequired && !item.crewAcknowledged) ||
          unit.rx.find(item => item.ackRequired && !item.crewAcknowledged);
        return show([[prompt(selected(ui.address === 'OPS', 'OPS'), 'address', 'OPS'),
          prompt(selected(ui.address === 'MAINT', 'MAINT'), 'address', 'MAINT')],
        [field('toStation', 'TO STA', get('toStation')), prompt(selected(ui.ack, 'ACK REQ'), 'ack-toggle')],
        ...Array.from({ length: 2 }, (_, i) => {
          const line = n * 2 + i;
          return line < 21 ? [field('text-' + line, 'MSG LINE ' + (line + 1), ui.lines[line], '------------------------')] : [];
        }), [ack ? { ...prompt('<SEND ACK', 'crew-ack', ack.id), label: 'SEQ/STA ' + ack.log + '/LOCAL' } : null,
          request('REPORT>', 'FREE TEXT')], rr], Math.ceil(ui.lines.length / 2));
      }
      case 'ACARS ARRIVAL': return show([[sourceField('arrivalEtaFuel', 'ETA/FUEL', flight.eta && Number.isFinite(flight.etaFuel)
        ? time(flight.eta) + '/' + dec(flight.etaFuel) : ''), plain('SPOT NO', unit.spot || '', true)],
      [prompt(selected(ui.arrivalReason === 'HOLDING', 'HOLDING'), 'arrival-reason', 'HOLDING'),
        request('SPOT NR RQST>', 'SPOT NUMBER')],
      [prompt(selected(ui.arrivalReason === 'AT DEST', 'AT DEST'), 'arrival-reason', 'AT DEST')], [], [request('<REPORT', 'ARRIVAL')], rr]);
      case 'OOOI SUMRY': {
        const oooi = key => field('oooi-' + key, key, time(unit.oooi[key]?.utc), '----', !unit.oooi[key]?.manual);
        return n ? show([[prompt('<PRINT', 'oooi-print'), request('REPORT>', 'OOOI REPORT')], [], [], [], [], rr], 2, 'OOOI SUMRY#2') :
          show([[T('FLT NO/DAY', defaults.flight ? defaults.flight + '/' + defaults.day : flight.flight),
            T('FROM-TO', (defaults.from || flight.from) + '-' + (defaults.to || flight.to))],
          [oooi('OUT'), oooi('OFF')], [oooi('ON'), oooi('IN')], [T('BLK TIME', minutes(stats.block)), T('FLT TIME', minutes(stats.flight))],
          [T('REM FUEL', dec(flight.fuel)), T('AVE WF', dec(flight.flow))], rr], 2, 'OOOI SUMRY#1');
      }
      case 'NOTAM': return show([[field('notamSta', 'STA', get('notamSta')), field('fir', 'FIR', get('fir'))], [], [], [],
        [request('<REQUEST', 'NOTAM')], rr]);
      case 'PIREP': {
        const rows = n === 0 ? [[T('FLT NO', defaults.flight || flight.flight), T('FROM-TO', flight.from + '-' + flight.to)],
          [T('UTC', time(utc)), sourceField('pirepAlt', 'ALT', dec(flight.alt))],
          [field('pirepFrom', 'POSITION FROM', get('pirepFrom')), field('pirepTo', 'POSITION TO', get('pirepTo'))],
          [sourceField('pirepWind', 'WIND', flight.wind ? flight.wind.direction + '/' + flight.wind.speed : ''),
            sourceField('pirepSat', 'SAT', dec(flight.sat))]] : n === 1 ? [
          [field('pirepDur','TURB DURATION',get('pirepDur')), field('pirepInt','TURB INTENSITY',get('pirepInt'))],
          [field('pirepCloud','CLOUD CONDITION',get('pirepCloud')), field('pirepHeight','CLOUD HEIGHT',get('pirepHeight'))],
          [field('pirepBelt','SEAT BELT',get('pirepBelt')),field('pirepSvc','SERVICE',get('pirepSvc'))], []] :
          [[field('pirepRemarks','REPORT REMARKS', get('pirepRemarks'))], [], [], []];
        return show([...rows, [request('<REPORT','PIREP')], rr], 3, page + '#' + (n + 1));
      }
      case 'RCVD MSG':
      case 'SENT MSG':
      case 'ATS LOG': {
        const incoming = page !== 'SENT MSG';
        const all = page === 'ATS LOG' ? [...unit.rx, ...unit.tx].filter(item => item.category === 'ATS' &&
          !item.atis && item.kind !== 'ATIS').sort((a, b) => (b.createdAtUtc || 0) - (a.createdAtUtc || 0)) :
          incoming ? unit.rx.slice().reverse() : unit.tx.filter(item => !item.automatic).slice(-20).reverse();
        const rows = Array.from({ length: 5 }, (_, i) => {
          const record = all[n * 5 + i];
          if (!record) return [];
          const received = record.direction === 'UPLINK';
          return [{ ...prompt('<' + record.title, 'message', record.id), smallValue: received && !record.read && !record.printed },
            T('', received ? date(record.receivedAtUtc) + ' ' + time(record.receivedAtUtc) + (record.print ? ' P' : ' D') :
              time(record.transmittedAtUtc ?? record.createdAtUtc) + ' ' +
              (record.status === 'FAILED' ? 'FAIL' : record.groundAcknowledged ? 'ACKD' : 'QUEUED'))];
        });
        return show([...rows, rr], Math.max(1, Math.ceil(all.length / 5)));
      }
      case 'RCVD MESSAGE':
      case 'SENT MESSAGE':
      case 'ATS ATIS REVIEW': {
        const isAtis = page === 'ATS ATIS REVIEW';
        const record = isAtis && !message?.atis ? atisLatest : message;
        const pages=link.chunks(record);
        const summary=record?.payload?.atisRecord?.dataType==='RECORDED_FACTUAL_SUMMARY';
        const result=show([[T(isAtis ? summary?'LABEL UTC':record?.payload?.atisRecord ? 'ISSUED UTC' : 'RECEIVED' : 'MESSAGE TITLE', isAtis ? time(summary?Date.parse(record.payload.atisRecord.sourceLabelTimeUtc):record?.payload?.atisRecord ? Date.parse(record.payload.atisRecord.issuedAtUtc) : record?.receivedAtUtc) : record?.title ?? ''),
          T(isAtis ? 'STATUS' : 'FROM / DTG', isAtis && record ? (record.pagesSeen.length >= pages.length ? 'VIEWED' : 'OPEN') :
            record ? (record.from || time(record.transmittedAtUtc) || 'LOCAL') : '')],
        ...Array.from({ length: 4 }, (_, i) => [T(i === 0 ? 'MSG' : '', pages[n]?.[i]), i === 3 && link.printAllowed(record,ctx.now) ?
          prompt('PRINT>', 'print', record.id) : null]), isAtis ? [rr[0], go('ATS ATIS RQ', true, 'REQ')] : rr], pages.length);
        if(summary)result.title='ATIS DATA SUMMARY';
        return result;
      }
      case 'ATS MENU': return show([[go('ATS ATIS RQ'), atisLatest ? go('ATS ATIS REVIEW', true) : null],
        [go('DEPART CLX RQ'), go('ATS LOG', true)], [], [], [], rr]);
      case 'AOC ATIS':
      case 'ATS ATIS RQ': {
        const result=show([[sourceField('atisAirport', 'AIRPORT', atisStation, '□□□□'),
          options('service', atisService + '>', service, atisService)], [atisService === service[2] ?
          options('atisMode', (get('atisMode') || atisModes[0]) + '>', atisModes, get('atisMode') || atisModes[0]) : null],
        [], [], [atisStation ? request('<SEND', 'ATIS', { category: 'ATS' }) : null,
          atisLatest ? go('ATS ATIS REVIEW', true, 'REVIEW') : null], rr]);
        if(ctx.summaryRequest)result.title='SUMMARY ATIS RQ';
        return result;
      }
      case 'DEPART CLX RQ': {
        const rows = n ? Array.from({ length: 3 }, (_, i) => [field('clxRemark' + i, 'REMARKS ' + (i + 1), get('clxRemark' + i))]) :
          [[T('ATS FLT ID', flight.flight), T('A/C TYPE', cfg.aircraft)],
            [T('ORIG STA', flight.from), T('DEST STA', flight.to)], [field('gate', 'GATE', get('gate')), field('facility', 'FACILITY', get('facility'))],
            [field('atisCode', 'ATIS', get('atisCode'))]];
        while (rows.length < 4) rows.push([]);
        return show([...rows, [request('<SEND', 'DEPART CLX', { category: 'ATS' })], rr], 2, page + '#' + (n + 1));
      }
      case 'LINK STATUS':
      case 'SATCOM STATUS': {
        const vhf = link.vhfStatus(unit, powered);
        const sat = link.satStatus(unit, powered);
        const satRow = cfg.satcom ? [request(sat === 'NO LINK' ? 'SAT TEST' : '<SAT TEST*', 'LINK TEST', { media: 'SATCOM' }), T('SAT ACARS', sat)] : [];
        if (page === 'SATCOM STATUS') return show([satRow, [], [], [], [], rr]);
        return show([[request(['POA COMM','AOA COMM','VDL LINK'].includes(vhf) ? '<VHF TEST*' : 'VHF TEST', 'LINK TEST', { media: 'VHF' }), T('VHF ACARS', vhf)],
          satRow, [T('MEDIA', unitLink.status), sourceField('vhfTune', 'MANUAL VHF TUNE', unit.vhfTune ?? '')], [], [], rr]);
      }
      case 'ACARS STATUS': return show([[go('IDENT BLK'), go('LINK STATUS', true)], [], [], [], [], rr]);
      case 'IDENT BLK': return show([[plain('AOC SOFTWARE', cfg.version, true), sourceField('registration', 'SHIP NO', cfg.registration)],
        [sourceField('airline', 'AIRLINE ID', cfg.airline), sourceField('icaoAirline', 'ICAO AIRLINE ID', cfg.icaoAirline)],
        [sourceField('address', 'ICAO ADDRESS', cfg.address)], [], [prompt('<RESET', 'reset-config'),
          ['registration','airline','icaoAirline','address'].some(key => get(key)) ? prompt('WRITE>', 'write-config') : null], rr]);
      case 'ACARS WRITE': return show([[prompt('<CONFIRM WRITE', 'confirm-config'), prompt('CANCEL>', 'back')], [], [], [], [], rr]);
      default: return show([[T('','TRAINING ONLY')], [T('', reports[page] ? 'DATA UNAVAILABLE' : 'UNVERIFIED')], [], [],
        reports[page] ? [request('<REQUEST', reports[page])] : [], rr]);
    }
  }

  const api = { render, maps, variants, menus, wb, service, atisModes, titles };
  if (typeof module === 'object') module.exports = api;
  else root.McduAcarsPages = api;
})(globalThis);
