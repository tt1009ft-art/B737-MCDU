(function (root) {
  'use strict';
  // Presentation-only shell: no FMC, IRS, aircraft or imported data is changed here.
  const cover = document.getElementById('training-cover');
  const menu = document.getElementById('training-menu');
  const simulator = document.getElementById('training-simulator');
  const launch = document.getElementById('launch-mcdu');
  const label = document.getElementById('launch-mcdu-label');
  const toast = document.getElementById('training-toast');
  const dialog = document.getElementById('training-diagram');
  const cacheStatus = document.getElementById('training-cache-status');
  const loadStatus = document.getElementById('training-load-status');
  const loadMessage = document.getElementById('training-load-message');
  const loadRetry = document.getElementById('training-load-retry');
  const simulatorControls = [document.getElementById('sim-screens'), simulator.querySelector('.sim-navigation')];
  const views = { cover, menu, simulator };
  const offsets = { cover: 0, menu: 0, simulator: 0 };
  let current = 'cover';
  let ready = false;
  let bootPromise = null;
  let resumeBoot = null;
  let bootFailed = false;
  let toastTimer = null;
  let dependencyFailure = null;

  // This shell runs before the ordered, parser-blocking simulator dependencies.
  // DOMContentLoaded fires only after those scripts have finished attempting to load.
  const recordDependencyFailure = event => {
    if (event.target?.tagName === 'SCRIPT') dependencyFailure = new Error('Simulator dependency unavailable');
  };
  const dependenciesReady = new Promise(resolve => {
    if (document.readyState !== 'loading') { resolve(); return; }
    document.addEventListener('error', recordDependencyFailure, true);
    document.addEventListener('DOMContentLoaded', () => {
      document.removeEventListener('error', recordDependencyFailure, true);
      resolve();
    }, { once: true });
  });

  function setBootStatus(state, message) {
    simulator.dataset.bootState = state;
    loadStatus.hidden = state === 'ready';
    loadMessage.textContent = message;
    loadRetry.hidden = state !== 'failed';
    for (const element of simulatorControls) element.inert = state !== 'ready';
  }

  function notify(message) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
  }

  function show(view, { historyMode = 'push', focus = true } = {}) {
    if (!views[view]) return;
    if (dialog.open) dialog.close();
    if (view !== current) offsets[current] = root.scrollY;
    current = view;
    for (const [name, element] of Object.entries(views)) {
      const active = name === view;
      element.hidden = !active;
      element.inert = !active;
      element.setAttribute('aria-hidden', String(!active));
    }
    document.body.dataset.trainingView = view;
    document.querySelector('meta[name="theme-color"]').content = view === 'menu' ? '#eff3f4' : view === 'simulator' ? '#111315' : '#081b2a';
    if (historyMode !== 'none') {
      try { history[historyMode === 'replace' ? 'replaceState' : 'pushState']({ trainingView: view }, ''); } catch (_) { /* Local file previews may restrict History. */ }
    }
    root.scrollTo(0, offsets[view]);
    if (focus) {
      const target = view === 'cover' ? document.getElementById('cover-enter') : view === 'menu' ? document.getElementById('training-menu-title') : document.getElementById('training-home');
      target.focus({ preventScroll: true });
    }
    if (view === 'simulator' && resumeBoot) { const resume = resumeBoot; resumeBoot = null; resume(); }
    root.dispatchEvent(new CustomEvent('training:viewchange', { detail: { view, simulatorInitialized: ready } }));
  }

  async function bootSimulator() {
    await dependenciesReady;
    if (dependencyFailure) throw dependencyFailure;
    // If the user left while dependencies were loading, wait for an explicit return.
    // Do not change the current view when asynchronous loading completes.
    while (current !== 'simulator') await new Promise(resolve => { resumeBoot = resolve; });
    setBootStatus('loading', 'MCDUを読み込んでいます…');
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.id = 'training-simulator-entry';
      script.src = 'app.js';
      script.onload = () => {
        if (document.querySelectorAll('#display > *').length !== 14 || document.querySelectorAll('#l button').length !== 6) {
          reject(new Error('Simulator initialization incomplete'));
          return;
        }
        resolve();
      };
      script.onerror = () => reject(new Error('Simulator script unavailable'));
      document.body.append(script);
    });
  }

  function startMcdu({ historyMode = 'push' } = {}) {
    if (!ready && !bootPromise) {
      launch.setAttribute('aria-busy', 'true');
      label.textContent = 'トレーニングを準備しています…';
      setBootStatus('loading', '必要なデータを準備しています…');
      bootPromise = bootSimulator().then(() => {
        ready = true;
        label.textContent = 'トレーニングを再開';
        launch.removeAttribute('aria-busy');
        setBootStatus('ready', 'トレーニングの準備ができました。');
        root.dispatchEvent(new CustomEvent('training:ready'));
      }).catch(error => {
        bootFailed = true;
        launch.removeAttribute('aria-busy');
        label.textContent = '再読み込みして再試行';
        setBootStatus('failed', 'MCDUを読み込めませんでした。再読み込みして再試行してください。');
        notify(loadMessage.textContent);
        console.error('Training launcher:', error.message);
      });
    }
    // A pending boot is shared, but every Back/Forward or card action still updates the view.
    show('simulator', { historyMode });
    return bootPromise || Promise.resolve();
  }

  document.getElementById('cover-enter').onclick = event => { event.stopPropagation(); show('menu'); };
  cover.addEventListener('click', event => {
    if (!event.target.closest('button,a') && !root.getSelection()?.toString()) show('menu');
  });
  document.getElementById('menu-cover').onclick = () => show('cover');
  document.getElementById('training-home').onclick = () => show('menu');
  launch.onclick = () => bootFailed ? location.reload() : startMcdu();
  loadRetry.onclick = () => location.reload();
  document.querySelectorAll('.training-module[aria-disabled="true"]').forEach(button => {
    button.addEventListener('click', () => notify(button.querySelector('.module-name').textContent + ' は今後実装予定です。'));
  });
  document.getElementById('training-diagram-open').onclick = () => dialog.showModal();
  document.getElementById('training-diagram-close').onclick = () => dialog.close();
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
  root.addEventListener('popstate', event => {
    const view = event.state?.trainingView;
    if (view === 'simulator' && !ready) startMcdu({ historyMode: 'none' });
    else show(views[view] ? view : 'cover', { historyMode: 'none' });
  });

  // A full launch always opens the cover. Returning from background preserves the current session.
  show('cover', { historyMode: 'replace', focus: false });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        cacheStatus.dataset.ready = 'true';
        cacheStatus.querySelector('span').textContent = 'OFFLINE READY';
      }).catch(() => { cacheStatus.querySelector('span').textContent = 'ONLINE SESSION'; });
  }
  root.B737TrainingLauncher = { startMcdu, showMenu: () => show('menu'), get view() { return current; }, get ready() { return ready; } };
})(globalThis);
