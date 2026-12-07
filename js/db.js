// IndexedDB access. The only module that touches storage directly.
//
// stores
//   exercises  keyPath id    index: name_lc (unique)
//   entries    keyPath id    indexes: exerciseId, date, [exerciseId+date]
//   settings   keyPath key   simple key/value bag
//   programs   keyPath id    the training plan; holds no logged results

import { aggregate } from './models.js';

const DB_NAME = 'gymapp';
const DB_VERSION = 2;

let dbPromise = null;

export function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => upgrade(req.result, event.oldVersion);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Database is blocked by another open tab.'));
  });
  return dbPromise;
}

function upgrade(db, oldVersion) {
  if (oldVersion < 1) {
    const exercises = db.createObjectStore('exercises', { keyPath: 'id' });
    exercises.createIndex('name_lc', 'name_lc', { unique: true });

    const entries = db.createObjectStore('entries', { keyPath: 'id' });
    entries.createIndex('exerciseId', 'exerciseId');
    entries.createIndex('date', 'date');
    entries.createIndex('exercise_date', ['exerciseId', 'date']);

    db.createObjectStore('settings', { keyPath: 'key' });
  }

  // Added with the Program tab. Guarded by its own version so an existing phone
  // gains the store without its exercises or entries being touched.
  if (oldVersion < 2) {
    db.createObjectStore('programs', { keyPath: 'id' });
  }
}

async function tx(stores, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(stores, mode);
    let result;
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error('Transaction aborted.'));
    Promise.resolve(work(transaction))
      .then((value) => { result = value; })
      .catch((err) => {
        reject(err);
        try { transaction.abort(); } catch (ignored) { /* already finished */ }
      });
  });
}

const request = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

// name_lc is a derived field: it exists only to enforce case-insensitive uniqueness.
const withKey = (exercise) => ({ ...exercise, name_lc: exercise.name.toLowerCase() });
const stripKey = (row) => {
  if (!row) return row;
  const { name_lc, ...rest } = row;
  return rest;
};

/* ---------- exercises ---------- */

export const listExercises = () =>
  tx(['exercises'], 'readonly', async (t) => {
    const rows = await request(t.objectStore('exercises').getAll());
    return rows.map(stripKey).sort((a, b) => a.name.localeCompare(b.name));
  });

export const getExercise = (id) =>
  tx(['exercises'], 'readonly', async (t) => stripKey(await request(t.objectStore('exercises').get(id))));

/** Insert or update. Rejects with a friendly message on duplicate names. */
export const putExercise = (exercise) =>
  tx(['exercises'], 'readwrite', async (t) => {
    try {
      await request(t.objectStore('exercises').put(withKey(exercise)));
    } catch (err) {
      if (err && err.name === 'ConstraintError') {
        throw new Error(`You already have an exercise called "${exercise.name}".`);
      }
      throw err;
    }
    return exercise;
  });

/** Deletes the exercise and every entry logged against it. */
export const deleteExercise = (id) =>
  tx(['exercises', 'entries'], 'readwrite', async (t) => {
    await request(t.objectStore('exercises').delete(id));
    const index = t.objectStore('entries').index('exerciseId');
    const keys = await request(index.getAllKeys(IDBKeyRange.only(id)));
    for (const key of keys) t.objectStore('entries').delete(key);
    return keys.length;
  });

/* ---------- entries ---------- */

/** All entries for one exercise, newest date first. */
export const listEntries = (exerciseId) =>
  tx(['entries'], 'readonly', async (t) => {
    const index = t.objectStore('entries').index('exerciseId');
    return sortNewestFirst(await request(index.getAll(IDBKeyRange.only(exerciseId))));
  });

export const listAllEntries = () =>
  tx(['entries'], 'readonly', async (t) => sortNewestFirst(await request(t.objectStore('entries').getAll())));

export const getEntry = (id) =>
  tx(['entries'], 'readonly', (t) => request(t.objectStore('entries').get(id)));

export const putEntry = (entry) =>
  tx(['entries'], 'readwrite', async (t) => {
    await request(t.objectStore('entries').put(entry));
    return entry;
  });

