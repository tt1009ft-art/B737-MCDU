const scope = self.registration.scope;
const cachePrefix = 'mcdu-pwa:' + scope + ':';
const appVersion = '6.3.7';
const cacheName = cachePrefix + appVersion;
const atisCacheName = 'mcdu-atis-bundled:' + scope + ':2026.12.11-r1-licenses1';
const atisFiles = ["data/atis/manifest.json", "data/atis/airports.json", "data/atis/licenses.json", "data/atis/ATIS_v5.0.1_collection_registry.json", "data/atis/current/RJTT.json", "data/atis/current/RJAA.json", "data/atis/current/RJBB.json", "data/atis/current/RJOO.json", "data/atis/current/RJCC.json", "data/atis/current/RJFF.json", "data/atis/current/ROAH.json", "data/atis/current/RJGG.json", "data/atis/current/RJSS.json", "data/atis/current/RJBE.json", "data/atis/current/RKSI.json", "data/atis/current/RKSS.json", "data/atis/current/RCTP.json", "data/atis/current/VHHH.json", "data/atis/current/ZBAA.json", "data/atis/current/ZSPD.json", "data/atis/current/WSSS.json", "data/atis/current/WMKK.json", "data/atis/current/VTBS.json", "data/atis/current/RPLL.json", "data/atis/current/WIII.json", "data/atis/current/KJFK.json", "data/atis/current/KLAX.json", "data/atis/current/KSFO.json", "data/atis/current/KORD.json", "data/atis/current/KSEA.json", "data/atis/current/PHNL.json", "data/atis/current/CYVR.json", "data/atis/current/CYYZ.json", "data/atis/current/EGLL.json", "data/atis/current/EGKK.json", "data/atis/current/LFPG.json", "data/atis/current/EDDF.json", "data/atis/current/EHAM.json", "data/atis/current/LIRF.json", "data/atis/current/LSZH.json", "data/atis/current/OMDB.json", "data/atis/current/OMAA.json", "data/atis/current/OTHH.json", "data/atis/current/YSSY.json", "data/atis/current/YMML.json", "data/atis/current/YBBN.json", "data/atis/current/NZAA.json", "data/atis/current/SBGR.json", "data/atis/current/SBGL.json", "data/atis/current/SCEL.json", "data/atis/current/FAOR.json", "data/atis/current/FACT.json", "data/atis/current/HECA.json"];
const atisRoot = new URL('data/atis/',scope);
const files = [
  './ui/training-access.js', './ui/training-access.css',
  './assets/adirs/ADIRS_MSU_reference.svg', './ui/training-launcher.css', './ui/training-launcher.js', './ui/pwa-update.js', './assets/app/icon-180.png', './assets/app/icon-maskable-512.png', './assets/app/icon-master-1024.png', './assets/training/cover-aircraft.png', './assets/training/aircraft-plan.svg', './assets/training/icons/flight-control.svg', './assets/training/icons/electric-power.svg', './assets/training/icons/hydraulic-power.svg', './assets/training/icons/mcdu.svg', './assets/training/icons/pneumatic-power.svg', './assets/training/icons/interior.svg', './assets/training/icons/exterior.svg',
  './systems/atis/recorded-dataset.js', './systems/atis/factual-summary.js', './systems/atis/license-policy.js', './systems/atis/dataset-storage.js', './ui/atis-database-manager.js',
  './systems/printer/spooler.js', './systems/adirs/msu.js', './systems/adirs/isdu.js', './ui/adirs-mode-select-unit.js', './ui/virtual-printer.js', './ui/training-panels.css', './systems/acms/recorder.js', './systems/maintenance-bite.js', './display/pages/acms.js', './display/pages/maintenance.js',
  './modules/hydraulic-power/index.html', './modules/hydraulic-power/hydraulic.css',
  './modules/hydraulic-power/model.js', './modules/hydraulic-power/session.js',
  './modules/hydraulic-power/app.js', './modules/hydraulic-power/plates.js', './modules/hydraulic-power/schematic.js',
  './modules/cbt-examination/index.html',
  './modules/cbt-examination/styles.css',
  './modules/cbt-examination/app.mjs',
  './modules/cbt-examination/storage.mjs',
  './modules/cbt-examination/question-bank.mjs',
  './modules/cbt-examination/exam-engine.mjs',
  './modules/cbt-examination/explanations.mjs',
  './data/cbt/release.json',
  './data/cbt/explanations.json',
  // v6.0.x attempt snapshots refer to these public illustrations during history review.
  './data/examination/figures/ac-wave.svg', './data/examination/figures/aircraft-forces.svg',
  './data/examination/figures/brayton.svg', './data/examination/figures/bridge.svg',
  './data/examination/figures/core.svg', './data/examination/figures/gears.svg',
  './data/examination/figures/generator.svg', './data/examination/figures/hydraulic-cylinder.svg',
  './data/examination/figures/structure.svg',
  './modules/electric-power/index.html', './modules/electric-power/model.mjs',
  './modules/pneumatic-power/index.html', './modules/pneumatic-power/model.mjs',
  './modules/structure-general/index.html', './modules/structure-general/model.mjs',
  './modules/air-conditioning/index.html', './modules/air-conditioning/model.mjs',
  './modules/engine-air/index.html', './modules/engine-air/model.mjs',
  './modules/flight-control/index.html', './modules/flight-control/model.mjs', './modules/flight-control/ata27.css',
  './modules/flight-control/controls.mjs', './modules/flight-control/hydraulics.mjs', './modules/flight-control/high-lift.mjs',
  './modules/flight-control/primary.mjs', './modules/flight-control/speedbrake.mjs', './modules/flight-control/stall.mjs',
  './modules/flight-control/structure.mjs',
  './modules/interior/index.html', './modules/interior/model.mjs',
  './modules/engine/index.html', './modules/engine/model.mjs',
  './modules/engine-air/schedules.mjs', './modules/training-kit/entry.mjs', './modules/training-kit/controller.mjs',
  './modules/training-kit/model.mjs', './modules/training-kit/session.mjs', './modules/training-kit/style.css', './modules/training-kit/instruments.mjs', './modules/training-kit/panel-decks.mjs',
  './index.html', './app.js', './manifest.json', './icon-192.png', './icon-512.png',
  './navigation.js', './flight.js', './navigation-pages.js', './terminal-pages.js', './aircraft-panel.js',
  './data/nav-data.js', './data/enroute-data.js', './data/approach-data.js', './data/radio-details.js', './data/terminal-data.js', './data/world-land.js',
  './systems/clock.js', './systems/hardware.js', './systems/fault-injection.js', './systems/maintenance.js', './systems/radio.js',
  './navigation/radio-fix.js', './systems/navigation-system.js', './systems/nav-database.js', './systems/flight-plan.js',
  './systems/performance.js', './systems/guidance.js', './systems/interfaces.js',
  './systems/page-registry.js', './systems/system-pages.js', './config/cdu-page-spec.js', './config/cdu-page-spec.json',
  './systems/scratchpad.js', './systems/cdu-lsk.js', './systems/preflight.js',
  './systems/fmc-ident.js', './systems/fmc-database.js', './systems/preflight-pages.js',
  './performance/weight.js', './performance/inputs.js', './performance/takeoff.js',
  './performance/state.js', './performance/engine-model.js', './systems/fqis.js',
  './systems/acars.js', './systems/acars/virtual-ground-station.js', './systems/acars/datalink.js',
  './systems/acars/aoc.js', './display/pages/acars.js', './core/subsystem-manager.js', './display/pages/perf-init.js', './display/pages/perf-limits.js',
  './display/pages/n1-limit.js', './display/pages/takeoff-ref.js', './systems/performance-controls.js',
  './navigation/wind-profile.js', './guidance/flight-phase.js', './guidance/vertical-profile.js',
  './guidance/vnav.js', './performance/vertical.js', './systems/vertical-navigation.js',
  './display/pages/vertical.js', './systems/vertical-controls.js',
  './performance/rta.js', './performance/navigation-predictions.js', './navigation/air-data.js',
  './navigation/navigation-performance.js', './navigation/lateral-offset.js', './systems/navigation-monitor.js',
  './display/pages/navigation-monitor.js', './systems/navigation-controls.js',
  './performance/approach.js', './navigation/reference-data.js', './navigation/fix-reference.js',
  './guidance/holding-guidance.js', './core/message-manager.js', './core/training-storage.js', './core/flight-completion.js',
  './display/pages/arrival-reference.js', './systems/nd-bus.js', './systems/efis-control.js', './systems/efis-state.js', './systems/nav-radio.js',
  './display/nd/projection.js', './display/nd/nd-renderer.js', './display/nd/nd.css', './display/nd/symbology.js', './ui/screen-navigator.js', './ui/controls/rotary-selector.js',
  './ui/panels/nav-control-panel.js', './ui/panels/brightness-control.js'
];
const urls = files.map(path => new URL(path, scope).href);
const homeUrl = new URL(scope);
const indexUrl = new URL('index.html', scope);
const moduleDocuments = new Map();
for (const asset of urls) {
  const document = new URL(asset);
  if (!document.pathname.startsWith(new URL('modules/', scope).pathname) || !document.pathname.endsWith('/index.html')) continue;
  moduleDocuments.set(document.pathname, asset);
  moduleDocuments.set(new URL('.', document).pathname, asset);
}
const legacyCaches = /^mcdu-v[34]-pwa-/;
const rc5CacheName = cachePrefix + '5.1.0-rc5';
const updatePage = new URL('update.html', scope);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(urls.map(url => new Request(url, { cache: 'reload' })));
    const atisCache = await caches.open(atisCacheName);
    await atisCache.addAll(atisFiles.map(path=>new Request(new URL(path,scope).href,{cache:'reload'})));
    // RC5 gives users no way to activate a waiting release from its launcher.
    if (self.registration.active && (await caches.keys()).includes(rc5CacheName)) {
      await self.skipWaiting();
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.map(async name => {
      if (name.startsWith(cachePrefix) && name !== cacheName) await caches.delete(name);
      if (legacyCaches.test(name)) {
        const cache = await caches.open(name);
        await Promise.all(urls.map(url => cache.delete(url)));
      }
    }));
    await self.clients.claim();
  })());
});

