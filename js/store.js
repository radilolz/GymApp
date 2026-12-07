// App state on top of db.js. Views read `state` and subscribe() for re-renders;
// they never call db.js directly for writes.

import * as db from './db.js';
import { makeExercise, makeEntry, makeProgram } from './models.js';

export const state = {
  ready: false,
  unit: 'kg',
  exercises: [],          // sorted by name
  stats: {},              // exerciseId -> { count, lastDate }
  programs: [],           // the training plan shown on the Program tab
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
  // Before refresh(): seeding a program creates the exercises it names, and the
  // home list should show them on the very first run.
  await ensurePrograms();
  await refresh();
  state.ready = true;
  emit();
}

/** Re-read the lists that the home screen renders. */
export async function refresh() {
  const [exercises, stats, programs] = await Promise.all([
    db.listExercises(), db.entryStats(), db.listPrograms(),
  ]);
  state.exercises = exercises;
  state.stats = stats;
  state.programs = programs;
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
  // An exercise you deleted has no business staying in the plan.
  for (const program of await db.listPrograms()) {
    const before = count(program);
    for (const workout of program.workouts) {
      workout.slots = workout.slots.filter((slot) => slot.exerciseId !== id);
    }
    if (count(program) !== before) await db.putProgram(program);
  }
  await refresh();
  return removed;
}

const count = (program) => program.workouts.reduce((total, w) => total + w.slots.length, 0);

export const getExercise = (id) => db.getExercise(id);

/* ---------- entries ---------- */

export const listEntries = (exerciseId) => db.listEntries(exerciseId);
export const listAllEntries = () => db.listAllEntries();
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

/* ---------- programs ---------- */

/**
 * Make sure a plan exists and that every slot points at a real exercise.
 * First run: seed from data/programs.json. Afterwards: repair, which matters only
 * after a backup restore, where the same exercises come back under new ids.
 */
export async function ensurePrograms() {
  const existing = await db.listPrograms();
  state.programs = existing.length ? await reconcile(existing) : await seedPrograms();
  return state.programs;
}

async function seedPrograms() {
  let file;
  try {
    const response = await fetch('data/programs.json');
    if (!response.ok) throw new Error(response.statusText);
    file = await response.json();
  } catch (err) {
    console.warn('No shipped program to seed:', err);
    return [];
  }

  const byName = nameIndex(await db.listExercises());
  for (const definition of file.programs || []) {
    const program = makeProgram(definition);
    for (const slot of slotsOf(program)) slot.exerciseId = (await ensureExercise(slot.name, byName)).id;
    await db.putProgram(program);
  }
  return db.listPrograms();
}

async function reconcile(programs) {
  const exercises = await db.listExercises();
  const byId = new Set(exercises.map((exercise) => exercise.id));
  const byName = nameIndex(exercises);

  for (const program of programs) {
    let changed = false;
    for (const slot of slotsOf(program)) {
      if (slot.exerciseId && byId.has(slot.exerciseId)) continue;
      slot.exerciseId = (await ensureExercise(slot.name, byName)).id;
      changed = true;
    }
    if (changed) await db.putProgram(program);
  }
  return programs;
}

async function ensureExercise(name, byName) {
  const key = name.toLowerCase();
  if (byName.has(key)) return byName.get(key);
  const exercise = makeExercise({ name });
  await db.putExercise(exercise);
  byName.set(key, exercise);
  return exercise;
}

const nameIndex = (exercises) => new Map(exercises.map((e) => [e.name.toLowerCase(), e]));
const slotsOf = (program) => program.workouts.flatMap((workout) => workout.slots);

/** Save an edited plan. Any slot naming a new exercise gets one created for it. */
export async function saveProgram(input) {
  const program = makeProgram(input);
  const byName = nameIndex(await db.listExercises());
  for (const slot of slotsOf(program)) {
    if (!slot.exerciseId) slot.exerciseId = (await ensureExercise(slot.name, byName)).id;
  }
  await db.putProgram(program);
  await refresh();
  return program;
}

/** Throw away local edits and go back to the program that shipped with the app. */
export async function resetPrograms() {
  await db.clearPrograms();
  await seedPrograms();
  await refresh();
}

/* ---------- backup ---------- */

export const exportAll = () => db.exportAll();

export async function importAll(backup) {
  const result = await db.importAll(backup);
  await ensurePrograms();
  await refresh();
  return result;
}

export async function wipe() {
  await db.wipe();
  await ensurePrograms();
  await refresh();
}
