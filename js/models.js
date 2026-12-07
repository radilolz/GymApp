// Shapes + validation. Nothing reaches the database without passing through here.

import { todayISO } from './lib/date.js';

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export class ValidationError extends Error {}

/** exercise: { id, name, createdAt, archived } */
export function makeExercise(input = {}) {
  const name = String(input.name ?? '').trim().replace(/\s+/g, ' ');
  if (!name) throw new ValidationError('Give the exercise a name.');
  if (name.length > 60) throw new ValidationError('That name is too long (max 60 characters).');
  return {
    id: input.id || uid(),
    name,
    createdAt: input.createdAt || new Date().toISOString(),
    archived: Boolean(input.archived),
  };
}

/** entry: { id, exerciseId, date, weight, reps, sets, note } */
export function makeEntry(input = {}) {
  if (!input.exerciseId) throw new ValidationError('Entry is not linked to an exercise.');
  const date = String(input.date || todayISO());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ValidationError('Date must be YYYY-MM-DD.');
  return {
    id: input.id || uid(),
    exerciseId: input.exerciseId,
    date,
    weight: num(input.weight, 'Weight', { min: 0, max: 1000, decimals: 2 }),
    reps: num(input.reps, 'Reps', { min: 1, max: 999, decimals: 0 }),
    sets: num(input.sets, 'Sets', { min: 1, max: 99, decimals: 0 }),
    note: String(input.note ?? '').trim().slice(0, 280),
    createdAt: input.createdAt || new Date().toISOString(),
  };
}

function num(raw, label, { min, max, decimals }) {
  const value = Number(String(raw ?? '').replace(',', '.'));
  if (!Number.isFinite(value)) throw new ValidationError(`${label} must be a number.`);
  if (value < min) throw new ValidationError(`${label} must be at least ${min}.`);
  if (value > max) throw new ValidationError(`${label} must be at most ${max}.`);
  return decimals === 0 ? Math.round(value) : Math.round(value * 100) / 100;
}

/** Total load moved by one logged entry - handy as a single progress number. */
export function volume(entry) {
  return entry.weight * entry.reps * entry.sets;
}

/**
 * Roll several entries up into one session line: total sets, and set-weighted
 * average weight and reps. Weighting by sets is what makes a 3-set entry count
 * three times against a single-set one, so logging 75x12x3 in one go and logging
 * it as three separate sets produce identical numbers.
 */
export function aggregate(entries) {
  const sets = entries.reduce((total, entry) => total + entry.sets, 0);
  const weighted = (pick) => entries.reduce((total, entry) => total + pick(entry) * entry.sets, 0);
  return {
    sets,
    entries: entries.length,
    volume: entries.reduce((total, entry) => total + volume(entry), 0),
    weight: sets ? round(weighted((entry) => entry.weight) / sets) : 0,
    reps: sets ? round(weighted((entry) => entry.reps) / sets) : 0,
    // True when every set that day was identical, so averages are exact values.
    uniform: entries.every((entry) => entry.weight === entries[0].weight && entry.reps === entries[0].reps),
  };
}

const round = (value) => Math.round(value * 10) / 10;

export function formatWeight(weight, unit = 'kg') {
  const rounded = Math.round(weight * 100) / 100;
  return `${rounded}${unit ? ` ${unit}` : ''}`;
}

/* ---------- programs ---------- */
//
// A program is a *plan*, never a record of training: it names exercises, how many
// sets to do and the rep range to stay in. Everything you actually lift is still an
// entry, so the program can change without touching a single logged number.

/** program: { id, key, name, note, createdAt, workouts: [workout] } */
export function makeProgram(input = {}) {
  const workouts = (input.workouts || []).map(makeWorkout);
  if (!workouts.length) throw new ValidationError('A program needs at least one workout.');
  return {
    id: input.id || uid(),
    key: input.key || null,            // ties a seeded program back to programs.json
    name: name60(input.name, 'program a name'),
    note: String(input.note ?? '').trim().slice(0, 280),
    createdAt: input.createdAt || new Date().toISOString(),
    workouts,
  };
}

/** workout: { id, key, name, slots: [slot] } */
export function makeWorkout(input = {}) {
  return {
    id: input.id || uid(),
    key: input.key || null,
    name: name60(input.name, 'workout a name'),
    slots: (input.slots || []).map(makeSlot),
  };
}

/**
 * slot: { id, exerciseId, name, sets, repsLow, repsHigh, bodyweight }
 *
 * The exercise name travels with the id on purpose. Restoring an old backup brings
 * exercises back with different ids, so the name is what lets a slot find its
 * exercise again (see resolveSlot in store.js).
 */
export function makeSlot(input = {}) {
  const sets = num(input.sets, 'Sets', { min: 1, max: 20, decimals: 0 });
  const repsLow = num(input.repsLow, 'Reps', { min: 1, max: 99, decimals: 0 });
  const repsHigh = num(input.repsHigh ?? input.repsLow, 'Reps', { min: 1, max: 99, decimals: 0 });
  if (repsHigh < repsLow) throw new ValidationError('The rep range has to run from low to high.');
  return {
    id: input.id || uid(),
    exerciseId: input.exerciseId || null,
    name: name60(input.name, 'exercise a name'),
    sets,
    repsLow,
    repsHigh,
    bodyweight: Boolean(input.bodyweight),
  };
}

function name60(raw, what) {
  const value = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!value) throw new ValidationError(`Give the ${what}.`);
  if (value.length > 60) throw new ValidationError('That name is too long (max 60 characters).');
  return value;
}
