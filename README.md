# Gully Cricket Scorer (Personal Fork)

This is a personal fork of [Sahilll15/gully-cricket-scorer](https://github.com/Sahilll15/gully-cricket-scorer), hosted on GitHub Pages for my friend group's match archive and stats.

👉 **Looking for the original app?**  
Try it live at [ai.sahilchalke.com/score](https://ai.sahilchalke.com/score/) or check out the original repository at [github.com/Sahilll15/gully-cricket-scorer](https://github.com/Sahilll15/gully-cricket-scorer) by [@chalkesahil.ai](https://www.instagram.com/chalkesahil.ai/).

## What was changed in this fork

To share match stats, series, and leaderboards with friends without setting up a cloud database (like Firebase or Supabase):

- **GitHub Pages Deployment:** Added a GitHub Actions workflow (`.github/workflows/deploy.yml`) and configured the `base` path in `vite.config.ts` to automatically build and deploy the app on every push.
- **Shared Static Backup (`public/backup.json`):** Added an auto-load script in `src/store.ts` that fetches `public/backup.json` on load and imports it into the app's Zustand store whenever a newer backup timestamp (`savedAt`) is detected.
- **Weekly Workflow:** Matches are scored in the app, exported as a backup file, and committed as `public/backup.json` so everyone automatically sees the latest stats.

## Credits & License

All core features—ball-by-ball event engine, voice scoring, gully rules, milestones, Wall of Fame & Shame, and UI—are built by [Sahilll15](https://github.com/Sahilll15/gully-cricket-scorer).

Licensed under the **MIT License** (see `LICENSE`).
