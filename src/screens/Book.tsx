import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useStore } from "../store";
import { track } from "../track";
import { EV } from "../events";
import { headToHead, rivalry, type Duel, type Rec } from "../records";
import { playerPool } from "../stats";
import { Badge, BottomNav, Card, cx, Segmented, Sheet } from "../ui";
import {
  bookData, dateText, emptyBook, plural, recordDetail, recordGroups, SECTIONS, SHAME, SHAME_FIRST, shameLead, TOP_METRICS,
  type BookData, type Section, type ShameGroup, type TopMetric,
} from "./book/book";

const label = "text-xs font-medium text-mute";
const ord = (v: number) => {
  const r = v % 100;
  if (r >= 11 && r <= 13) return `${v}th`;
  return `${v}${v % 10 === 1 ? "st" : v % 10 === 2 ? "nd" : v % 10 === 3 ? "rd" : "th"}`;
};
type Pair = [string, string];

/** One quiet card per section when there is nothing to show yet. */
function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <Card className="text-center">
      <p className="font-semibold text-fg">{title}</p>
      <p className="mt-1 text-sm text-mute">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}

function More({ open, set, more, less }: { open: boolean; set: (v: boolean) => void; more: string; less: string }) {
  return (
    <button onClick={() => set(!open)} aria-expanded={open} className="press min-h-11 px-1 text-sm font-semibold text-sun">{open ? less : more}</button>
  );
}

function Block({ id, title, refs, children }: { id: Section; title: string; refs: React.MutableRefObject<Partial<Record<Section, HTMLElement>>>; children: ReactNode }) {
  return (
    <section ref={(el) => { if (el) refs.current[id] = el; }} className="scroll-mt-28 space-y-3 pt-8">
      <h2 className="px-1 text-xl font-bold text-fg">{title}</h2>
      {children}
    </section>
  );
}

function Summary({ d }: { d: BookData }) {
  const tiles: [string, number][] = [["Matches", d.o.played], ["Runs", d.o.runs], ["Sixes", d.o.sixes], ["Wickets", d.o.wickets], ["Ducks", d.o.ducks]];
  return (
    <Card className="!p-3">
      <div className="grid grid-cols-5 gap-1 text-center">
        {tiles.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <p className="truncate text-lg font-extrabold text-fg tabular-nums">{v}</p>
            <p className="text-[11px] font-medium text-mute">{k}</p>
          </div>
        ))}
      </div>
      {(d.o.first != null || d.o.completed < d.o.played) && (
        <p className="mt-2 text-center text-xs text-mute">
          {d.o.first != null && `Since ${dateText(d.o.first)}. `}
          {d.o.completed < d.o.played && `Totals count the ${plural(d.o.completed, "finished match", "finished matches")}.`}
        </p>
      )}
    </Card>
  );
}

/** Label, big number and holder. The top opens the scorecard, the name opens the player. */
function Tile({ title, big, detail, who, matchId, player }: { title: string; big: string | null; detail?: string | null; who: string; matchId: string; player?: string }) {
  const { go, openPlayer } = useStore();
  return (
    <div className="flex min-w-0 flex-col rounded-2xl border border-line bg-panel">
      <button onClick={() => go("scorecard", matchId)} aria-label={`${title}, open scorecard`} className="press min-w-0 px-3 pt-3 text-left">
        <span className={cx("block", label)}>{title}</span>
        {big && <span className="block truncate text-2xl font-extrabold text-fg tabular-nums">{big}</span>}
        {detail && <span className="block text-xs text-mute">{detail}</span>}
      </button>
      {player ? (
        <button onClick={() => openPlayer(player)} className="press flex min-h-11 min-w-0 items-center gap-2 px-3 pb-2 text-left">
          <Badge name={player} size={20} /><span className="truncate text-sm font-medium text-fg">{who}</span>
        </button>
      ) : <p className="truncate px-3 pb-3 pt-1 text-sm font-medium text-mute">{who}</p>}
    </div>
  );
}

function Leaderboard({ d }: { d: BookData }) {
  const { openPlayer } = useStore();
  const [metric, setMetric] = useState<TopMetric>("rating");
  const rows = d.tops[metric];
  const first = rows[0], why = metric === "rating" && d.best && first && d.best.name === first.name ? d.why : null;
  return (
    <div className="space-y-2">
      <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TOP_METRICS.map((t) => (
          <button key={t.v} onClick={() => setMetric(t.v)} aria-pressed={metric === t.v}
            className={cx("press min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold", metric === t.v ? "border-raised bg-raised text-fg" : "border-line text-mute")}>{t.label}</button>
        ))}
      </div>
      {first ? (<>
        <button onClick={() => openPlayer(first.name)} className="press flex w-full items-center gap-3 rounded-2xl bg-sun p-4 text-left text-ink">
          <span className="w-7 text-3xl font-extrabold tabular-nums">1</span>
          <Badge name={first.name} size={44} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-lg font-bold">{first.name}</span>
            <span className="block text-xs font-medium text-ink/70">{why ?? first.sub}</span>
          </span>
          <span className="text-4xl font-extrabold tabular-nums">{first.value}</span>
        </button>
        <div>
          {rows.slice(1).map((r) => (
            <button key={r.name} onClick={() => openPlayer(r.name)} className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-1 text-left first:border-0">
              <span className="w-7 text-base font-bold text-mute tabular-nums">{r.rank}</span>
              <Badge name={r.name} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-fg">{r.name}</span>
                <span className="block text-xs text-mute">{r.sub}</span>
              </span>
              <span className="text-xl font-extrabold text-fg tabular-nums">{r.value}</span>
            </button>
          ))}
        </div>
      </>) : <p className="py-3 text-center text-sm text-mute">Nobody on this board yet.</p>}
    </div>
  );
}

