(function (root) {
  'use strict';

  const initial = () => ({ held: {}, current: null, acarsHistory: [] });
  function select(model, system, current) {
    if (model.current && model.current !== system) model.held[model.current] = current;
    const resume = model.held[system];
    model.current = system;
    delete model.held[system];
    return resume;
  }
  function status(model, system, request = false) {
    return request ? '<REQ>' : model.current === system ? '<ACT>' : model.held[system] ? '<HLD>' : '';
  }
  const api = { initial, select, status };
  if (typeof module === 'object') module.exports = api;
  else root.McduSubsystem = api;
})(globalThis);
