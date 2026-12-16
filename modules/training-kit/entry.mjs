const id = document.body.dataset.module;
try {
  const [{ model }, { mount }] = await Promise.all([import('../' + id + '/model.mjs'), import('./controller.mjs')]);
  if (model.id !== id || !document.querySelector('link[rel=stylesheet]').sheet) throw new Error('Incomplete training module');
  await mount(model);
} catch (error) {
  document.getElementById('module-failure').hidden = false;
  if (parent !== window) parent.postMessage({ channel: 'b737-training-module', id, type: 'failed' }, location.origin);
  console.error(error);
}
