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
  const views = { cover, menu, simulator };
  const offsets = { cover: 0, menu: 0, simulator: 0 };
  let current = 'cover';
  let ready = false;
  let bootPromise = null;
  let toastTimer = null;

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
    root.dispatchEvent(new CustomEvent('training:viewchange', { detail: { view, simulatorInitialized: ready } }));
  }

  function startMcdu({ historyMode = 'push' } = {}) {
    if (ready) { show('simulator', { historyMode }); return Promise.resolve(); }
    if (bootPromise) return bootPromise;
    launch.setAttribute('aria-busy', 'true');
    launch.disabled = true;
    label.textContent = 'トレーニングを準備しています…';
    // Mount visible: ND canvas uses the real layout dimensions during initialization.
    show('simulator', { historyMode });
    bootPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.id = 'training-simulator-entry';
      script.src = 'app.js';
      script.onload = () => {
        if (document.querySelectorAll('#display > *').length !== 14 || document.querySelectorAll('#l button').length !== 6) {
          reject(new Error('Simulator initialization incomplete'));
          return;
        }
        ready = true;
        label.textContent = 'トレーニングを再開';
        launch.disabled = false;
        launch.removeAttribute('aria-busy');
        root.dispatchEvent(new CustomEvent('training:ready'));
        resolve();
      };
      script.onerror = () => reject(new Error('Simulator script unavailable'));
      document.body.append(script);
    }).catch(error => {
      show('menu', { historyMode: 'replace' });
      launch.disabled = false;
      launch.removeAttribute('aria-busy');
      label.textContent = '再読み込みして再試行';
      launch.onclick = () => location.reload();
      notify('MCDUを読み込めませんでした。再読み込みして再試行してください。');
      console.error('Training launcher:', error.message);
    });
    return bootPromise;
  }

  document.getElementById('cover-enter').onclick = event => { event.stopPropagation(); show('menu'); };
  cover.addEventListener('click', event => {
    if (!event.target.closest('button,a') && !root.getSelection()?.toString()) show('menu');
  });
  document.getElementById('menu-cover').onclick = () => show('cover');
  document.getElementById('training-home').onclick = () => show('menu');
  launch.onclick = () => startMcdu();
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
