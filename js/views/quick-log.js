// The weight / reps / sets row with a save button, shared by the Log tab and the
// Program tab. One copy means logging behaves identically wherever you do it.

import { el, toast } from '../lib/dom.js';
import * as store from '../store.js';

export const FIELDS = [
  { key: 'weight', label: 'kg', decimals: true },
  { key: 'reps', label: 'reps' },
  { key: 'sets', label: 'sets' },
];

/**
 * quickLog({ exercise, last, unit, drafts, defaults, weightLabel, onSaved })
 *
 *   last      the most recent entry for this exercise, or null
 *   drafts    Map shared by the whole list, so half-typed values survive a repaint
 *   defaults  per-field value that beats `last` as the placeholder and the
 *             empty-field fallback - the Program tab sets sets:1 so each tap of
 *             the tick logs one set
 */
export function quickLog({
  exercise, last = null, unit = 'kg', drafts, defaults = {}, weightLabel = null, onSaved,
}) {
  const key = exercise.id;
  const draft = drafts.get(key) || {};
  const inputs = {};

  // Empty means "same as last time", so the placeholder has to show what that is.
  const suggested = (field) => {
    const value = defaults[field] ?? last?.[field];
    return value == null ? '' : String(value);
  };

  const fields = FIELDS.map(({ key: field, label, decimals }) => {
    const input = el('input.input.quick-input', {
      type: 'number',
      inputMode: decimals ? 'decimal' : 'numeric',
      step: decimals ? 'any' : '1',
      min: '0',
      'aria-label': `${exercise.name} ${field}`,
      'data-row': key,
      'data-field': field,
      value: draft[field] ?? '',
      placeholder: suggested(field) || '0',
      oninput: () => {
        drafts.set(key, Object.fromEntries(FIELDS.map(({ key: k }) => [k, inputs[k].value])));
      },
      onkeydown: (event) => { if (event.key === 'Enter') { event.preventDefault(); save(); } },
    });
    inputs[field] = input;
    const text = field === 'weight' ? (weightLabel || unit) : label;
    return el('label.quick-field', {}, el('span.quick-label', {}, text), input);
  });

  async function save() {
    const values = Object.fromEntries(FIELDS.map(({ key: field }) => {
      const typed = String(inputs[field].value).trim();
      return [field, typed === '' ? suggested(field) : typed];
    }));

    if (FIELDS.some(({ key: field }) => values[field] === '')) {
      toast('Fill in weight, reps and sets first.');
      inputs.weight.focus();
      return;
    }

    try {
      await store.saveEntry({ exerciseId: exercise.id, ...values });
      // Clear after the save so a failure keeps what was typed; the caller then
      // repaints, by which time the draft is gone.
      drafts.delete(key);
      onSaved?.();
      toast(`${exercise.name}: ${values.weight} ${unit} x ${values.reps} x ${values.sets}`);
    } catch (err) {
      toast(err.message || 'Could not save that.');
    }
  }

  return el('div.quick-log', {},
    fields,
    el('button.quick-save', {
      type: 'button',
      'aria-label': `Log ${exercise.name}`,
      title: 'Log this set',
      onclick: save,
    }, '✓'));
}

/* Re-rendering steals focus mid-typing; remember where the cursor was. */

export function focusedField() {
  const active = document.activeElement;
  if (!active || !active.classList.contains('quick-input')) return null;
  return { row: active.dataset.row, field: active.dataset.field };
}

export function restoreFocus(root, focus) {
  if (!focus) return;
  root.querySelector(`.quick-input[data-row="${focus.row}"][data-field="${focus.field}"]`)?.focus();
}