export const deleteEntry = (id) =>
  tx(['entries'], 'readwrite', (t) => request(t.objectStore('entries').delete(id)));

/** Most recent entry for an exercise - used to prefill the form. */
export async function lastEntry(exerciseId) {
  const rows = await listEntries(exerciseId);
  return rows[0] || null;
}

/**
 * { [exerciseId]: { count, lastDate, last, lastDay } } for the home list, in one pass.
 * `last` is the most recent entry - the quick-log fields prefill from it, so logging
 * set by set repeats the last *set*. `lastDay` rolls up that whole session for display.
 */
export const entryStats = () =>
  tx(['entries'], 'readonly', async (t) => {
    const rows = await request(t.objectStore('entries').getAll());
    const stats = {};
    const lastDayRows = {};

    for (const row of rows) {
      const stat = (stats[row.exerciseId] ||= { count: 0, lastDate: null, last: null, lastDay: null });
      stat.count += 1;
      if (!stat.last || isNewer(row, stat.last)) {
        stat.last = row;
        stat.lastDate = row.date;
      }
    }

    for (const row of rows) {
      if (row.date !== stats[row.exerciseId].lastDate) continue;
      (lastDayRows[row.exerciseId] ||= []).push(row);
    }
    for (const [id, dayRows] of Object.entries(lastDayRows)) {
      stats[id].lastDay = aggregate(dayRows);
    }

    return stats;
  });

const isNewer = (a, b) => (a.date === b.date
  ? String(a.createdAt || '') > String(b.createdAt || '')
  : a.date > b.date);

function sortNewestFirst(rows) {
  return rows.sort((a, b) => (a.date === b.date
    ? String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    : (a.date < b.date ? 1 : -1)));
}

/* ---------- programs ---------- */

export const listPrograms = () =>
  tx(['programs'], 'readonly', (t) => request(t.objectStore('programs').getAll()));

export const putProgram = (program) =>
  tx(['programs'], 'readwrite', async (t) => {
    await request(t.objectStore('programs').put(program));
    return program;
  });

export const deleteProgram = (id) =>
  tx(['programs'], 'readwrite', (t) => request(t.objectStore('programs').delete(id)));

export const clearPrograms = () =>
  tx(['programs'], 'readwrite', (t) => request(t.objectStore('programs').clear()));

/* ---------- settings ---------- */

export const getSetting = (key, fallback = null) =>
  tx(['settings'], 'readonly', async (t) => {
    const row = await request(t.objectStore('settings').get(key));
    return row ? row.value : fallback;
  });

export const setSetting = (key, value) =>
  tx(['settings'], 'readwrite', (t) => request(t.objectStore('settings').put({ key, value })));

/* ---------- bulk ---------- */

export const exportAll = async () => ({
  format: 'gymapp-backup',
  version: 1,
  exportedAt: new Date().toISOString(),
  exercises: await listExercises(),
  entries: await listAllEntries(),
  programs: await listPrograms(),
});

/**
 * Replace everything with the given backup. The caller confirms first.
 * Backups written before the Program tab carry no programs; those are left for the
 * seed to restore, and their slots find the imported exercises again by name.
 */
export const importAll = ({ exercises, entries, programs = null }) =>
  tx(['exercises', 'entries', 'programs'], 'readwrite', async (t) => {
    await request(t.objectStore('exercises').clear());
    await request(t.objectStore('entries').clear());
    await request(t.objectStore('programs').clear());
    for (const exercise of exercises) t.objectStore('exercises').put(withKey(exercise));
    for (const entry of entries) t.objectStore('entries').put(entry);
    for (const program of programs || []) t.objectStore('programs').put(program);
    return { exercises: exercises.length, entries: entries.length, programs: (programs || []).length };
  });

export const wipe = () =>
  tx(['exercises', 'entries', 'programs'], 'readwrite', async (t) => {
    await request(t.objectStore('exercises').clear());
    await request(t.objectStore('entries').clear());
    await request(t.objectStore('programs').clear());
  });
