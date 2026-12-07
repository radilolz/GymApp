// Home screen: every exercise you track, each with an inline quick-log row so a
// normal session never needs a screen change. Tap the name for the full history.

import { el, render, toast } from '../lib/dom.js';
import { relative } from '../lib/date.js';
import { setHeader, setTabs, promptText } from '../chrome.js';
import { go } from '../router.js';
import { formatWeight } from '../models.js';
import { canInstall, promptInstall, onInstallStateChange, isStandalone } from '../lib/install.js';
import { quickLog, focusedField, restoreFocus } from './quick-log.js';
import * as store from '../store.js';

export function exerciseListView({ outlet }) {
  let query = '';

  // Half-typed values survive the re-render that every save triggers.
  const drafts = new Map();   // exerciseId -> { weight, reps, sets }

  setHeader({
    title: 'GymApp',
    actions: [{ label: 'Settings', icon: '⚙', onClick: () => go('/settings') }],
  });
  setTabs('log');

  const search = el('input.input.search', {
    type: 'search',
    placeholder: 'Search exercises',
    autocomplete: 'off',
    oninput: () => { query = search.value.trim().toLowerCase(); paintList(); },
  });

  const listEl = el('div.exercise-list', {});

  // Only rendered while Chrome says a real install is possible - i.e. never once
  // the app is running from its own icon.
  const installEl = el('div', {});

  function paintInstall() {
    if (!canInstall() || isStandalone()) {
      render(installEl);
      return;
    }
    render(installEl, el('div.install-banner', {},
      el('div.install-copy', {},
        el('strong', {}, 'Install GymApp'),
        el('span.muted', {}, 'Full screen, no address bar, works offline.')),
      el('button.btn.primary', {
        type: 'button',
        onclick: async () => {
          const outcome = await promptInstall();
          if (outcome === 'dismissed') toast('Install cancelled');
        },
      }, 'Install')));
  }

  const addExercise = async () => {
    const name = await promptText({
      title: 'New exercise',
      label: 'Name',
      placeholder: 'Bench press',
      okLabel: 'Create',
    });
    if (!name) return;
    try {
      const exercise = await store.addExercise(name);
      go(`/exercise/${exercise.id}`);
    } catch (err) {
      toast(err.message || 'Could not create that exercise.');
    }
  };

  /** One-tap starter set for a fresh install; every name stays editable. */
  const addStarterSet = async () => {
    try {
      const response = await fetch('data/seed-exercises.json');
      const names = await response.json();
      for (const name of names) {
        try { await store.addExercise(name); } catch { /* already there */ }
      }
      toast(`Added ${names.length} exercises`);
    } catch {
      toast('Could not load the starter list.');
    }
  };

  function paintList() {
    const stats = store.state.stats;
    const matches = store.state.exercises
      .filter((exercise) => !exercise.archived)
      .filter((exercise) => !query || exercise.name.toLowerCase().includes(query))
      .sort(byRecency(stats));

    if (!store.state.exercises.length) {
      render(listEl, el('div.empty', {},
        el('p', {}, 'No exercises yet.'),
        el('p.muted', {}, 'Add your own, or start from a common list.'),
        el('button.btn.block', { type: 'button', onclick: addStarterSet }, 'Add common exercises')));
      return;
    }

    if (!matches.length) {
      render(listEl, el('div.empty', {}, el('p.muted', {}, `Nothing matches "${search.value.trim()}".`)));
      return;
    }

    const focus = focusedField();
    render(listEl, matches.map((exercise) => exerciseRow(exercise, stats[exercise.id])));
    restoreFocus(listEl, focus);
  }

  function exerciseRow(exercise, stat) {
    const last = stat?.last || null;      // last set logged - what the fields prefill from
    const day = stat?.lastDay || null;    // last session as a whole - what the row shows
    const unit = store.state.unit;

    return el('div.exercise-row', {},
      el('button.exercise-head', {
        type: 'button',
        onclick: () => go(`/exercise/${exercise.id}`),
      },
        el('span.exercise-name', {}, exercise.name),
        el('span.exercise-meta', {},
          // The whole last session, however many times it was logged that day.
          day
            ? `${day.uniform ? '' : '~'}${formatWeight(day.weight, unit)} x ${day.reps} x ${day.sets} `
              + `· ${relative(stat.lastDate)}`
            : 'never logged'),
        el('span.chevron', {}, '›')),
      quickLog({ exercise, last, unit, drafts, onSaved: paintList }));
  }

  render(outlet,
    el('div.page', {},
      installEl,
      search,
      el('button.btn.primary.block.add-btn', { type: 'button', onclick: addExercise }, '+  New exercise'),
      listEl));

  paintList();
  paintInstall();

  const unsubscribes = [store.subscribe(paintList), onInstallStateChange(paintInstall)];
  return () => unsubscribes.forEach((off) => off());
}

/** Recently logged first, never-logged last, alphabetical within each. */
const byRecency = (stats) => (a, b) => {
  const dateA = stats[a.id]?.lastDate || '';
  const dateB = stats[b.id]?.lastDate || '';
  if (dateA !== dateB) return dateA < dateB ? 1 : -1;
  return a.name.localeCompare(b.name);
};
