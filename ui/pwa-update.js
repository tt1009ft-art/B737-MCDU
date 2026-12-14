(function (root) {
  'use strict';

  function cacheStatus(worker) {
    return new Promise(resolve => {
      if (!worker || typeof MessageChannel === 'undefined') { resolve(null); return; }
      const channel = new MessageChannel();
      const finish = data => {
        clearTimeout(timer);
        channel.port1.close();
        resolve(data);
      };
      const timer = setTimeout(() => finish(null), 2000);
      channel.port1.onmessage = event => finish(event.data);
      try { worker.postMessage({ type: 'MCDU_CACHE_STATUS' }, [channel.port2]); }
      catch (_) { finish(null); }
    });
  }

  function isComplete(report, version) {
    return report?.type === 'MCDU_CACHE_STATUS' && report.version === version && report.complete === true;
  }

  async function update() {
    const workers = navigator.serviceWorker;
    if (!workers) throw new Error('Service workers unavailable');

    // A unique query bypasses the controlling worker's precached manifest.
    const response = await fetch('./manifest.json?update=' + Date.now(), { cache: 'no-store' });
    if (!response.ok) throw new Error('Release manifest unavailable');
    const { version } = await response.json();
    if (typeof version !== 'string' || !version) throw new Error('Release version unavailable');

    const original = workers.controller;
    if (original?.state === 'activated' && isComplete(await cacheStatus(original), version) && original === workers.controller) {
      return version;
    }

    const registration = await workers.register('./sw.js', { updateViaCache: 'none' });
    if (registration.active && !registration.installing) await registration.update();

    const deadline = Date.now() + 90000;
    let checkedWaiting, checkedController;
    while (Date.now() < deadline) {
      const waiting = registration.waiting;
      if (waiting && waiting !== checkedWaiting) {
        const report = await cacheStatus(waiting);
        if (report) checkedWaiting = waiting;
        if (waiting === registration.waiting && isComplete(report, version)) {
          waiting.postMessage({ type: 'MCDU_APPLY_UPDATE' });
        }
      }
      const controller = workers.controller;
      if (controller?.state === 'activated' && controller !== checkedController) {
        const report = await cacheStatus(controller);
        if (report) checkedController = controller;
        if (controller === workers.controller && isComplete(report, version)) return version;
      }
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    throw new Error('Update activation timed out');
  }

  root.B737PwaUpdate = { cacheStatus, isComplete, update };
})(globalThis);
