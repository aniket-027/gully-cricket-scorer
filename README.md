# Gully Cricket Scorer

A lightweight, offline-first cricket scoring app and stats archive built with React, TypeScript, Tailwind CSS, and Vite.

> **Attribution**  
> Forked from **Gully Cricket Scorer** by **Sahil Chalke** (`Sahilll15/gully-cricket-scorer`), which provided the core ball-by-ball scoring engine, gully rules, scorecards, charts, cups, series framework, and UI.

## What's Included

- **Live Scoring:** Ball-by-ball scoring with extras, run-outs, retirements, overthrows, penalty runs, wagon wheel, undo/redo, and ball-by-ball editing.
- **Scorecards & Charts:** Full batting/bowling tables, extras breakdown, fall of wickets, partnerships, worm/Manhattan charts, MVP, and WhatsApp sharing.
- **Series & Cups:** Track head-to-head series and multi-team tournaments with standings, Net Run Rate, and awards.
- **Gully Book:** Reorganized into four focused tabs — **Fame**, **Shame**, **Rivals**, and **Milestones** — covering career leaderboards (`Rating`, `Runs`, `Wickets`, `Sixes`, `POTM`, `POTS`), individual/team/series records, partnerships, batter-vs-bowler matchups, and interactive head-to-head comparisons.
- **Teams & Player Profiles:** Saved squads, player groups, duplicate player merging (with undo), career stats, skill cards, and photo support.
- **Offline Archive & GitHub Pages Hosting:** Automatically deploys via `.github/workflows/deploy.yml` and loads `public/backup.json` whenever a newer `savedAt` timestamp is published, so everyone can view updated stats with zero login or backend.

## Cleanup in This Fork

- Removed unused backend/account sync, Kitty/UPI, live Watch/Join, voice scoring, spoken commentary, install/help banners, analytics tracking, and test suites to keep the repository lean for static web hosting.

## License

Licensed under the **MIT License** — see [`LICENSE`](./LICENSE). Original copyright (`Copyright (c) 2026 Sahil Chalke`) is retained in full.
