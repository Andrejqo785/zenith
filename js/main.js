/* ============================================================
   ZENITH — entry point
   Boot the app, keep the entry quiet, and surface real failures.
   ============================================================ */

import { App } from './app.js';

function boot() {
  try {
    const app = new App();
    window.zenithApp = app;
    app.init();
  } catch (err) {
    console.error('ZENITH could not begin.', err);
    const tip = document.getElementById('boot-tip');
    if (tip) {
      tip.textContent = 'The sky could not open. Please refresh, or try a modern browser with JavaScript enabled.';
    }
    const line = document.querySelector('.boot-line');
    if (line) line.textContent = 'A small interruption';
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

window.addEventListener('unhandledrejection', (event) => {
  // Audio unlock and optional sharing are allowed to fail quietly.
  const reason = event.reason;
  if (reason?.name === 'AbortError' || reason?.name === 'NotAllowedError') {
    event.preventDefault();
    return;
  }
  console.warn('ZENITH async note:', reason);
});
