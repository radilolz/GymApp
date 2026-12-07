// Program tab: what this session is supposed to contain, in order, with the quick
// log attached to each line. Everything logged here is an ordinary entry, so the
// history screens and the Log tab see it the moment it is saved.

import { el, render, toast } from '../lib/dom.js';
import { setHeader, setTabs, promptText, confirmAction, chooseAction } from '../chrome.js';
import { go } from '../router.js';
import { formatWeight } from '../models.js';
import { todayISO, relative } from '../lib/date.js';
import { dueWorkout, progressOn, workoutProgress, slotTarget, readyToProgress } from '../program.js';
import { quickLog, focusedField, restoreFocus } from './quick-log.js';
import * as store from '../store.js';

export async function programView({ outlet }) {
  setTabs('program');

  const drafts = new Map();    // half-typed quick-log values, as on the Log tab
  let entries = await store.listAllEntries();
  let chosenId = null;         // workout picked by hand; null follows the rotation
  let draft = null;            // deep copy of the program while editing

  const body = el('div.page', {});
  render(outlet, body);
  paint();

  const off = store.subscribe(reload);
  return () => off();

  async function reload() {
    entries = await store.listAllEntries();
    paint();
  }

  /* ---------- rendering ---------- */

  function paint() {
    const program = draft || store.state.programs[0];
    if (!program) return paintEmpty();

    const today = todayISO();
    const due = dueWorkout(program, entries, today);
    const workout = program.workouts.find((w) => w.id === chosenId) || due;
    const done = progressOn(entries, today);

    setHeader({
      title: draft ? 'Editing plan' : program.name,
      actions: [{ label: 'Options', icon: '⋯', onClick: () => openMenu(program, workout) }],
    });

    const focus = focusedField();
    render(body,
      el('div.segmented', {},
        program.workouts.map((w) => el(`button.segment${w.id === workout.id ? '.active' : ''}`, {
          type: 'button',
          onclick: () => { chosenId = w.id; paint(); },
        }, w.name))),

      draft ? el('p.muted', {}, 'Change the targets, reorder, or add an exercise. Nothing you have '
        + 'logged is affected.') : banner(workout, due, done),

      el('div.exercise-list', {},
        workout.slots.length
          ? workout.slots.map((slot, index) => (draft
            ? editRow(workout, slot, index)
            : slotRow(slot, done, today)))
          : el('div.empty', {}, el('p.muted', {}, 'This workout has no exercises yet.'))),

      draft ? editActions(workout) : null);

    restoreFocus(body, focus);
  }

  function paintEmpty() {
    setHeader({ title: 'Program' });
    render(body, el('div.empty', {},
      el('p', {}, 'No program on this phone.'),
      el('p.muted', {}, 'Load the one that ships with the app.'),
      el('button.btn.primary.block', { type: 'button', onclick: reset }, 'Load the program')));
  }

  /** Where today stands: which workout is due, and how much of it is done. */
  function banner(workout, due, done) {
    const { planned, logged, complete } = workoutProgress(workout, done);
    const share = planned ? Math.min(100, Math.round((logged / planned) * 100)) : 0;

    const label = complete
      ? `${workout.name} done - ${logged} of ${planned} sets`
      : logged
        ? `In progress - ${logged} of ${planned} sets`
        : workout.id === due.id
          ? `Up next - ${planned} sets`
          : `${workout.name} - ${planned} sets`;

    return el(`div.plan-banner${complete ? '.done' : ''}`, {},
      el('span.plan-status', {}, label),
      // An empty bar says nothing; it appears with the first set of the day.
      logged > 0 && el('div.progress', {}, el('div.progress-fill', { style: `width:${share}%` })));
  }

  function slotRow(slot, done, today) {
    const exercise = store.state.exercises.find((e) => e.id === slot.exerciseId);
    if (!exercise) return null;

    const unit = store.state.unit;
    const stat = store.state.stats[slot.exerciseId];
    const last = stat?.last || null;
    const loggedToday = done.get(slot.exerciseId) || 0;
    const complete = loggedToday >= slot.sets;
    // Today's half-finished session is not a previous session to compare against.
    const previous = stat && stat.lastDate !== today ? stat.lastDay : null;

    const defaults = { sets: 1 };
    if (!last) {
      defaults.reps = slot.repsLow;
      if (slot.bodyweight) defaults.weight = 0;
    }

    return el(`div.exercise-row.slot${complete ? '.done' : ''}`, {},
      el('button.exercise-head.slot-head', {
        type: 'button',
        onclick: () => go(`/exercise/${exercise.id}`),
      },
        el('span.exercise-name', {}, exercise.name),
        el('span.slot-target', {}, complete ? '✓' : slotTarget(slot)),
        el('span.exercise-meta', {}, meta(slot, loggedToday, previous, stat, unit)),
        el('span.chevron', {}, '›')),
      quickLog({
        exercise,
        last,
        unit,
        drafts,
        defaults,
        weightLabel: slot.bodyweight ? `+${unit}` : null,
        // Re-read the entries so today's set count is right before the repaint.
        onSaved: reload,
      }));
  }

  function meta(slot, loggedToday, previous, stat, unit) {
    if (loggedToday) return `${loggedToday} of ${slot.sets} sets today`;
    if (!previous) return 'never logged';
    // Nobody writes '0 kg' for a pull-up.
    const load = slot.bodyweight && !previous.weight
      ? 'bodyweight'
      : `${slot.bodyweight ? '+' : ''}${formatWeight(previous.weight, unit)}`;
    const numbers = `${previous.uniform ? '' : '~'}${load} x ${previous.reps} x ${previous.sets}`;
    const nudge = readyToProgress(slot, previous) ? ' · add weight' : '';
    return `${numbers} · ${relative(stat.lastDate)}${nudge}`;
  }

  /* ---------- editing ---------- */

  function editRow(workout, slot, index) {
    const number = (field, label, min, max) => el('label.quick-field', {},
      el('span.quick-label', {}, label),
      el('input.input.quick-input', {
        type: 'number', inputMode: 'numeric', min: String(min), max: String(max), step: '1',
        value: String(slot[field]),
        'aria-label': `${slot.name} ${label}`,
        onchange: (event) => {
          const value = Math.round(Number(event.target.value));
          slot[field] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : slot[field];
          if (slot.repsHigh < slot.repsLow) slot.repsHigh = slot.repsLow;
          paint();
        },
      }));

    const move = (to) => {
      if (to < 0 || to >= workout.slots.length) return;
      const [moved] = workout.slots.splice(index, 1);
      workout.slots.splice(to, 0, moved);
      paint();
    };

    return el('div.exercise-row.slot-edit', {},
      el('div.slot-edit-head', {},
        el('span.exercise-name', {}, slot.name),
        el('button.icon-btn.small', { type: 'button', 'aria-label': 'Move up', onclick: () => move(index - 1) }, '↑'),
        el('button.icon-btn.small', { type: 'button', 'aria-label': 'Move down', onclick: () => move(index + 1) }, '↓'),
        el('button.icon-btn.small.danger', {
          type: 'button',
          'aria-label': 'Remove from workout',
          onclick: () => { workout.slots.splice(index, 1); paint(); },
        }, '×')),
      el('div.slot-edit-fields', {},
        number('sets', 'sets', 1, 20),
        number('repsLow', 'reps from', 1, 99),
        number('repsHigh', 'to', 1, 99),
        el(`button.chip${slot.bodyweight ? '.on' : ''}`, {
          type: 'button',
          onclick: () => { slot.bodyweight = !slot.bodyweight; paint(); },
        }, 'bodyweight')));
  }

  function editActions(workout) {
    return el('div.form-actions', {},
      el('button.btn.ghost', { type: 'button', onclick: () => { draft = null; paint(); } }, 'Cancel'),
      el('button.btn', { type: 'button', onclick: () => addSlot(workout) }, '+ Exercise'),
      el('button.btn.primary', { type: 'button', onclick: save }, 'Save plan'));
  }

  async function addSlot(workout) {
    const taken = new Set(workout.slots.map((slot) => slot.exerciseId));
    const options = store.state.exercises
      .filter((exercise) => !taken.has(exercise.id))
      .map((exercise) => ({ label: exercise.name, value: exercise.id }));

    const choice = await chooseAction({
      title: 'Add to this workout',
      options: [...options, { label: '+ New exercise...', value: 'new' }],
    });
    if (!choice) return;

    let name;
    let exerciseId = null;
    if (choice === 'new') {
      name = await promptText({ title: 'New exercise', label: 'Name', okLabel: 'Add' });
      if (!name) return;
    } else {
      const exercise = store.state.exercises.find((e) => e.id === choice);
      if (!exercise) return;
      name = exercise.name;
      exerciseId = exercise.id;
    }

    workout.slots.push({ id: null, exerciseId, name, sets: 3, repsLow: 8, repsHigh: 12, bodyweight: false });
    paint();
  }

  async function save() {
    try {
      await store.saveProgram(draft);
      draft = null;
      toast('Plan saved');
      paint();
    } catch (err) {
      toast(err.message || 'Could not save the plan.');
    }
  }

  /* ---------- menu ---------- */

  async function openMenu(program, workout) {
    const choice = await chooseAction({
      title: draft ? 'Editing plan' : program.name,
      options: draft
        ? [{ label: `Rename ${workout.name}`, value: 'rename' },
          { label: 'Discard changes', value: 'cancel', danger: true }]
        : [{ label: `Edit ${workout.name}`, value: 'edit' },
          { label: `Rename ${workout.name}`, value: 'rename' },
          { label: 'Reset to the shipped program', value: 'reset', danger: true }],
    });

    if (choice === 'edit') {
      draft = structuredClone(program);
      chosenId = workout.id;
      paint();
    }
    if (choice === 'cancel') { draft = null; paint(); }
    if (choice === 'rename') await rename(program, workout);
    if (choice === 'reset') await resetConfirmed();
  }

  async function rename(program, workout) {
    const name = await promptText({ title: 'Rename workout', label: 'Name', value: workout.name });
    if (!name || name === workout.name) return;
    if (draft) { workout.name = name; paint(); return; }
    const copy = structuredClone(program);
    copy.workouts.find((w) => w.id === workout.id).name = name;
    await store.saveProgram(copy);
    toast('Renamed');
  }

  async function resetConfirmed() {
    const ok = await confirmAction({
      title: 'Reset the plan?',
      body: 'The program goes back to the one that ships with the app. Nothing you have logged '
        + 'is deleted.',
      okLabel: 'Reset',
      danger: true,
    });
    if (ok) await reset();
  }

  async function reset() {
    draft = null;
    chosenId = null;
    await store.resetPrograms();
    toast('Plan reset');
  }
}
