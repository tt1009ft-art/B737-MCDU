(function (root) {
  'use strict';

  // Fixtures are generated locally from a captured request. No network transport exists.
  function response(kind, data, now) {
    const station = data.stations?.filter(Boolean).join(' ') || data.station || data.fir || 'TRAINING';
    const reply = (title, lines, payload = {}, options = {}) => ({
      title, lines: ['TRAINING DATA', ...lines], payload, from: 'VIRTUAL GROUND', ...options
    });
    switch (kind) {
      case 'UTC UPDATE': return reply('UTC UPDATE', [new Date(now).toISOString()], { utc: now });
      case 'INITIALIZE': return reply('INITIALIZATION', [
        data.flight + '/' + data.day + ' ' + data.from + '-' + data.to, 'SHIP ' + data.registration
      ], data, { print: true });
      case 'FLT PLAN':
      case 'NXT FLT PLAN': return data.route?.origin && data.route?.dest ?
        reply(kind, [data.route.origin + '-' + data.route.dest, ...data.route.legs.map(leg => leg.name)],
          data.route, { advisory: 'F-PLAN ACK RQRD', decision: 'flight' }) : null;
      case 'WT & BLNC': return reply(kind, ['TRAINING LOADSHEET', 'ZFW ' + (data.zfw ?? '---') + ' KG',
        'FUEL ' + (data.fuel ?? '---') + ' KG'], { zfw: data.zfw, fuel: data.fuel },
      { advisory: 'W/B ACK RQRD', decision: 'weight' });
      case 'WEATHER': return reply(kind, [station, ...data.types.map(type => ({
        METAR: 'METAR SIM WIND 220/08KT', TAF: 'TAF SIM WIND 240/10KT', 'RWY COND': 'RWY COND EXERCISE DRY'
      })[type]), 'TRAINING WEATHER SCENARIO'], data);
      case 'ATIS': return reply('ATIS/AEIS', [station + ' ' + data.service, 'EXERCISE INFORMATION A',
        'SCENARIO AIRPORT INFORMATION', 'SIMULATED WIND AND VIS', 'NO LIVE WEATHER DATA',
        'FOR CDU PROCEDURE PRACTICE'], data, { advisory: 'ATIS', atis: true });
      case 'NOTAM': return reply(kind, [station, 'EXERCISE NOTICE', 'NO OPERATIONAL NOTAM'], data);
      case 'SPOT NUMBER': return reply('SPOT NR', ['EXERCISE SPOT T01'], { spot: 'T01' }, { advisory: 'SPOT NR RECEIVED' });
      case 'FREE TEXT': return reply(kind, ['LOCAL TRAINING REPLY', ...(data.lines ?? []).filter(Boolean)], {},
        { advisory: data.replyAck ? 'ACK RQRD/FREE TEXT' : 'MESSAGE RECEIVED', ackRequired: !!data.replyAck });
      case 'DEPART CLX': return reply(kind, [data.flight + ' ' + data.from + '-' + data.to,
        'SIMULATED RESPONSE ONLY', 'NO OPERATIONAL CLEARANCE'], {}, { advisory: 'MESSAGE RECEIVED' });
      case 'T/O DATA':
      case 'L/D DATA': return reply(kind, ['PERFORMANCE DATA UNAVAILABLE', 'TRAINING REQUEST EXERCISE']);
      case 'FMC FLT PLAN': return data.route?.origin && data.route?.dest ?
        reply('FMC FLT PLAN', [data.route.origin + '-' + data.route.dest], data.route, { fmc: 'flightPlan' }) : null;
      case 'FMC WINDS': return data.winds?.length ?
        reply('FMC WINDS', ['SIMULATED FORECAST'], data.winds, { fmc: 'winds' }) : null;
      case 'LINK TEST': return reply(kind, ['LINK TEST SUCCESSFUL'], {}, { inactive: 'LINK TEST SUCCESSFUL' });
      default: return null;
    }
  }

  const api = { response };
  if (typeof module === 'object') module.exports = api;
  else root.McduGroundStation = api;
})(globalThis);
