import * as E from "../../engine/engine";
import type { Match } from "../../engine/types";
import {
  bestPlayer, busiestDuel, careerSpeed, careerWicketSpeed, dayRecords, finished, ranking, hallOfShame, matchupRecords, milestones, overview, partnershipRecords, records,
  type HallOfShame, type MilestoneKind, type PlayerMilestones, type Rated, type Rec, type Records, type ShameRow, type SpeedBoard,
} from "../../records";
import { seriesMatches, seriesScore, type Series } from "../../engine/series";
import { playerOfTheMatch } from "../../mvp";
import { playerOfTheSeries, seriesPlayers } from "../../seriesReport";
import { leaders, type Fmt } from "../../stats";
import { skillScore, tierOf } from "../../playerCard";
import { playFooter } from "../../playStore";

/** Words and summaries for the Gully Book screen. */

export type Section = "fame" | "shame" | "rivals" | "milestones";

/** Top tabs, in order. */
export const SECTIONS: { v: Section; label: string }[] = [
  { v: "fame", label: "Fame" },
  { v: "shame", label: "Shame" },
  { v: "rivals", label: "Rivals" },
  { v: "milestones", label: "Milestones" },
];

const DAY = 86_400_000;

export function dateText(ts: number, now = Date.now()) {
  const d = new Date(ts), sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString("en-IN", sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface RecordRow { key: keyof Records; label: string; big: (r: Rec) => string | null; who: (r: Rec) => string; player: boolean }

const lead = (r: Rec) => r.text.split(" ")[0];
const num = (r: Rec) => String(r.value);
const name = (r: Rec) => r.name;

export const RECORD_ROWS: RecordRow[] = [
  { key: "highestScore", label: "Highest score", big: lead, who: name, player: true },
  { key: "bestBowling", label: "Best bowling", big: (r) => r.text, who: name, player: true },
  { key: "mostSixesInnings", label: "Most sixes (1 inn)", big: num, who: name, player: true },
  { key: "highestTotal", label: "Highest team total", big: lead, who: name, player: false },
  { key: "lowestAllOut", label: "Lowest all-out total", big: num, who: name, player: false },
  { key: "closestFinish", label: "Closest finish", big: () => null, who: name, player: false },
  { key: "biggestWinRuns", label: "Biggest win (runs)", big: num, who: name, player: false },
  { key: "biggestWinWickets", label: "Biggest win (wickets)", big: num, who: name, player: false },
  { key: "mostRunsInOver", label: "Most runs in an over", big: num, who: (r) => `Bowled by ${r.name}`, player: true },
  { key: "biggestCollapse", label: "Biggest collapse", big: num, who: (r) => `${r.name} batting`, player: false },
];

/** The record's longer line, left out when it only repeats the big number. */
export const recordDetail = (row: RecordRow, r: Rec) => (row.big(r) === r.text ? null : r.text);

export interface RecordGroup { title: string; subtitle: string; keys: (keyof Records)[] }

/** Positive Hall of Fame record groups only. Lowest all-out & biggest collapse live in Hall of Shame. */
export const RECORD_GROUPS: RecordGroup[] = [
  { title: "Individual records", subtitle: "Best single-innings batting & bowling", keys: ["highestScore", "bestBowling", "mostSixesInnings"] },
  { title: "Team & match records", subtitle: "Biggest totals, wins & closest finishes", keys: ["highestTotal", "biggestWinRuns", "biggestWinWickets", "closestFinish"] },
];

/** Negative team records moved into Hall of Shame. */
export const SHAME_RECORD_KEYS: (keyof Records)[] = ["lowestAllOut", "biggestCollapse"];

export interface RecordTile { row: RecordRow; rec: Rec }

/** Fame record tiles per group, omitting unset records. */
export function recordGroups(rec: Records, skip: (keyof Records)[] = []): { title: string; subtitle: string; tiles: RecordTile[] }[] {
  return RECORD_GROUPS.map((g) => ({
    title: g.title,
    subtitle: g.subtitle,
    tiles: g.keys.filter((k) => !skip.includes(k)).flatMap((k) => {
      const row = RECORD_ROWS.find((r) => r.key === k)!, r = rec[k];
      return r ? [{ row, rec: r }] : [];
    }),
  })).filter((g) => g.tiles.length);
}

/** Shame team/collapse record tiles for the top of Hall of Shame. */
export function shameRecordTiles(rec: Records): RecordTile[] {
  return SHAME_RECORD_KEYS.flatMap((k) => {
    const row = RECORD_ROWS.find((r) => r.key === k)!, r = rec[k];
    return r ? [{ row, rec: r }] : [];
  });
}

const FEED: Record<MilestoneKind, (n: string) => string> = {
  "25": (n) => `${n}'s first 25`,
  "50": (n) => `${n}'s first fifty`,
  "100": (n) => `${n}'s first hundred`,
  "3w": (n) => `${n}'s first three-wicket haul`,
  "5w": (n) => `${n}'s first five-for`,
  hatTrick: (n) => `${n} took a hat-trick`,
  fiveSixesOver: (n) => `${n} hit 5 sixes in one over`,
  thirtyOver: (n) => `${n} took 30 off one over`,
  goldenDuck: (n) => `${n}'s first golden duck`,
  maiden: (n) => `${n}'s first maiden over`,
};

export interface FeedItem { name: string; kind: MilestoneKind; label: string; line: string; matchId: string; date: number; isNew: boolean }

/** Positive milestones in one list, newest first (golden ducks live in Hall of Shame). */
export function milestoneFeed(rows: PlayerMilestones[], now = Date.now()): FeedItem[] {
  return rows.flatMap((p) =>
    p.items
      .filter((it) => it.kind !== "goldenDuck")
      .map((it) => ({
        name: p.name, kind: it.kind, label: it.label, line: FEED[it.kind](p.name), matchId: it.matchId, date: it.date, isNew: now - it.date < 7 * DAY,
      })),
  ).sort((a, b) => b.date - a.date || a.name.localeCompare(b.name));
}

export interface ShameGroup { key: keyof HallOfShame; title: string; blurb: string; unit: (n: number) => string; empty: string; lead: (r: ShameRow) => string }

export const SHAME: ShameGroup[] = [
  { key: "expensiveOvers", title: "Most expensive over", blurb: "Most runs conceded by a bowler in a single over.", unit: (n) => plural(n, "run"), empty: "No over has gone for runs yet.", lead: (r) => `${r.name} conceded ${plural(r.value, "run")} in one over.` },
  { key: "ducks", title: "Most ducks", blurb: "Dismissed without scoring a single run.", unit: (n) => plural(n, "duck"), empty: "Not a single duck yet.", lead: (r) => `${r.name} leads with ${plural(r.value, "duck")}.` },
  { key: "goldenDucks", title: "Golden ducks", blurb: "Out on the very first ball faced.", unit: (n) => plural(n, "golden duck"), empty: "Nobody has gone first ball yet.", lead: (r) => `${r.name} has gone first ball ${plural(r.value, "time")}.` },
  { key: "runOutsSuffered", title: "Most run outs", blurb: "Caught short of the crease.", unit: (n) => plural(n, "run out"), empty: "No run outs yet.", lead: (r) => `${r.name} has been run out ${plural(r.value, "time")}.` },
  { key: "runOutsCaused", title: "Partners run out", blurb: "At the non-striker's end when a partner was run out.", unit: (n) => plural(n, "partner"), empty: "No partners left stranded.", lead: (r) => `${r.name} watched ${plural(r.value, "partner")} walk back.` },
  { key: "extrasBowled", title: "Wides & no-balls", blurb: "Most free extras gifted with the ball.", unit: (n) => plural(n, "extra"), empty: "Clean bowling all round.", lead: (r) => `${r.name} gifted ${plural(r.value, "extra")}.` },
];

export const SHAME_FIRST: (keyof HallOfShame)[] = ["expensiveOvers", "ducks", "goldenDucks", "runOutsSuffered"];

export const shameLead = (g: ShameGroup, rows: ShameRow[]): string | null => (rows[0] ? g.lead(rows[0]) : null);

/** Why the best player tops the ranking, from the same numbers the rating uses. */
export function bestWhy(matches: Match[], fmt: Fmt, best: Rated): string {
  const l = leaders(matches.filter((m) => m.status === "done"), fmt).find((x) => x.name.toLowerCase() === best.name.toLowerCase());
  if (!l) return `Rating ${best.rating} over ${plural(best.matches, "match", "matches")}`;
  const field = l.catches + l.runOuts + l.stumpings;
  const bits = [plural(l.runs, "run"), plural(l.wickets, "wicket"), l.sixes ? plural(l.sixes, "six", "sixes") : "", field ? plural(field, "dismissal") + " in the field" : ""].filter(Boolean);
  const list = bits.length > 1 ? `${bits.slice(0, -1).join(", ")} and ${bits[bits.length - 1]}` : bits[0];
  return `Rating ${best.rating}: ${list} in ${plural(l.matches, "match", "matches")}`;
}

export type TopMetric = "rating" | "runs" | "wickets" | "sixes" | "potm" | "pots";

export const TOP_METRICS: { v: TopMetric; label: string }[] = [
  { v: "rating", label: "Rating" }, { v: "runs", label: "Runs" }, { v: "wickets", label: "Wickets" },
  { v: "sixes", label: "Sixes" }, { v: "potm", label: "POTM" }, { v: "pots", label: "POTS" },
];

export interface TopRow { rank: number; name: string; value: number; sub: string }

/** Ranked players for one metric, best first. Rating is the player card score, the rest are career totals. */
export function topList(matches: Match[], fmt: Fmt, metric: TopMetric, n = 8, series: Series[] = []): TopRow[] {
  if (metric === "rating") {
    return ranking(matches, fmt, 1).slice(0, n).map((r, i) => {
      const score = skillScore(r.rating);
      return { rank: i + 1, name: r.name, value: score, sub: `${tierOf(score)} · ${plural(r.matches, "match", "matches")}` };
    });
  }
  if (metric === "potm") {
    const counts = new Map<string, { name: string; value: number }>();
    for (const m of finished(matches, fmt)) {
      const p = playerOfTheMatch(m);
      if (!p) continue;
      const k = p.name.trim().toLowerCase();
      const cur = counts.get(k) ?? { name: p.name, value: 0 };
      cur.value += 1;
      counts.set(k, cur);
    }
    return [...counts.values()]
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
      .slice(0, n)
      .map((l, i) => ({ rank: i + 1, name: l.name, value: l.value, sub: plural(l.value, "award") }));
  }
  if (metric === "pots") {
    const counts = new Map<string, { name: string; value: number }>();
    const fmtMatches = finished(matches, fmt);
    for (const s of series) {
      if (!seriesScore(s, matches).done) continue;
      const sMatches = seriesMatches(s, fmtMatches);
      if (!sMatches.length) continue;
      const p = playerOfTheSeries(s, sMatches);
      if (!p) continue;
      const k = p.name.trim().toLowerCase();
      const cur = counts.get(k) ?? { name: p.name, value: 0 };
      cur.value += 1;
      counts.set(k, cur);
    }
    return [...counts.values()]
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
      .slice(0, n)
      .map((l, i) => ({ rank: i + 1, name: l.name, value: l.value, sub: plural(l.value, "series", "series") }));
  }
  return leaders(matches.filter((m) => m.status === "done"), fmt)
    .map((l) => ({ name: l.name, value: l[metric], matches: l.matches }))
    .filter((l) => l.value > 0)
    .sort((a, b) => b.value - a.value || a.matches - b.matches || a.name.localeCompare(b.name))
    .slice(0, n)
    .map((l, i) => ({ rank: i + 1, name: l.name, value: l.value, sub: plural(l.matches, "match", "matches") }));
}

export interface SeriesRecordTile { title: string; big: string; detail: string; who: string; seriesId: string; player?: string }

/** All-time series records across ended series only: most runs, most wickets, and highest total runs in a series. */
export function seriesRecords(series: Series[], matches: Match[], fmt: Fmt): SeriesRecordTile[] {
  const fmtMatches = finished(matches, fmt);
  let bestInd: { runs: number; balls: number; name: string; seriesName: string; seriesId: string } | null = null;
  let bestWkt: { wickets: number; conceded: number; legal: number; name: string; seriesName: string; seriesId: string } | null = null;
  let bestTot: { runs: number; games: number; seriesName: string; seriesId: string } | null = null;

  for (const s of series) {
    if (!seriesScore(s, matches).done) continue;
    const sMatches = seriesMatches(s, fmtMatches);
    if (!sMatches.length) continue;

    let total = 0;
    for (const m of sMatches) m.innings.forEach((_, i) => { total += E.replay(m, i).runs; });
    if (!bestTot || total > bestTot.runs) bestTot = { runs: total, games: sMatches.length, seriesName: s.name, seriesId: s.id };

    for (const p of seriesPlayers(s, sMatches)) {
      if (p.runs > 0 && (!bestInd || p.runs > bestInd.runs || (p.runs === bestInd.runs && p.balls < bestInd.balls))) {
        bestInd = { runs: p.runs, balls: p.balls, name: p.name, seriesName: s.name, seriesId: s.id };
      }
      if (p.wickets > 0 && (!bestWkt || p.wickets > bestWkt.wickets || (p.wickets === bestWkt.wickets && (p.conceded < bestWkt.conceded || (p.conceded === bestWkt.conceded && p.legal < bestWkt.legal))))) {
        bestWkt = { wickets: p.wickets, conceded: p.conceded, legal: p.legal, name: p.name, seriesName: s.name, seriesId: s.id };
      }
    }
  }

  const out: SeriesRecordTile[] = [];
  if (bestInd) out.push({ title: "Most runs in a series", big: String(bestInd.runs), detail: `${bestInd.balls} balls · ${bestInd.seriesName}`, who: bestInd.name, seriesId: bestInd.seriesId, player: bestInd.name });
  if (bestWkt) out.push({ title: "Most wickets in a series", big: String(bestWkt.wickets), detail: `${plural(bestWkt.conceded, "run")} · ${bestWkt.seriesName}`, who: bestWkt.name, seriesId: bestWkt.seriesId, player: bestWkt.name });
  if (bestTot) out.push({ title: "Highest-scoring series", big: String(bestTot.runs), detail: `${plural(bestTot.games, "match", "matches")}`, who: bestTot.seriesName, seriesId: bestTot.seriesId });
  return out;
}

export interface PlayerBestSeries {
  runs: { runs: number; balls: number; seriesName: string; seriesId: string } | null;
  wickets: { wickets: number; conceded: number; seriesName: string; seriesId: string } | null;
}

/** One player's highest runs and wickets in any ended series (respects a filtered match pool for year views). */
export function playerBestSeries(series: Series[], pool: Match[], allMatches: Match[], name: string, fmt: Fmt = "limited"): PlayerBestSeries {
  const key = name.trim().toLowerCase();
  if (!key) return { runs: null, wickets: null };
  const fmtMatches = finished(pool, fmt);
  let runs: PlayerBestSeries["runs"] = null;
  let wickets: PlayerBestSeries["wickets"] = null;
  for (const s of series) {
    if (!seriesScore(s, allMatches).done) continue;
    const sMatches = seriesMatches(s, fmtMatches);
    if (!sMatches.length) continue;
    const p = seriesPlayers(s, sMatches).find((x) => x.name.trim().toLowerCase() === key);
    if (!p) continue;
    if (p.runs > 0 && (!runs || p.runs > runs.runs || (p.runs === runs.runs && p.balls < runs.balls))) {
      runs = { runs: p.runs, balls: p.balls, seriesName: s.name, seriesId: s.id };
    }
    if (p.wickets > 0 && (!wickets || p.wickets > wickets.wickets || (p.wickets === wickets.wickets && p.conceded < wickets.conceded))) {
      wickets = { wickets: p.wickets, conceded: p.conceded, seriesName: s.name, seriesId: s.id };
    }
  }
  return { runs, wickets };
}

export interface HeroPick { key: "best" | "highestScore" | "bestBowling" | "fastest"; label: string; big: string; who: string; matchId?: string; player?: string }

/** Quickest to a career run mark, shown alongside Individual Records. */
export function fastestHero(speed: SpeedBoard[]): HeroPick | null {
  const fast = speed.find((b) => b.rows.length && b.runs === 50) ?? speed.find((b) => b.rows.length);
  if (!fast) return null;
  return { key: "fastest", label: `Fastest to ${fast.runs} runs`, big: `${fast.rows[0].balls} balls`, who: fast.rows[0].name, matchId: fast.rows[0].matchId, player: fast.rows[0].name };
}

/** The batter and bowler who have met most often, so head to head opens with an answer. */
export const defaultDuel = (matches: Match[], fmt: Fmt): [string, string] | null => busiestDuel(matches, fmt);

export interface Summary { fmt: Fmt; played: number; since: number | null; runs: number; sixes: number; wickets: number; ducks: number; best: Rated | null; records: Records }

/** Short WhatsApp text for the overview's Share button. */
export function shareSummary(s: Summary): string {
  const r = s.records;
  return [
    "Our Gully Book",
    `${plural(s.played, "match", "matches")}${s.since ? ` since ${dateText(s.since)}` : ""}`,
    `${plural(s.runs, "run")}, ${plural(s.sixes, "six", "sixes")}, ${plural(s.wickets, "wicket")}`,
    s.best ? `Best player: ${s.best.name}, rating ${s.best.rating}` : "",
    r.highestScore ? `Highest score: ${r.highestScore.name} ${r.highestScore.text}` : "",
    r.bestBowling ? `Best bowling: ${r.bestBowling.name} ${r.bestBowling.text}` : "",
    r.highestTotal ? `Highest total: ${r.highestTotal.name} ${r.highestTotal.text}` : "",
  ].filter(Boolean).concat("", playFooter("book_text")).join("\n");
}

/** Everything the book shows for one format. Memoise it on matches and series. */
export function bookData(matches: Match[], _teams: { name: string }[], fmt: Fmt = "limited", series: Series[] = []) {
  const speed = careerSpeed(matches, fmt), wicketSpeed = careerWicketSpeed(matches, fmt);
  const o = overview(matches, fmt), best = bestPlayer(matches, fmt), rec = records(matches, fmt);
  const rawMs = milestones(matches, fmt);
  const ms = rawMs
    .map((p) => ({ ...p, items: p.items.filter((it) => it.kind !== "goldenDuck") }))
    .filter((p) => p.items.length > 0);
  return {
    o, speed, wicketSpeed,
    fastest: fastestHero(speed),
    dayRec: dayRecords(matches, fmt),
    seriesRec: seriesRecords(series, matches, fmt),
    partnerships: partnershipRecords(matches, fmt),
    matchups: matchupRecords(matches, fmt),
    tops: Object.fromEntries(TOP_METRICS.map((t) => [t.v, topList(matches, fmt, t.v, 8, series)])) as Record<TopMetric, TopRow[]>,
    best, why: best ? bestWhy(matches, fmt, best) : null, rec,
    shameRecs: shameRecordTiles(rec),
    ms, feed: milestoneFeed(rawMs),
    shame: hallOfShame(matches, fmt),
    duel: defaultDuel(matches, fmt),
    summary: shareSummary({ fmt, played: o.played, since: o.first, runs: o.runs, sixes: o.sixes, wickets: o.wickets, ducks: o.ducks, best, records: rec }),
  };
}
export type BookData = ReturnType<typeof bookData>;

export const emptyBook = (_fmt?: Fmt) =>
  "No matches yet. Finish one and the runs, records and bragging rights land here.";
