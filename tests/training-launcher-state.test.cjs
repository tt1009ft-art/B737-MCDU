const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'ui/training-launcher.js'), 'utf8');
const updateSource = fs.readFileSync(path.join(root, 'ui/pwa-update.js'), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));

// This harness exercises the shipped launcher's events and promises, without
// pretending to verify browser layout, the avionics runtime or network caching.
class Target {
  constructor() { this.listeners = new Map(); }
  addEventListener(type, callback, options) {
    const listeners = this.listeners.get(type) || [];
    listeners.push({ callback, once: !!options?.once });
    this.listeners.set(type, listeners);
  }
  removeEventListener(type, callback) {
    this.listeners.set(type, (this.listeners.get(type) || []).filter(item => item.callback !== callback));
  }
  dispatchEvent(event) {
    for (const item of [...(this.listeners.get(event.type) || [])]) {
      if (item.once) this.removeEventListener(event.type, item.callback);
      item.callback(event);
    }
  }
}

function harness(readyState = 'loading', workerEnv = {}) {
  const document = new Target();
  const windowEvents = new Target();
  const nodes = new Map();
  const scripts = [];
  const errors = [];
  let rowCount = 0;
  let lskCount = 0;
  let rightLskCount = 0;
  let reloads = 0;

  function element(id = '', tagName = 'DIV') {
    const node = Object.assign(new Target(), {
      id, tagName, dataset: {}, attributes: new Map(), hidden: false, inert: false,
      textContent: '', disabled: false, open: false,
      setAttribute(name, value) { this.attributes.set(name, String(value)); },
      getAttribute(name) { return this.attributes.get(name) ?? null; },
      removeAttribute(name) { this.attributes.delete(name); },
      focus() { document.activeElement = this; },
      close() { this.open = false; },
      showModal() { this.open = true; },
      click() { return this.onclick?.({ target: this, stopPropagation() {} }); },
      querySelector(selector) {
        if (selector === '.sim-navigation') return nodes.get('sim-navigation');
        if (selector === 'span') return nodes.get('cache-label');
        return null;
      }
    });
    if (id) nodes.set(id, node);
    return node;
  }
  for (const id of ['training-cover', 'training-menu', 'training-simulator', 'launch-mcdu',
    'launch-mcdu-label', 'training-toast', 'training-diagram', 'training-cache-status',
    'training-load-status', 'training-load-message', 'training-load-retry', 'sim-screens',
    'sim-navigation', 'cover-enter', 'cover-update', 'training-menu-title', 'training-home', 'menu-cover',
    'training-diagram-open', 'training-diagram-close', 'cache-label', 'offline']) element(id);
  const meta = { content: '' };
  document.readyState = readyState;
  document.body = element();
  document.body.append = script => {
    scripts.push({ script, viewAtAppend: document.body.dataset.trainingView });
  };
  document.getElementById = id => nodes.get(id);
  document.querySelector = selector => selector === 'meta[name="theme-color"]' ? meta :
    selector === 'meta[name="training-app-version"]' ? { content: '5.1.1' } : null;
  document.querySelectorAll = selector => {
    if (selector === '#display > *') return Array.from({ length: rowCount }, () => ({}));
    if (selector === '#l button') return Array.from({ length: lskCount }, () => ({}));
    if (selector === '#r button') return Array.from({ length: rightLskCount }, () => ({}));
    if (selector === '.training-module[aria-disabled="true"]') return [];
    throw new Error('Unexpected selector in harness: ' + selector);
  };
  document.createElement = tag => element('', tag.toUpperCase());

  const history = {
    entries: [], index: -1,
    get state() { return this.entries[this.index]; },
    pushState(state) {
      this.entries.splice(this.index + 1);
      this.entries.push(state);
      this.index++;
    },
    replaceState(state) {
      if (this.index === -1) this.index = 0;
      this.entries[this.index] = state;
    },
    go(delta) {
      const next = this.index + delta;
      assert.ok(next >= 0 && next < this.entries.length, 'history traversal is in bounds');
      this.index = next;
      windowEvents.dispatchEvent({ type: 'popstate', state: this.state });
    }
  };
  const context = vm.createContext({
    B737TrainingAccess: { request: onSuccess => onSuccess(), close() {} },
    document, history, navigator: {}, ...workerEnv,
    location: { protocol: 'https:', reload: () => { reloads++; } },
    scrollY: 0, scrollTo() {}, getSelection: () => ({ toString: () => '' }),
    addEventListener: windowEvents.addEventListener.bind(windowEvents),
    dispatchEvent: windowEvents.dispatchEvent.bind(windowEvents),
    CustomEvent: class { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } },
    setTimeout: () => 1, clearTimeout() {}, console: { error: (...args) => errors.push(args.join(' ')) }
  });
  vm.runInContext(updateSource, context, { filename: 'ui/pwa-update.js' });
  vm.runInContext(source, context, { filename: 'ui/training-launcher.js' });

  return {
    api: context.B737TrainingLauncher, document, nodes, scripts, errors, history,
    get reloads() { return reloads; },
    click: id => nodes.get(id).click(),
    completeDependencies() {
      document.readyState = 'interactive';
      document.dispatchEvent({ type: 'DOMContentLoaded', target: document });
    },
    failDependency() {
      document.dispatchEvent({ type: 'error', target: element('', 'SCRIPT') });
    },
    completeApp({ rows = 14, lsks = 6, rightLsks = 6, initialized = true } = {}) {
      assert.equal(scripts.length, 1);
      rowCount = rows;
      lskCount = lsks;
      rightLskCount = rightLsks;
      if (initialized) nodes.get('training-simulator').dataset.appInitialized = 'true';
      scripts[0].script.onload();
    },
    failApp() { assert.equal(scripts.length, 1); scripts[0].script.onerror(); }
  };
}

