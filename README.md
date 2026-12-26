# Hephaestion

A daily habit tracker for the phone: exercise, walking, reading, language and water.

- **Main grid.** Each day has a part for each of the five habits. A finished habit fills its part; one that fell short of the goal fills half.
- **Habit pages.** An X on every day the goal was met, half an X on days that fell short, and the place to log. Tap a past day to fill it in.
- **Goals** can be changed at any time and apply from that day on, so earlier days keep their marks.

Everything is stored on the phone (IndexedDB). There is no server, account or tracking. Save a backup from "Backup and data".

`npm run dev` to work on it, `npm test` and `npm run build` before publishing. Pushes to `main` deploy to GitHub Pages.
