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