function sameView(h, expected) {
  assert.equal(h.api.view, expected);
  assert.equal(h.history.state.trainingView, expected, 'history and visible screen must agree');
  for (const name of ['cover', 'menu', 'simulator']) {
    const node = h.nodes.get('training-' + name);
    assert.equal(node.hidden, name !== expected);
    assert.equal(node.inert, name !== expected);
  }
}

test('No.11 shell loads after its DOM and before ordered simulator dependencies', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script\b([^>]*)src="([^"]+)"([^>]*)>/g)];
  assert.deepEqual(scripts.slice(0, 3).map(item => item[2]), ['ui/pwa-update.js', 'ui/training-access.js', 'ui/training-launcher.js']);
  assert.ok(html.indexOf('id="training-load-status"') < scripts[1].index);
  assert.ok(html.indexOf('id="sim-screens"') < scripts[1].index);
  assert.ok(scripts.length > 2);
  assert.ok(scripts.every(item => !/\b(?:async|defer)\b/.test(item[1] + item[3])),
    'dependencies must remain parser ordered for the DOMContentLoaded readiness gate');
  assert.ok(!scripts.some(item => item[2] === 'app.js'), 'app must not run behind the cover');
});

test('No.11 cover and menu work before dependencies; early MCDU selection visibly waits', async () => {
  const h = harness();
  sameView(h, 'cover');
  h.click('cover-enter');
  sameView(h, 'menu');
  const boot = h.click('launch-mcdu');
  sameView(h, 'simulator');
  assert.equal(h.nodes.get('training-load-status').hidden, false);
  assert.match(h.nodes.get('training-load-message').textContent, /準備/);
  assert.equal(h.nodes.get('sim-screens').inert, true);
  await flush();
  assert.equal(h.scripts.length, 0, 'app cannot run ahead of its libraries');
  h.completeDependencies();
  await flush();
  assert.equal(h.scripts.length, 1);
  assert.equal(h.scripts[0].viewAtAppend, 'simulator');
  h.completeApp();
  await boot;
  assert.equal(h.api.ready, true);
  assert.equal(h.nodes.get('training-load-status').hidden, true);
  assert.equal(h.nodes.get('sim-screens').inert, false);
  sameView(h, 'simulator');
});

test('No.11 leaving before dependency readiness defers boot until an explicit return', async () => {
  const h = harness();
  h.click('cover-enter');
  const boot = h.click('launch-mcdu');
  h.history.go(-1);
  sameView(h, 'menu');
  h.completeDependencies();
  await flush();
  assert.equal(h.scripts.length, 0, 'hidden simulator must not begin initialization after dependency completion');
  sameView(h, 'menu');
  h.history.go(1);
  sameView(h, 'simulator');
  await flush();
  assert.equal(h.scripts.length, 1);
  h.completeApp();
  await boot;
  sameView(h, 'simulator');
  assert.equal(h.api.ready, true);
});

test('No.11 pending Back/Forward updates the view, shares one boot and never redirects on completion', async () => {
  const h = harness('complete');
  h.click('cover-enter');
  const boot = h.click('launch-mcdu');
  await flush();
  assert.equal(h.scripts.length, 1);
  h.history.go(-1);
  sameView(h, 'menu');
  h.history.go(1);
  sameView(h, 'simulator');
  assert.strictEqual(h.api.startMcdu({ historyMode: 'none' }), boot, 'a pending boot is reused');
  assert.equal(h.scripts.length, 1);
  h.history.go(-1);
  const focused = h.document.activeElement;
  h.completeApp();
  await boot;
  sameView(h, 'menu');
  assert.strictEqual(h.document.activeElement, focused, 'background completion must not move focus');
  h.history.go(1);
  sameView(h, 'simulator');
  assert.equal(h.api.ready, true);
  assert.equal(h.scripts.length, 1);
});

