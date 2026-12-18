import { useMemo, useState } from "react";
import { useStore } from "../store";
import { track } from "../track";
import { EV } from "../events";
import { headToHead, type Duel } from "../records";
import { playerPool } from "../stats";
import { Badge, BottomNav, Card, cx, Segmented, Sheet } from "../ui";
import {
  bookData, dateText, emptyBook, plural, recordDetail, recordGroups, SECTIONS, SHAME, SHAME_FIRST, TOP_METRICS,
  type BookData, type Section, type ShameGroup, type TopMetric,
} from "./book/book";

const ord = (v: number) => {
  const r = v % 100;
  if (r >= 11 && r <= 13) return `${v}th`;
  return `${v}${v % 10 === 1 ? "st" : v % 10 === 2 ? "nd" : v % 10 === 3 ? "rd" : "th"}`;
};
type Pair = [string, string];

/** Clear section heading with a 1-line description so any viewer instantly understands the block. */
function SectionHead({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="px-1 pt-2">
      <h2 className="text-base font-extrabold tracking-tight text-fg">{title}</h2>
      {subtitle && <p className="text-xs text-mute">{subtitle}</p>}
    </div>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <Card className="py-8 text-center">
      <p className="font-semibold text-fg">{title}</p>
      <p className="mt-1 text-sm text-mute">{body}</p>
    </Card>
  );
}

function More({ open, set, more, less }: { open: boolean; set: (v: boolean) => void; more: string; less: string }) {
  return (
    <button type="button" onClick={() => set(!open)} aria-expanded={open}
      className="press min-h-10 w-full rounded-2xl border border-line bg-panel/60 px-3 text-xs font-semibold text-sun">
      {open ? less : more}
    </button>
  );
}

function Summary({ d }: { d: BookData }) {
  const tiles: [string, number][] = [
    ["Matches", d.o.played],
    ["Runs", d.o.runs],
    ["Sixes", d.o.sixes],
    ["Wickets", d.o.wickets],
  ];
  return (
    <Card className="!p-3.5">
      <div className="grid grid-cols-4 gap-2 text-center">
        {tiles.map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-key/70 py-2">
            <p className="truncate text-lg font-extrabold text-fg tabular-nums">{v}</p>
            <p className="text-[11px] font-medium text-mute">{k}</p>
          </div>
        ))}
      </div>
      {(d.o.first != null || d.o.completed < d.o.played) && (
        <p className="mt-2.5 text-center text-[11px] text-mute">
          {d.o.first != null && `Archive since ${dateText(d.o.first)}`}
          {d.o.completed < d.o.played && ` · Totals count ${plural(d.o.completed, "finished match", "finished matches")}`}
        </p>
      )}
    </Card>
  );
}

/** Clean, scannable record card. Top opens scorecard; bottom opens player profile. */
function Tile({
  title, big, detail, who, matchId, player, tone = "default",
}: {
  title: string; big: string | null; detail?: string | null; who: string; matchId: string; player?: string; tone?: "default" | "shame";
}) {
  const { go, openPlayer } = useStore();
  return (
    <div className={cx(
      "flex min-w-0 flex-col justify-between rounded-2xl border bg-panel",
      tone === "shame" ? "border-out/35 bg-out/[0.04]" : "border-line",
    )}>
      <button type="button" onClick={() => go("scorecard", matchId)} aria-label={`${title}, open scorecard`}
        className="press min-w-0 px-3.5 pt-3 pb-1 text-left">
        <span className={cx("block text-[11px] font-semibold uppercase tracking-wide", tone === "shame" ? "text-out/90" : "text-mute")}>{title}</span>
        {big && <span className={cx("mt-0.5 block truncate text-2xl font-extrabold tabular-nums", tone === "shame" ? "text-out" : "text-fg")}>{big}</span>}
        {detail && <span className="mt-0.5 block truncate text-xs text-mute">{detail}</span>}
      </button>
      {player ? (
        <button type="button" onClick={() => openPlayer(player)}
          className="press mt-1 flex min-h-10 min-w-0 items-center gap-2 border-t border-line/60 px-3.5 py-2 text-left">
          <Badge name={player} size={20} />
          <span className="truncate text-xs font-semibold text-fg">{who}</span>
        </button>
      ) : (
        <p className="mt-1 truncate border-t border-line/60 px-3.5 py-2 text-xs font-medium text-mute">{who}</p>
      )}
    </div>
  );
}

