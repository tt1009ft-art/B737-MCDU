const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

test('a new cache precaches all script dependencies and retires only the same scope', async () => {
  const scope = 'https://example.test/simulator/';
  const namespace = 'mcdu-pwa:' + scope + ':';
  const oldName = namespace + '4.4.0';
  const olderName = namespace + '4.3.0';
  const anotherApp = 'mcdu-pwa:https://example.test/other/:4.0.2';
  const legacyName = 'mcdu-v3-pwa-legacy';
  const cached = new Set([oldName, olderName, anotherApp, legacyName, 'unrelated']);
  const assets = new Map();
  const legacy = new Set([scope + 'index.html', 'https://example.test/other/index.html']);
  const listeners = {};
  let skip = false;
  let claim = false;
  let failAtisInstall = false;
  const self = {
    registration: { scope, active: {} },
    clients: { claim: async () => { claim = true; } },
    skipWaiting: async () => { skip = true; },
    addEventListener: (name, callback) => { listeners[name] = callback; }
  };
  const caches = {
    open: async name => {
      cached.add(name);
      return name === legacyName ? {
        delete: async url => legacy.delete(url)
      } : {
        addAll: async requests => {
          if (failAtisInstall && name.startsWith('mcdu-atis-bundled:')) throw new Error('ATIS download failed');
          for (const entry of requests) {
            const file = new URL(entry.url).pathname.split('/simulator/')[1];
            assert.ok(fs.existsSync(new URL('../' + file, 'file://' + __filename)));
            assets.set(entry.url, file);
          }
        },
        match: async request => assets.get(typeof request === 'string' ? request : request.url)
      };
    },
    keys: async () => [...cached],
    delete: async name => cached.delete(name)
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../sw.js'), 'utf8'), {
    self, caches, URL, Request, Response, fetch: () => { throw new Error('offline'); }
  });
  const fire = async (type, options = {}) => {
    let pending;
    listeners[type]({ ...options, waitUntil: value => { pending = value; }, respondWith: value => { pending = value; } });
    return pending;
  };
  await fire('install');
  assert.equal(skip, false, 'open pages must retain their current worker');
  assert.ok(cached.has(oldName), 'the previous cache is retained during install');
  const appVersion = JSON.parse(fs.readFileSync(require.resolve('../manifest.json'), 'utf8')).version;
  assert.ok(cached.has(namespace + appVersion));
  await fire('activate');
  assert.ok(claim);
  assert.equal(cached.has(oldName), false);
  assert.equal(cached.has(olderName), false);
  assert.equal(cached.has(anotherApp) && cached.has('unrelated'), true);
  assert.deepEqual([...legacy], ['https://example.test/other/index.html']);
  const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
  assert.equal(html.match(/<meta name="training-app-version" content="([^"]+)"/)[1], appVersion);
  for (const match of html.matchAll(/<script src="([^"]+)"/g)) {
    assert.ok(assets.has(scope + match[1]), match[1] + ' must work offline');
  }
  for (const match of html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)) {
    assert.ok(assets.has(scope + match[1]), match[1] + ' must work offline');
  }
  assert.equal(await fire('fetch', { request: { url: scope, method: 'GET', mode: 'navigate' } }), 'index.html');
  for (const match of html.matchAll(/data-training-entry="([^"]+)"/g)) {
    const root = 'modules/' + match[1] + '/';
    assert.equal(await fire('fetch', { request: { url: scope + root + '?training=1', method: 'GET', mode: 'navigate' } }), root + 'index.html');
    assert.ok(assets.has(scope + root + (match[1] === 'cbt-examination' ? 'app.mjs' : 'model.mjs')));
  }
  for (const path of ['entry.mjs','controller.mjs','model.mjs','session.mjs','style.css','instruments.mjs']) {
    assert.ok(assets.has(scope + 'modules/training-kit/' + path));
  }
  for (const modulePath of ['styles.css','app.mjs','question-bank.mjs','exam-engine.mjs','explanations.mjs','storage.mjs']) {
    assert.ok(assets.has(scope + 'modules/cbt-examination/' + modulePath), modulePath);
  }
  assert.ok(assets.has(scope + 'data/cbt/release.json'));
  assert.ok(assets.has(scope + 'data/cbt/explanations.json'));
  assert.ok(![...assets.keys()].some(url => url.startsWith(scope + 'data/examination/') && url.endsWith('.json')));

  assert.ok(cached.has('mcdu-atis-bundled:' + scope + ':2026.12.11-r1-licenses1'));
  assert.equal(await fire('fetch', {request:{url:scope+'data/atis/current/RJTT.json?dataset=2026.12.11-r1',method:'GET'}}),'data/atis/current/RJTT.json');
  let status;
  await fire('message', {data:{type:'MCDU_CACHE_STATUS'},ports:[{postMessage:value=>{status=value;}}]});
  assert.equal(status.version, appVersion);
  assert.equal(status.complete, true);
  assets.delete(scope+'app.js');
  await fire('message', {data:{type:'MCDU_CACHE_STATUS'},ports:[{postMessage:value=>{status=value;}}]});
  assert.equal(status.complete, false, 'missing resource is not offline-ready');
  const check=await fire('fetch',{request:{url:scope+'data/atis/manifest.json?check=1',method:'GET'}});
  assert.equal(check.status,503);

  const rc5 = namespace + '5.1.0-rc5';
  cached.add(rc5);
  failAtisInstall = true;
  await assert.rejects(fire('install'), /ATIS download failed/);
  assert.equal(skip, false, 'do not activate when the new bundle is incomplete');
  assert.ok(cached.has(rc5));
  failAtisInstall = false;
  self.registration.active = null;
  await fire('install');
  assert.equal(skip, false, 'a retired cache alone does not identify a running RC5 installation');
  self.registration.active = {};
  await fire('install');
  assert.equal(skip, true, 'a complete upgrade from RC5 can activate while the old page is open');
  await fire('activate');
  assert.equal(cached.has(rc5), false);

  skip = false;
  const apply = { type: 'MCDU_APPLY_UPDATE' };
  await fire('message', { data: apply, source: { url: scope + 'modules/cbt-examination/' } });
  await fire('message', { data: apply, source: { url: 'https://example.test/elsewhere/update.html' } });
  await fire('message', { data: apply, source: { url: 'https://other.example/simulator/' } });
  assert.equal(skip, false, 'other routes and origins cannot request activation');
  await fire('message', { data: apply, source: { url: scope + 'update.html' } });
  assert.equal(skip, true);
  skip = false;
  await fire('message', { data: apply, source: { url: scope + 'index.html' } });
  assert.equal(skip, true);
  skip = false;
  await fire('message', { data: apply, source: { url: scope } });
  assert.equal(skip, true);
});
