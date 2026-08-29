// One exercise: log a session at the top, full history underneath.

import { el, render, toast } from '../lib/dom.js';
import { setHeader, promptText, confirmAction, chooseAction } from '../chrome.js';
import { go, back } from '../router.js';
import { formatWeight, volume } from '../models.js';
import { formatShort } from '../lib/date.js';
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

  const body = el('div.page', {});
  render(outlet, body);

  header(exercise);
  await paint();

  return store.subscribe(() => { paint(); });

  /* ---------- rendering ---------- */

  async function paint() {
    const entries = await store.listEntries(exercise.id);
    const previous = entries[0] || null;
    const unit = store.state.unit;

    render(body,
      summary(entries, unit),
      el('section.card', {},
        el('h2', {}, editing ? `Edit ${formatShort(editing.date)}` : 'Log a set'),
        entryForm({
          exerciseId: exercise.id,
          unit,
          entry: editing,
          previous: editing ? null : previous,
          onSaved: () => { editing = null; },
          onCancel: editing ? () => { editing = null; paint(); } : null,
        })),
      historyList({
        entries,
        unit,
        onEdit: (entry) => { editing = entry; paint().then(() => body.scrollIntoView({ behavior: 'smooth' })); },
        onDelete: (entry) => removeEntry(entry),
      }));
  }

  function summary(entries, unit) {
    if (!entries.length) return null;
    const best = entries.reduce((a, b) => (b.weight > a.weight ? b : a));
    const last = entries[0];
    return el('section.summary', {},
      stat('Last', `${formatWeight(last.weight, unit)} x ${last.reps} x ${last.sets}`, formatShort(last.date)),
      stat('Heaviest', formatWeight(best.weight, unit), formatShort(best.date)),
      stat('Best volume', String(Math.max(...entries.map(volume))), 'weight x reps x sets'));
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
        { label: 'Rename exercise', value: 'rename' },
        { label: 'Delete exercise and history', value: 'delete', danger: true },
      ],
    });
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
