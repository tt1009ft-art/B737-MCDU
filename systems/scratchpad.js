(function (root) {
  'use strict';

  const messages = typeof module === 'object' ? require('../core/message-manager') : root.McduMessages;
  const kinds = { ERROR: 'ENTRY_ERROR', SYSTEM: 'ALERTING', ADVISORY: 'ADVISORY', ACARS: 'ACARS_STATUS' };

  function create(manager = messages.create(), cduId = 'cdu') {
    return { entry: { kind: 'EMPTY', text: '' }, manager, cduId };
  }

  function message(pad, text, kind = 'ERROR', category = kind, options = {}) {
    if (!text) {
      messages.clearKind(pad.manager, pad.cduId, kind);
      return null;
    }
    return messages.add(pad.manager, { text, kind, category: kinds[kind], targetCduIds: [pad.cduId], detail: category,
      clearableByPageChange: kind === 'ERROR', ...options });
  }

  const notice = pad => messages.visible(pad.manager, pad.cduId);
  const clearNotice = pad => messages.clear(pad.manager, pad.cduId);
  const clearTransient = pad => messages.pageChange(pad.manager, pad.cduId);

  function data(pad, text = '') {
    pad.entry = text ? { kind: 'DATA_ENTRY', text } : { kind: 'EMPTY', text: '' };
  }

  function press(pad, key) {
    if (key === 'CLR') {
      if (!clearNotice(pad)) data(pad, pad.entry.kind === 'DELETE_REQUEST' ? '' : pad.entry.text.slice(0, -1));
      return;
    }
    if (notice(pad)?.category === 'ENTRY_ERROR') return;
    if (key === 'DEL') {
      pad.entry = { kind: 'DELETE_REQUEST', text: '' };
      return;
    }
    const text = pad.entry.text;
    if (key === '+/-') data(pad, text.startsWith('-') ? text.slice(1) : ('-' + text).slice(0, 24));
    else if (text.length < 24) data(pad, text + (key === 'SP' ? ' ' : key));
  }

  function display(pad) {
    return notice(pad)?.text ?? (pad.entry.kind === 'DELETE_REQUEST' ? 'DELETE' : pad.entry.text);
  }

  const api = { create, message, notice, clearNotice, clearTransient, data, press, display };
  if (typeof module === 'object') module.exports = api;
  else root.McduScratchpad = api;
})(globalThis);
