import { useMemo, useState } from "react";
import * as E from "../engine/engine";
import { useStore } from "../store";
import { economy, fmtOf, leaders, realMatches, strikeRate, type Leader } from "../stats";
import { overview } from "../records";
import { Badge, BottomNav, Card, ConfirmSheet, cx, Header, Segmented } from "../ui";
import type { Match } from "../engine/types";
import { MatchCard } from "./Home";
import { csvName, statsCsv } from "../csv";
import { downloadCsv } from "../share";

export function History() {
  const { matches, remove, go } = useStore();
  const [q, setQ] = useState("");
  const [f, setF] = useState<"all" | "live" | "done">("all");
  const [ask, setAsk] = useState<Match | null>(null);
  const list = matches.filter((m) =>
    (f === "all" || (f === "done" ? m.status === "done" : m.status !== "done")) &&
    m.teams.some((t) => t.name.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="min-h-screen pb-10">
      <Header title="History" back={() => go("home")}>
        <input aria-label="Search a team" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a team"
          className="mt-3 min-h-12 w-full rounded-2xl bg-panel px-4 font-medium outline-none placeholder:text-mute" />
      </Header>
      <main className="mx-auto max-w-[480px] space-y-3 px-4 pt-4">
        <Segmented value={f} set={setF} items={[{ v: "all", label: "All" }, { v: "live", label: "Live" }, { v: "done", label: "Results" }]} />
        {list.map((m) => <MatchCard key={m.id} m={m} onHold={() => setAsk(m)} />)}
        {list.length > 0 && <p className="text-center text-xs text-mute">Hold a match to delete it.</p>}
        {!list.length && <p className="pt-8 text-center text-mute">No matches here yet.</p>}
      </main>
      {ask && <ConfirmSheet title="Delete this match?" body={`${ask.teams[0].name} vs ${ask.teams[1].name}. Its runs and wickets come off everyone's stats.`}
        yes="Delete" danger onYes={() => remove(ask.id)} onClose={() => setAsk(null)} />}
    </div>
  );
}

type Board = "runs" | "wickets" | "sr" | "sixes" | "field";
type StatRow = { r: Leader; big: string; sub: string; rightSub: string };

const MIN_MATCH_OPTIONS: { v: number; label: string }[] = [
  { v: 0, label: "All" },
  { v: 5, label: "5+" },
  { v: 10, label: "10+" },
];

/** Overall totals across finished matches, above the leaderboard. */
function Summary({ matches, players }: { matches: Match[]; players: number }) {
  const o = overview(matches, "limited");
  if (!o.played) return null;
  const tiles: [string, number][] = [["Runs", o.runs], ["Wickets", o.wickets], ["Sixes", o.sixes], ["Fours", o.fours], ["Players", players]];
  return (
    <div className="stadium rounded-3xl p-5">
      <p className="text-xs font-medium text-mute">Overall</p>
      <p className="mt-1 text-5xl font-extrabold leading-none text-fg tabular-nums">{o.played} <span className="text-sm font-medium text-teal">{o.played === 1 ? "match" : "matches"}</span></p>
      <div className="mt-4 grid grid-cols-5 gap-1 border-t border-white/10 pt-3 text-center">
        {tiles.map(([k, v]) => <div key={k}><p className="text-base font-extrabold text-fg tabular-nums">{v}</p><p className="text-[11px] text-mute">{k}</p></div>)}
      </div>
      {o.completed < o.played && <p className="mt-3 text-xs text-mute">Totals count the {o.completed} finished {o.completed === 1 ? "match" : "matches"}.</p>}
    </div>
  );
}

export function Stats() {
  const { matches, openPlayer } = useStore();
  const fmt = "limited" as const;
  const [b, setB] = useState<Board>("runs");
  const [q, setQ] = useState("");
  const [minMatches, setMinMatches] = useState<number>(0);

  const all = useMemo(() => leaders(matches, fmt), [matches]);
  const outsMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of realMatches(matches).filter((x) => fmtOf(x) === fmt)) {
      m.innings.forEach((_, i) => {
        const st = E.replay(m, i);
        for (const bt of st.bat.values()) {
          if (!bt.out && !((bt.outs ?? 0) > 0)) continue;
          const k = E.playerName(m, bt.id).toLowerCase();
          map.set(k, (map.get(k) ?? 0) + 1);
        }
      });
    }
    return map;
  }, [matches]);

  const dismissals = (r: Leader) => r.catches + r.runOuts + r.stumpings;
  const batAvgText = (r: Leader) => {
    const outs = outsMap.get(r.name.toLowerCase()) ?? 0;
    return outs > 0 ? (r.runs / outs).toFixed(1) : `${r.runs}*`;
  };

  const baseRows: StatRow[] = {
    runs: [...all]
      .filter((r) => r.runs > 0)
      .sort((x, y) => y.runs - x.runs)
      .map((r) => ({
        r,
        big: `${r.runs}`,
        sub: `${r.matches}m · ${r.balls}b · ${r.fours}×4 ${r.sixes}×6`,
        rightSub: `SR ${strikeRate(r.runs, r.balls).toFixed(0)} · Avg ${batAvgText(r)}`,
      })),
    wickets: [...all]
      .filter((r) => r.wickets > 0)
      .sort((x, y) => y.wickets - x.wickets || x.conceded - y.conceded)
      .map((r) => ({
        r,
        big: `${r.wickets}`,
        sub: `${E.oversText(r.legal)} ov · ${r.conceded}r · ${r.matches}m`,
        rightSub: `Econ ${economy(r.conceded, r.legal).toFixed(1)} · Avg ${(r.conceded / r.wickets).toFixed(1)}`,
      })),
    sr: [...all]
      .filter((r) => r.balls >= 10)
      .sort((x, y) => strikeRate(y.runs, y.balls) - strikeRate(x.runs, x.balls))
      .map((r) => ({
        r,
        big: strikeRate(r.runs, r.balls).toFixed(0),
        sub: `${r.runs} off ${r.balls}b · ${r.matches}m`,
        rightSub: `${r.fours}×4 · ${r.sixes}×6`,
      })),
    sixes: [...all]
      .filter((r) => r.sixes > 0)
      .sort((x, y) => y.sixes - x.sixes || y.runs - x.runs)
      .map((r) => ({
        r,
        big: `${r.sixes}`,
        sub: `${r.runs} runs · ${r.fours} fours · ${r.matches}m`,
        rightSub: r.balls ? `${(r.balls / r.sixes).toFixed(1)} b/6` : "",
      })),
    field: [...all]
      .filter((r) => dismissals(r) > 0)
      .sort((x, y) => dismissals(y) - dismissals(x) || y.catches - x.catches)
      .map((r) => ({
        r,
        big: `${dismissals(r)}`,
        sub: `${r.catches} ct · ${r.runOuts} ro · ${r.stumpings} st`,
        rightSub: `${r.matches} match${r.matches === 1 ? "" : "es"}`,
      })),
  }[b];

  const query = q.trim().toLowerCase();
  const filtered = baseRows.filter((row) => row.r.matches >= minMatches && (!query || row.r.name.toLowerCase().includes(query)));
  const isFiltered = minMatches > 0 || !!query;

  const emptyMsg = !matches.some((m) => fmtOf(m) === fmt)
    ? "Name your players when setting up a match and they show up here."
    : isFiltered
      ? "No players match the current search or filter."
      : b === "field"
        ? "Name the fielder on a wicket to count it."
        : "Nothing here yet.";

  return (
    <div className="min-h-screen pb-28">
      <Header title="Stats">
        <div className="relative mt-3">
          <input aria-label="Search a player" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a player"
            className="min-h-12 w-full rounded-2xl bg-panel pl-4 pr-11 font-medium outline-none placeholder:text-mute focus:ring-2 focus:ring-sun" />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label="Clear search"
              className="press absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-sm font-bold text-mute">✕</button>
          )}
        </div>
      </Header>
      <main className="mx-auto max-w-[480px] space-y-3 px-4 pt-4">
        <Summary matches={matches} players={all.length} />
        <Segmented value={b} set={setB} items={[{ v: "runs", label: "Runs" }, { v: "wickets", label: "Wkts" }, { v: "sr", label: "SR" }, { v: "sixes", label: "6s" }, { v: "field", label: "Field" }]} />
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5">
            <span className="mr-0.5 text-xs font-medium text-mute">Min matches</span>
            {MIN_MATCH_OPTIONS.map((opt) => (
              <button key={opt.v} type="button" onClick={() => setMinMatches(opt.v)} aria-pressed={minMatches === opt.v}
                className={cx("press min-h-9 rounded-full border px-3 text-xs font-semibold",
                  minMatches === opt.v ? "border-sun bg-sun text-ink" : "border-line bg-panel text-mute")}>{opt.label}</button>
            ))}
          </div>
          {isFiltered && (
            <span className="text-xs text-mute tabular-nums">{filtered.length} of {baseRows.length}</span>
          )}
        </div>
        {b === "sr" && <p className="text-center text-xs text-mute">Players with at least 10 balls faced{minMatches > 0 ? ` and ${minMatches}+ matches` : ""}</p>}
        <Card className="!p-0 overflow-hidden">
          {filtered.map(({ r, big, sub, rightSub }, i) => (
            <button key={r.name} onClick={() => openPlayer(r.name)} className="press flex w-full items-center gap-2.5 border-t border-line px-3.5 py-3 text-left first:border-0">
              <span className={cx("w-5 shrink-0 text-center tabular-nums", i === 0 ? "text-base font-extrabold text-sun" : "text-sm font-bold text-mute")}>{i + 1}</span>
              <Badge name={r.name} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-fg">{r.name}</span>
                <span className="block truncate text-[11px] text-mute tabular-nums">{sub}</span>
              </span>
              <span className="shrink-0 text-right tabular-nums">
                <span className="block text-xl font-extrabold leading-tight text-fg">{big}</span>
                {rightSub && <span className="block whitespace-nowrap text-[10.5px] font-medium text-mute">{rightSub}</span>}
              </span>
            </button>
          ))}
          {!filtered.length && (
            <div className="p-6 text-center">
              <p className="text-sm text-mute">{emptyMsg}</p>
              {isFiltered && (
                <button type="button" onClick={() => { setQ(""); setMinMatches(0); }}
                  className="press mt-3 min-h-10 rounded-full border border-line bg-key px-4 text-xs font-semibold text-sun">Reset filters</button>
              )}
            </div>
          )}
        </Card>
        {all.length > 0 && <button onClick={() => downloadCsv(statsCsv(matches, fmt), csvName(fmt))}
          className="press mx-auto block min-h-10 px-3 text-sm font-semibold text-mute">Export CSV</button>}
      </main>
      <BottomNav />
    </div>
  );
}
