# GymApp

A personal gym training log. One entry per exercise per session: **date (autofilled), weight, reps, sets**.
Think "one spreadsheet sheet per exercise", with a phone-friendly interface.

## Stack
Plain HTML/CSS/ES modules - no build step, no dependencies. Installable as a PWA
(Add to Home Screen on Android), works offline, all data stored on-device in IndexedDB.

## Run locally

```bash
python -m http.server 8123
```

Then open http://localhost:8123. It must be served over http - `file://` blocks modules
and the service worker.

## Put it on your phone
See **[DEPLOY.md](DEPLOY.md)** for the full walkthrough. Short version: push to GitHub, turn on
Pages, open the `github.io` URL in Chrome on Android, then use the in-app **Install** button -
not *Add to Home screen*, which only makes a browser shortcut.

Publishing an update afterwards is one command - it stamps the service worker with a content
hash so phones actually pick the new files up:

```bash
python tools/release.py "what changed"
```

Data lives in IndexedDB on the phone only - roughly 130 bytes per entry, so a decade of
training is about a megabyte. There is no server and no sync, so use
**Settings -> Export backup** now and then; the CSV export opens straight in Excel.

## Layout
    index.html              app shell
    manifest.webmanifest    PWA metadata (name, icons, standalone display)
    sw.js                   service worker - offline caching; bump CACHE_VERSION on release
    css/
      reset.css             normalisation
      theme.css             design tokens (dark by default, follows system light mode)
      app.css               layout and components
    js/
      main.js               entry point: boots the store, routes, service worker
      router.js             hash routing
      chrome.js             top bar + dialogs (prompt / confirm / action sheet)
      db.js                 IndexedDB access - the only module that touches storage
      models.js             Exercise / LogEntry shapes + validation
      store.js              app state + change subscriptions
      program.js            reading the plan against what was logged (rotation, progress)
      views/
        exercise-list.js    Log tab: every exercise + inline quick-log row
        program.js          Program tab: the planned session, in order
        quick-log.js        the weight/reps/sets row, shared by both tabs
        exercise-detail.js  history table for one exercise (+ edit / backfill)
        log-entry-form.js   full entry form, used for edits and backfilled sessions
        history.js          day / entry / set drill-down table
        settings.js         unit, backup/restore, wipe
      lib/                  dom, date, export, storage, install helpers
    data/seed-exercises.json  optional starter list, offered on an empty install
    data/programs.json        the training plan that ships with the app
    icons/                  PWA icons
    tools/release.py        stamp the cache version, commit, push
    docs/                   design notes

## Data model
    exercise  { id, name, createdAt, archived }
    entry     { id, exerciseId, date, weight, reps, sets, note, createdAt }
    program   { id, name, workouts: [{ id, name, slots: [slot] }] }
    slot      { id, exerciseId, name, sets, repsLow, repsHigh, bodyweight }

See [docs/data-model.md](docs/data-model.md).

## Notes
- **Two tabs, one log.** *Log* is every exercise you track, for a session you are making up
  as you go. *Program* is the planned session - the exercises in order, with their target
  sets and rep range. Both write ordinary entries, so it never matters which one you used.
- The Program tab opens on whichever workout is due, worked out from what was last logged
  rather than from a stored counter, so alternating A/B/A then B/A/B needs no bookkeeping.
  The A/B switch overrides it and writes nothing.
- Each planned exercise shows what it is waiting for (`3 x 6-12`), what you did last time,
  and `add weight` once you have finished every set at the top of the rep range. Sets
  default to 1 so one tap of the tick logs one set; the slot ticks off at its target.
- The plan ships in `data/programs.json` and is seeded into the database on first run.
  Editing it on the phone (targets, order, which exercises) is kept locally and survives
  updates; **Reset to the shipped program** goes back to the file. Editing the plan never
  touches a logged entry.
- The Log tab logs directly: each row carries weight / reps / sets fields and a save
  button, prefilled (as placeholders) from that exercise's last session. Leave a field
  empty and it reuses the last value, so repeating a lift is a single tap. Tap the
  exercise name only when you want the history.
- The exercise screen is read-only by design: summary tiles and the session table. Tapping a
  row opens the form to correct it, and the ⋯ menu backfills a session you forgot to log.
- A **day is a session**. Log a whole session at once (75 kg x 12 x 3) or set by set
  (75 x 12 x 1, three times) - both roll up into the same session line. The history table
  drills down in three levels without leaving the page:
  day (total sets, set-weighted average weight and reps) -> entries as logged
  ("Set 3" or "Sets 3-5") -> the individual sets inside a multi-set entry.
  Averages carry a `~` when the sets in a session differed, so an average is never
  mistaken for a weight actually lifted.
- Sets are numbered continuously through the day, however they were logged.
- Exercise names are unique, case-insensitive.
- The weight unit is a label only; switching kg/lb does not convert existing numbers.
