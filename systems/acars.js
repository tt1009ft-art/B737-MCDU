(function (root) {
  'use strict';

  const channel = () => ({ status: 'IDLE', payload: null });
  const initial = () => ({ init: channel(), takeoff: channel(), report: null });

  function request(acars, kind, configured) {
    if (!configured) return 'ACARS NOT AVAILABLE';
    if (['REQUESTED', 'UPLINK_RECEIVED', 'REVIEW_PENDING'].includes(acars[kind].status)) return 'REQUEST ALREADY OPEN';
    acars[kind] = { status: 'REQUESTED', payload: null };
    return '';
  }

  function receive(acars, kind, payload, revision = null) {
    if (acars[kind].status !== 'REQUESTED') return 'NO OPEN REQUEST';
    acars[kind] = { status: 'UPLINK_RECEIVED', payload, revision };
    return '';
  }

  function review(acars, kind) {
    if (acars[kind].status !== 'UPLINK_RECEIVED') return 'NO UPLINK DATA';
    acars[kind].status = 'REVIEW_PENDING';
    return '';
  }

  function finish(acars, kind, accepted) {
    if (accepted && acars[kind].status !== 'REVIEW_PENDING') return 'NO UPLINK DATA';
    if (!accepted && !['REQUESTED', 'UPLINK_RECEIVED', 'REVIEW_PENDING'].includes(acars[kind].status)) return 'NO OPEN REQUEST';
    acars[kind] = { status: accepted ? 'ACCEPTED' : 'REJECTED', payload: null };
    return '';
  }

  function report(acars, configured, limits, time) {
    if (!configured) return 'ACARS NOT AVAILABLE';
    acars.report = { status: 'RECORDED LOCALLY', time, limits: JSON.parse(JSON.stringify(limits)) };
    return '';
  }

  function flightReport(acars, configured, details, time) {
    if (!configured) return 'ACARS NOT AVAILABLE';
    acars.flightReport = { status: 'RECORDED LOCALLY', source: 'SIMULATED', time, details };
    return '';
  }

  function weatherRequest(acars, configured, airports, time) {
    if (!configured) return 'ACARS NOT AVAILABLE';
    if (!airports.length) return 'NO AIRPORTS (SIM)';
    if (['REQUESTED', 'RESPONSE_PENDING'].includes(acars.weather?.status)) return 'REQUEST ALREADY OPEN';
    acars.weather = { status: 'REQUESTED', airports: [...new Set(airports)], time, source: 'TRAINING' };
    return '';
  }

  function advanceWeather(acars, provider) {
    if (acars.weather?.status === 'REQUESTED') acars.weather.status = 'RESPONSE_PENDING';
    else if (acars.weather?.status === 'RESPONSE_PENDING') {
      acars.weather.responses = acars.weather.airports.map(airport => ({ airport, text: provider(airport) ?? null }));
      acars.weather.status = acars.weather.responses.some(report => report.text) ? 'RESPONSE_AVAILABLE' : 'FAILED';
    } else return false;
    return true;
  }

  const api = { initial, request, receive, review, finish, report, flightReport, weatherRequest, advanceWeather };
  if (typeof module === 'object') module.exports = api;
  else root.McduAcars = api;
})(globalThis);
