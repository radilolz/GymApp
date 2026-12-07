// One exercise: log a session at the top, full history underneath.

import { el, render, toast } from '../lib/dom.js';
import { setHeader, setTabs, promptText, confirmAction, chooseAction } from '../chrome.js';
import { go, back } from '../router.js';
import { formatWeight, aggregate } from '../models.js';
import { formatShort, groupByDate } from '../lib/date.js';
import * as store from '../store.js';
import { entryForm } from './log-entry-form.js';
import { historyList } from './history.js';

export async function exerciseDetailView({ params, outlet }) {
  const exercise = await store.getExercise(params.id);
  if (!exercise) {
    go('/', { replace: true });
    return null;
  }

  let editing = null;   // entry currently being edited, if any
  let adding = false;   // backfilling a session from the options menu

  // Which day/entry rows are expanded. Owned here so a repaint does not collapse them.
  const openDays = new Set();
  const openEntries = new Set();

  const body = el('div.page', {});
  render(outlet, body);

  setTabs(null);
  header(exercise);
  await paint();

  return store.subscribe(() => { paint(); });

  /* ---------- rendering ---------- */

  async function paint() {
    const entries = await store.listEntries(exercise.id);
    const unit = store.state.unit;

    render(body,
      summary(entries, unit),
      // Day-to-day logging lives on the home screen; the form only appears when you
      // ask to fix a row or backfill a session you forgot.
      editor(entries, unit),
      historyList({
        entries,
        unit,
        openDays,
        openEntries,
        onToggle: () => paint(),
        onEdit: (entry) => { editing = entry; adding = false; repaintToForm(); },
        onDelete: (entry) => removeEntry(entry),
      }));
  }

  function editor(entries, unit) {
    if (!editing && !adding) return null;
    return el('section.card.editor', {},
      el('h2', {}, editing ? `Edit ${formatShort(editing.date)}` : 'Add a past session'),
      entryForm({
        exerciseId: exercise.id,
        unit,
        entry: editing,
        previous: editing ? null : entries[0] || null,
        onSaved: () => { editing = null; adding = false; },
        onCancel: () => { editing = null; adding = false; paint(); },
      }));
  }

  /** Re-render, then put the form where the thumb already is. */
  function repaintToForm() {
    paint().then(() => body.querySelector('.editor')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }

  function summary(entries, unit) {
    if (!entries.length) return null;

    const days = groupByDate(entries).map(({ date, entries: rows }) => ({ date, ...aggregate(rows) }));
    const last = days[0];
    const heaviest = entries.reduce((a, b) => (b.weight > a.weight ? b : a));
    const best = days.reduce((a, b) => (b.volume > a.volume ? b : a));

    return el('section.summary', {},
      stat('Last session',
        // '~' whenever the sets differed, so an average is never read as a real lift.
        `${last.uniform ? '' : '~'}${formatWeight(last.weight, unit)} x ${last.reps} x ${last.sets}`,
        formatShort(last.date)),
      stat('Heaviest set', formatWeight(heaviest.weight, unit), formatShort(heaviest.date)),
      stat('Best session', String(best.volume), `volume, ${formatShort(best.date)}`));
  }

  function stat(label, value, sub) {
    return el('div.stat', {},
      el('span.stat-label', {}, label),
      el('span.stat-value', {}, value),
      el('span.stat-sub', {}, sub));
  }

  /* ---------- actions ---------- */

  function header(current) {
    setHeader({
      title: current.name,
      back: true,
      actions: [{ label: 'Options', icon: '⋯', onClick: () => openMenu(current) }],
    });
  }

  async function openMenu(current) {
    const choice = await chooseAction({
      title: current.name,
      options: [
        { label: 'Add a past session', value: 'add' },
        { label: 'Rename exercise', value: 'rename' },
        { label: 'Delete exercise and history', value: 'delete', danger: true },
      ],
    });
    if (choice === 'add') { editing = null; adding = true; repaintToForm(); }
    if (choice === 'rename') await rename(current);
    if (choice === 'delete') await removeExercise(current);
  }

  async function rename(current) {
    const name = await promptText({ title: 'Rename exercise', label: 'Name', value: current.name });
    if (!name || name === current.name) return;
    try {
      const updated = await store.renameExercise(current.id, name);
      exercise.name = updated.name;
      header(updated);
      toast('Renamed');
    } catch (err) {
      toast(err.message || 'Could not rename that.');
    }
  }

  async function removeExercise(current) {
    const stats = store.state.stats[current.id];
    const count = stats ? stats.count : 0;
    const ok = await confirmAction({
      title: `Delete "${current.name}"?`,
      body: count
        ? `This also deletes ${count} logged ${count === 1 ? 'entry' : 'entries'}. It cannot be undone.`
        : 'This cannot be undone.',
      okLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    await store.removeExercise(current.id);
    toast('Exercise deleted');
    back();
  }

  async function removeEntry(entry) {
    const ok = await confirmAction({
      title: `Delete entry from ${formatShort(entry.date)}?`,
      body: `${formatWeight(entry.weight, store.state.unit)} x ${entry.reps} reps x ${entry.sets} sets`,
      okLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    if (editing && editing.id === entry.id) editing = null;
    await store.removeEntry(entry.id);
    toast('Entry deleted');
  }
}
