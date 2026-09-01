// History for one exercise, drilled down in three levels without leaving the page:
//
//   day     one line per session: total sets, average weight, average reps
//   entry   what was actually logged that day ("Set 3", or "Sets 3-5" for a
//           multi-set entry), with edit and delete
//   set     the individual sets inside a multi-set entry, all sharing its numbers
//
// Sets are numbered continuously through the day, so the breakdown reads like a
// training sheet no matter whether a session was logged set by set or all at once.

import { el } from '../lib/dom.js';
import { formatShort, relative, groupByDate } from '../lib/date.js';
import { aggregate } from '../models.js';

/**
 * historyList({ entries, unit, openDays, openEntries, onToggle, onEdit, onDelete })
 * openDays / openEntries are Sets owned by the caller, so expansion survives a repaint.
 */
export function historyList({
  entries, unit = 'kg', openDays, openEntries, onToggle, onEdit, onDelete,
}) {
  if (!entries.length) {
    return el('div.empty', {},
      el('p', {}, 'No sessions logged yet.'),
      el('p.muted', {}, 'Log one from the home screen, or add a past session from the ⋯ menu.'));
  }

  const days = groupByDate(entries);

  const toggle = (set, key) => {
    if (set.has(key)) set.delete(key);
    else set.add(key);
    onToggle?.();
  };

  return el('section.history', {},
    el('div.history-head', {},
      el('h2', {}, 'History'),
      el('span.muted', {}, `${days.length} ${days.length === 1 ? 'session' : 'sessions'}`)),
    el('div.hist-table', {},
      el('div.hist-row.hist-labels', {},
        el('span', {}, ''),
        el('span.num', {}, unit),
        el('span.num', {}, 'reps'),
        el('span.num', {}, 'sets'),
        el('span', {}, '')),
      days.map((day) => dayBlock(day))));

  function dayBlock({ date, entries: rows }) {
    const open = openDays.has(date);
    const total = aggregate(rows);

    return el('div.day', {},
      el('button.hist-row.day-row', {
        type: 'button',
        'aria-expanded': String(open),
        onclick: () => toggle(openDays, date),
      },
        el('span.row-label', {},
          el('span.day-date', {}, formatShort(date)),
          el('span.row-sub', {}, relative(date))),
        // An average across differing sets is an approximation; mark it as one.
        el('span.num.strong', {}, `${total.uniform ? '' : '~'}${format(total.weight)}`),
        el('span.num', {}, `${total.uniform ? '' : '~'}${format(total.reps)}`),
        el('span.num', {}, total.sets),
        el('span.caret', {}, open ? '▾' : '▸')),
      open && el('div.day-body', {}, entryRows(rows)));
  }

  /** Oldest first, so set numbers run the way the session did. */
  function entryRows(rows) {
    let counted = 0;
    return [...rows].reverse().map((entry) => {
      const first = counted + 1;
      const last = counted + entry.sets;
      counted = last;
      return entryBlock(entry, first, last);
    });
  }

  function entryBlock(entry, first, last) {
    const expandable = entry.sets > 1;
    const open = expandable && openEntries.has(entry.id);
    const label = entry.sets === 1 ? `Set ${first}` : `Sets ${first}-${last}`;

    return el('div.entry', {},
      el('div.hist-row.entry-row', {
        onclick: expandable ? () => toggle(openEntries, entry.id) : null,
        role: expandable ? 'button' : null,
        'aria-expanded': expandable ? String(open) : null,
      },
        el('span.row-label', {},
          el('span', {}, label),
          expandable && el('span.caret.inline', {}, open ? '▾' : '▸')),
        el('span.num.strong', {}, format(entry.weight)),
        el('span.num', {}, entry.reps),
        el('span.num', {}, entry.sets),
        el('span.row-actions', {},
          el('button.icon-btn.small', {
            type: 'button',
            'aria-label': 'Edit entry',
            onclick: (event) => { event.stopPropagation(); onEdit?.(entry); },
          }, '✎'),
          el('button.icon-btn.small.danger', {
            type: 'button',
            'aria-label': 'Delete entry',
            onclick: (event) => { event.stopPropagation(); onDelete?.(entry); },
          }, '×'))),
      entry.note && el('p.entry-note', {}, entry.note),
      open && el('div.set-list', {},
        // Logged as one entry, so every set in it carries the same numbers.
        range(first, last).map((number) => el('div.hist-row.set-row', {},
          el('span.row-label', {}, `Set ${number}`),
          el('span.num', {}, format(entry.weight)),
          el('span.num', {}, entry.reps),
          el('span.num', {}, ''),
          el('span', {}, '')))));
  }
}

const range = (first, last) => Array.from({ length: last - first + 1 }, (_, i) => first + i);
const format = (value) => (Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10));