function Leaderboard({ d }: { d: BookData }) {
  const { openPlayer } = useStore();
  const [metric, setMetric] = useState<TopMetric>("rating");
  const [showAll, setShowAll] = useState(false);
  const rows = d.tops[metric];
  const first = rows[0];
  const why = metric === "rating" && d.best && first && d.best.name === first.name ? d.why : null;
  const rest = showAll ? rows.slice(1) : rows.slice(1, 5);

  return (
    <div className="space-y-2.5">
      <SectionHead title="Top performers" subtitle="Career leaders across finished matches" />
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TOP_METRICS.map((t) => (
          <button type="button" key={t.v} onClick={() => { setMetric(t.v); setShowAll(false); }} aria-pressed={metric === t.v}
            className={cx("press min-h-10 shrink-0 rounded-full border px-3.5 text-xs font-semibold",
              metric === t.v ? "border-sun bg-sun text-ink" : "border-line bg-panel text-mute")}>
            {t.label}
          </button>
        ))}
      </div>
      {first ? (
        <>
          <button type="button" onClick={() => openPlayer(first.name)}
            className="press flex w-full items-center gap-3 rounded-2xl bg-sun p-4 text-left text-ink">
            <span className="w-6 text-2xl font-extrabold tabular-nums">1</span>
            <Badge name={first.name} size={42} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-extrabold">{first.name}</span>
              <span className="block text-xs font-medium text-ink/75">{why ?? first.sub}</span>
            </span>
            <span className="text-3xl font-extrabold tabular-nums">{first.value}</span>
          </button>
          {rest.length > 0 && (
            <Card className="!p-0 overflow-hidden">
              {rest.map((r) => (
                <button type="button" key={r.name} onClick={() => openPlayer(r.name)}
                  className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 text-left first:border-0">
                  <span className="w-5 text-sm font-bold text-mute tabular-nums">{r.rank}</span>
                  <Badge name={r.name} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-fg">{r.name}</span>
                    <span className="block text-xs text-mute">{r.sub}</span>
                  </span>
                  <span className="text-xl font-extrabold text-fg tabular-nums">{r.value}</span>
                </button>
              ))}
            </Card>
          )}
          {rows.length > 5 && (
            <More open={showAll} set={setShowAll} more={`Show all ${rows.length} players`} less="Show top 5" />
          )}
        </>
      ) : (
        <Card className="py-5 text-center text-sm text-mute">Nobody on this board yet.</Card>
      )}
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

  const groups = recordGroups(d.rec);
  const speed = d.speed.filter((b) => b.rows.length);
  const wicketSpeed = d.wicketSpeed.filter((b) => b.rows.length);

  return (
    <div className="space-y-5">
      <Summary d={d} />
      <Leaderboard d={d} />

      {groups.map((g, gi) => (
        <div key={g.title} className="space-y-2.5">
          <SectionHead title={g.title} subtitle={g.subtitle} />
          <div className="grid grid-cols-2 gap-2.5">
            {g.tiles.map(({ row, rec }) => (
              <Tile
                key={row.key}
                title={row.label}
                big={row.big(rec)}
                detail={recordDetail(row, rec)}
                who={`${row.who(rec)} · ${dateText(rec.date)}`}
                matchId={rec.matchId}
                player={row.player ? rec.name : undefined}
              />
            ))}
            {gi === 0 && d.fastest && d.fastest.matchId && (
              <Tile
                title={d.fastest.label}
                big={d.fastest.big}
                who={d.fastest.who}
                matchId={d.fastest.matchId}
                player={d.fastest.player}
              />
            )}
          </div>
          {gi === 0 && (speed.length > 0 || wicketSpeed.length > 0) && (
            <>
              <More open={fast} set={setFast} more="Fastest to career milestones" less="Hide fastest milestones" />
              {fast && (
                <div className="space-y-2">
                  {speed.length > 0 && wicketSpeed.length > 0 && (
                    <Segmented value={fastTab} set={setFastTab} items={[{ v: "runs", label: "Runs" }, { v: "wickets", label: "Wickets" }]} />
                  )}
                  <Card className="!p-0 overflow-hidden">
                    {(fastTab === "runs" || !wicketSpeed.length
                      ? speed.map((b) => ({ mark: `${b.runs}`, rows: b.rows }))
                      : wicketSpeed.map((b) => ({ mark: `${b.wickets}w`, rows: b.rows }))
                    ).map((b) => (
                      <div key={b.mark} className="flex gap-3 border-t border-line px-4 py-3 first:border-0">
                        <span className="w-12 text-xl font-extrabold text-sun tabular-nums">{b.mark}</span>
                        <div className="min-w-0 flex-1 space-y-1">
                          {b.rows.map((r, i) => (
                            <div key={r.name} className="flex items-center justify-between gap-2 text-xs">
                              <button type="button" onClick={() => openPlayer(r.name)} className={cx("press truncate text-left", i ? "text-mute" : "font-semibold text-fg")}>
                                {i + 1}. {r.name}
                              </button>
                              <button type="button" onClick={() => go("scorecard", r.matchId)} className="press shrink-0 text-mute tabular-nums">
                                {r.balls}b · {plural(r.innings, "inn")}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </Card>
                </div>
              )}
            </>
          )}
        </div>
      ))}

      {(d.dayRec.topRuns.length > 0 || d.dayRec.topWickets.length > 0) && (
        <div className="space-y-2.5">
          <SectionHead title="Best in a single day" subtitle="Combined across all matches played on one date" />
          <div className="grid grid-cols-2 gap-2.5">
            {d.dayRec.topRuns[0] && (() => {
              const x = d.dayRec.topRuns[0];
              return (
                <Tile
                  title="Most runs (1 day)"
                  big={String(x.runs)}
                  detail={`${x.balls}b · ${plural(x.matches, "match", "matches")}`}
                  who={`${x.name} · ${dateText(x.date)}`}
                  matchId={x.bestMatchId}
                  player={x.name}
                />
              );
            })()}
            {d.dayRec.topWickets[0] && (() => {
              const x = d.dayRec.topWickets[0];
              return (
                <Tile
                  title="Most wickets (1 day)"
                  big={String(x.wickets)}
                  detail={`${x.conceded} runs · ${plural(x.matches, "match", "matches")}`}
                  who={`${x.name} · ${dateText(x.date)}`}
                  matchId={x.bestMatchId}
                  player={x.name}
                />
              );
            })()}
          </div>
          {(d.dayRec.topRuns.length > 1 || d.dayRec.topWickets.length > 1) && (
            <>
              <More open={dayOpen} set={setDayOpen} more="Top 5 single-day performances" less="Hide top 5 days" />
              {dayOpen && (
                <div className="space-y-2">
                  {d.dayRec.topRuns.length > 0 && d.dayRec.topWickets.length > 0 && (
                    <Segmented value={dayTab} set={setDayTab} items={[{ v: "runs", label: "Runs" }, { v: "wickets", label: "Wickets" }]} />
                  )}
                  <Card className="!p-0 overflow-hidden">
                    {(dayTab === "runs" || !d.dayRec.topWickets.length) ? d.dayRec.topRuns.map((x, i) => (
                      <button type="button" key={`${x.day}-${x.name}`} onClick={() => go("scorecard", x.bestMatchId)}
                        className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                        <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-fg">{x.name}</span>
                          <span className="block text-xs text-mute">{x.balls}b · {plural(x.matches, "match", "matches")} · {dateText(x.date)}</span>
                        </span>
                        <span className="shrink-0 text-xl font-extrabold text-fg tabular-nums">{x.runs}</span>
                      </button>
                    )) : d.dayRec.topWickets.map((x, i) => (
                      <button type="button" key={`${x.day}-${x.name}`} onClick={() => go("scorecard", x.bestMatchId)}
                        className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                        <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-fg">{x.name}</span>
                          <span className="block text-xs text-mute">{x.conceded}r · {plural(x.matches, "match", "matches")} · {dateText(x.date)}</span>
                        </span>
                        <span className="shrink-0 text-xl font-extrabold text-fg tabular-nums">{x.wickets}</span>
                      </button>
                    ))}
                  </Card>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {d.seriesRec.length > 0 && (
        <div className="space-y-2.5">
          <SectionHead title="Series records" subtitle="Across completed series" />
          <div className="grid grid-cols-2 gap-2.5">
            {d.seriesRec.map((r, i) => (
              <div key={r.title} className={cx(
                "flex min-w-0 flex-col justify-between rounded-2xl border border-line bg-panel",
                d.seriesRec.length % 2 === 1 && i === d.seriesRec.length - 1 && "col-span-2",
              )}>
                <button type="button" onClick={() => { useStore.setState({ seriesId: r.seriesId }); go("series"); }}
                  className="press min-w-0 px-3.5 pt-3 pb-1 text-left">
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-mute">{r.title}</span>
                  <span className="mt-0.5 block truncate text-2xl font-extrabold text-fg tabular-nums">{r.big}</span>
                  <span className="mt-0.5 block truncate text-xs text-mute">{r.detail}</span>
                </button>
                {r.player ? (
                  <button type="button" onClick={() => openPlayer(r.player!)}
                    className="press mt-1 flex min-h-10 min-w-0 items-center gap-2 border-t border-line/60 px-3.5 py-2 text-left">
                    <Badge name={r.player} size={20} />
                    <span className="truncate text-xs font-semibold text-fg">{r.who}</span>
                  </button>
                ) : (
                  <p className="mt-1 truncate border-t border-line/60 px-3.5 py-2 text-xs font-medium text-mute">{r.who}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {(d.partnerships.highest || d.partnerships.topPairs.length > 0) && (
        <div className="space-y-2.5">
          <SectionHead title="Partnerships" subtitle="Highest stands & career batting pairs" />
          <div className="grid grid-cols-2 gap-2.5">
            {d.partnerships.highest && (() => {
              const h = d.partnerships.highest;
              return (
                <button type="button" onClick={() => go("scorecard", h.matchId)}
                  className="press flex min-w-0 flex-col justify-between rounded-2xl border border-line bg-panel p-3.5 text-left">
                  <div>
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-mute">Highest stand</span>
                    <span className="mt-0.5 block truncate text-2xl font-extrabold text-fg tabular-nums">{h.runs}{h.unbroken ? "*" : ""}</span>
                    <span className="block text-xs text-mute">{ord(h.wicket)} wkt · {h.balls}b</span>
                  </div>
                  <div className="mt-2 border-t border-line/60 pt-2">
                    <span className="block truncate text-xs font-semibold text-fg">{h.a} &amp; {h.b}</span>
                    <span className="block truncate text-[11px] text-mute">{h.aRuns} + {h.bRuns}{h.extras > 0 ? ` + ${h.extras} ext` : ""} · {dateText(h.date)}</span>
                  </div>
                </button>
              );
            })()}
            {d.partnerships.topPairs[0] && (() => {
              const bp = d.partnerships.topPairs[0];
              return (
                <button type="button" onClick={() => go("scorecard", bp.bestMatchId)}
                  className="press flex min-w-0 flex-col justify-between rounded-2xl border border-line bg-panel p-3.5 text-left">
                  <div>
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-mute">Most pair runs</span>
                    <span className="mt-0.5 block truncate text-2xl font-extrabold text-fg tabular-nums">{bp.runs}</span>
                    <span className="block text-xs text-mute">{plural(bp.stands, "stand")} · best {bp.best}{bp.bestUnbroken ? "*" : ""}</span>
                  </div>
                  <div className="mt-2 border-t border-line/60 pt-2">
                    <span className="block truncate text-xs font-semibold text-fg">{bp.a} &amp; {bp.b}</span>
                    <span className="block truncate text-[11px] text-mute">{bp.balls} balls together</span>
                  </div>
                </button>
              );
            })()}
          </div>
          {(d.partnerships.topStands.length > 1 || d.partnerships.topPairs.length > 1) && (
            <>
              <More open={partOpen} set={setPartOpen} more="Top 5 partnerships" less="Hide top 5 partnerships" />
              {partOpen && (
                <div className="space-y-2">
                  {d.partnerships.topStands.length > 0 && d.partnerships.topPairs.length > 0 && (
                    <Segmented value={partTab} set={setPartTab} items={[{ v: "stands", label: "Single stand" }, { v: "pairs", label: "Career pairs" }]} />
                  )}
                  <Card className="!p-0 overflow-hidden">
                    {(partTab === "stands" || !d.partnerships.topPairs.length) ? d.partnerships.topStands.map((p, i) => (
                      <button type="button" key={`${p.matchId}-${p.wicket}-${p.a}-${p.b}-${i}`} onClick={() => go("scorecard", p.matchId)}
                        className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                        <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-fg">{p.a} &amp; {p.b}</span>
                          <span className="block truncate text-xs text-mute">{p.aRuns} + {p.bRuns}{p.extras > 0 ? ` + ${p.extras} ext` : ""} · {ord(p.wicket)} wkt · {dateText(p.date)}</span>
                        </span>
                        <span className="shrink-0 text-right tabular-nums">
                          <span className="block text-lg font-extrabold text-fg">{p.runs}{p.unbroken ? "*" : ""}</span>
                          <span className="block text-[11px] text-mute">{p.balls}b</span>
                        </span>
                      </button>
                    )) : d.partnerships.topPairs.map((p, i) => (
                      <button type="button" key={`${p.a}-${p.b}`} onClick={() => go("scorecard", p.bestMatchId)}
                        className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                        <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-fg">{p.a} &amp; {p.b}</span>
                          <span className="block truncate text-xs text-mute">{plural(p.stands, "stand")} · {p.balls}b · best {p.best}{p.bestUnbroken ? "*" : ""}</span>
                        </span>
                        <span className="shrink-0 text-xl font-extrabold text-fg tabular-nums">{p.runs}</span>
                      </button>
                    ))}
                  </Card>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ShameCard({ g, d }: { g: ShameGroup; d: BookData }) {
  const { go, openPlayer } = useStore();
  const [open, setOpen] = useState(false);
  const rows = d.shame[g.key];
  const top = rows[0];

  return (
    <Card className="!p-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2">
        <p className="text-sm font-bold text-fg">{g.title}</p>
        <p className="text-xs text-mute">{g.blurb}</p>
      </div>
      {top ? (
        <>
          <div className="flex items-center gap-3 border-t border-line/70 bg-out/[0.05] px-4 py-3">
            <Badge name={top.name} size={34} />
            <div className="min-w-0 flex-1">
              <button type="button" onClick={() => openPlayer(top.name)} className="press block max-w-full truncate text-left text-sm font-bold text-fg">
                {top.name}
              </button>
              {top.text && (
                top.matchId ? (
                  <button type="button" onClick={() => go("scorecard", top.matchId!)} className="press block max-w-full truncate text-left text-[11px] text-mute">
                    {top.text}{top.date ? ` · ${dateText(top.date)}` : ""}
                  </button>
                ) : (
                  <p className="truncate text-[11px] text-mute">{top.text}{top.date ? ` · ${dateText(top.date)}` : ""}</p>
                )
              )}
            </div>
            <span className="shrink-0 rounded-full bg-out/15 px-3 py-1 text-xs font-extrabold text-out tabular-nums">
              {g.unit(top.value)}
            </span>
          </div>
          {open && rows.slice(1).map((r, i) => (
            <div key={`${r.name}-${i}`} className="flex items-center gap-3 border-t border-line/60 px-4 py-2.5">
              <span className="w-5 text-xs font-bold text-mute tabular-nums">{i + 2}</span>
              <div className="min-w-0 flex-1">
                <button type="button" onClick={() => openPlayer(r.name)} className="press block max-w-full truncate text-left text-sm font-medium text-fg">
                  {r.name}
                </button>
                {r.text && (
                  r.matchId ? (
                    <button type="button" onClick={() => go("scorecard", r.matchId!)} className="press block max-w-full truncate text-left text-[11px] text-mute">
                      {r.text}{r.date ? ` · ${dateText(r.date)}` : ""}
                    </button>
                  ) : (
                    <p className="truncate text-[11px] text-mute">{r.text}{r.date ? ` · ${dateText(r.date)}` : ""}</p>
                  )
                )}
              </div>
              <span className="shrink-0 text-xs font-semibold text-mute tabular-nums">{g.unit(r.value)}</span>
            </div>
          ))}
          {rows.length > 1 && (
            <button type="button" onClick={() => setOpen(!open)}
              className="press w-full border-t border-line/60 py-2.5 text-center text-xs font-semibold text-sun">
              {open ? "Hide full list" : `Show top ${rows.length}`}
            </button>
          )}
        </>
      ) : (
        <p className="border-t border-line/60 px-4 py-3 text-xs text-mute">{g.empty}</p>
      )}
    </Card>
  );
}

function Shame({ d }: { d: BookData }) {
  const [all, setAll] = useState(false);
  if (!d.o.completed) {
    return <Empty title="Nothing to tease anyone about" body="Finish a match and the lowest totals, ducks, run-outs and expensive overs land here." />;
  }
  const groups = SHAME.filter((g) => all || SHAME_FIRST.includes(g.key));

  return (
    <div className="space-y-4">
      {d.shameRecs.length > 0 && (
        <div className="space-y-2.5">
          <SectionHead title="Team lowlights" subtitle="Lowest all-out totals & batting collapses" />
          <div className="grid grid-cols-2 gap-2.5">
            {d.shameRecs.map(({ row, rec }) => (
              <Tile
                key={row.key}
                title={row.label}
                big={row.big(rec)}
                detail={recordDetail(row, rec)}
                who={`${row.who(rec)} · ${dateText(rec.date)}`}
                matchId={rec.matchId}
                tone="shame"
              />
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        <SectionHead title="Player lowlights" subtitle="All in good fun — tap any name for their profile" />
        <div className="space-y-2.5">
          {groups.map((g) => <ShameCard key={g.key} g={g} d={d} />)}
        </div>
        <More open={all} set={setAll} more="More shame categories" less="Fewer categories" />
      </div>
    </div>
  );
}

type Pick = { slots: 1; at: 0 | 1 } | { slots: 2 };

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
      {slots === 2 && <p className="mb-2 text-sm text-mute">{chosen.length ? `${chosen[0]} and ...` : "Tap the first player, then the second."}</p>}
      {names.length > 8 && (
        <input aria-label="Search players" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" autoFocus
          className="mb-3 min-h-12 w-full rounded-2xl border-2 border-line bg-panel px-4 outline-none focus:border-sun" />
      )}
      <div className="pb-4">
        {list.map((x) => (
          <button type="button" key={x} onClick={() => pick(x)} className="press flex min-h-12 w-full items-center gap-3 border-t border-line py-2 text-left first:border-0">
            <Badge name={x} size={34} /><span className="font-semibold text-fg">{x}</span>
          </button>
        ))}
        {!list.length && <p className="py-4 text-center text-sm text-mute">No one by that name.</p>}
      </div>
    </Sheet>
  );
}

function PairRow({ pair, names, set }: { pair: Pair | null; names: string[]; set: (p: Pair) => void }) {
  const [pick, setPick] = useState<Pick | null>(null);
  const slot = (v: string | undefined, at: 0 | 1) => (
    <button type="button" onClick={() => setPick({ slots: 1, at })} aria-label={v ? `Change ${v}` : "Pick player"}
      className="press flex min-h-14 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-line bg-panel px-3 text-left">
      {v ? <><Badge name={v} size={28} /><span className="truncate text-sm font-semibold text-fg">{v}</span></> : <span className="text-sm text-mute">Pick player</span>}
    </button>
  );
  const apply = (got: string[]) => {
    if (pick?.slots === 2) set([got[0], got[1]]);
    else if (pick && pair) set(pick.at === 0 ? [got[0], pair[1]] : [pair[0], got[0]]);
  };
  return (
    <>
      <div className="flex items-center gap-2">
        {slot(pair?.[0], 0)}
        <button type="button" onClick={() => pair && set([pair[1], pair[0]])} disabled={!pair} aria-label="Swap"
          className="press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-key font-bold text-fg disabled:opacity-35">⇄</button>
        {slot(pair?.[1], 1)}
      </div>
      <button type="button" onClick={() => setPick({ slots: 2 })} className="press min-h-9 px-1 text-xs font-semibold text-sun">Pick two players</button>
      {pick && <PickSheet title={pick.slots === 2 ? "Pick two players" : "Pick player"} names={names} slots={pick.slots} onDone={apply} onClose={() => setPick(null)}
        exclude={pick.slots === 1 && pair ? [pair[pick.at === 0 ? 1 : 0]] : []} />}
    </>
  );
}

function DuelCard({ x }: { x: Duel }) {
  return (
    <Card>
      <p className="text-xs font-semibold text-mute">{x.batter} batting vs {x.bowler}</p>
      {x.balls || x.dismissals ? (
        <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
          {[
            [`${x.runs}`, `runs (${x.balls}b)`],
            [`${x.dismissals}`, x.dismissals === 1 ? "dismissal" : "dismissals"],
            [x.strikeRate.toFixed(0), "strike rate"],
          ].map(([v, k]) => (
            <div key={k} className="rounded-2xl bg-key px-2 py-2.5">
              <p className="text-2xl font-extrabold text-fg tabular-nums">{v}</p>
              <p className="text-[11px] font-medium text-mute">{k}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-1.5 text-sm text-mute">{x.batter} has not faced {x.bowler} yet.</p>
      )}
    </Card>
  );
}

function Rivals({ d }: { d: BookData }) {
  const { matches, teams, go } = useStore();
  const players = useMemo(() => playerPool(matches, teams), [matches, teams]);
  const [duelPick, setDuelPick] = useState<Pair | null>(null);
  const [muOpen, setMuOpen] = useState(false);
  const [muTab, setMuTab] = useState<"career" | "inn" | "outs">("career");
  const duel = duelPick ?? d.duel;
  const h = useMemo(() => (duel ? headToHead(matches, duel[0], duel[1], "limited") : null), [matches, duel]);

  if (players.length < 2) {
    return <Empty title="No matchups yet" body="Name your players when setting up a match to unlock batter-vs-bowler matchups." />;
  }

  const topBat = d.matchups.topScorers[0] ?? null;
  const topInn = d.matchups.topInnings[0] ?? null;
  const topBowl = d.matchups.topDismissals[0] ?? null;
  const hasMatchups = !!(topBat || topInn || topBowl);
  const loadDuel = (a: string, b: string) => { track(EV.head_to_head); setDuelPick([a, b]); };

  return (
    <div className="space-y-5">
      {hasMatchups && (
        <div className="space-y-2.5">
          <SectionHead title="All-time matchup records" subtitle="Tap any matchup to load the head-to-head below" />
          <div className="grid grid-cols-2 gap-2.5">
            {topBat && (
              <button type="button" onClick={() => loadDuel(topBat.batter, topBat.bowler)}
                className="press flex min-w-0 flex-col justify-between rounded-2xl border border-line bg-panel p-3.5 text-left">
                <div>
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-mute">Most runs vs bowler</span>
                  <span className="mt-0.5 block truncate text-2xl font-extrabold text-fg tabular-nums">{topBat.runs}</span>
                  <span className="block text-xs text-mute">{topBat.balls}b · SR {topBat.strikeRate.toFixed(0)}</span>
                </div>
                <div className="mt-2 border-t border-line/60 pt-2">
                  <span className="block truncate text-xs font-semibold text-fg">{topBat.batter}</span>
                  <span className="block truncate text-[11px] text-mute">off {topBat.bowler}{topBat.dismissals ? ` · ${plural(topBat.dismissals, "out")}` : ""}</span>
                </div>
              </button>
            )}
            {topBowl && (
              <button type="button" onClick={() => loadDuel(topBowl.batter, topBowl.bowler)}
                className="press flex min-w-0 flex-col justify-between rounded-2xl border border-line bg-panel p-3.5 text-left">
                <div>
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-mute">Most outs vs batter</span>
                  <span className="mt-0.5 block truncate text-2xl font-extrabold text-out tabular-nums">{topBowl.dismissals}</span>
                  <span className="block text-xs text-mute">{topBowl.runs}r · {topBowl.balls}b</span>
                </div>
                <div className="mt-2 border-t border-line/60 pt-2">
                  <span className="block truncate text-xs font-semibold text-fg">{topBowl.bowler}</span>
                  <span className="block truncate text-[11px] text-mute">dismissed {topBowl.batter}</span>
                </div>
              </button>
            )}
          </div>
          {topInn && (
            <button type="button" onClick={() => go("scorecard", topInn.matchId)}
              className="press flex w-full items-center justify-between gap-2 rounded-2xl border border-line bg-panel px-3.5 py-3 text-left">
              <span className="min-w-0 flex-1 truncate text-xs text-mute">
                Best in 1 inn: <b className="text-fg">{topInn.batter}</b> {topInn.runs} ({topInn.balls}) off {topInn.bowler}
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
                  <button type="button" key={`${x.batter}-${x.bowler}`} onClick={() => loadDuel(x.batter, x.bowler)}
                    className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                    <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-fg">{x.batter} off {x.bowler}</span>
                      <span className="block text-xs text-mute">{x.balls}b · SR {x.strikeRate.toFixed(0)}{x.dismissals ? ` · ${plural(x.dismissals, "out")}` : ""}</span>
                    </span>
                    <span className="shrink-0 text-xl font-extrabold text-fg tabular-nums">{x.runs}</span>
                  </button>
                ))}
                {muTab === "inn" && d.matchups.topInnings.map((x, i) => (
                  <button type="button" key={`${x.matchId}-${x.batter}-${x.bowler}-${i}`} onClick={() => go("scorecard", x.matchId)}
                    className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                    <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-fg">{x.batter} off {x.bowler}</span>
                      <span className="block text-xs text-mute">{x.balls}b · {dateText(x.date)}</span>
                    </span>
                    <span className="shrink-0 text-xl font-extrabold text-fg tabular-nums">{x.runs}</span>
                  </button>
                ))}
                {muTab === "outs" && (d.matchups.topDismissals.length ? d.matchups.topDismissals.map((x, i) => (
                  <button type="button" key={`${x.bowler}-${x.batter}`} onClick={() => loadDuel(x.batter, x.bowler)}
                    className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                    <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-fg">{x.bowler} vs {x.batter}</span>
                      <span className="block text-xs text-mute">{x.runs}r · {x.balls}b</span>
                    </span>
                    <span className="shrink-0 text-xl font-extrabold text-out tabular-nums">{x.dismissals}</span>
                  </button>
                )) : <p className="px-4 py-4 text-center text-sm text-mute">No bowler-credited dismissals yet.</p>)}
              </Card>
            </div>
          )}
        </div>
      )}

      <div className="space-y-2.5">
        <SectionHead title="Head to head" subtitle="Compare any batter and bowler both ways" />
        <PairRow pair={duel} names={players} set={(p) => { track(EV.head_to_head); setDuelPick(p); }} />
        {h ? (
          <div className="space-y-2.5">
            <DuelCard x={h.aBatting} />
            <DuelCard x={h.bBatting} />
          </div>
        ) : (
          <Card className="py-5 text-center text-sm text-mute">Pick two players to see who has the upper hand.</Card>
        )}
      </div>
    </div>
  );
}

function Milestones({ d }: { d: BookData }) {
  const { go, openPlayer } = useStore();
  const [all, setAll] = useState(false);

  if (!d.feed.length) {
    return <Empty title="No milestones yet" body="First 25s, fifties, 3-wicket hauls, hat-tricks and maidens show up here." />;
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        <SectionHead title="Recent milestones" subtitle="Latest career achievements — tap any row for the scorecard" />
        <Card className="!p-0 overflow-hidden">
          {d.feed.slice(0, 8).map((f) => (
            <div key={`${f.name}-${f.kind}`} className="flex items-center gap-1 border-t border-line pl-3 first:border-0">
              <button type="button" onClick={() => openPlayer(f.name)} aria-label={f.name} className="press grid min-h-12 place-items-center pr-2">
                <Badge name={f.name} size={28} />
              </button>
              <button type="button" onClick={() => go("scorecard", f.matchId)} className="press flex min-h-12 min-w-0 flex-1 items-center gap-2 pr-4 text-left">
                <span className="min-w-0 flex-1 text-sm font-semibold text-fg">
                  {f.line}
                  <span className="font-normal text-mute"> · {dateText(f.date)}</span>
                </span>
                {f.isNew && <span className="rounded-full bg-sun px-2 py-0.5 text-[11px] font-bold text-ink">New</span>}
              </button>
            </div>
          ))}
        </Card>
      </div>

      <More open={all} set={setAll} more="All milestone badges by player" less="Hide player badges" />

      {all && (
        <div className="space-y-2.5">
          {d.ms.map((p) => (
            <Card key={p.name}>
              <button type="button" onClick={() => openPlayer(p.name)} className="press mb-3 flex w-full items-center gap-3 text-left">
                <Badge name={p.name} size={34} />
                <span className="flex-1 text-sm font-bold text-fg">{p.name}</span>
                <span className="text-xs font-semibold text-mute">{plural(p.items.length, "badge")}</span>
              </button>
              <div className="flex flex-wrap gap-2">
                {p.items.map((it) => (
                  <button type="button" key={it.kind} onClick={() => go("scorecard", it.matchId)}
                    className="press min-h-9 rounded-full bg-key px-3 py-1.5 text-left text-xs font-semibold text-fg">
                    {it.label}{it.count > 1 && <span className="text-sun"> ×{it.count}</span>}
                    <span className="font-normal text-mute"> · {dateText(it.date)}</span>
                  </button>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Book() {
  const { matches, teams, series, go } = useStore();
  const d = useMemo(() => bookData(matches, teams, "limited", series), [matches, teams, series]);
  const [active, setActive] = useState<Section>("fame");

  const switchTab = (s: Section) => {
    track(EV.book_section, { section: s });
    setActive(s);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const share = () => {
    track(EV.share, { what: "book" });
    window.open("https://wa.me/?text=" + encodeURIComponent(d.summary), "_blank");
  };

  return (
    <div className="min-h-screen pb-28">
      <div className="sticky top-0 z-30 border-b border-line bg-cream/95 px-4 pt-[max(10px,env(safe-area-inset-top))] pb-3 backdrop-blur">
        <div className="mx-auto max-w-[480px] space-y-2.5">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => go("home")} aria-label="Back"
              className="press grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-key text-lg font-bold text-fg">←</button>
            <h1 className="min-w-0 flex-1 text-lg font-bold text-fg">Gully Book</h1>
            <button type="button" onClick={share} disabled={!d.o.played} aria-label="Share the book on WhatsApp"
              className="press min-h-10 shrink-0 rounded-2xl bg-key px-3.5 text-xs font-semibold text-fg disabled:opacity-40">Share</button>
          </div>
          <Segmented value={active} set={switchTab} items={SECTIONS} />
        </div>
      </div>

      <main className="mx-auto max-w-[480px] px-4 pt-4">
        {active === "fame" && <Fame d={d} />}
        {active === "shame" && <Shame d={d} />}
        {active === "rivals" && <Rivals d={d} />}
        {active === "milestones" && <Milestones d={d} />}
      </main>
      <BottomNav />
    </div>
  );
}
Updating frontend player component architecture
