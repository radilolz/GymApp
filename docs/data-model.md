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

## program

The plan, not the log. A program holds no training results at all: change it, reorder it
or throw it away and every entry is exactly where it was.

| field     | type   | notes                                      |
|-----------|--------|--------------------------------------------|
| id        | string | uuid                                       |
| key       | string | ties a seeded program to data/programs.json|
| name      | string |                                            |
| note      | string | optional                                   |
| workouts  | array  | [{ id, key, name, slots }]                 |

### slot
| field      | type   | notes                                       |
|------------|--------|---------------------------------------------|
| id         | string | uuid                                        |
| exerciseId | string | -> exercise.id                              |
| name       | string | the exercise name, carried deliberately     |
| sets       | number | planned sets                                |
| repsLow    | number | bottom of the rep range                     |
| repsHigh   | number | top of the rep range; >= repsLow            |
| bodyweight | bool   | weight field means *added* weight           |

### Seed and resolve

`data/programs.json` ships with the app. On first run `store.ensurePrograms()` creates any
exercise the plan names that does not exist yet, resolves each slot's `exerciseId`, and
writes the program. After that the stored copy wins, so edits made on the phone survive
app updates; `resetPrograms()` goes back to the file.

A slot carries its exercise `name` alongside the id because a restored backup brings the
same exercises back under *new* ids. `ensurePrograms()` repairs those slots by matching on
the lower-cased name - the same convention `name_lc` uses for uniqueness - and only creates
an exercise when no name matches. Deleting an exercise removes it from the plan instead of
leaving a dangling slot.

### Rotation is derived too

Nothing records which workout is next. `dueWorkout()` in `js/program.js` walks back to the
most recent day whose entries clearly belong to one workout and returns the next one in the
list, which is what makes A/B/A then B/A/B work without any state. "Clearly" means at least
two matching exercises, scored on the ones unique to a single workout - leg press and
lateral raises sit in both workouts and so say nothing about which day it was.
