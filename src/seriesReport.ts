import * as E from "./engine/engine";
import type { Match } from "./engine/types";
import { seriesMatches, seriesScore, type Series } from "./engine/series";
import { mvp, playerOfTheMatch, POINTS } from "./mvp";
import { playFooter } from "./playStore";

/** One player's numbers across a series, matched by name since each match makes its own player ids. */
export interface SeriesPlayer {
  name: string; matches: number; points: number;
  runs: number; balls: number; fours: number; sixes: number; outs: number; best: number;
  wickets: number; conceded: number; legal: number; bestW: number; bestWRuns: number;
  catches: number; runOuts: number; stumpings: number;
}
export interface SeriesAward { title: string; name: string; line: string }
export interface SeriesMatchLine { no: number; id: string; result: string; potm: string | null; date: number }

const AUTO = /^player \d+$/i;
const plural = (n: number, w: string, ws = `${w}s`) => `${n} ${n === 1 ? w : ws}`;

/** Finished matches in the series, oldest first. Matches still being scored don't count. */
const finishedOf = (s: Series, matches: Match[]) => seriesMatches(s, matches).filter((m) => m.status === "done" && E.result(m));

export function seriesPlayers(s: Series, matches: Match[]): SeriesPlayer[] {
  const rows = new Map<string, SeriesPlayer>();
  for (const m of finishedOf(s, matches)) {
    const outs = new Map<string, number>(), top = new Map<string, number>();
    m.innings.forEach((_, i) => {
      for (const b of E.replay(m, i).bat.values()) {
        if (b.out) outs.set(b.id, (outs.get(b.id) ?? 0) + 1);
        top.set(b.id, Math.max(top.get(b.id) ?? 0, b.runs));
      }
    });
    for (const r of mvp(m)) {
      if (AUTO.test(r.name)) continue;
      const key = r.name.trim().toLowerCase();
      const p = rows.get(key) ?? { name: r.name, matches: 0, points: 0, runs: 0, balls: 0, fours: 0, sixes: 0, outs: 0, best: 0, wickets: 0, conceded: 0, legal: 0, bestW: 0, bestWRuns: 0, catches: 0, runOuts: 0, stumpings: 0 };
      p.matches++; p.points = Math.round((p.points + r.points) * 10) / 10;
      p.runs += r.runs; p.balls += r.balls; p.fours += r.fours; p.sixes += r.sixes; p.outs += outs.get(r.id) ?? 0;
      p.best = Math.max(p.best, top.get(r.id) ?? 0);
      p.wickets += r.wickets; p.conceded += r.conceded; p.legal += r.legal;
      if (r.wickets > p.bestW || (r.wickets === p.bestW && r.wickets > 0 && r.conceded < p.bestWRuns)) { p.bestW = r.wickets; p.bestWRuns = r.conceded; }
      p.catches += r.catches; p.runOuts += r.runOuts; p.stumpings += r.stumpings;
      rows.set(key, p);
    }
  }
  return [...rows.values()].sort((a, b) => b.points - a.points || b.runs - a.runs || b.wickets - a.wickets || a.name.localeCompare(b.name));
}

const topBy = (rows: SeriesPlayer[], ok: (p: SeriesPlayer) => boolean, cmp: (a: SeriesPlayer, b: SeriesPlayer) => number) =>
  rows.filter(ok).sort((a, b) => cmp(a, b) || a.name.localeCompare(b.name))[0] ?? null;

/** Player of the series by MVP points across every match, then the batting, bowling and fielding leaders. */
export function seriesAwards(s: Series, matches: Match[], rows = seriesPlayers(s, matches)): SeriesAward[] {
  const out: SeriesAward[] = [];
  const add = (title: string, p: SeriesPlayer | null, line: (p: SeriesPlayer) => string) => { if (p) out.push({ title, name: p.name, line: line(p) }); };
  const bat = (p: SeriesPlayer) => `${p.runs} runs off ${p.balls}`;
  const bowl = (p: SeriesPlayer) => `${plural(p.wickets, "wicket")} for ${p.conceded}`;
  add("Player of the series", rows[0] && rows[0].points > 0 ? rows[0] : null, (p) =>
    [p.runs || p.balls ? bat(p) : "", p.wickets ? bowl(p) : "", p.catches ? plural(p.catches, "catch", "catches") : ""].filter(Boolean).join(", ") + ` · ${p.points} points`);
  add("Most runs", topBy(rows, (p) => p.runs > 0, (a, b) => b.runs - a.runs || a.balls - b.balls), (p) => `${bat(p)}, best ${p.best}`);
  add("Most wickets", topBy(rows, (p) => p.wickets > 0, (a, b) => b.wickets - a.wickets || a.conceded - b.conceded), (p) => `${bowl(p)}, best ${p.bestW}/${p.bestWRuns}`);
  add("Most sixes", topBy(rows, (p) => p.sixes > 0, (a, b) => b.sixes - a.sixes || b.runs - a.runs), (p) => plural(p.sixes, "six", "sixes"));
  add("Best economy", topBy(rows, (p) => p.legal >= POINTS.minBalls * 2, (a, b) => a.conceded / a.legal - b.conceded / b.legal || b.legal - a.legal),
    (p) => `${((p.conceded * 6) / p.legal).toFixed(1)} an over`);
  const field = (p: SeriesPlayer) => p.catches + p.runOuts + p.stumpings;
  add("Safe hands", topBy(rows, (p) => field(p) > 0, (a, b) => field(b) - field(a) || b.catches - a.catches), (p) => {
    const bits = [
      p.catches ? plural(p.catches, "catch", "catches") : "",
      p.runOuts ? plural(p.runOuts, "run out") : "",
      p.stumpings ? plural(p.stumpings, "stumping") : "",
    ].filter(Boolean);
    return `${plural(field(p), "dismissal")} (${bits.join(", ")})`;
  });
  return out;
}

export function playerOfTheSeries(s: Series, matches: Match[]): SeriesPlayer | null {
  const top = seriesPlayers(s, matches)[0];
  return top && top.points > 0 ? top : null;
}

export function seriesMatchLines(s: Series, matches: Match[]): SeriesMatchLine[] {
  return seriesMatches(s, matches).map((m, i) => {
    const res = m.status === "done" ? E.result(m) : null, potm = res ? playerOfTheMatch(m) : null;
    return { no: i + 1, id: m.id, result: res ? res.text : "In progress", potm: potm ? potm.name : null, date: m.createdAt };
  });
}

/** The whole series as WhatsApp text: score, each match, the awards. Works mid-series too. */
export function seriesText(s: Series, matches: Match[], names: [string, string]): string {
  const sc = seriesScore(s, matches), awards = seriesAwards(s, matches);
  return [
    `*${s.name}*`,
    ...(s.name.trim().toLowerCase() === `${names[0]} v ${names[1]}`.toLowerCase() ? [] : [`${names[0]} v ${names[1]}`]),
    `${sc.text(names)}${sc.drawn ? `, ${plural(sc.drawn, "match", "matches")} drawn or tied` : ""}`,
    "",
    ...seriesMatchLines(s, matches).map((l) => `Match ${l.no}: ${l.result}${l.potm ? ` (POTM ${l.potm})` : ""}`),
    ...(awards.length ? ["", ...awards.map((a) => `${a.title}: ${a.name}, ${a.line}`)] : []),
    "",
    playFooter("series_text"),
  ].join("\n");
}
