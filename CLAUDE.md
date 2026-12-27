# Hephaestion — working notes for Claude

## Publishing (standing instruction from the owner)
Always publish changes: after a round of work is committed and pushed to the working branch, open a pull request
into `main`, merge it, and confirm the "Deploy to GitHub Pages" run succeeds. The live site is
https://m1key9.github.io/Hephaestion/. Don't ask the owner to merge.

## The app
A simple daily habit tracker, used only on the owner's iPhone from the Home Screen (PWA). Rebuilt from scratch in
December 2026; the earlier app is in git history only.
- Three tabs. **Daily** has five habits: exercise (one yes per day, no count or goal; exercises from a saved catalog are optional details under it, logged set by set the way the Strong app does: last time shown, tick when done, warm-up/drop/failure sets, rest timer, saved workouts, history; `library.ts` is the built-in list to pick from), reading (any reading is a yes; pages are optional and the page goal is only something to aim for; books with cover, title, author, total pages, percent through, start and finish dates), language (a goal in the owner's words, yes or no; minutes optional and never decide the yes; app or textbook work can be noted, both count in full, app-only days are drawn lighter), water (the only one decided by a number: yes when the ounces reach the goal), prayer (a plain yes or no). A daily habit added later has a `since` date, and earlier days are complete without it.
- **Tracking** is for things done now and then: walking (minutes, miles), meditating (minutes) and confession (a plain yes or no). They never count towards a complete day, never read as missed and have no streaks.
- **Reminders** is a plain notepad: things to do or remember, ticked off when done. A date and time are optional. A Home Screen app can't sound an alert by itself while closed, and there is no push server, so the alert is an event handed to the iPhone's Calendar (`calendar.ts`, served by `public/calendar-sw.js`, since iPhones ignore calendar files made inside a page). No habit colours. It saves as it is typed, including the line not added yet.
- Books page (`#books`, from the Daily and Tracking footers and the Reading page): every book, unfinished first, then by year finished.
- Swiping (`swipe.ts`): left and right between neighbouring tabs, right to leave any other page. A form holding unsaved text needs `data-draft`, which stops swipes; rows that scroll sideways need `data-sideways`.
- Month grids: on Daily, a day is the date plus a part per habit; on Tracking, the day's cell is shared by whatever was done. Habit page: an X per yes; half an X only for language minutes without a yes.
- All-time stats page: one line per habit that expands for streaks, exercise counts, gallons and so on, then a tall run of month calendars with a dot per day done, for one habit or all. Worked out from the entries, never stored.
- Goals are stored with the date they start from, so changing one never alters past days.
- All data is on the phone, in the Dexie database `hephaestion-habits`. No server, no accounts, no Claude calls.
  The one outside request is the book search (`openlibrary.ts`), which sends only the search words to Open Library.
  Never change the schema without a Dexie version upgrade: the phone holds the only copy.
- To put past records in the owner's log, give them text to paste under Backup and data (`Records` in `db.ts`). It only adds.
  Never put the owner's own entries in this repository, its tests or pull requests.
- The old app's database, `hephaestion`, is left alone unless the owner deletes it from the data page.

## Commands
- `npm test` (vitest) and `npm run build` (tsc + vite) must pass before publishing.
- `npm run dev` for local development.

## Style the owner wants
Dark, minimal, postmodern, blocky. Simple and uncluttered. Low contrast: soft greys on dark grey, never white on black,
with small text still at 4.5:1 or better. Slim, sleek sans: Helvetica Neue, already on the iPhone, light at large sizes,
in sentence case. No comic, serif, condensed or heavy display type. Square edges, flat muted colour, one colour per
habit, used only for that habit.
