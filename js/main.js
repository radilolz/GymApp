// Entry point: boot storage, register the routes, start the router.

import { route, start } from './router.js';
import * as store from './store.js';
import { el, render, toast } from './lib/dom.js';
import { requestPersistence } from './lib/storage.js';
import { exerciseListView } from './views/exercise-list.js';
import { programView } from './views/program.js';
import { exerciseDetailView } from './views/exercise-detail.js';
import { settingsView } from './views/settings.js';

route('/', exerciseListView);
route('/program', programView);
route('/exercise/:id', exerciseDetailView);
route('/settings', settingsView);

const outlet = document.getElementById('app');

try {
  await store.init();
  start(outlet);
} catch (err) {
  console.error('Startup failed:', err);
  render(outlet, el('div.page', {},
    el('div.empty', {},
      el('p', {}, 'Could not open the local database.'),
      el('p.muted', {}, 'Private browsing blocks storage. Open the app in a normal tab.'))));
}

// Ask the browser not to evict the training log when the phone runs low on space.
requestPersistence();

// A page that already has a controller is one where an *older* worker is running,
// so a newly activated one is a genuine update rather than the first install.
const hadController = Boolean(navigator.serviceWorker?.controller);

// Offline support. Only meaningful when served over http(s), not file://.
// Registered immediately: top-level await above can push us past the load event.
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js')
    .then(watchForUpdates)
    .catch((err) => console.warn('SW registration failed:', err));
}

/**
 * Pick up a new deploy without the user clearing anything: when a replacement
 * service worker takes over, reload once so every module comes from the new cache.
 */
function watchForUpdates(registration) {
  let reloading = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // The first-ever worker claims an uncontrolled page; nothing to swap out there.
    if (reloading || !hadController) return;
    reloading = true;
    location.reload();
  });

  registration.addEventListener('updatefound', () => {
    const incoming = registration.installing;
    if (!incoming || !hadController) return;
    incoming.addEventListener('statechange', () => {
      if (incoming.state === 'installed') toast('Update downloaded - restarting');
    });
  });

  // Check on launch, and again whenever the app comes back to the foreground.
  registration.update().catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => {});
  });
}
