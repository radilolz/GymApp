// Reading a plan against what was actually logged. No DOM in here, so any of it
// can be poked at from the console.

import { groupByDate } from './lib/date.js';

export const slotsOf = (workout) => workout.slots || [];

/** '3 x 6-12', or '3 x 10' when the range is a single number. */
export const slotTarget = (slot) =>
  `${slot.sets} x ${slot.repsLow === slot.repsHigh ? slot.repsLow : `${slot.repsLow}-${slot.repsHigh}`}`;

/**
 * Which workout to open on.
 *
 * Look back for the last day that clearly belongs to one of the workouts, and
 * return the next one in the list. Alternating A/B/A then B/A/B is just "whichever
 * one you did not do last time", so nothing about the rotation has to be stored.
 * A session still in progress today keeps today's workout on screen.
 */
export function dueWorkout(program, entries, today) {
  const workouts = program.workouts;
  if (workouts.length < 2) return workouts[0] || null;

  for (const day of groupByDate(entries)) {
    const match = matchWorkout(workouts, new Set(day.entries.map((entry) => entry.exerciseId)));
    if (!match) continue;
    if (day.date === today) return match;
    return workouts[(workouts.indexOf(match) + 1) % workouts.length];
  }
  return workouts[0];
}

/**
 * The workout a day's exercises belong to, or null when it was a free session.
 * Scored on exercises that belong to one workout only - leg press and lateral
 * raises appear in both, so they say nothing about which day it was.
 */
export function matchWorkout(workouts, loggedIds) {
  const shared = sharedIds(workouts);
  let best = null;
  let bestScore = [0, 0];

  for (const workout of workouts) {
    const hits = slotsOf(workout).filter((slot) => loggedIds.has(slot.exerciseId));
    const score = [hits.filter((slot) => !shared.has(slot.exerciseId)).length, hits.length];
    if (score[0] > bestScore[0] || (score[0] === bestScore[0] && score[1] > bestScore[1])) {
      best = workout;
      bestScore = score;
    }
  }
  // One exercise in common is a coincidence; two is a session.
  return bestScore[1] >= 2 ? best : null;
}

function sharedIds(workouts) {
  const seen = new Map();
  for (const workout of workouts) {
    for (const id of new Set(slotsOf(workout).map((slot) => slot.exerciseId))) {
      seen.set(id, (seen.get(id) || 0) + 1);
    }
  }
  return new Set([...seen].filter(([, n]) => n > 1).map(([id]) => id));
}

/** exerciseId -> sets already logged on `date`. */
export function progressOn(entries, date) {
  const done = new Map();
  for (const entry of entries) {
    if (entry.date !== date) continue;
    done.set(entry.exerciseId, (done.get(entry.exerciseId) || 0) + entry.sets);
  }
  return done;
}

/** How far through the planned sets today's session is. */
export function workoutProgress(workout, done) {
  const planned = slotsOf(workout).reduce((total, slot) => total + slot.sets, 0);
  const logged = slotsOf(workout).reduce(
    (total, slot) => total + Math.min(done.get(slot.exerciseId) || 0, slot.sets), 0);
  return { planned, logged, complete: planned > 0 && logged >= planned };
}

/**
 * True when last time out you finished every set at the top of the range - the
 * signal to put more weight on. Only meaningful for a session that is over, so
 * the caller passes the last *completed* day rather than today's half-done one.
 */
export function readyToProgress(slot, lastDay) {
  if (!lastDay || !lastDay.sets) return false;
  return lastDay.sets >= slot.sets && lastDay.reps >= slot.repsHigh;
}
