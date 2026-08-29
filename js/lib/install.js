// Home-screen installation.
//
// Chrome offers two very different things behind "Add to Home screen": a plain
// bookmark shortcut, which opens in a browser tab, and a real install (a WebAPK),
// which launches standalone. Only the install path honours `display: standalone`.
//
// `beforeinstallprompt` fires only when Chrome considers the app genuinely
// installable, so an in-app button driven by that event is the dependable route -
// and its absence is itself a useful signal.

let deferredPrompt = null;
const listeners = new Set();

// Registered at module load: the event fires early and is not replayed.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();       // suppress Chrome's own mini-infobar
  deferredPrompt = event;
  emit();
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  emit();
});

function emit() {
  for (const fn of listeners) fn();
}

export function onInstallStateChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const canInstall = () => Boolean(deferredPrompt);

/** True when running from the home-screen icon rather than a browser tab. */
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches
  || window.matchMedia('(display-mode: fullscreen)').matches
  || window.navigator.standalone === true;

/** Show the real install dialog. Resolves 'accepted', 'dismissed' or 'unavailable'. */
export async function promptInstall() {
  if (!deferredPrompt) return 'unavailable';
  const prompt = deferredPrompt;
  // The event is single-use. If it is dismissed, Chrome fires a fresh one on a
  // later visit, so there is nothing worth holding on to here.
  deferredPrompt = null;
  emit();
  prompt.prompt();
  const { outcome } = await prompt.userChoice;
  return outcome;
}
