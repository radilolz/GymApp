// The quick-entry form: date (autofilled), weight, reps, sets, optional note.
// Used for both "log today" and "edit an existing entry".

import { el, toast } from '../lib/dom.js';
import { todayISO } from '../lib/date.js';
import * as store from '../store.js';

/**
 * entryForm({ exerciseId, unit, entry, previous, onSaved, onCancel })
 *   entry     - editing an existing entry (optional)
 *   previous  - last logged entry, used to prefill a new one (optional)
 * Returns the form element.
 */
export function entryForm({ exerciseId, unit = 'kg', entry = null, previous = null, onSaved, onCancel = null }) {
  const seed = entry || previous || {};
  const editing = Boolean(entry);

  const date = el('input.input.date-input', {
    type: 'date',
    value: entry ? entry.date : todayISO(),
    max: editing ? null : todayISO(),
  });

  const weight = numberField({ label: `Weight (${unit})`, value: seed.weight ?? '', step: 2.5, decimals: true });
  const reps = numberField({ label: 'Reps', value: seed.reps ?? '', step: 1 });
  const sets = numberField({ label: 'Sets', value: seed.sets ?? '', step: 1 });
  const note = el('input.input', {
    type: 'text',
    value: entry ? entry.note || '' : '',
    placeholder: 'Note (optional)',
    maxLength: 280,
  });

  const error = el('p.form-error', {});
  const submit = el('button.btn.primary.block', { type: 'submit' }, editing ? 'Save changes' : 'Log set');

  const form = el('form.entry-form', {
    onsubmit: async (event) => {
      event.preventDefault();
      error.textContent = '';
      submit.disabled = true;
      try {
        const saved = await store.saveEntry({
          id: entry ? entry.id : undefined,
          createdAt: entry ? entry.createdAt : undefined,
          exerciseId,
          date: date.value,
          weight: weight.value(),
          reps: reps.value(),
          sets: sets.value(),
          note: note.value,
        });
        if (!editing) {
          note.value = '';
          date.value = todayISO();
        }
        toast(editing ? 'Entry updated' : 'Logged');
        onSaved?.(saved);
      } catch (err) {
        error.textContent = err.message || 'Could not save that.';
      } finally {
        submit.disabled = false;
      }
    },
  },
    !editing && previous && el('p.prefill-hint', {},
      `Prefilled from your last session: ${previous.weight} ${unit} x ${previous.reps} x ${previous.sets}`),
    el('label.field', {}, el('span.field-label', {}, 'Date'), date),
    el('div.field-row', {}, weight.node, reps.node, sets.node),
    el('label.field', {}, el('span.field-label', {}, 'Note'), note),
    error,
    el('div.form-actions', {},
      onCancel && el('button.btn.ghost', { type: 'button', onclick: onCancel }, 'Cancel'),
      submit),
  );

  return form;
}

/** A number input flanked by big -/+ buttons, so it works with gym hands. */
function numberField({ label, value, step, decimals = false }) {
  const input = el('input.input.number-input', {
    type: 'number',
    inputMode: decimals ? 'decimal' : 'numeric',
    step: decimals ? 'any' : '1',
    min: '0',
    value: value === '' ? '' : String(value),
    placeholder: '0',
  });

  const nudge = (delta) => () => {
    const current = Number(String(input.value).replace(',', '.')) || 0;
    const next = Math.max(0, Math.round((current + delta) * 100) / 100);
    input.value = String(next);
  };

  const node = el('div.field.number-field', {},
    el('span.field-label', {}, label),
    el('div.stepper', {},
      el('button.step-btn', { type: 'button', tabIndex: -1, 'aria-label': `Decrease ${label}`, onclick: nudge(-step) }, '−'),
      input,
      el('button.step-btn', { type: 'button', tabIndex: -1, 'aria-label': `Increase ${label}`, onclick: nudge(step) }, '+')),
  );

  return { node, value: () => input.value, input };
}
