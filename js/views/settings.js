// Settings: unit, backups, and the big red button.

import { el, render, toast } from '../lib/dom.js';
import { setHeader, setTabs, confirmAction } from '../chrome.js';
import { download, backupFilename, toCSV, readBackup } from '../lib/export.js';
import { requestPersistence, isPersisted, estimate, formatBytes } from '../lib/storage.js';
import { canInstall, promptInstall, isStandalone, onInstallStateChange } from '../lib/install.js';
import * as store from '../store.js';

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export function settingsView({ outlet }) {
  setHeader({ title: 'Settings', back: true });
  setTabs(null);

  const fileInput = el('input', {
    type: 'file',
    accept: 'application/json,.json',
    style: 'display:none',
    onchange: async () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      await restore(file);
    },
  });

  const body = el('div.page', {});
  render(outlet, body);
  paint();

  const unsubscribes = [store.subscribe(paint), onInstallStateChange(paint)];
  return () => unsubscribes.forEach((off) => off());

  function paint() {
    const counts = {
      exercises: store.state.exercises.length,
      entries: Object.values(store.state.stats).reduce((total, stat) => total + stat.count, 0),
    };

    render(body,
      el('section.card', {},
        el('h2', {}, 'Weight unit'),
        el('p.muted', {}, 'Only changes the label - existing numbers are left as they are.'),
        el('div.segmented', {},
          ['kg', 'lb'].map((unit) => el(`button.segment${store.state.unit === unit ? '.active' : ''}`, {
            type: 'button',
            onclick: () => store.setUnit(unit).then(() => toast(`Unit set to ${unit}`)),
          }, unit)))),

      el('section.card', {},
        el('h2', {}, 'Backup'),
        el('p.muted', {},
          `${plural(counts.exercises, 'exercise')}, ${plural(counts.entries, 'entry', 'entries')} `
          + 'stored on this device only. Export now and then.'),
        el('button.btn.block', { type: 'button', onclick: exportJSON }, 'Export backup (.json)'),
        el('button.btn.block', { type: 'button', onclick: exportCSV }, 'Export spreadsheet (.csv)'),
        el('button.btn.block', { type: 'button', onclick: () => fileInput.click() }, 'Restore from backup'),
        fileInput),

      installCard(),

      storageCard(),

      el('section.card', {},
        el('h2', {}, 'Danger zone'),
        el('button.btn.danger.block', { type: 'button', onclick: wipe }, 'Delete all data')),

      el('p.version', {}, 'GymApp - data stays on this device.'));
  }

  /**
   * A home-screen *shortcut* still opens in a browser tab; only a real install
   * runs standalone. This card says which one you are looking at.
   */
  function installCard() {
    if (isStandalone()) {
      return el('section.card', {},
        el('h2', {}, 'App'),
        el('p.muted', {}, 'Running as an installed app - no browser, works offline.'));
    }
    return el('section.card', {},
      el('h2', {}, 'App'),
      el('p.muted', {}, canInstall()
        ? 'Running in a browser tab. Install it to get a full-screen app with its own icon.'
        : 'Running in a browser tab. If Chrome offers no install option, open the site from '
          + 'the address bar (not a home-screen shortcut) and try the ⋮ menu -> Install app.'),
      canInstall() && el('button.btn.primary.block', {
        type: 'button',
        onclick: async () => {
          const outcome = await promptInstall();
          if (outcome === 'dismissed') toast('Install cancelled');
        },
      }, 'Install app'));
  }

  /** Filled in asynchronously - the storage APIs are promise-based. */
  function storageCard() {
    const status = el('p.muted', {}, 'Checking device storage...');
    const actions = el('div', {});

    (async () => {
      const [persisted, space] = await Promise.all([isPersisted(), estimate()]);
      const used = space ? formatBytes(space.usage) : 'unknown size';
      status.textContent = persisted
        ? `Stored on this device (${used}), protected from automatic cleanup.`
        : `Stored on this device (${used}). Android may clear it if storage runs low.`;
      if (persisted) return;
      render(actions, el('button.btn.block', {
        type: 'button',
        onclick: async () => {
          const granted = await requestPersistence();
          toast(granted ? 'Storage protected' : 'Chrome declined - install the app to the home screen first');
          if (granted) paint();
        },
      }, 'Protect from cleanup'));
    })();

    return el('section.card', {}, el('h2', {}, 'Storage'), status, actions);
  }

  async function exportJSON() {
    download(backupFilename('json'), JSON.stringify(await store.exportAll(), null, 2));
    toast('Backup exported');
  }

  async function exportCSV() {
    download(backupFilename('csv'), toCSV(await store.exportAll()), 'text/csv');
    toast('Spreadsheet exported');
  }

  async function restore(file) {
    let backup;
    try {
      backup = await readBackup(file);
    } catch (err) {
      toast(err.message || 'Could not read that file.');
      return;
    }
    const ok = await confirmAction({
      title: 'Replace everything?',
      body: `This wipes what is on the phone now and restores ${backup.exercises.length} exercises `
        + `and ${backup.entries.length} entries from the file.`,
      okLabel: 'Restore',
      danger: true,
    });
    if (!ok) return;
    const result = await store.importAll(backup);
    toast(`Restored ${result.entries} entries`);
  }

  async function wipe() {
    const ok = await confirmAction({
      title: 'Delete all data?',
      body: 'Every exercise and every logged session is removed. Export a backup first if you are unsure.',
      okLabel: 'Delete everything',
      danger: true,
    });
    if (!ok) return;
    await store.wipe();
    toast('All data deleted');
  }
}
