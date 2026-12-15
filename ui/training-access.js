(function (root) {
  'use strict';
  const script = document.currentScript;
  const home = new URL('../', script.src);
  const entry = script.dataset.entry;

  function startLesson() {
    document.body.removeAttribute('data-access-pending');
    const main = document.createElement('script');
    if (entry.endsWith('.mjs')) main.type = 'module';
    main.src = entry;
    document.head.append(main);
  }

  // Only frames created by an unlocked launcher inherit its access.
  if (entry && root.frameElement && parent.B737TrainingLauncher?.allowsFrame(root.frameElement)) {
    startLesson();
    return;
  }

  const key = 'b737.training.access:' + home.pathname;
  const limit = 3;
  const lockMs = 60_000;
  const salt = Uint8Array.from(atob('PFM5LyXOTWg2Ak/7w7XDTw=='), c => c.charCodeAt(0));
  const verifier = 'CXPSlffvsyRwYuhKdT70JuZFB9Vqeu30AyP1laxZA4k=';

  async function matches(value) {
    const input = await crypto.subtle.importKey('raw', new TextEncoder().encode(value), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({
      name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600_000
    }, input, 256);
    return btoa(String.fromCharCode(...new Uint8Array(bits))) === verifier;
  }

  function attempts() {
    const record = JSON.parse(localStorage.getItem(key));
    if (!record || (record.until && record.until <= Date.now())) return { failures: 0, until: 0 };
    return record;
  }

  // Recheck after the asynchronous verification, inside the same lock for every tab.
  function recordResult(valid) {
    const state = attempts();
    if (state.until) return false;
    if (valid) {
      localStorage.removeItem(key);
      return true;
    }
    state.failures++;
    if (state.failures >= limit) state.until = Date.now() + lockMs;
    localStorage.setItem(key, JSON.stringify(state));
    return false;
  }

  const dialog = document.createElement('dialog');
  dialog.id = 'training-access';
  dialog.lang = 'ja';
  dialog.setAttribute('aria-labelledby', 'access-title');
  dialog.innerHTML = `
    <form method="dialog">
      <h2 id="access-title">パスワードを入力</h2>
      <input id="access-password" type="password" required autofocus autocomplete="current-password"
        autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go"
        aria-label="パスワード" aria-describedby="access-status">
      <p id="access-status" role="status"></p>
      <div class="access-actions">
        <button type="button" id="access-cancel">表紙に戻る</button>
        <button type="submit" id="access-submit">開く</button>
      </div>
    </form>`;
  const field = dialog.querySelector('input');
  const status = dialog.querySelector('p');
  const submit = dialog.querySelector('#access-submit');
  const cancel = dialog.querySelector('#access-cancel');
  let active;
  let timer;
  let busy = false;

  function disable(disabled) {
    field.disabled = disabled;
    submit.disabled = disabled;
  }

  function unavailable() {
    field.value = '';
    disable(true);
    status.textContent = '認証を開始できません。安全な接続とブラウザーの保存設定を確認してください。';
  }

  function refresh() {
    clearTimeout(timer);
    if (!active) return;
    try {
      if (!root.crypto?.subtle) return unavailable();
      const { failures, until } = attempts();
      disable(busy || !!until);
      if (until) {
        field.value = '';
        const remaining = Math.max(1, until - Date.now());
        status.textContent = '3回間違えました。あと' + Math.ceil(remaining / 1000) + '秒で入力できます。';
        timer = setTimeout(refresh, Math.min(remaining, 1000));
      } else if (busy) {
        status.textContent = '確認中…';
      } else {
        status.textContent = failures
          ? 'パスワードが違います。あと' + (limit - failures) + '回入力できます。'
          : '3回連続で間違えると、1分間入力できません。';
      }
    } catch {
      unavailable();
    }
  }

  function close() {
    clearTimeout(timer);
    active = null;
    field.value = '';
    dialog.close();
  }

  function dismiss() {
    const onCancel = active?.onCancel;
    close();
    onCancel?.();
  }

  function request(onSuccess, onCancel) {
    if (!dialog.isConnected) document.body.append(dialog);
    active = { onSuccess, onCancel };
    field.value = '';
    refresh();
    if (!dialog.open) dialog.showModal();
    if (!field.disabled) field.focus();
  }

  cancel.onclick = dismiss;
  dialog.oncancel = event => { event.preventDefault(); dismiss(); };
  dialog.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    if (!active || busy || field.disabled || !field.value) return;
    const pending = active;
    let granted;
    try {
      if (attempts().until) return refresh();
      busy = true;
      const check = matches(field.value);
      field.value = '';
      refresh();
      const valid = await check;
      const commit = () => recordResult(valid);
      granted = navigator.locks ? await navigator.locks.request(key, commit) : commit();
    } catch {
      unavailable();
      return;
    } finally {
      busy = false;
      if (active !== pending) refresh();
    }
    if (active !== pending) return;
    if (granted) {
      close();
      pending.onSuccess();
    } else {
      refresh();
      if (!field.disabled) field.focus();
    }
  };

  root.addEventListener('storage', event => {
    if (event.key === key || event.key === null) refresh();
  });
  document.addEventListener('visibilitychange', refresh);
  root.addEventListener('pageshow', refresh);

  if (!entry) {
    root.B737TrainingAccess = { request, close };
    return;
  }

  const returnHome = () => location.replace(home.href);
  request(startLesson, returnHome);
  root.addEventListener('pagehide', event => {
    if (event.persisted && !active) {
      document.body.setAttribute('data-access-pending', '');
      request(() => document.body.removeAttribute('data-access-pending'), returnHome);
    }
  });
})(globalThis);
