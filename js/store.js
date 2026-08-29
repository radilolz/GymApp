// App state on top of db.js. Views read `state` and subscribe() for re-renders;
// they never call db.js directly for writes.

import * as db from './db.js';
import { makeExercise, makeEntry } from './models.js';

export const state = {
  ready: false,
  unit: 'kg',
  exercises: [],          // sorted by name
  stats: {},              // exerciseId -> { count, lastDate }
};

const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) fn(state);
}

export async function init() {
  state.unit = (await db.getSetting('unit', 'kg')) || 'kg';
  await refresh();
  state.ready = true;
  emit();
}

/** Re-read the lists that the home screen renders. */
export async function refresh() {
  const [exercises, stats] = await Promise.all([db.listExercises(), db.entryStats()]);
  state.exercises = exercises;
  state.stats = stats;
  emit();
}

export async function setUnit(unit) {
  state.unit = unit;
  await db.setSetting('unit', unit);
  emit();
}

/* ---------- exercises ---------- */

export async function addExercise(name) {
  const exercise = makeExercise({ name });
  await db.putExercise(exercise);
  await refresh();
  return exercise;
}

export async function renameExercise(id, name) {
  const existing = await db.getExercise(id);
  if (!existing) throw new Error('Exercise not found.');
  const updated = makeExercise({ ...existing, name });
  await db.putExercise(updated);
  await refresh();
  return updated;
}

export async function removeExercise(id) {
  const removed = await db.deleteExercise(id);
  await refresh();
  return removed;
}

export const getExercise = (id) => db.getExercise(id);

/* ---------- entries ---------- */

export const listEntries = (exerciseId) => db.listEntries(exerciseId);
export const lastEntry = (exerciseId) => db.lastEntry(exerciseId);

export async function saveEntry(input) {
  const entry = makeEntry(input);
  await db.putEntry(entry);
  await refresh();
  return entry;
}

export async function removeEntry(id) {
  await db.deleteEntry(id);
  await refresh();
}

/* ---------- backup ---------- */

export const exportAll = () => db.exportAll();

export async function importAll(backup) {
  const result = await db.importAll(backup);
  await refresh();
  return result;
}

export async function wipe() {
  await db.wipe();
  await refresh();
}