test('No.11 script failure preserves the chosen view and retries through a full reload', async () => {
  const h = harness('complete');
  h.click('cover-enter');
  const boot = h.click('launch-mcdu');
  await flush();
  h.history.go(-1);
  h.history.go(-1);
  h.failApp();
  await boot;
  sameView(h, 'cover');
  assert.equal(h.api.ready, false);
  assert.match(h.nodes.get('launch-mcdu-label').textContent, /再試行/);
  h.history.go(1);
  sameView(h, 'menu');
  h.history.go(1);
  sameView(h, 'simulator');
  assert.equal(h.nodes.get('training-load-retry').hidden, false);
  assert.equal(h.reloads, 0, 'history traversal cannot trigger an unsolicited reload');
  h.click('training-load-retry');
  assert.equal(h.reloads, 1);
  assert.equal(h.scripts.length, 1, 'a partially executed app is never appended twice');
  h.api.showMenu();
  h.click('launch-mcdu');
  assert.equal(h.reloads, 2, 'the menu retry uses the same full-reload recovery');
});

test('No.11 incomplete simulator initialization remains a visible retry state', async () => {
  const h = harness('complete');
  h.click('cover-enter');
  const boot = h.click('launch-mcdu');
  await flush();
  h.completeApp({ rows: 0, lsks: 0 });
  await boot;
  sameView(h, 'simulator');
  assert.equal(h.api.ready, false);
  assert.equal(h.nodes.get('training-simulator').dataset.bootState, 'failed');
  assert.equal(h.nodes.get('sim-screens').inert, true);
  assert.equal(h.nodes.get('training-load-retry').hidden, false);
});

test('No.11 failed dependency stops app execution and offers reload recovery', async () => {
  const h = harness();
  h.failDependency();
  h.click('cover-enter');
  const boot = h.click('launch-mcdu');
  h.completeDependencies();
  await boot;
  assert.equal(h.scripts.length, 0);
  sameView(h, 'simulator');
  assert.equal(h.api.ready, false);
  assert.equal(h.nodes.get('training-load-retry').hidden, false);
  h.click('training-load-retry');
  assert.equal(h.reloads, 1);
});

test('5.1.1 rejects partial runtime boot even with all display rows and LSKs present', async () => {
  const h = harness('complete');
  h.click('cover-enter');
  const boot = h.click('launch-mcdu');
  await flush();
  h.completeApp({ initialized: false });
  await boot;
  assert.equal(h.api.ready, false);
  assert.equal(h.nodes.get('training-simulator').dataset.bootState, 'failed');
  assert.equal(h.nodes.get('sim-screens').inert, true);
});

test('5.1.1 refuses false-positive offline readiness from an old controller or incomplete cache', async () => {
  class Channel {
    constructor() {
      this.port1 = { onmessage: null, close() {} };
      this.port2 = { deliver: data => queueMicrotask(() => this.port1.onmessage({ data })) };
    }
  }
  const workers = new Target(), registration = new Target(), worker = new Target();
  let registrationCount = 0, report = { type:'MCDU_CACHE_STATUS', version:'5.1.0-rc5', complete:true };
  worker.postMessage = (_, [port]) => port.deliver(report);
  worker.state = 'activated';
  workers.controller = worker;
  registration.active = worker;
  workers.register = async () => { registrationCount++; return registration; };
  const h = harness('complete', { navigator:{serviceWorker:workers}, MessageChannel:Channel });
  await flush(); await flush();
  assert.equal(h.nodes.get('training-cache-status').dataset.ready, 'false');
  assert.equal(h.nodes.get('training-cache-status').dataset.state, 'reload');
  report = { type:'MCDU_CACHE_STATUS', version:'5.1.1', complete:false };
  workers.dispatchEvent({type:'controllerchange'});
  await flush();
  assert.equal(h.nodes.get('training-cache-status').dataset.ready, 'false');
  report.complete = true;
  workers.dispatchEvent({type:'controllerchange'});
  await flush();
  assert.equal(h.nodes.get('training-cache-status').dataset.ready, 'true');
  assert.equal(h.nodes.get('offline').textContent, 'Offline cache ready');
  const waiting = new Target(); waiting.state = 'installed'; registration.waiting = waiting;
  registration.dispatchEvent({type:'updatefound'});
  await flush();
  assert.equal(h.nodes.get('training-cache-status').dataset.state, 'update-waiting');
  assert.equal(h.nodes.get('training-cache-status').dataset.ready, 'true');
  assert.equal(registrationCount, 1);
});
