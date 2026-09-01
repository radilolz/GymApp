# Data model notes

## exercise
| field     | type    | notes                          |
|-----------|---------|--------------------------------|
| id        | string  | uuid                           |
| name      | string  | unique, case-insensitive       |
| createdAt | ISO ts  |                                |
| archived  | bool    | hidden from list, keeps history|

## entry
| field      | type   | notes                                  |
|------------|--------|----------------------------------------|
| id         | string | uuid                                   |
| exerciseId | string | -> exercise.id                         |
| date       | string | YYYY-MM-DD, local, autofilled to today |
| weight     | number | in the unit set in settings            |
| reps       | number | reps per set                           |
| sets       | number | number of sets                         |
| note       | string | optional                               |

Indexes: entry.exerciseId, entry.date, [exerciseId+date].

## Sessions are derived, not stored

There is no session record. A *session* is simply every entry sharing one `exerciseId`
and `date`, rolled up at read time by `aggregate()` in `js/models.js`:

    sets    sum of entry.sets
    weight  sum(entry.weight * entry.sets) / sets     set-weighted average
    reps    sum(entry.reps   * entry.sets) / sets     set-weighted average
    volume  sum(weight * reps * sets)
    uniform true when every entry that day shared the same weight and reps

Set-weighting is what makes the two logging styles agree: one entry of 75x12x3 and three
entries of 75x12x1 produce an identical session line. `uniform` drives the `~` prefix in
the UI - with it absent, the displayed average is not a weight that was ever lifted.

A multi-set entry has no per-set detail to store: every set inside it shares the entry's
weight and reps, so the third drill-down level is generated, not persisted.
