# HHFD Rostering Companion 2027

Static web app (works on iPad, iPhone, Android, desktop). Data is saved in each device's browser. Optionally, devices can share one live copy (see Shared data below).

## Use
Open the site, then Under the Hood -> Data -> import `HHFD-roster-with-certs.json` (kept OUT of this repo).
Rotations tab: an entry spot. For each unit and station, pick who sits where on each shift date. Copy, CSV and print. On Today (or a Planner day), "Fill from rotation" seats that date's entries, only when tapped. Absent or uncertified people are seated with a warning. A planning reference, not a system of record.
Back up often: Under the Hood -> Data -> export. Clearing browser/site data erases the device's copy.

## Develop
    npm install
    npm run dev       # local
    npm run build     # outputs dist/

## Deploy
Push to `main`; the workflow in `.github/workflows/pages.yml` publishes `dist/`.
Repo Settings -> Pages -> Source: GitHub Actions.

## Shared data (optional, live across devices)
One online copy of the roster, rotations and each unit's board, with a view passcode and an edit passcode.
- Setup file: `docs/shared-setup.sql` (run once in a free Supabase project's SQL Editor after changing the two passcode lines; never commit real passcodes).
- The app only stores the project URL, the public (publishable) key and the passcode on each device. Never use the secret key.
- Names and badge numbers then live in that project, not in this repo.
- Tested two ways: against a stand-in for Supabase's REST layer running this SQL on a real Postgres engine, and (2026-12-18) against the real Supabase project: an empty device loaded the shared copy through a view-only link, a wrong passcode was refused, a view-only write was refused, and direct table access was refused. Not tested: a real iPad, iPhone or Android device.
- Install size: the app shell (about 0.5 MB) is cached on first visit. The help PDFs and the spreadsheet reader are cached the first time they are used, then work offline.

## Going back to the previous build
Every deploy can be undone with one command block, because each new build is added on top and the old one stays in the history.
See `docs/ROLLBACK.md`.
