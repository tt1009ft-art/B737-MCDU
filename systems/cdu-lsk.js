(function (root) {
  'use strict';

  const keys = Object.freeze(Array.from({ length: 6 }, (_, row) => [row + 1 + 'L', row + 1 + 'R']).flat());

  function bind(spec, page, rows, available) {
    const { lsk } = spec.pages[page];
    return Object.fromEntries(keys.map((key, index) => {
      const definition = lsk[key];
      const raw = rows[Math.floor(index / 2)]?.[index % 2];
      const visible = !!raw && raw.visible !== false;
      const enabled = available && !!raw && definition.enabledWhen !== 'NEVER' &&
        (visible || raw.acceptWhileBlank === true) && raw.enabled !== false &&
        !!(raw.action || raw.to || raw.obj);
      return [key, {
        ...definition, visible, enabled,
        cell: raw || null,
        inputFormat: raw?.type || definition.inputFormat,
        nextPage: raw?.to || null
      }];
    }));
  }

  function operate(slot, entry, handlers) {
    if (!slot.enabled) return;
    if (handlers.dismissMessage()) return;
    const cell = slot.cell;
    const { kind, text } = entry;
    if (cell.to) return handlers.open(cell.to);
    if (!cell.obj) return handlers.action(cell);
    if (kind === 'EMPTY') {
      if (cell.selectAction) return handlers.action(cell.selectAction);
      if (cell.copy !== false) {
        const value = cell.copyValue ?? handlers.value(cell);
        handlers.copy(value === cell.blank ? '' : value);
      }
      return;
    }
    if (kind === 'DELETE_REQUEST' && cell.deletable === false) return handlers.error('ENTRY NOT ALLOWED', 'CONDITION');
    if (kind === 'DATA_ENTRY' && !handlers.valid(cell, text)) return handlers.error('INVALID ENTRY', 'FORMAT');
    const result = handlers.write(cell, text, kind === 'DELETE_REQUEST');
    if (result === true) handlers.copy('');
    else if (result) handlers.error(result.text || result, result.category || 'CONDITION');
    else handlers.error('INVALID ENTRY', 'CONDITION');
  }

  const api = { keys, bind, operate };
  if (typeof module === 'object') module.exports = api;
  else root.McduLsk = api;
})(globalThis);
