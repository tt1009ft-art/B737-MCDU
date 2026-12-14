import { emptyExamData, updateExam } from './exam-engine.mjs';

export async function openExamStorage(provider = indexedDB, clock = Date.now) {
  const database = await new Promise((resolve, reject) => {
    const request = provider.open('b737-training-cbt', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('exam');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('別のタブで開いている試験データを確認してください。'));
    request.onsuccess = () => resolve(request.result);
  });
  database.onversionchange = () => database.close();
  function operation(command) {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction('exam', command ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('exam');
      const request = store.get('state');
      let state, failure;
      transaction.onabort = () => reject(failure ?? transaction.error);
      transaction.oncomplete = () => resolve(state);
      request.onsuccess = () => {
        try {
          state = request.result ?? emptyExamData();
          if (state.schema !== 1 || !Array.isArray(state.history) || !state.screen || (state.active && !Array.isArray(state.active.questions))) {
            throw new Error('保存形式を読み込めません。');
          }
          if (command && updateExam(state, command, clock())) store.put(state, 'state');
        } catch (error) { failure = error; transaction.abort(); }
      };
    });
  }
  return { read: () => operation(null), apply: command => operation(command), close: () => database.close() };
}
