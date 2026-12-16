// The browser-only password has been retired. Never collect credentials on Pages.
(() => {
  'use strict';
  const next = 'https://b737-training-jhp.upperpig64.chatgpt.site/';
  if (location.hostname === 'tt1009ft-art.github.io' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/B737-MCDU/sw.js', { updateViaCache: 'none' }).catch(() => {});
  }
  location.replace(next);
})();
