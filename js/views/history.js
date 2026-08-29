// History for one exercise: the spreadsheet view, newest session first.

import { el } from '../lib/dom.js';
import { formatShort, relative, groupByDate } from '../lib/date.js';
import { volume } from '../models.js';

/**
 * historyList({ entries, unit, onEdit, onDelete }) -> element
 * Rows are tappable; tapping opens the row menu via onEdit/onDelete.
 */
export function historyList({ entries, unit = 'kg', onEdit, onDelete }) {
  if (!entries.length) {
    return el('div.empty', {},
      el('p', {}, 'No sessions logged yet.'),
      el('p.muted', {}, 'Log one from the home screen, or add a past session from the ⋯ menu.'));
  }

  const groups = groupByDate(entries);

  return el('section.history', {},
    el('div.history-head', {},
      el('h2', {}, 'History'),
      el('span.muted', {}, `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`)),
    groups.map(({ date, entries: rows }) => el('div.day', {},
      el('div.day-head', {},
        el('span.day-date', {}, formatShort(date)),
        el('span.muted', {}, relative(date))),
      el('table.day-table', {},
        el('thead', {}, el('tr', {},
          el('th', {}, `Weight (${unit})`),
          el('th', {}, 'Reps'),
          el('th', {}, 'Sets'),
          el('th', {}, 'Volume'),
          el('th.col-actions', {}, ''))),
        el('tbody', {},
          rows.map((entry) => el('tr', { onclick: () => onEdit?.(entry) },
            el('td.num.strong', {}, formatNumber(entry.weight)),
            el('td.num', {}, entry.reps),
            el('td.num', {}, entry.sets),
            el('td.num.muted', {}, formatNumber(volume(entry))),
            el('td.col-actions', {},
              el('button.icon-btn.small.danger', {
                type: 'button',
                'aria-label': 'Delete entry',
                onclick: (event) => { event.stopPropagation(); onDelete?.(entry); },
              }, '×')))))),
      rows.some((entry) => entry.note)
        && el('ul.day-notes', {}, rows.filter((entry) => entry.note).map((entry) => el('li', {}, entry.note))))),
  );
}

const formatNumber = (value) => (Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100));
