// Home screen: every exercise you track, each with an inline quick-log row so a
// normal session never needs a screen change. Tap the name for the full history.

import { el, render, toast } from '../lib/dom.js';
import { relative } from '../lib/date.js';
import { setHeader, promptText } from '../chrome.js';
import { go } from '../router.js';
import { formatWeight } from '../models.js';
import { canInstall, promptInstall, onInstallStateChange, isStandalone } from '../lib/install.js';
import * as store from '../store.js';

const FIELDS = [
  { key: 'weight', label: 'kg', decimals: true },
  { key: 'reps', label: 'reps' },
  { key: 'sets', label: 'sets' },
];

export function exerciseListView({ outlet }) {
  let query = '';

  // Half-typed values survive the re-render that every save triggers.
  const drafts = new Map();   // exerciseId -> { weight, reps, sets }

  setHeader({
    title: 'GymApp',
    actions: [{ label: 'Settings', icon: '⚙', onClick: () => go('/settings') }],
  });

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
    restoreFocus(focus);
  }

  function exerciseRow(exercise, stat) {
    const last = stat?.last || null;      // last set logged - what the fields prefill from
    const day = stat?.lastDay || null;    // last session as a whole - what the row shows
    const draft = drafts.get(exercise.id) || {};
    const unit = store.state.unit;

    const inputs = {};
    const fields = FIELDS.map(({ key, label, decimals }) => {
      const input = el('input.input.quick-input', {
        type: 'number',
        inputMode: decimals ? 'decimal' : 'numeric',
        step: decimals ? 'any' : '1',
        min: '0',
        'aria-label': `${exercise.name} ${key}`,
        'data-row': exercise.id,
        'data-field': key,
        value: draft[key] ?? '',
        // Placeholder shows last session, so an empty row means "same again".
        placeholder: last ? String(last[key]) : '0',
        oninput: () => {
          drafts.set(exercise.id, Object.fromEntries(
            FIELDS.map(({ key: k }) => [k, inputs[k].value]),
          ));
        },
        onkeydown: (event) => { if (event.key === 'Enter') { event.preventDefault(); save(); } },
      });
      inputs[key] = input;
      return el('label.quick-field', {}, el('span.quick-label', {}, key === 'weight' ? unit : label), input);
    });

    async function save() {
      // Empty fields fall back to the last session: repeating a lift is one tap.
      const values = Object.fromEntries(FIELDS.map(({ key }) => {
        const typed = String(inputs[key].value).trim();
        return [key, typed === '' ? (last ? last[key] : '') : typed];
      }));

      if (FIELDS.some(({ key }) => values[key] === '')) {
        toast('Fill in weight, reps and sets first.');
        inputs.weight.focus();
        return;
      }

      try {
        await store.saveEntry({ exerciseId: exercise.id, ...values });
        // Clear after the save so a failure keeps what was typed, then repaint:
        // the row's own re-render already ran while the draft was still set.
        drafts.delete(exercise.id);
        paintList();
        toast(`${exercise.name}: ${values.weight} ${unit} x ${values.reps} x ${values.sets}`);
      } catch (err) {
        toast(err.message || 'Could not save that.');
      }
    }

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
      el('div.quick-log', {},
        fields,
        el('button.quick-save', {
          type: 'button',
          'aria-label': `Log ${exercise.name}`,
          title: 'Log this set',
          onclick: save,
        }, '✓')));
  }

  /* Re-rendering steals focus mid-typing; remember where the cursor was. */

  function focusedField() {
    const active = document.activeElement;
    if (!active || !active.classList.contains('quick-input')) return null;
    return { row: active.dataset.row, field: active.dataset.field };
  }

  function restoreFocus(focus) {
    if (!focus) return;
    const input = listEl.querySelector(`.quick-input[data-row="${focus.row}"][data-field="${focus.field}"]`);
    input?.focus();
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
