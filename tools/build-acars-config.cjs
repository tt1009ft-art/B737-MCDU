// Keep callable CDU addresses and the verification table in sync with the renderer.
const fs = require('node:fs');
const { maps, variants } = require('../display/pages/acars');
const { keys } = require('../systems/cdu-lsk');

const path = 'config/cdu-page-spec.json';
const raw = fs.readFileSync(path, 'utf8');
const existing = JSON.parse(raw);
const paths = { 'ACARS': ['5.20.16','5.20.17'], 'LINK STATUS': ['5.20.17'],
  'SATCOM STATUS': ['5.20.17','5.20.18'], 'RTE DATA': ['11.33.3','11.33.4'] };
const source = id => paths[id] || ['5.20.17','5.30.1'];
const definitions = { ...maps, ...variants,
  'RTE DATA': [['WAYPOINT','FORECAST WIND'],['WAYPOINT','FORECAST WIND'],['WAYPOINT','FORECAST WIND'],
    ['WAYPOINT','FORECAST WIND'],['WAYPOINT','FORECAST WIND'],['LEGS / ERASE','REQUEST / LOAD / DATALINK']] };
const amendments = {
  MENU: { '5L': 'SATCOM', '5R': 'SATCOM STATUS' },
  'RTE 1': { '5L': 'FOUND / TOTAL OR FLT PLAN REQUEST', '6R': 'LOAD / ACTIVATE / PERF INIT' },
  'RTE 2': { '6R': 'LOAD / ACTIVATE / PERF INIT' },
  LEGS: { '6R': 'RTE DATA / MAP CTR STEP / LOAD / ACTIVATE' },
  'DES FORECASTS': { '6L': 'DES / ERASE', '6R': 'FORECAST / REQUEST / LOAD / DATALINK' },
  'FMC COMM': { '1L': 'FLT PLAN REQUEST / DATALINK', '2L': 'WINDS REQUEST / DATALINK', '3R': 'LOAD WINDS / ERASE' }
};
function metadata(key, label, ref) {
  return { key, label: label || null, value: label ? 'SYSTEM_STATE' : null,
    visibleWhen: label ? 'PAGE_CELL_CONDITION' : 'NEVER', enabledWhen: label ? 'CDU_AND_PAGE_AVAILABLE' : 'NEVER',
    inputFormat: null, validation: null, onSelect: label ? 'RENDERED_PAGE_ACTION' : null,
    onEntry: null, onDelete: null, nextPage: null, stateMutation: null, requiresExec: false, message: null,
    source: ref.join(', '), verification: 'UNVERIFIED', implementation: label ? 'SIMULATED' : 'RESERVED' };
}
const newPages = {};
for (const [name, slots] of Object.entries(definitions)) {
  const ref = source(name);
  newPages[name] = { source: ref, layout: 'fixed',
    lsk: Object.fromEntries(keys.map((key, i) => [key, metadata(key, slots[Math.floor(i / 2)]?.[i % 2], ref)])) };
}
// Preserve the formatting of earlier page definitions, replacing only amended LSK rows.
let output = raw;
for (const [name, entries] of Object.entries(amendments)) {
  const start = output.indexOf('    "' + name + '": {');
  const end = output.indexOf('\n    }', start);
  if (start < 0 || end < 0) throw new Error('Missing page ' + name);
  let block = output.slice(start, end);
  for (const [key, label] of Object.entries(entries)) {
    const line = new RegExp('^        "' + key + '": .*$', 'm');
    const old = existing.pages[name].lsk[key];
    const displayOnly = name === 'MENU' && key === '5R';
    const entry = { ...old, label, enabledWhen: displayOnly ? 'NEVER' : 'CDU_AND_PAGE_AVAILABLE',
      visibleWhen: 'PAGE_CELL_CONDITION', onSelect: displayOnly ? null : 'RENDERED_PAGE_ACTION' };
    block = block.replace(line, '        "' + key + '": ' + JSON.stringify(entry).replaceAll('":', '": ').replaceAll(',"', ', "') + ',');
    if (key === Object.keys(existing.pages[name].lsk).at(-1)) block = block.replace(/,\n      }$/, '\n      }');
  }
  output = output.slice(0, start) + block + output.slice(end);
}
const section = '\n    "AOC JAL": {';
if (!output.includes(section)) {
  // Replace the former ACARS placeholder in place so there is one definition per page.
  const prior = /    "ACARS": \{\n[\s\S]*?\n    },\n/;
  if (!prior.test(output)) throw new Error('Missing former ACARS page');
  output = output.replace(prior, '');
}
const block = Object.entries(newPages).map(([name, page]) => {
    const rows = Object.entries(page.lsk).map(([key, data]) => '        "' + key + '": ' + JSON.stringify(data));
    return '    "' + name + '": {\n      "source": ' + JSON.stringify(page.source) +
      ',\n      "layout": "fixed",\n      "lsk": {\n' + rows.join(',\n') + '\n      }\n    }';
  }).join(',\n');
const firstGenerated = output.indexOf('\n    "ACARS": {');
const cutoff = output.includes(section) ? firstGenerated : output.lastIndexOf('\n  }');
if (cutoff < 0) throw new Error('Invalid registry');
output = output.slice(0, cutoff).replace(/,$/, '') + ',\n' + block + '\n  }\n}\n';
JSON.parse(output);
fs.writeFileSync(path, output);

const matrix = [['画面', ...keys, '参照'], ['---', ...keys.map(() => '---'), '---'],
  ...Object.entries(definitions).map(([id, rows]) => [id, ...keys.map((_, i) => rows[Math.floor(i / 2)]?.[i % 2] || '—'),
    source(id).join(' / ')])];
const text = matrix.map(row => '| ' + row.join(' | ') + ' |').join('\n');
fs.writeFileSync('docs/ACARS_LSK_MATRIX.md', '# ACARS-001 LSK Matrix\n\n' +
  '各アドレスは訓練用配置。AOM図面との照合はUNVERIFIED。実行可否や表示は受信・機器・入力の状態に従う。' +
  '6RのActive Advisoryは、同じ位置の通常プロンプトより優先する。—は割当なし。\n\n' + text + '\n');