function Fame({ d }: { d: BookData }) {
  const { go, openPlayer } = useStore();
  const [fast, setFast] = useState(false);
  const [fastTab, setFastTab] = useState<"runs" | "wickets">("runs");
  const [partOpen, setPartOpen] = useState(false);
  const [partTab, setPartTab] = useState<"stands" | "pairs">("stands");
  const [dayOpen, setDayOpen] = useState(false);
  const [dayTab, setDayTab] = useState<"runs" | "wickets">("runs");
  if (!d.o.played) return <Empty title="The book is empty" body={emptyBook()} />;
  const heroes = d.heroes.filter((h) => h.key !== "best" && h.matchId);
  const groups = recordGroups(d.rec);
  const speed = d.speed.filter((b) => b.rows.length);
  const wicketSpeed = d.wicketSpeed.filter((b) => b.rows.length);
  return (<>
    <Leaderboard d={d} />
    {heroes.length > 0 && (
      <div className="grid grid-cols-2 gap-2">
        {heroes.map((h) => <Tile key={h.key} title={h.label} big={h.big} who={h.who} matchId={h.matchId!} player={h.who} />)}
      </div>
    )}
    {groups.map((g) => (
      <div key={g.title}>
        <p className={cx("mb-2 px-1", label)}>{g.title}</p>
        <div className="grid grid-cols-2 gap-2">
          {g.tiles.map(({ row, rec }) => (
            <Tile key={row.key} title={row.label} big={row.big(rec)} detail={recordDetail(row, rec)} who={`${row.who(rec)}, ${dateText(rec.date)}`}
              matchId={rec.matchId} player={row.player ? rec.name : undefined} />
          ))}
        </div>
      </div>
    ))}
    {(d.dayRec.topRuns.length > 0 || d.dayRec.topWickets.length > 0) && (
      <div className="space-y-2">
        <p className={cx("px-1", label)}>In a day</p>
        <div className="grid grid-cols-2 gap-2">
          {d.dayRec.topRuns[0] && (() => {
            const x = d.dayRec.topRuns[0];
            return (
              <Tile title="Most runs in a day" big={String(x.runs)} detail={`${plural(x.balls, "ball")} · ${plural(x.matches, "match", "matches")}`}
                who={`${x.name}, ${dateText(x.date)}`} matchId={x.bestMatchId} player={x.name} />
            );
          })()}
          {d.dayRec.topWickets[0] && (() => {
            const x = d.dayRec.topWickets[0];
            return (
              <Tile title="Most wickets in a day" big={String(x.wickets)} detail={`${plural(x.conceded, "run")} · ${plural(x.matches, "match", "matches")}`}
                who={`${x.name}, ${dateText(x.date)}`} matchId={x.bestMatchId} player={x.name} />
            );
          })()}
        </div>
        {(d.dayRec.topRuns.length > 1 || d.dayRec.topWickets.length > 1) && (<>
          <More open={dayOpen} set={setDayOpen} more="Top 5 days" less="Hide top 5 days" />
          {dayOpen && (
            <div className="space-y-2">
              {d.dayRec.topRuns.length > 0 && d.dayRec.topWickets.length > 0 && (
                <Segmented value={dayTab} set={setDayTab} items={[{ v: "runs", label: "Runs" }, { v: "wickets", label: "Wickets" }]} />
              )}
              <Card className="!p-0 overflow-hidden">
                {(dayTab === "runs" || !d.dayRec.topWickets.length) ? d.dayRec.topRuns.map((x, i) => (
                  <button key={`${x.day}-${x.name}`} onClick={() => go("scorecard", x.bestMatchId)}
                    className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                    <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-fg">{x.name}</span>
                      <span className="block text-xs text-mute">{plural(x.balls, "ball")} · {plural(x.matches, "match", "matches")} · {dateText(x.date)}</span>
                    </span>
                    <span className="shrink-0 text-xl font-extrabold text-fg tabular-nums">{x.runs}</span>
                  </button>
                )) : d.dayRec.topWickets.map((x, i) => (
                  <button key={`${x.day}-${x.name}`} onClick={() => go("scorecard", x.bestMatchId)}
                    className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                    <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-fg">{x.name}</span>
                      <span className="block text-xs text-mute">{plural(x.conceded, "run")} · {plural(x.matches, "match", "matches")} · {dateText(x.date)}</span>
                    </span>
                    <span className="shrink-0 text-xl font-extrabold text-fg tabular-nums">{x.wickets}</span>
                  </button>
                ))}
              </Card>
            </div>
          )}
        </>)}
      </div>
    )}
    {d.seriesRec.length > 0 && (
      <div>
        <p className={cx("mb-2 px-1", label)}>Series</p>
        <div className="grid grid-cols-2 gap-2">
          {d.seriesRec.map((r, i) => (
            <div key={r.title} className={cx("flex min-w-0 flex-col rounded-2xl border border-line bg-panel", d.seriesRec.length % 2 === 1 && i === d.seriesRec.length - 1 && "col-span-2")}>
              <button onClick={() => { useStore.setState({ seriesId: r.seriesId }); go("series"); }} className="press min-w-0 px-3 pt-3 text-left">
                <span className={cx("block", label)}>{r.title}</span>
                <span className="block truncate text-2xl font-extrabold text-fg tabular-nums">{r.big}</span>
                <span className="block text-xs text-mute">{r.detail}</span>
              </button>
              {r.player ? (
                <button onClick={() => openPlayer(r.player!)} className="press flex min-h-11 min-w-0 items-center gap-2 px-3 pb-2 text-left">
                  <Badge name={r.player} size={20} /><span className="truncate text-sm font-medium text-fg">{r.who}</span>
                </button>
              ) : <p className="truncate px-3 pb-3 pt-1 text-sm font-medium text-mute">{r.who}</p>}
            </div>
          ))}
        </div>
      </div>
    )}
    {(d.partnerships.highest || d.partnerships.topPairs.length > 0) && (
      <div className="space-y-2">
        <p className={cx("px-1", label)}>Partnerships</p>
        <div className="grid grid-cols-2 gap-2">
          {d.partnerships.highest && (() => {
            const h = d.partnerships.highest;
            return (
              <button onClick={() => go("scorecard", h.matchId)} aria-label="Highest partnership, open scorecard"
                className="press flex min-w-0 flex-col rounded-2xl border border-line bg-panel p-3 text-left">
                <span className={cx("block", label)}>Highest partnership</span>
                <span className="block truncate text-2xl font-extrabold text-fg tabular-nums">{h.runs}{h.unbroken ? "*" : ""}</span>
                <span className="block text-xs text-mute">{ord(h.wicket)} wkt · {plural(h.balls, "ball")}</span>
                <span className="mt-1 block truncate text-sm font-semibold text-fg">{h.a} &amp; {h.b}</span>
                <span className="block truncate text-[11px] text-mute">{h.aRuns} + {h.bRuns}{h.extras > 0 ? ` + ${h.extras} ext` : ""} · {dateText(h.date)}</span>
              </button>
            );
          })()}
          {d.partnerships.topPairs[0] && (() => {
            const bp = d.partnerships.topPairs[0];
            return (
              <button onClick={() => go("scorecard", bp.bestMatchId)} aria-label="Most pair runs, open best stand scorecard"
                className="press flex min-w-0 flex-col rounded-2xl border border-line bg-panel p-3 text-left">
                <span className={cx("block", label)}>Most pair runs</span>
                <span className="block truncate text-2xl font-extrabold text-fg tabular-nums">{bp.runs}</span>
                <span className="block text-xs text-mute">{plural(bp.stands, "stand")} · best {bp.best}{bp.bestUnbroken ? "*" : ""}</span>
                <span className="mt-1 block truncate text-sm font-semibold text-fg">{bp.a} &amp; {bp.b}</span>
                <span className="block truncate text-[11px] text-mute">{plural(bp.balls, "ball")} together</span>
              </button>
            );
          })()}
        </div>
        {(d.partnerships.topStands.length > 1 || d.partnerships.topPairs.length > 1) && (<>
          <More open={partOpen} set={setPartOpen} more="Top 5 partnerships" less="Hide top 5 partnerships" />
          {partOpen && (
            <div className="space-y-2">
              {d.partnerships.topStands.length > 0 && d.partnerships.topPairs.length > 0 && (
                <Segmented value={partTab} set={setPartTab} items={[{ v: "stands", label: "Single stand" }, { v: "pairs", label: "Career pairs" }]} />
              )}
              <Card className="!p-0 overflow-hidden">
                {(partTab === "stands" || !d.partnerships.topPairs.length) ? d.partnerships.topStands.map((p, i) => (
                  <button key={`${p.matchId}-${p.wicket}-${p.a}-${p.b}-${i}`} onClick={() => go("scorecard", p.matchId)}
                    className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                    <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-fg">{p.a} &amp; {p.b}</span>
                      <span className="block truncate text-xs text-mute">{p.aRuns} + {p.bRuns}{p.extras > 0 ? ` + ${p.extras} ext` : ""} · {ord(p.wicket)} wkt · {dateText(p.date)}</span>
                    </span>
                    <span className="shrink-0 text-right tabular-nums">
                      <span className="block text-lg font-extrabold text-fg">{p.runs}{p.unbroken ? "*" : ""}</span>
                      <span className="block text-[11px] text-mute">{p.balls} balls</span>
                    </span>
                  </button>
                )) : d.partnerships.topPairs.map((p, i) => (
                  <button key={`${p.a}-${p.b}`} onClick={() => go("scorecard", p.bestMatchId)}
                    className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                    <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-fg">{p.a} &amp; {p.b}</span>
                      <span className="block truncate text-xs text-mute">{plural(p.stands, "stand")} · {plural(p.balls, "ball")} · best {p.best}{p.bestUnbroken ? "*" : ""}</span>
                    </span>
                    <span className="shrink-0 text-xl font-extrabold text-fg tabular-nums">{p.runs}</span>
                  </button>
                ))}
              </Card>
            </div>
          )}
        </>)}
      </div>
    )}
    {!groups.length && !heroes.length && !d.partnerships.highest && <Empty title="No records yet" body="Finish a match and the first records get set. Then the fun is breaking them." />}
    {(speed.length > 0 || wicketSpeed.length > 0) && (<>
      <More open={fast} set={setFast} more="Fastest to career milestones" less="Hide fastest to career milestones" />
      {fast && (
        <div className="space-y-2">
          {speed.length > 0 && wicketSpeed.length > 0 && (
            <Segmented value={fastTab} set={setFastTab} items={[{ v: "runs", label: "Runs" }, { v: "wickets", label: "Wickets" }]} />
          )}
          <Card className="!p-0 overflow-hidden">
            {(fastTab === "runs" || !wicketSpeed.length ? speed.map((b) => ({ mark: `${b.runs}`, rows: b.rows })) : wicketSpeed.map((b) => ({ mark: `${b.wickets}w`, rows: b.rows }))).map((b) => (
              <div key={b.mark} className="flex gap-3 border-t border-line px-4 py-3 first:border-0">
                <span className="w-14 text-2xl font-extrabold text-fg tabular-nums">{b.mark}</span>
                <div className="min-w-0 flex-1">
                  {b.rows.map((r, i) => (
                    <div key={r.name} className="flex items-center justify-between gap-2">
                      <button onClick={() => openPlayer(r.name)} className={cx("press min-h-9 truncate text-left text-sm", i ? "text-mute" : "font-semibold text-fg")}>{i + 1}. {r.name}</button>
                      <button onClick={() => go("scorecard", r.matchId)} className="press min-h-9 shrink-0 text-xs text-mute tabular-nums">{r.balls} balls, {plural(r.innings, "inning")}</button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </Card>
        </div>
      )}
    </>)}
  </>);
}

function ShameCard({ g, d }: { g: ShameGroup; d: BookData }) {
  const { go, openPlayer } = useStore();
  const [open, setOpen] = useState(false);
  const rows = d.shame[g.key], line = shameLead(g, rows);
  return (
    <Card>
      <p className="font-bold text-fg">{g.title}</p>
      <p className="text-xs text-mute">{g.blurb}</p>
      {line ? (
        <button onClick={() => openPlayer(rows[0].name)} className="press mt-2 min-h-11 text-left font-semibold text-fg">{line}</button>
      ) : <p className="mt-2 text-sm text-mute">{g.empty}</p>}
      {rows.length > 1 && <More open={open} set={setOpen} more="Show more" less="Show less" />}
      {open && rows.slice(1).map((r, i) => (
        <div key={r.name} className="flex items-center gap-3 border-t border-line py-1">
          <span className="w-5 text-sm font-bold text-mute tabular-nums">{i + 2}</span>
          <div className="min-w-0 flex-1">
            <button onClick={() => openPlayer(r.name)} className="press block min-h-9 max-w-full truncate text-left font-medium text-fg">{r.name}</button>
            {r.text && (r.matchId
              ? <button onClick={() => go("scorecard", r.matchId!)} className="press block text-left text-xs text-mute">{r.text}{r.date ? `, ${dateText(r.date)}` : ""}</button>
              : <p className="text-xs text-mute">{r.text}{r.date ? `, ${dateText(r.date)}` : ""}</p>)}
          </div>
          <span className="text-sm font-semibold text-fg tabular-nums">{g.unit(r.value)}</span>
        </div>
      ))}
    </Card>
  );
}

function Shame({ d }: { d: BookData }) {
  const [all, setAll] = useState(false);
  if (!d.o.completed) return <Empty title="Nothing to tease anyone about" body="Finish a match and the ducks, run-outs and wayward overs start piling up here. All in good fun." />;
  const groups = SHAME.filter((g) => all || SHAME_FIRST.includes(g.key));
  return (<>
    {groups.map((g) => <ShameCard key={g.key} g={g} d={d} />)}
    <More open={all} set={setAll} more="More groups" less="Fewer groups" />
  </>);
}

const Streak = ({ k, now, best }: { k: string; now: number; best: number }) => (
  <span className="w-[72px] text-right">
    <span className="block text-[11px] text-mute">{k}</span>
    <span className="font-bold text-fg tabular-nums">{now}</span><span className="text-xs text-mute"> / {best}</span>
  </span>
);

function Streaks({ d }: { d: BookData }) {
  const { openPlayer } = useStore();
  const [all, setAll] = useState(false);
  const players = d.players.filter((p) => p.tens.best || p.wickets.best);
  const teams = [...d.teams].filter((t) => t.best).sort((a, b) => b.best - a.best || b.current - a.current);
  if (!players.length && !teams.length) return <Empty title="No streaks yet" body="Score 10 or more, or take a wicket, in a finished match to start one. Save your teams to track win streaks." />;
  return (<>
    {players.length > 0 && (
      <Card className="!pb-2">
        <p className="text-xs text-mute">Matches in a row with 10 or more runs, and with a wicket. Now / best. Sitting out a match does not break it.</p>
        {(all ? players : players.slice(0, 5)).map((p, i) => (
          <button key={p.name} onClick={() => openPlayer(p.name)} className="press flex min-h-12 w-full items-center gap-3 border-t border-line text-left first:border-0">
            <span className="w-5 text-sm font-bold text-mute tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate font-semibold text-fg">{p.name}</span>
            <Streak k="10+ runs" now={p.tens.current} best={p.tens.best} />
            <Streak k="Wickets" now={p.wickets.current} best={p.wickets.best} />
          </button>
        ))}
        {players.length > 5 && <More open={all} set={setAll} more={`Show all ${players.length}`} less="Show fewer" />}
      </Card>
    )}
    {teams.length > 0 && (
      <div className="flex flex-wrap gap-2">
        {teams.map((t) => (
          <span key={t.name} className="flex items-center gap-2 rounded-full border border-line bg-panel py-1.5 pl-1.5 pr-3">
            <Badge name={t.name} size={24} kind="team" />
            <span className="text-sm font-medium text-fg">{t.name}</span>
            <span className="text-xs text-mute">best {t.best}{t.current > 1 ? `, now ${t.current}` : ""}</span>
          </span>
        ))}
      </div>
    )}
  </>);
}

type Pick = { slots: 1; at: 0 | 1 } | { slots: 2 };

/** The one sheet behind both pickers: tap one name to replace a slot, or two names to set the pair. */
function PickSheet({ title, names, exclude, slots, onDone, onClose }: { title: string; names: string[]; exclude: string[]; slots: 1 | 2; onDone: (picked: string[]) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const left = names.filter((x) => !exclude.includes(x) && !chosen.includes(x));
  const list = left.filter((x) => x.toLowerCase().includes(q.trim().toLowerCase()));
  const pick = (x: string) => {
    const next = [...chosen, x];
    if (next.length === slots) { onDone(next); onClose(); } else setChosen(next);
  };
  return (
    <Sheet title={title} onClose={onClose}>
      {slots === 2 && <p className="mb-2 text-sm text-mute">{chosen.length ? `${chosen[0]} and ...` : "Tap the first, then the second."}</p>}
      {names.length > 8 && <input aria-label="Search players" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" autoFocus
        className="mb-3 min-h-12 w-full rounded-2xl border-2 border-line bg-panel px-4 outline-none focus:border-sun" />}
      <div className="pb-4">
        {list.map((x) => (
          <button key={x} onClick={() => pick(x)} className="press flex min-h-12 w-full items-center gap-3 border-t border-line py-2 text-left first:border-0">
            <Badge name={x} size={34} /><span className="font-semibold text-fg">{x}</span>
          </button>
        ))}
        {!list.length && <p className="py-4 text-center text-sm text-mute">No one by that name.</p>}
      </div>
    </Sheet>
  );
}

function PairRow({ pair, names, what, set }: { pair: Pair | null; names: string[]; what: string; set: (p: Pair) => void }) {
  const [pick, setPick] = useState<Pick | null>(null);
  const slot = (v: string | undefined, at: 0 | 1) => (
    <button onClick={() => setPick({ slots: 1, at })} aria-label={v ? `Change ${v}` : `Pick ${what}`}
      className="press flex min-h-14 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-line bg-panel px-3 text-left">
      {v ? <><Badge name={v} size={28} /><span className="truncate text-sm font-semibold text-fg">{v}</span></> : <span className="text-sm text-mute">Pick {what}</span>}
    </button>
  );
  const apply = (got: string[]) => {
    if (pick?.slots === 2) set([got[0], got[1]]);
    else if (pick && pair) set(pick.at === 0 ? [got[0], pair[1]] : [pair[0], got[0]]);
  };
  return (<>
    <div className="flex items-center gap-2">
      {slot(pair?.[0], 0)}
      <button onClick={() => pair && set([pair[1], pair[0]])} disabled={!pair} aria-label="Swap"
        className="press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-key font-bold text-fg disabled:opacity-35">⇄</button>
      {slot(pair?.[1], 1)}
    </div>
    <button onClick={() => setPick({ slots: 2 })} className="press min-h-11 px-1 text-sm font-semibold text-sun">Pick two {what}s</button>
    {pick && <PickSheet title={pick.slots === 2 ? `Pick two ${what}s` : `Pick ${what}`} names={names} slots={pick.slots} onDone={apply} onClose={() => setPick(null)}
      exclude={pick.slots === 1 && pair ? [pair[pick.at === 0 ? 1 : 0]] : []} />}
  </>);
}

function DuelCard({ x }: { x: Duel }) {
  return (
    <Card>
      <p className={label}>{x.batter} batting to {x.bowler}</p>
      {x.balls || x.dismissals ? (
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          {[[`${x.runs}`, `runs off ${plural(x.balls, "ball")}`], [`${x.dismissals}`, x.dismissals === 1 ? "dismissal" : "dismissals"], [x.strikeRate.toFixed(0), "strike rate"]].map(([v, k]) => (
            <div key={k} className="rounded-2xl bg-key px-2 py-2.5">
              <p className="text-2xl font-extrabold text-fg tabular-nums">{v}</p>
              <p className="text-[11px] font-medium text-mute">{k}</p>
            </div>
          ))}
        </div>
      ) : <p className="mt-1 text-sm text-mute">{x.batter} has not faced {x.bowler} yet.</p>}
    </Card>
  );
}

function Rivals({ d }: { d: BookData }) {
  const { matches, teams, go } = useStore();
  const players = useMemo(() => playerPool(matches, teams), [matches, teams]);
  const teamNames = teams.map((t) => t.name);
  const [duelPick, setDuelPick] = useState<Pair | null>(null), [teamPick, setTeamPick] = useState<Pair | null>(null);
  const [muOpen, setMuOpen] = useState(false);
  const [muTab, setMuTab] = useState<"career" | "inn" | "outs">("career");
  const duel = duelPick ?? d.duel, rival = teamPick ?? d.rival;
  const h = useMemo(() => (duel ? headToHead(matches, duel[0], duel[1], "limited") : null), [matches, duel]);
  const r = useMemo(() => (rival ? rivalry(matches, rival[0], rival[1], "limited") : null), [matches, rival]);
  const canDuel = players.length >= 2, canRival = teamNames.length >= 2;
  if (!canDuel && !canRival) {
    return <Empty title="Nothing to compare yet" body="Name your players when you set up a match, or save two teams, and head to head and rivalries land here."
      action={<button onClick={() => go("teams")} className="press min-h-12 rounded-2xl border-2 border-line px-5 font-semibold text-fg">Go to teams</button>} />;
  }
  const biggest = (x: Rec | null, y: Rec | null) => [x?.text, y?.text].filter(Boolean).join(". ") || "No wins yet";
  const topBat = d.matchups.topScorers[0] ?? null;
  const topInn = d.matchups.topInnings[0] ?? null;
  const topBowl = d.matchups.topDismissals[0] ?? null;
  const hasMatchups = !!(topBat || topInn || topBowl);
  const loadDuel = (a: string, b: string) => { track(EV.head_to_head); setDuelPick([a, b]); };
  return (<>
    {hasMatchups && (
      <div className="space-y-2 pb-2">
        <p className={cx("px-1", label)}>Matchup records</p>
        <div className="grid grid-cols-2 gap-2">
          {topBat && (
            <button onClick={() => loadDuel(topBat.batter, topBat.bowler)}
              className="press flex min-w-0 flex-col rounded-2xl border border-line bg-panel p-3 text-left">
              <span className={cx("block", label)}>Most runs vs bowler</span>
              <span className="block truncate text-2xl font-extrabold text-fg tabular-nums">{topBat.runs}</span>
              <span className="block text-xs text-mute">{plural(topBat.balls, "ball")} · SR {topBat.strikeRate.toFixed(0)}</span>
              <span className="mt-1 block truncate text-sm font-semibold text-fg">{topBat.batter}</span>
              <span className="block truncate text-[11px] text-mute">off {topBat.bowler}{topBat.dismissals ? ` · ${plural(topBat.dismissals, "out")}` : ""}</span>
            </button>
          )}
          {topBowl && (
            <button onClick={() => loadDuel(topBowl.batter, topBowl.bowler)}
              className="press flex min-w-0 flex-col rounded-2xl border border-line bg-panel p-3 text-left">
              <span className={cx("block", label)}>Most outs vs batter</span>
              <span className="block truncate text-2xl font-extrabold text-fg tabular-nums">{topBowl.dismissals}</span>
              <span className="block text-xs text-mute">{plural(topBowl.runs, "run")} · {plural(topBowl.balls, "ball")}</span>
              <span className="mt-1 block truncate text-sm font-semibold text-fg">{topBowl.bowler}</span>
              <span className="block truncate text-[11px] text-mute">dismissed {topBowl.batter}</span>
            </button>
          )}
        </div>
        {topInn && (
          <button onClick={() => go("scorecard", topInn.matchId)}
            className="press flex w-full items-center justify-between gap-2 rounded-2xl border border-line bg-panel px-3 py-2.5 text-left">
            <span className="min-w-0 flex-1 truncate text-xs text-mute">
              Best in 1 inn: <span className="font-semibold text-fg">{topInn.batter}</span> {topInn.runs} ({topInn.balls}) off {topInn.bowler}
            </span>
            <span className="shrink-0 text-[11px] text-mute">{dateText(topInn.date)}</span>
          </button>
        )}
        <More open={muOpen} set={setMuOpen} more="Top 5 matchups" less="Hide top 5 matchups" />
        {muOpen && (
          <div className="space-y-2">
            <Segmented value={muTab} set={setMuTab} items={[{ v: "career", label: "Career runs" }, { v: "inn", label: "1 innings" }, { v: "outs", label: "Most outs" }]} />
            <Card className="!p-0 overflow-hidden">
              {muTab === "career" && d.matchups.topScorers.map((x, i) => (
                <button key={`${x.batter}-${x.bowler}`} onClick={() => loadDuel(x.batter, x.bowler)}
                  className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                  <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-fg">{x.batter} off {x.bowler}</span>
                    <span className="block text-xs text-mute">{plural(x.balls, "ball")} · SR {x.strikeRate.toFixed(0)}{x.dismissals ? ` · ${plural(x.dismissals, "out")}` : ""}</span>
                  </span>
                  <span className="shrink-0 text-xl font-extrabold text-fg tabular-nums">{x.runs}</span>
                </button>
              ))}
              {muTab === "inn" && d.matchups.topInnings.map((x, i) => (
                <button key={`${x.matchId}-${x.batter}-${x.bowler}-${i}`} onClick={() => go("scorecard", x.matchId)}
                  className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                  <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-fg">{x.batter} off {x.bowler}</span>
                    <span className="block text-xs text-mute">{plural(x.balls, "ball")} · {dateText(x.date)}</span>
                  </span>
                  <span className="shrink-0 text-xl font-extrabold text-fg tabular-nums">{x.runs}</span>
                </button>
              ))}
              {muTab === "outs" && (d.matchups.topDismissals.length ? d.matchups.topDismissals.map((x, i) => (
                <button key={`${x.bowler}-${x.batter}`} onClick={() => loadDuel(x.batter, x.bowler)}
                  className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                  <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-fg">{x.bowler} vs {x.batter}</span>
                    <span className="block text-xs text-mute">{plural(x.runs, "run")} · {plural(x.balls, "ball")}</span>
                  </span>
                  <span className="shrink-0 text-xl font-extrabold text-fg tabular-nums">{x.dismissals}</span>
                </button>
              )) : <p className="px-4 py-3 text-center text-sm text-mute">No bowler-credited dismissals yet.</p>)}
            </Card>
          </div>
        )}
      </div>
    )}
    {canDuel && (<>
      <p className={cx("px-1", label)}>Head to head</p>
      <PairRow pair={duel} names={players} what="player" set={(p) => { track(EV.head_to_head); setDuelPick(p); }} />
      {h ? <><DuelCard x={h.aBatting} /><DuelCard x={h.bBatting} /></>
        : <p className="text-center text-sm text-mute">Pick two players to see who has the upper hand, bat against ball, both ways.</p>}
    </>)}
    {canRival && (<>
      <p className={cx("px-1 pt-3", label)}>Team rivalry</p>
      <PairRow pair={rival} names={teamNames} what="team" set={(p) => { track(EV.rivalry); setTeamPick(p); }} />
      {r && (r.played ? (<>
        <Card>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
            <div className="min-w-0"><p className="truncate font-semibold text-teal">{r.a}</p><p className={cx("text-5xl font-extrabold tabular-nums", r.wonA > r.wonB ? "text-sun" : "text-fg")}>{r.wonA}</p></div>
            <p className="text-mute">wins</p>
            <div className="min-w-0"><p className="truncate font-semibold text-teal">{r.b}</p><p className={cx("text-5xl font-extrabold tabular-nums", r.wonB > r.wonA ? "text-sun" : "text-fg")}>{r.wonB}</p></div>
          </div>
          <p className="mt-3 text-center text-sm text-mute">{plural(r.played, "match", "matches")} played{r.tied ? `, ${plural(r.tied, "tie")}` : ""}{r.drawn ? `, ${plural(r.drawn, "draw")}` : ""}</p>
        </Card>
        <Card className="!p-0 overflow-hidden">
          {r.last5.map((x) => (
            <button key={x.matchId} onClick={() => go("scorecard", x.matchId)} className="press flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left first:border-0">
              {x.winner ? <Badge name={x.winner} size={32} kind="team" />
                : <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-key text-xs font-bold text-mute">=</span>}
              <span className="min-w-0 flex-1 text-sm font-medium text-fg">{x.text}</span>
              <span className="shrink-0 text-xs text-mute">{dateText(x.date)}</span>
            </button>
          ))}
        </Card>
        <Card>
          <p className={label}>Biggest win for {r.a}</p>
          <p className="text-sm text-fg">{biggest(r.biggestA.byRuns, r.biggestA.byWickets)}</p>
          <p className={cx("mt-3", label)}>Biggest win for {r.b}</p>
          <p className="text-sm text-fg">{biggest(r.biggestB.byRuns, r.biggestB.byWickets)}</p>
        </Card>
      </>) : <p className="text-center text-sm text-mute">{r.a} and {r.b} have not finished a match against each other yet. Time to settle it.</p>)}
    </>)}
  </>);
}

function Milestones({ d }: { d: BookData }) {
  const { go, openPlayer } = useStore();
  const [all, setAll] = useState(false);
  if (!d.feed.length) return <Empty title="No milestones yet" body="First 25s, fifties, hat-tricks and maidens show up here the moment someone gets one." />;
  return (<>
    <Card className="!p-0 overflow-hidden">
      {d.feed.slice(0, 5).map((f) => (
        <div key={`${f.name}-${f.kind}`} className="flex items-center gap-1 border-t border-line pl-3 first:border-0">
          <button onClick={() => openPlayer(f.name)} aria-label={f.name} className="press grid min-h-12 place-items-center pr-2"><Badge name={f.name} size={28} /></button>
          <button onClick={() => go("scorecard", f.matchId)} className="press flex min-h-12 min-w-0 flex-1 items-center gap-2 pr-4 text-left">
            <span className="min-w-0 flex-1 font-semibold text-fg">{f.line}<span className="font-normal text-mute">, {dateText(f.date)}</span></span>
            {f.isNew && <span className="rounded-full bg-sun px-2 py-0.5 text-[11px] font-bold text-ink">New</span>}
          </button>
        </div>
      ))}
    </Card>
    <More open={all} set={setAll} more="All milestones by player" less="Hide milestones by player" />
    {all && d.ms.map((p) => (
      <Card key={p.name}>
        <button onClick={() => openPlayer(p.name)} className="press mb-3 flex w-full items-center gap-3 text-left">
          <Badge name={p.name} size={36} />
          <span className="flex-1 font-semibold text-fg">{p.name}</span>
          <span className="text-sm text-mute">{plural(p.items.length, "badge")}</span>
        </button>
        <div className="flex flex-wrap gap-2">
          {p.items.map((it) => (
            <button key={it.kind} onClick={() => go("scorecard", it.matchId)} className="press min-h-9 rounded-full bg-key px-3 py-1.5 text-left text-sm font-semibold text-fg">
              {it.label}{it.count > 1 && <span className="text-sun"> ×{it.count}</span>}
              <span className="font-normal text-mute"> · {dateText(it.date)}</span>
            </button>
          ))}
        </div>
      </Card>
    ))}
  </>);
}

export default function Book() {
  const { matches, teams, series, go } = useStore();
  const d = useMemo(() => bookData(matches, teams, "limited", series), [matches, teams, series]);
  const [active, setActive] = useState<Section>("fame");
  const refs = useRef<Partial<Record<Section, HTMLElement>>>({});
  const chips = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const spy = () => {
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let cur: Section = SECTIONS[0].v;
      for (const s of SECTIONS) { const el = refs.current[s.v]; if (el && el.getBoundingClientRect().top <= 130) cur = s.v; }
      setActive(end ? SECTIONS[SECTIONS.length - 1].v : cur);
    };
    spy();
    window.addEventListener("scroll", spy, { passive: true });
    return () => window.removeEventListener("scroll", spy);
  }, []);

  useEffect(() => {
    const row = chips.current, el = row?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (row && el) row.scrollTo({ left: el.offsetLeft - 16, behavior: "smooth" });
  }, [active]);

  const jump = (s: Section) => {
    track(EV.book_section, { section: s });
    setActive(s);
    refs.current[s]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const share = () => { track(EV.share, { what: "book" }); window.open("https://wa.me/?text=" + encodeURIComponent(d.summary), "_blank"); };

  return (
    <div className="min-h-screen pb-28">
      <div className="sticky top-0 z-30 border-b border-line bg-cream/95 px-4 pt-[max(8px,env(safe-area-inset-top))] pb-2 backdrop-blur">
        <div className="mx-auto max-w-[480px]">
          <div className="flex items-center gap-2">
            <button onClick={() => go("home")} aria-label="Back" className="press grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-key text-xl font-bold text-fg">←</button>
            <h1 className="min-w-0 flex-1 text-lg font-bold text-fg">Gully Book</h1>
            <button onClick={share} disabled={!d.o.played} aria-label="Share the book on WhatsApp"
              className="press min-h-11 shrink-0 rounded-2xl bg-key px-3 text-sm font-semibold text-fg disabled:opacity-40">Share</button>
          </div>
          <div ref={chips} className="mt-2 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {SECTIONS.map((s) => (
              <button key={s.v} onClick={() => jump(s.v)} aria-pressed={active === s.v}
                className={cx("press min-h-11 shrink-0 rounded-full border px-3.5 text-sm font-semibold", active === s.v ? "border-sun bg-sun text-ink" : "border-line text-mute")}>{s.label}</button>
            ))}
          </div>
        </div>
      </div>
      <main className="mx-auto max-w-[480px] space-y-3 px-4 pt-3">
        {d.o.played > 0 && <Summary d={d} />}
        <Block id="fame" title="Hall of fame" refs={refs}><Fame d={d} /></Block>
        <Block id="shame" title="Hall of shame" refs={refs}><Shame d={d} /></Block>
        <Block id="streaks" title="Streaks" refs={refs}><Streaks d={d} /></Block>
        <Block id="rivals" title="Rivals" refs={refs}><Rivals d={d} /></Block>
        <Block id="milestones" title="Milestones" refs={refs}><Milestones d={d} /></Block>
      </main>
      <BottomNav />
    </div>
  );
}
