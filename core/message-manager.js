(function (root) {
  'use strict';

  const priority = Object.freeze({ ENTRY_ERROR: 1, ALERTING: 2, ADVISORY: 3, ACARS_STATUS: 4 });
  const allCdus = ['cdu', 'cdu2'];
  const create = () => ({ messages: [], sequence: 0 });

  function add(state, input) {
    const targetCduIds = input.targetCduIds ?? allCdus;
    const existing = input.conditionId && state.messages.find(message => message.conditionId === input.conditionId && message.conditionActive);
    if (existing) return existing;
    const sequence = ++state.sequence;
    const code = input.code ?? input.text.replaceAll(' ', '_');
    const pinned = code === 'PROGRAM_PIN_ERROR';
    const message = { ...input, id: 'MESSAGE-' + sequence, code, targetCduIds: [...targetCduIds],
      priority: priority[input.category], sequence, createdAtUtc: input.createdAtUtc ?? 0,
      conditionActive: !!input.conditionId, acknowledged: [], queued: [...targetCduIds],
      sourceSystem: input.sourceSystem ?? 'FMCS', sourceFmc: input.sourceFmc ?? null,
      clearableByClr: !pinned && input.clearableByClr !== false,
      clearableByPageChange: !pinned && input.clearableByPageChange === true,
      verification: input.verification ?? 'SIMULATED' };
    state.messages.push(message);
    return message;
  }

  function visible(state, cdu) {
    return state.messages.reduce((selected, item) => item.queued.includes(cdu) &&
      (!selected || item.priority < selected.priority) ? item : selected, null);
  }

  function acknowledge(state, message, cdu) {
    message.queued = message.queued.filter(id => id !== cdu);
    if (!message.acknowledged.includes(cdu)) message.acknowledged.push(cdu);
    prune(state);
  }

  function prune(state) {
    state.messages = state.messages.filter(message => message.conditionActive || message.queued.length);
  }

  function clear(state, cdu) {
    const message = visible(state, cdu);
    if (message?.clearableByClr) acknowledge(state, message, cdu);
    return !!message;
  }

  function pageChange(state, cdu) {
    for (const item of state.messages) {
      if (item.clearableByPageChange && item.queued.includes(cdu)) acknowledge(state, item, cdu);
    }
  }

  function resolve(state, conditionId) {
    for (const item of state.messages) {
      if (item.conditionId !== conditionId) continue;
      item.conditionActive = false;
      item.queued = [];
    }
    prune(state);
  }

  function displayState(state, cdu) {
    return {
      msg: state.messages.some(item => item.category !== 'ACARS_STATUS' && item.queued.includes(cdu)),
      warning: state.messages.some(item => item.category === 'ALERTING' && item.targetCduIds.includes(cdu) &&
        (item.conditionActive || item.queued.includes(cdu)))
    };
  }

  function clearKind(state, cdu, kind) {
    for (const item of state.messages) {
      if (item.kind === kind && item.clearableByClr && item.queued.includes(cdu)) acknowledge(state, item, cdu);
    }
  }

  const api = { create, add, visible, clear, clearKind, pageChange, resolve, displayState };
  if (typeof module === 'object') module.exports = api;
  else root.McduMessages = api;
})(globalThis);
