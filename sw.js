const scope = self.registration.scope;
const cachePrefix = 'mcdu-pwa:' + scope + ':';
const cacheName = cachePrefix + '4.11.0';
const files = [
  './systems/atis/provider.js',
  './systems/printer/spooler.js', './systems/adirs/msu.js', './ui/adirs-mode-select-unit.js', './ui/virtual-printer.js', './ui/training-panels.css', './systems/acms/recorder.js', './systems/maintenance-bite.js', './display/pages/acms.js', './display/pages/maintenance.js',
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
  './guidance/holding-guidance.js', './core/message-manager.js', './core/flight-completion.js',
  './display/pages/arrival-reference.js', './systems/nd-bus.js', './systems/efis-control.js', './systems/efis-state.js', './systems/nav-radio.js',
  './display/nd/projection.js', './display/nd/nd-renderer.js', './display/nd/nd.css', './display/nd/symbology.js', './ui/screen-navigator.js', './ui/controls/rotary-selector.js',
  './ui/panels/nav-control-panel.js', './ui/panels/brightness-control.js'
];
const urls = files.map(path => new URL(path, scope).href);
const homeUrl = new URL(scope);
const indexUrl = new URL('index.html', scope);
const legacyCaches = /^mcdu-v[34]-pwa-/;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(urls.map(url => new Request(url, { cache: 'reload' })));
    // Let the current worker finish serving open pages before activating this release.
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

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const homeNavigation = request.mode === 'navigate' && url.origin === homeUrl.origin &&
    (url.pathname === homeUrl.pathname || url.pathname === indexUrl.pathname);
  if (!homeNavigation && !urls.includes(url.href)) return;
  const key = homeNavigation ? indexUrl.href : request;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(key) || fetch(request);
  })());
});
