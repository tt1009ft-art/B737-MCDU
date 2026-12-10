(function (root) {
  'use strict';

  function result(page, fault, ground) {
    if (!ground) return 'TEST INHIBITED';
    const required = { 'DU LOOP TEST': 'du', 'DEU SELF-TEST': 'deu' }[page];
    if (!required) return 'TEST UNAVAILABLE';
    return fault(required) ? 'FAIL (SIM)' : 'PASS (SIM)';
  }

  function retain(history, record) {
    history.unshift(record);
    return history.slice(0, 40);
  }

  const api = { result, retain };
  if (typeof module === 'object') module.exports = api;
  else root.McduMaintenance = api;
})(globalThis);