// A registration can be ready while an older worker still controls this page.
// Respond with the controlling release and verify that its bundle is complete.
self.addEventListener('message', event => {
  if (event.data?.type === 'MCDU_APPLY_UPDATE' && event.source?.url) {
    const source = new URL(event.source.url);
    if (source.origin === homeUrl.origin && [homeUrl.pathname, indexUrl.pathname, updatePage.pathname].includes(source.pathname)) {
      event.waitUntil(self.skipWaiting());
    }
    return;
  }
  if (event.data?.type !== 'MCDU_CACHE_STATUS' || !event.ports?.[0]) return;
  const port = event.ports[0];
  event.waitUntil((async () => {
    let complete = false;
    try {
      const names = await caches.keys();
      if (names.includes(cacheName) && names.includes(atisCacheName)) {
        const cache = await caches.open(cacheName);
        const atisCache = await caches.open(atisCacheName);
        const assets = await Promise.all([
          ...urls.map(url => cache.match(url)),
          ...atisFiles.map(path => atisCache.match(new URL(path, scope).href))
        ]);
        complete = assets.every(Boolean);
      }
    } catch (_) { /* No verified offline cache. */ }
    port.postMessage({ type: 'MCDU_CACHE_STATUS', version: appVersion, complete });
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === atisRoot.origin && url.pathname.startsWith(atisRoot.pathname)) {
    event.respondWith((async()=>{
      if (url.searchParams.has('check')) {
        try { return await fetch(request); } catch { return new Response('Dataset update check offline', {status:503}); }
      }
      try { const response=await fetch(request); if(response.ok)return response; throw Error('Dataset unavailable'); } catch(error) {
        const cache=await caches.open(atisCacheName); const key=new URL(url.href);key.search='';key.hash=''; const saved=await cache.match(key.href);
        if(saved)return saved;return new Response('Dataset unavailable', {status:503});
      }
    })());
    return;
  }
  const homeNavigation = request.mode === 'navigate' && url.origin === homeUrl.origin &&
    (url.pathname === homeUrl.pathname || url.pathname === indexUrl.pathname);
  const moduleNavigation = request.mode === 'navigate' && url.origin === homeUrl.origin ? moduleDocuments.get(url.pathname) : null;
  if (!homeNavigation && !moduleNavigation && !urls.includes(url.href)) return;
  const key = homeNavigation ? indexUrl.href : moduleNavigation || request;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(key) || fetch(request);
  })());
});
