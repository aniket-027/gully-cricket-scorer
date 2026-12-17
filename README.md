# Gully Cricket Scorer (Personal Fork)

A standalone, independently maintained fork of **Gully Cricket Scorer** by **Sahil Chalke** (`Sahilll15/gully-cricket-scorer`), hosted on GitHub Pages at [aniket-027.github.io/gully-cricket-scorer](https://aniket-027.github.io/gully-cricket-scorer/) for our friend group's match archive and stats.

> **Credit to the original creator**  
> All core features—the ball-by-ball event engine, voice scoring, gully rules, scorecards, charts, cups, series framework, Gully Book layout, and UI—were built by **Sahil Chalke** (`@chalkesahil.ai`).  
> Original project links (recorded when forked; availability may vary):  
> - Repository: `github.com/Sahilll15/gully-cricket-scorer`  
> - Live app: `ai.sahilchalke.com/score/`

## Changes Made in This Fork

All modifications below were made independently in this fork and are not part of Sahil Chalke's original release:

### Hosting & Shared Data
- **GitHub Pages Deployment:** Added `.github/workflows/deploy.yml` and updated the `base` path in `vite.config.ts` to build and deploy automatically on each push.
- **Shared Static Archive (`public/backup.json`):** Added an auto-load script in `src/store.ts` that fetches `public/backup.json` on load and updates the app whenever a newer `savedAt` timestamp is found, allowing friends to view updated stats without a cloud database.
- **Weekly Workflow:** Matches are scored locally in the app, exported as a backup file, and committed as `public/backup.json`.

### Additional Stats & Records
- **Series Awards & Leaderboards:** Updated series leaders (including Safe hands counting catches, run-outs, and stumpings), added **POTM** and **POTS** pills to the Gully Book leaderboard, added a **Series** records section for ended series (*Most runs in a series* and *Highest-scoring series*), and expanded **Fastest to career milestones** with auto-scaling **Runs** and **Wickets** toggles.
- **Partnership Records (`src/records.ts`, `src/screens/book/book.ts`, `src/screens/Book.tsx`):** Added a **Partnerships** section in **Gully Book → Hall of fame** showing the highest single stand (with batter run splits and extras), most career pair runs, and expandable top-5 lists for both single stands and career pairs.
- **Batter-vs-Bowler Matchup Records (`src/records.ts`, `src/screens/book/book.ts`, `src/screens/Book.tsx`):** Added a **Matchup records** section in **Gully Book → Rivals** tracking most career runs off a bowler, highest single-innings runs off a bowler, and most bowler-credited dismissals against a batter, with expandable top-5 lists linked directly into Head-to-head.

### Repository Cleanup
- **Removed Unused Outer Files:** Deleted files and folders not needed for the static web build (`mobile/`, `supabase/`, `design-plans/`, `TEST_CASES.md`, and `.env.example`). Inactive source modules inside `src/` that remain imported by core screens (login, cloud sync, global stats, ads, and analytics) are left intact so builds pass without modifying core screens.

## License

Licensed under the **MIT License** — see [`LICENSE`](./LICENSE). Original copyright (`Copyright (c) 2026 Sahil Chalke`) is retained in full.
