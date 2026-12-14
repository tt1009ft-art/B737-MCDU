export const tabIds = ['overview', 'panel', 'schematic', 'structure', 'exercise', 'references'];

function localCheckpoint(storage, key) {
  return {
    read: () => storage().getItem(key),
    commit(expected, value, replace) {
      const target = storage();
      if (!replace && target.getItem(key) !== expected) return false;
      target.setItem(key, value);
      return true;
    }
  };
}

export async function indexedCheckpoint(provider, { name, store, record }) {
  const db = await new Promise((resolve, reject) => {
    const req = provider.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(store);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Checkpoint database is blocked'));
    req.onsuccess = () => resolve(req.result);
  });
  db.onversionchange = () => db.close();
  function transact(mode, execute) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(store, mode);
      let result;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
      transaction.oncomplete = () => resolve(result);
      const table = transaction.objectStore(store);
      const request = table.get(record);
      request.onsuccess = () => { result = execute(table, request.result ?? null); };
    });
  }
  return {
    read: () => transact('readonly', (_, value) => value),
    commit: (expected, value, replace) => transact('readwrite', (table, current) => {
      if (!replace && current !== expected) return false;
      table.put(value, record);
      return true;
    })
  };
}

export async function openSession(model, storage, indexed = () => indexedDB) {
  const key = model.key ?? 'b737.training.' + model.id + '.v1';
  const contentVersion = model.contentVersion ?? 2;
  const fresh = () => ({ schemaVersion: 1, contentVersion, free: model.create(), exercise: null,
    scenario: null, completed: [], tab: model.initialTab ?? 'overview', node: 0 });
  let session = fresh();
  let previous = null;
  let status = '';
  let protect = false;
  let adapter;
  let canWrite = true;
  let hadSavedRecord = false;
  let migrateLocal = false;
  let queue = Promise.resolve();
  function normalize(state) {
    for (const id of Object.keys(state.held ?? {})) {
      if (model.actions.get(id)?.held) model.act(state, id, false);
    }
    state.held = {};
    model.refresh?.(state);
  }
  try {
    adapter = model.database ? await indexedCheckpoint(indexed(), model.database) : localCheckpoint(storage, key);
    previous = await adapter.read();
    let raw = previous;
    if (raw === null && model.database?.migrateLocal) {
      try { raw = storage().getItem(key); } catch { /* IndexedDB remains available. */ }
      migrateLocal = raw !== null;
    }
    hadSavedRecord = raw !== null;
    if (hadSavedRecord) {
      const saved = JSON.parse(raw);
      const known = id => model.exercises.some(e => e.id === id);
      if (saved?.schemaVersion === 1 && saved.contentVersion === 1) {
        for (const state of [saved.free, saved.exercise]) {
          if (!state) continue;
          for (const key of ['fields', 'memory']) {
            const group = state[key];
            if (!group || typeof group !== 'object' || Array.isArray(group)) continue;
            for (const [name, value] of Object.entries(model.legacyDefaults?.[key] ?? {})) {
              if (!Object.hasOwn(group, name)) group[name] = structuredClone(value);
            }
          }
        }
        saved.contentVersion = 2;
      }
      if (saved?.schemaVersion === 1 && saved.contentVersion === 2 && contentVersion !== 2) {
        model.migrateCheckpoint?.(saved);
      }
      if (saved?.schemaVersion !== 1 || saved.contentVersion !== contentVersion || !model.validState(saved.free) ||
          !tabIds.includes(saved.tab) || !Number.isInteger(saved.node) || saved.node < 0 || saved.node >= model.nodes.length ||
          (saved.tab === 'structure' && !model.mountStructure) ||
          !Array.isArray(saved.completed) || !saved.completed.every(known) ||
          (saved.scenario !== null && (!known(saved.scenario) || !model.validState(saved.exercise)))) {
        throw new SyntaxError('Invalid checkpoint');
      }
      normalize(saved.free);
      if (saved.scenario) normalize(saved.exercise);
      session = saved;
    }
  } catch {
    protect = hadSavedRecord;
    canWrite = Boolean(adapter);
    status = protect ? '保存データを保護中・一時利用' : '保存不可・一時利用';
  }

  const encode = () => {
    const copy = structuredClone(session);
    copy.free.held = {};
    if (copy.exercise) copy.exercise.held = {};
    if (model.refresh) {
      delete copy.free.derived;
      if (copy.exercise) delete copy.exercise.derived;
    }
    return JSON.stringify(copy);
  };
  function save(replace = false) {
    if (!canWrite) return Promise.resolve();
    const value = encode();
    const write = async () => {
      if (protect && !replace) return;
      try {
        if (value === previous && !replace) return;
        if (!await adapter.commit(previous, value, replace && !model.database?.migrateLocal)) {
          protect = true;
          status = '別画面の保存を保護中・一時利用';
          return;
        }
        protect = false;
        previous = value;
        status = '';
      } catch { status = '保存不可・一時利用'; }
    };
    queue = queue.then(write);
    return queue;
  }
  if (migrateLocal && !protect) await save();
  return {
    key,
    get state() { return session.scenario ? session.exercise : session.free; },
    get data() { return session; },
    get status() { return status; },
    save,
    reset() { session = fresh(); return save(true); }
  };
}
