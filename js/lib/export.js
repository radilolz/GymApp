// Backup helpers: everything lives on this phone, so exporting is the only safety net.

import { todayISO } from './date.js';

export function download(filename, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const backupFilename = (ext) => `gymapp-${todayISO()}.${ext}`;

/** One flat sheet: the spreadsheet this app replaced. */
export function toCSV({ exercises, entries }) {
  const names = new Map(exercises.map((exercise) => [exercise.id, exercise.name]));
  const rows = [['Exercise', 'Date', 'Weight', 'Reps', 'Sets', 'Note']];
  for (const entry of [...entries].sort(byExerciseThenDate(names))) {
    rows.push([
      names.get(entry.exerciseId) || 'unknown',
      entry.date,
      entry.weight,
      entry.reps,
      entry.sets,
      entry.note || '',
    ]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

const byExerciseThenDate = (names) => (a, b) => {
  const nameA = names.get(a.exerciseId) || '';
  const nameB = names.get(b.exerciseId) || '';
  return nameA === nameB ? a.date.localeCompare(b.date) : nameA.localeCompare(nameB);
};

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Read a user-picked .json backup and check it before anything is overwritten. */
export async function readBackup(file) {
  const data = JSON.parse(await file.text());
  if (data.format !== 'gymapp-backup') throw new Error('That is not a GymApp backup file.');
  if (!Array.isArray(data.exercises) || !Array.isArray(data.entries)) throw new Error('Backup file is incomplete.');
  return data;
}
