(function (root) {
  'use strict';

  const priorities = ['ERROR', 'SYSTEM', 'ADVISORY'];

  function create() {
    return { entry: { kind: 'EMPTY', text: '' }, messages: { ERROR: '', SYSTEM: '', ADVISORY: '' }, categories: {} };
  }

  function message(pad, text, kind = 'ERROR', category = kind) {
    pad.messages[kind] = text || '';
    if (text) pad.categories[kind] = category;
    else delete pad.categories[kind];
  }

  function notice(pad) {
    return priorities.find(kind => pad.messages[kind]);
  }

  function clearNotice(pad) {
    const kind = notice(pad);
    if (kind) message(pad, '', kind);
    return !!kind;
  }

  function clearTransient(pad) {
    message(pad, '', 'ERROR');
    message(pad, '', 'ADVISORY');
  }

  function data(pad, text = '') {
    pad.entry = text ? { kind: 'DATA_ENTRY', text } : { kind: 'EMPTY', text: '' };
  }

  function press(pad, key) {
    if (key === 'CLR') {
      if (!clearNotice(pad)) data(pad, pad.entry.kind === 'DELETE_REQUEST' ? '' : pad.entry.text.slice(0, -1));
      return;
    }
    clearTransient(pad);
    if (key === 'DEL') {
      pad.entry = { kind: 'DELETE_REQUEST', text: '' };
      return;
    }
    const text = pad.entry.text;
    if (key === '+/-') data(pad, text.startsWith('-') ? text.slice(1) : ('-' + text).slice(0, 24));
    else if (text.length < 24) data(pad, text + (key === 'SP' ? ' ' : key));
  }

  function display(pad) {
    const active = notice(pad);
    return active ? pad.messages[active] : pad.entry.kind === 'DELETE_REQUEST' ? 'DELETE' : pad.entry.text;
  }

  const api = { create, message, notice, clearNotice, clearTransient, data, press, display };
  if (typeof module === 'object') module.exports = api;
  else root.McduScratchpad = api;
})(globalThis);
