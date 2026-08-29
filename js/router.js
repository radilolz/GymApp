// Hash routing. Routes are matched in order; ':param' captures one segment.
//
//   #/                     exercise list
//   #/exercise/:id         log + history for one exercise
//   #/settings             backup, unit, wipe

const routes = [];
let outlet = null;
let current = null;

export function route(pattern, view) {
  routes.push({ matcher: toMatcher(pattern), view, pattern });
}

function toMatcher(pattern) {
  const names = [];
  const source = pattern
    .split('/')
    .map((segment) => {
      if (!segment.startsWith(':')) return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      names.push(segment.slice(1));
      return '([^/]+)';
    })
    .join('/');
  const regex = new RegExp(`^${source}$`);
  return (path) => {
    const match = regex.exec(path);
    if (!match) return null;
    return Object.fromEntries(names.map((name, i) => [name, decodeURIComponent(match[i + 1])]));
  };
}

export function start(target) {
  outlet = target;
  window.addEventListener('hashchange', resolve);
  resolve();
}

export const path = () => (location.hash.replace(/^#/, '') || '/');

export function go(to, { replace = false } = {}) {
  const hash = `#${to}`;
  if (location.hash === hash) return resolve();
  if (replace) location.replace(hash);
  else location.hash = hash;
}

export const back = () => (history.length > 1 ? history.back() : go('/'));

async function resolve() {
  const here = path();
  for (const { matcher, view } of routes) {
    const params = matcher(here);
    if (!params) continue;
    if (current && current.teardown) current.teardown();
    current = { view, params, teardown: null };
    outlet.scrollTop = 0;
    window.scrollTo(0, 0);
    try {
      const teardown = await view({ params, outlet });
      if (current.view === view) current.teardown = typeof teardown === 'function' ? teardown : null;
    } catch (err) {
      console.error('Route failed:', here, err);
      outlet.replaceChildren();
      const message = document.createElement('p');
      message.className = 'error-page';
      message.textContent = err && err.message ? err.message : 'Something went wrong.';
      outlet.append(message);
    }
    return;
  }
  go('/', { replace: true });
}

/** Re-run the current route (after a mutation that changed what it shows). */
export const reload = () => resolve();
