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

  const api = { initial, request, receive, review, finish, report };
  if (typeof module === 'object') module.exports = api;
  else root.McduAcars = api;
})(globalThis);
