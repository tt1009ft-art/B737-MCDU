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
  const offsets = { cover: 0, menu: 0, simulator: 0, hydraulic: 0 };
  const hydraulic = document.getElementById('training-hydraulic');
  const hydraulicCard = hydraulic && document.querySelector('[data-module="hydraulic-power"]');
  if (hydraulic) views.hydraulic = hydraulic;
  const systems = document.getElementById('training-systems');
  const systemEntries = new Map();
  if (systems) {
    for (const card of document.querySelectorAll('[data-training-entry]')) {
      const id = card.dataset.trainingEntry;
      systemEntries.set(id, { id, card, name: card.querySelector('.module-name').textContent, state: 'new', frame: null });
    }
    const cards = document.querySelectorAll('#training-menu .training-module, #launch-mcdu');
    const future = [...cards].filter(card => card.getAttribute('aria-disabled') === 'true').length;
    document.querySelector('.module-count strong').textContent = String(cards.length - future).padStart(2, '0');
    const caption = document.querySelector('.module-count span');
    caption.textContent = 'ACTIVE MODULES';
    if (future) caption.append(document.createElement('br'), String(future).padStart(2, '0') + ' COMING SOON');
  }
  let hydraulicFrame = null;
  let hydraulicTimer;
  let hydraulicGeneration = 0;
  let current = 'cover';
  let unlocked = false;
  const access = root.B737TrainingAccess;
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
    if (!views[view] && !systemEntries.has(view)) return;
    if (view === 'cover') {
      unlocked = false;
      access.close();
    } else if (!unlocked) {
      return;
    }
    if (dialog.open) dialog.close();
    const previous = current;
    if (view !== previous) offsets[previous] = root.scrollY;
    const previousSystem = systemEntries.get(previous);
    const system = systemEntries.get(view);
    if (previousSystem && previous !== view) messageSystem(previousSystem, 'deactivate');
    current = view;
    for (const [name, element] of Object.entries(views)) {
      const active = name === view;
      element.hidden = !active;
      element.inert = !active;
      element.setAttribute('aria-hidden', String(!active));
    }
    if (systems) {
      systems.hidden = !system;
      systems.inert = !system;
      systems.setAttribute('aria-hidden', String(!system));
      reflectSystem(system);
    }
    document.body.dataset.trainingView = view;
    document.querySelector('meta[name="theme-color"]').content = view === 'menu' ? '#eff3f4' : view === 'simulator' ? '#111315' : view === 'hydraulic' ? '#101b22' : '#081b2a';
    if (historyMode !== 'none') {
      try { history[historyMode === 'replace' ? 'replaceState' : 'pushState']({ trainingView: view }, ''); } catch (_) { /* Local file previews may restrict History. */ }
    }
    root.scrollTo(0, offsets[view] ?? 0);
    if (focus) {
      const defaultTarget = { cover: 'cover-enter', menu: 'training-menu-title', simulator: 'training-home', hydraulic: 'hydraulic-launch-title' }[view];
      const target = view === 'menu' && (previous === 'hydraulic' || previousSystem) ? previousSystem?.card ?? hydraulicCard :
        system ? document.getElementById('systems-load-title') : document.getElementById(defaultTarget);
      target.focus({ preventScroll: true });
    }
    if (previous === 'hydraulic' && view !== previous) messageHydraulic('deactivate');
    if (view === 'hydraulic' && hydraulic.dataset.bootState === 'ready') messageHydraulic('activate');
    if (system?.state === 'ready') messageSystem(system, 'activate');
    if (view === 'simulator' && resumeBoot) { const resume = resumeBoot; resumeBoot = null; resume(); }
    root.dispatchEvent(new CustomEvent('training:viewchange', { detail: { view, simulatorInitialized: ready } }));
  }

  function navigate(view, options = {}) {
    if (view !== 'cover' && !unlocked) {
      return access.request(() => {
        unlocked = true;
        navigate(view, options);
      }, () => show('cover', { historyMode: 'replace' }));
    }
    if (view === 'simulator') return startMcdu(options);
    if (view === 'hydraulic') return startHydraulic(options);
    if (systemEntries.has(view)) return startSystem(systemEntries.get(view), options.historyMode, options.retry);
    show(view, options);
  }

  function messageHydraulic(type) {
    hydraulicFrame?.contentWindow?.postMessage({ channel: 'b737-ata29', type }, location.origin);
  }

  function hydraulicStatus(state, message) {
    hydraulic.dataset.bootState = state;
    document.getElementById('hydraulic-launch-status').hidden = state === 'ready';
    document.getElementById('hydraulic-launch-message').textContent = message;
    document.getElementById('hydraulic-retry').hidden = state !== 'failed';
    if (hydraulicFrame) hydraulicFrame.hidden = state !== 'ready';
  }

  function failHydraulic(generation) {
    if (generation !== hydraulicGeneration || hydraulic.dataset.bootState !== 'loading') return;
    clearTimeout(hydraulicTimer);
    hydraulicStatus('failed', '油圧モジュールを読み込めませんでした。');
    if (current === 'hydraulic') document.getElementById('hydraulic-retry').focus({ preventScroll: true });
  }

  function startHydraulic({ historyMode = 'push', retry = false } = {}) {
    if (current !== 'hydraulic' || historyMode === 'none') show('hydraulic', { historyMode });
    if (hydraulicFrame && !retry) return;
    clearTimeout(hydraulicTimer);
    const generation = ++hydraulicGeneration;
    const frame = document.createElement('iframe');
    frame.title = 'ATA 29 Hydraulic Power';
    frame.src = 'modules/hydraulic-power/index.html';
    frame.onerror = () => failHydraulic(generation);
    hydraulicFrame = frame;
    hydraulicStatus('loading', '油圧モジュールを読み込んでいます…');
    document.getElementById('hydraulic-frame-slot').replaceChildren(frame);
    hydraulicTimer = setTimeout(() => failHydraulic(generation), 10000);
  }

  if (hydraulic) {
    hydraulicCard.onclick = () => navigate('hydraulic');
    document.getElementById('hydraulic-retry').onclick = () => navigate('hydraulic', { retry: true });
    document.getElementById('hydraulic-home').onclick = () => show('menu');
    root.addEventListener('message', event => {
      if (event.origin !== location.origin || !hydraulicFrame || event.source !== hydraulicFrame.contentWindow ||
          event.data?.channel !== 'b737-ata29') return;
      if (event.data.type === 'ready' && hydraulic.dataset.bootState === 'loading') {
        clearTimeout(hydraulicTimer);
        hydraulicStatus('ready', '');
        if (current === 'hydraulic') messageHydraulic('activate');
      }
      if (event.data.type === 'failed') failHydraulic(hydraulicGeneration);
      if (event.data.type === 'request-menu' && current === 'hydraulic') show('menu');
    });
  }

  function messageSystem(entry, type) {
    entry.frame?.contentWindow?.postMessage({ channel: 'b737-training-module', id: entry.id, type }, location.origin);
  }

  function reflectSystem(entry) {
    for (const item of systemEntries.values()) if (item.frame) item.frame.hidden = item !== entry || item.state !== 'ready';
    if (!entry) return;
    systems.dataset.module = entry.id;
    systems.dataset.bootState = entry.state;
    document.getElementById('systems-load-status').hidden = entry.state === 'ready';
    document.getElementById('systems-load-title').textContent = entry.name;
    document.getElementById('systems-retry').hidden = entry.state !== 'failed';
    document.getElementById('systems-load-message').textContent = entry.state === 'failed' ? '教材を読み込めませんでした。' : '教材を読み込んでいます…';
  }

  function settleSystem(entry, frame, state) {
    // The current frame identifies the generation, including delayed messages from a failed load.
    if (entry.frame !== frame || entry.state !== 'loading') return;
    clearTimeout(entry.timer);
    entry.state = state;
    if (current !== entry.id) return;
    reflectSystem(entry);
    if (state === 'ready') messageSystem(entry, 'activate');
    else document.getElementById('systems-retry').focus({ preventScroll: true });
  }

  function startSystem(entry, historyMode = 'push', retry = false) {
    if (current !== entry.id || historyMode === 'none') show(entry.id, { historyMode });
    if (entry.frame && !retry) return;
    clearTimeout(entry.timer);
    entry.frame?.remove();
    const frame = document.createElement('iframe');
    entry.frame = frame;
    entry.state = 'loading';
    frame.title = entry.name;
    frame.src = 'modules/' + entry.id + '/index.html';
    frame.dataset.module = entry.id;
    frame.onerror = () => settleSystem(entry, frame, 'failed');
    reflectSystem(entry);
    document.getElementById('systems-frames').append(frame);
    entry.timer = setTimeout(() => settleSystem(entry, frame, 'failed'), 10000);
  }

  if (systems) {
    for (const entry of systemEntries.values()) entry.card.onclick = () => navigate(entry.id);
    document.getElementById('systems-home').onclick = () => show('menu');
    document.getElementById('systems-retry').onclick = () => {
      const entry = systemEntries.get(current);
      if (entry?.state === 'failed') navigate(entry.id, { retry: true });
    };
    root.addEventListener('message', event => {
      if (event.origin !== location.origin || event.data?.channel !== 'b737-training-module') return;
      const entry = systemEntries.get(event.data.id);
      if (!entry?.frame || event.source !== entry.frame.contentWindow) return;
      if (event.data.type === 'ready' || event.data.type === 'failed') settleSystem(entry, entry.frame, event.data.type);
      if (event.data.type === 'request-menu' && current === entry.id) show('menu');
    });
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
        if (simulator.dataset.appInitialized !== 'true' || document.querySelectorAll('#display > *').length !== 14 || document.querySelectorAll('#l button').length !== 6 || document.querySelectorAll('#r button').length !== 6) {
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

  const showMenu = () => navigate('menu');
  document.getElementById('cover-enter').onclick = showMenu;
  const coverUpdate = document.getElementById('cover-update');
  coverUpdate.onclick = async () => {
    coverUpdate.disabled = true;
    coverUpdate.setAttribute('aria-busy', 'true');
    notify('最新版を確認しています。');
    try {
      const version = await root.B737PwaUpdate.update();
      if (current === 'cover') {
        location.reload();
        return;
      }
      notify('Ver.' + version + ' を取得しました。表紙から再読み込みできます。');
    } catch (_) {
      notify('更新を確認できませんでした。通信できる状態でもう一度お試しください。');
    }
    coverUpdate.disabled = false;
    coverUpdate.removeAttribute('aria-busy');
  };
  cover.addEventListener('click', event => {
    if (!event.target.closest('button,a') && !root.getSelection()?.toString()) showMenu();
  });
  document.getElementById('menu-cover').onclick = () => show('cover');
  document.getElementById('training-home').onclick = () => show('menu');
  launch.onclick = () => bootFailed ? location.reload() : navigate('simulator');
  loadRetry.onclick = () => location.reload();
  document.querySelectorAll('.training-module[aria-disabled="true"]').forEach(button => {
    button.addEventListener('click', () => notify(button.querySelector('.module-name').textContent + ' は今後実装予定です。'));
  });
  document.getElementById('training-diagram-open').onclick = () => { if (unlocked) dialog.showModal(); };
  document.getElementById('training-diagram-close').onclick = () => dialog.close();
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
  root.addEventListener('popstate', event => {
    const view = event.state?.trainingView;
    navigate(views[view] || systemEntries.has(view) ? view : 'cover', { historyMode: 'none' });
  });
  root.addEventListener('pagehide', event => {
    if (event.persisted) show('cover', { historyMode: 'none', focus: false });
  });

  // Restore a timed exam on reload. The other modules retain the existing cover entry.
  const directMenu = Boolean(location.search && new URLSearchParams(location.search).get('training') === 'menu');
  const exam = history.state?.trainingView === 'cbt-examination' && systemEntries.get('cbt-examination');
  show('cover', { historyMode: exam ? 'none' : 'replace', focus: false });
  if (directMenu) {
    const url = new URL(location.href);
    url.searchParams.delete('training');
    try { history.replaceState({ trainingView: 'cover' }, '', url.href); } catch (_) { /* Local preview restriction. */ }
    navigate('menu', { historyMode: 'replace' });
  } else if (exam) {
    navigate(exam.id, { historyMode: 'none' });
  }
  // The shell owns offline status even before app.js is loaded.
  // navigator.serviceWorker.ready alone can describe an old active release.
  const cacheText = document.getElementById('offline');
  function showCache(state, title, details, usable = false) {
    cacheStatus.dataset.state = state;
    cacheStatus.dataset.ready = String(usable);
    cacheStatus.querySelector('span').textContent = title;
    cacheText.textContent = details;
  }

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const workers = navigator.serviceWorker;
    const { cacheStatus: probe, isComplete } = root.B737PwaUpdate;
    const expectedVersion = document.querySelector('meta[name="training-app-version"]').content;
    let registration = null, generation = 0, registrationFailed = false;
    const watched = new Set();
    const inspect = async () => {
      const token = ++generation;
      const controller = workers.controller;
      const report = await probe(controller);
      // An older check must not overwrite a newer worker state.
      if (token !== generation || controller !== workers.controller) return;
      const ready = isComplete(report, expectedVersion);
      const waiting = !!registration?.waiting;
      const installing = !!registration?.installing && registration.installing.state !== 'redundant';
      if (ready) {
        showCache(waiting ? 'update-waiting' : 'ready',
          waiting ? 'UPDATE WAITING' : 'OFFLINE READY',
          waiting ? 'Offline cache ready — update waiting; close other simulator tabs before reopening.' : 'Offline cache ready', true);
      } else if (waiting) {
        showCache('update-waiting', 'UPDATE WAITING', 'New cache is waiting for existing simulator tabs to close.');
      } else if (installing || !registration && !registrationFailed) {
        showCache('preparing', 'CACHE PREPARING', 'Preparing offline cache…');
      } else if (controller && report && report.version !== expectedVersion) {
        showCache('reload', 'RELOAD REQUIRED', 'The controlling offline cache belongs to another release. Reopen online.');
      } else {
        showCache('unverified', 'ONLINE SESSION', 'Offline cache not verified — keep the connection until OFFLINE READY.');
      }
    };
    const watch = worker => {
      if (!worker || watched.has(worker)) return;
      watched.add(worker);
      worker.addEventListener('statechange', () => { watch(registration?.waiting); watch(registration?.active); inspect(); });
    };
    workers.addEventListener('controllerchange', inspect);
    root.addEventListener('online', inspect);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') inspect(); });
    showCache('preparing', 'CACHE PREPARING', 'Preparing offline cache…');
    inspect();
    workers.register('./sw.js', { updateViaCache: 'none' }).then(result => {
      registration = result;
      const update = () => { watch(registration.installing); watch(registration.waiting); watch(registration.active); inspect(); };
      registration.addEventListener('updatefound', update);
      update();
    }).catch(() => { registrationFailed = true; inspect(); });
  } else {
    showCache('unavailable', 'ONLINE SESSION', 'Local preview — PWA requires HTTPS hosting');
  }
  root.B737TrainingLauncher = {
    startMcdu: options => navigate('simulator', options),
    showMenu,
    allowsFrame: frame => unlocked && (frame === hydraulicFrame || [...systemEntries.values()].some(entry => entry.frame === frame)),
    get view() { return current; },
    get ready() { return ready; }
  };
})(globalThis);
