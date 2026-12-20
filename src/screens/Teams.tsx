import { useState } from "react";
import * as E from "../engine/engine";
import type { SavedTeam } from "../engine/tournament";
import { useStore } from "../store";
import { track } from "../track";
import { EV } from "../events";
import { average, bowlAverage, bowlStrikeRate, economy, playerPool, profile, strikeRate } from "../stats";
import { infoLine, ROLES, STYLES, type PlayerInfo } from "../playerInfo";
import { mergeReach } from "../merge";
import {
  filterMatches, skillCard, skillCardText, TIER_COLOR, yearsPlayed, type SkillCard,
} from "../playerCard";
import { AddFromGroup, GroupsSheet } from "../groupsUi";
import { pickPhoto } from "../photoUi";
import { validPhoto } from "../photo";
import { recapText } from "../season";
import { Badge, BottomNav, Card, ConfirmSheet, cx, Header, PrimaryButton, Segmented, Sheet } from "../ui";
import { playerBestDay, playerPartnerships, playerRivals } from "../records";
import { dateText, playerBestSeries, plural } from "./book/book";

function TeamEditor({ team, onClose }: { team: SavedTeam; onClose: () => void }) {
  const { putTeam, removeTeam, openPlayer } = useStore();
  const [t, setT] = useState(team);
  const [v, setV] = useState("");
  const [askDel, setAskDel] = useState(false);
  const [fromGroup, setFromGroup] = useState(false);
  const save = (next: SavedTeam) => { setT(next); putTeam(next); };
  return (<>
    <Sheet title="Edit team" onClose={onClose}>
      <input aria-label="Team name" value={t.name} onChange={(e) => save({ ...t, name: e.target.value })} maxLength={18}
        className="min-h-12 w-full rounded-2xl bg-key px-4 text-lg font-bold text-fg outline-none" />
      <p className="mb-2 mt-4 text-sm font-semibold text-teal">Squad ({t.players.length})</p>
      <div className="flex flex-wrap gap-2">
        {t.players.map((p) => (
          <span key={p.id} className="flex min-h-10 items-center gap-1 rounded-full bg-sun-soft pl-3 text-sm font-semibold text-fg">
            <button onClick={() => openPlayer(p.name)} className="underline-offset-2 hover:underline">{p.name}</button>
            <button onClick={() => save({ ...t, players: t.players.filter((x) => x.id !== p.id) })} className="px-3 text-mute" aria-label={`Remove ${p.name}`}>✕</button>
          </span>
        ))}
      </div>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { save({ ...t, players: [...t.players, { id: E.uid(), name: v.trim() }] }); setV(""); } }}>
        <input aria-label="Add a player" value={v} onChange={(e) => setV(e.target.value)} placeholder="Add a player" maxLength={20} autoFocus
          className="min-h-12 flex-1 rounded-2xl border-2 border-line bg-panel px-4 outline-none focus:border-sun" />
        <button className="press min-h-12 rounded-2xl bg-raised px-5 font-semibold text-white">Add</button>
      </form>
      <button onClick={() => setFromGroup(true)} className="press mt-3 min-h-12 w-full rounded-2xl border-2 border-line font-semibold text-fg">Add from a group</button>
      <button onClick={() => setAskDel(true)} className="press mt-5 min-h-12 w-full rounded-2xl font-semibold text-out">Delete team</button>
    </Sheet>
    {fromGroup && <AddFromGroup team={t} onAdd={save} onClose={() => setFromGroup(false)} />}
    {askDel && <ConfirmSheet title={`Delete ${t.name}?`} body="Past matches keep their scores." yes="Delete" danger
      onYes={() => { track(EV.team_delete); removeTeam(t.id); onClose(); }} onClose={() => setAskDel(false)} />}
  </>);
}

const chip = (on: boolean) => cx("press min-h-11 rounded-full border px-4 text-sm font-semibold", on ? "border-sun bg-sun text-ink" : "border-line bg-key text-fg");

/** Two names that are the same person: pick the one to drop, then the one to keep. */
function MergeSheet({ onClose }: { onClose: () => void }) {
  const { matches, teams, infos, mergePlayers } = useStore();
  const names = playerPool(matches, teams);
  const [from, setFrom] = useState<string | null>(null);
  const [into, setInto] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [ask, setAsk] = useState(false);
  const shown = names.filter((n) => n.toLowerCase().includes(q.trim().toLowerCase()));
  const reach = from ? mergeReach({ matches, teams, infos }, from) : null;
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  return (<>
    <Sheet title="Merge players" onClose={onClose}
      footer={<PrimaryButton disabled={!from || !into} onClick={() => setAsk(true)}>{from && into ? `Merge ${from} into ${into}` : "Merge"}</PrimaryButton>}>
      <p className="text-sm text-mute">Same person, two names? Merge them to add up the stats.</p>
      {names.length > 8 && <input aria-label="Search names" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search names" maxLength={20}
        className="mt-3 min-h-12 w-full rounded-2xl border-2 border-line bg-panel px-4 outline-none focus:border-sun" />}
      <p className="mb-2 mt-4 text-sm font-semibold text-teal">Name to drop</p>
      <div className="flex flex-wrap gap-2">
        {shown.map((n) => <button key={n} onClick={() => { setFrom(n); if (into === n) setInto(null); }} aria-pressed={from === n} className={chip(from === n)}>{n}</button>)}
      </div>
      {from && <>
        <p className="mb-2 mt-5 text-sm font-semibold text-teal">Same person as</p>
        <div className="flex flex-wrap gap-2">
          {shown.filter((n) => n !== from).map((n) => <button key={n} onClick={() => setInto(n)} aria-pressed={into === n} className={chip(into === n)}>{n}</button>)}
        </div>
      </>}
      {!names.length && <p className="mt-4 text-sm text-mute">No players yet.</p>}
    </Sheet>
    {ask && from && into && reach && (
      <ConfirmSheet title={`Merge ${from} into ${into}?`} yes="Merge"
        body={`${from} becomes ${into} in ${plural(reach.matches, "match", "matches")} and ${plural(reach.teams, "team", "teams")}. Their player details are combined. You can undo this merge.`}
        onYes={() => { track(EV.merge_players); mergePlayers(from, into); onClose(); }} onClose={() => setAsk(false)} />
    )}
  </>);
}

export function Teams() {
  const { teams, saveTeam, lastMerge, undoMerge } = useStore();
  const [edit, setEdit] = useState<SavedTeam | null>(null);
  const [name, setName] = useState("");
  const [merging, setMerging] = useState(false);
  const [groupsOpen, setGroupsOpen] = useState(false);
  return (
    <div className="min-h-screen pb-28">
      <Header title="Teams" />
      <main className="mx-auto max-w-[480px] space-y-3 px-4 pt-4">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { track(EV.team_save); setEdit(saveTeam(name, [])); setName(""); } }}>
          <input aria-label="New team name" value={name} onChange={(e) => setName(e.target.value)} placeholder="New team name" maxLength={18}
            className="min-h-14 flex-1 rounded-2xl border-2 border-line bg-panel px-4 font-semibold outline-none focus:border-sun" />
          <button className="press min-h-14 rounded-2xl bg-sun px-5 font-bold text-ink">Create</button>
        </form>
        {lastMerge && (
          <Card className="flex items-center gap-3 !py-3">
            <span className="flex-1 text-sm text-fg">Merged <b>{lastMerge.from}</b> into <b>{lastMerge.into}</b>.</span>
            <button onClick={() => { track(EV.undo_merge); undoMerge(); }} className="press min-h-10 rounded-full border border-line px-4 text-sm font-semibold text-sun">Undo merge</button>
          </Card>
        )}
        {teams.map((t) => (
          <button key={t.id} onClick={() => setEdit(t)} className="press block w-full text-left">
            <Card className="flex items-center gap-3">
              <Badge name={t.name} kind="team" />
              <span className="flex-1"><span className="block font-bold text-fg">{t.name}</span>
                <span className="text-sm text-mute">{t.players.length ? t.players.map((p) => p.name).join(", ") : "No players yet"}</span></span>
              <span className="text-mute">›</span>
            </Card>
          </button>
        ))}
        {!teams.length && <p className="pt-6 text-center text-sm text-mute">Teams you play are saved here.</p>}
        <div className="grid grid-cols-2 gap-2 pt-2">
          <button onClick={() => setGroupsOpen(true)} className="press min-h-12 rounded-2xl border-2 border-line bg-panel font-semibold text-fg">Player groups</button>
          <button onClick={() => setMerging(true)} className="press min-h-12 rounded-2xl border-2 border-line bg-panel font-semibold text-fg">Merge players</button>
        </div>
      </main>
      {edit && <TeamEditor team={edit} onClose={() => setEdit(null)} />}
      {merging && <MergeSheet onClose={() => setMerging(false)} />}
      {groupsOpen && <GroupsSheet onClose={() => setGroupsOpen(false)} />}
      <BottomNav />
    </div>
  );
}

function Choice<T extends string>({ items, value, set }: { items: readonly (readonly [T, string])[]; value: T | undefined; set: (v: T | undefined) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map(([v, label]) => (
        <button key={v} onClick={() => set(value === v ? undefined : v)} aria-pressed={value === v}
          className={cx("press min-h-11 rounded-full border px-4 text-sm font-semibold", value === v ? "border-sun bg-sun text-ink" : "border-line bg-key text-fg")}>{label}</button>
      ))}
    </div>
  );
}

function InfoEditor({ name, info, onClose }: { name: string; info: PlayerInfo; onClose: () => void }) {
  const { setInfo } = useStore();
  const [i, setI] = useState(info);
  const put = (patch: Partial<PlayerInfo>) => setI({ ...i, ...patch });
  const label = (t: string) => <p className="mb-2 mt-4 text-sm font-semibold text-teal first:mt-0">{t}</p>;
  const save = () => { track(EV.player_details_save); setInfo(name, i); onClose(); };
  return (
    <Sheet title={`About ${name}`} onClose={onClose}
      footer={<PrimaryButton onClick={save}>Save</PrimaryButton>}>
      {label("Photo")}
      <div className="flex items-center gap-3">
        {validPhoto(i.photo) ? <img src={i.photo} alt="" className="h-16 w-16 rounded-full object-cover ring-1 ring-white/10" /> : <Badge name={name} size={64} />}
        <button onClick={() => { void pickPhoto().then((p) => { if (p) { track(EV.player_photo_set); put({ photo: p }); } }); }}
          className="press min-h-11 rounded-full border-2 border-line px-4 text-sm font-semibold text-fg">{i.photo ? "Change photo" : "Add photo"}</button>
        {i.photo && <button onClick={() => put({ photo: undefined })} className="press min-h-11 px-2 text-sm font-semibold text-out">Remove</button>}
      </div>
      {label("Role")}
      <Choice items={ROLES} value={i.role} set={(role) => put({ role })} />
      {label("Bats")}
      <Choice items={[["R", "Right-handed"], ["L", "Left-handed"]] as const} value={i.hand} set={(hand) => put({ hand })} />
      {label("Bowls with")}
      <Choice items={[["R", "Right arm"], ["L", "Left arm"]] as const} value={i.arm} set={(arm) => put({ arm })} />
      {label("Bowling type")}
      <Choice items={[["pace", "Pace"], ["spin", "Spin"]] as const} value={i.bowl} set={(bowl) => put({ bowl, style: undefined })} />
      {i.bowl && <>
        {label("Kind (optional)")}
        <Choice items={STYLES[i.bowl].map((x) => [x, x] as const)} value={i.style} set={(style) => put({ style })} />
      </>}
    </Sheet>
  );
}

/** The premium card: rating, tier, role and three numbers, tinted by tier. */
function SkillCardView({ c }: { c: SkillCard }) {
  const col = TIER_COLOR[c.tier];
  return (
    <div className="relative overflow-hidden rounded-3xl border-2 p-5" style={{ borderColor: col, background: `linear-gradient(155deg, ${col}33, #101012 60%)` }}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-6xl font-extrabold leading-none tabular-nums" style={{ color: col }}>{c.score}</p>
          <p className="mt-1 text-sm font-bold" style={{ color: col }}>{c.tier}</p>
        </div>
        <Badge name={c.name} size={60} />
      </div>
      <p className="mt-4 truncate text-2xl font-extrabold text-fg">{c.name}</p>
      <p className="text-sm text-fg/75">{c.role}</p>
      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
        {c.stats.map((x) => (
          <div key={x.label} className="text-center"><p className="text-xl font-extrabold tabular-nums text-fg">{x.value}</p><p className="text-[11px] font-medium text-mute">{x.label}</p></div>
        ))}
      </div>
    </div>
  );
}

const ord = (v: number) => {
  const r = v % 100;
  if (r >= 11 && r <= 13) return `${v}th`;
  return `${v}${v % 10 === 1 ? "st" : v % 10 === 2 ? "nd" : v % 10 === 3 ? "rd" : "th"}`;
};

export function PlayerProfile() {
  const { matches, series, player, go, openPlayer, backFromPlayer, infos } = useStore();
  const [editing, setEditing] = useState(false);
  const [year, setYear] = useState<number | null>(null);
  const [partOpen, setPartOpen] = useState(false);
  const [partTab, setPartTab] = useState<"stands" | "partners">("stands");
  if (!player) return null;
  const years = yearsPlayed(matches, player, "limited");
  const pool = filterMatches(matches, "limited", year);
  const p = profile(pool, player, "limited");
  const info = infos[player.trim().toLowerCase()] ?? {};
  const line = infoLine(info);
  const card = skillCard(pool, player, "limited", info);
  const rivals = playerRivals(pool, player, "limited");
  const parts = playerPartnerships(pool, player, "limited");
  const bestDay = playerBestDay(pool, player, "limited");
  const bestSer = playerBestSeries(series, pool, matches, player, "limited");
  const hasRivals = !!(rivals.nemesis || rivals.bunny || rivals.favoriteBowler || rivals.toughestBatter);
  const hasBest = !!(bestDay.runs || bestDay.wickets || bestSer.runs || bestSer.wickets);
  const share = () => { track(EV.share, { what: "skill_card" }); window.open("https://wa.me/?text=" + encodeURIComponent(skillCardText(card)), "_blank"); };
  const recapYear = year ?? new Date().getFullYear();
  const recap = recapText(matches, player, recapYear, `${location.origin}${import.meta.env.BASE_URL}`);
  const shareYear = () => { track(EV.recap_share, { year: recapYear }); window.open("https://wa.me/?text=" + encodeURIComponent(recap!), "_blank"); };
  const num = (v: number | null, d = 1) => (v === null ? "-" : v.toFixed(d));
  const stat = (k: string, v: string | number) => (
    <div className="min-w-0 rounded-2xl bg-key px-1 py-3 text-center"><p className="text-xl font-extrabold text-fg tabular-nums">{v}</p><p className="text-[10px] font-medium leading-tight text-mute min-[360px]:text-[11px]">{k}</p></div>
  );
  return (
    <div className="min-h-screen pb-10">
      <Header title="Player" back={() => backFromPlayer()}>
        <div className="mt-2 flex flex-col items-center">
          <Badge name={p.name} size={72} />
          <p className="mt-2 text-2xl font-extrabold text-fg">{p.name}</p>
          <p className="text-center text-sm text-fg/80">{line || "Role and bowling style not set"}</p>
          <button onClick={() => setEditing(true)} className="press mt-2 min-h-10 rounded-full border border-line bg-key px-4 text-sm font-semibold text-sun">✎ Edit player details</button>
        </div>
      </Header>
      <main className="mx-auto max-w-[480px] space-y-3 px-4 pt-4">
        {years.length > 1 && (
          <div className="flex flex-wrap justify-center gap-2">
            {[null, ...years].map((y) => (
              <button key={y ?? "all"} onClick={() => setYear(y)} aria-pressed={year === y} className={cx(chip(year === y), "min-h-10")}>{y ?? "All years"}</button>
            ))}
          </div>
        )}
        <p className="text-center text-sm text-mute">{p.matches ? `${p.matches} match${p.matches === 1 ? "" : "es"}${year ? ` in ${year}` : ""}` : `No matches${year ? ` in ${year}` : ""} yet`}</p>
        {card.matches > 0 && <>
          <SkillCardView c={card} />
          <div className="flex gap-2">
            <button onClick={share} className="press min-h-12 flex-1 rounded-2xl border-2 border-line bg-panel font-semibold text-fg">Share card</button>
            {recap && <button onClick={shareYear} className="press min-h-12 flex-1 rounded-2xl border-2 border-line bg-panel font-semibold text-fg">Share my {recapYear}</button>}
          </div>
        </>}
        <Card>
          <p className="mb-3 text-sm font-semibold text-teal">Batting</p>
          <div className="grid grid-cols-4 gap-2">
            {stat("Runs", p.runs)}{stat("Highest", `${p.best}${p.bestNotOut && p.innings ? "*" : ""}`)}{stat("Average", average(p).toFixed(1))}{stat("Strike rate", strikeRate(p.runs, p.balls).toFixed(0))}
            {stat("Innings", p.innings)}{stat("Not outs", p.notOuts)}{stat("Fours", p.fours)}{stat("Sixes", p.sixes)}
            {stat("30s", p.thirties)}{stat("50s", p.fifties)}{stat("Balls", p.balls)}{stat("Matches", p.matches)}
          </div>
        </Card>
        <Card>
          <p className="mb-3 text-sm font-semibold text-teal">Bowling</p>
          <div className="grid grid-cols-4 gap-2">
            {stat("Overs", E.oversText(p.legal))}{stat("Runs", p.conceded)}{stat("Wickets", p.wickets)}{stat("Best", p.bowlInnings ? `${p.bestW}/${p.bestR === Infinity ? 0 : p.bestR}` : "-")}
            {stat("Economy", economy(p.conceded, p.legal).toFixed(1))}{stat("Average", num(bowlAverage(p)))}{stat("Strike rate", num(bowlStrikeRate(p)))}{stat("Maidens", p.maidens)}
            {stat("Wides", p.wides)}{stat("No-balls", p.noBalls)}
          </div>
          <p className="mt-2 text-xs text-mute">Bowling strike rate is balls bowled per wicket.</p>
        </Card>
        <Card>
          <p className="mb-3 text-sm font-semibold text-teal">Fielding</p>
          <div className="grid grid-cols-3 gap-2">{stat("Catches", p.catches)}{stat("Run outs", p.runOuts)}{stat("Stumpings", p.stumpings)}</div>
        </Card>
        {hasBest && (
          <Card>
            <p className="mb-3 text-sm font-semibold text-teal">Best day &amp; series</p>
            <div className="grid grid-cols-2 gap-2">
              {bestDay.runs && (
                <button onClick={() => go("scorecard", bestDay.runs!.bestMatchId)} className="press min-w-0 rounded-2xl bg-key p-3 text-left">
                  <span className="block text-[11px] font-medium text-mute">Best day · runs</span>
                  <span className="block text-2xl font-extrabold text-fg tabular-nums">{bestDay.runs.runs}</span>
                  <span className="block truncate text-xs text-mute">{plural(bestDay.runs.balls, "ball")} · {dateText(bestDay.runs.date)}</span>
                  <span className="block text-[11px] text-mute">{plural(bestDay.runs.matches, "match", "matches")}</span>
                </button>
              )}
              {bestDay.wickets && (
                <button onClick={() => go("scorecard", bestDay.wickets!.bestMatchId)} className="press min-w-0 rounded-2xl bg-key p-3 text-left">
                  <span className="block text-[11px] font-medium text-mute">Best day · wickets</span>
                  <span className="block text-2xl font-extrabold text-fg tabular-nums">{bestDay.wickets.wickets}</span>
                  <span className="block truncate text-xs text-mute">{plural(bestDay.wickets.conceded, "run")} · {dateText(bestDay.wickets.date)}</span>
                  <span className="block text-[11px] text-mute">{plural(bestDay.wickets.matches, "match", "matches")}</span>
                </button>
              )}
              {bestSer.runs && (
                <button onClick={() => { useStore.setState({ seriesId: bestSer.runs!.seriesId }); go("series"); }} className="press min-w-0 rounded-2xl bg-key p-3 text-left">
                  <span className="block text-[11px] font-medium text-mute">Best series · runs</span>
                  <span className="block text-2xl font-extrabold text-fg tabular-nums">{bestSer.runs.runs}</span>
                  <span className="block truncate text-xs text-mute">{plural(bestSer.runs.balls, "ball")}</span>
                  <span className="block truncate text-[11px] text-mute">{bestSer.runs.seriesName}</span>
                </button>
              )}
              {bestSer.wickets && (
                <button onClick={() => { useStore.setState({ seriesId: bestSer.wickets!.seriesId }); go("series"); }} className="press min-w-0 rounded-2xl bg-key p-3 text-left">
                  <span className="block text-[11px] font-medium text-mute">Best series · wickets</span>
                  <span className="block text-2xl font-extrabold text-fg tabular-nums">{bestSer.wickets.wickets}</span>
                  <span className="block truncate text-xs text-mute">{plural(bestSer.wickets.conceded, "run")}</span>
                  <span className="block truncate text-[11px] text-mute">{bestSer.wickets.seriesName}</span>
                </button>
              )}
            </div>
          </Card>
        )}
        {hasRivals && (
          <Card className="!p-0 overflow-hidden">
            <p className="px-4 pb-1 pt-3 text-sm font-semibold text-teal">Matchups &amp; nemesis</p>
            {rivals.nemesis && (
              <button onClick={() => openPlayer(rivals.nemesis!.bowler)} className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                <Badge name={rivals.nemesis.bowler} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-medium text-mute">Nemesis (dismissed {p.name} most)</span>
                  <span className="block truncate font-semibold text-fg">{rivals.nemesis.bowler}</span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block text-sm font-bold text-out">{plural(rivals.nemesis.dismissals, "out")}</span>
                  <span className="block text-[11px] text-mute">{rivals.nemesis.runs} ({rivals.nemesis.balls})</span>
                </span>
              </button>
            )}
            {rivals.bunny && (
              <button onClick={() => openPlayer(rivals.bunny!.batter)} className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left">
                <Badge name={rivals.bunny.batter} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-medium text-mute">Favorite wicket (dismissed most)</span>
                  <span className="block truncate font-semibold text-fg">{rivals.bunny.batter}</span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block text-sm font-bold text-sun">{plural(rivals.bunny.dismissals, "out")}</span>
                  <span className="block text-[11px] text-mute">{rivals.bunny.runs} ({rivals.bunny.balls})</span>
                </span>
              </button>
            )}
            {rivals.favoriteBowler && (
              <button onClick={() => openPlayer(rivals.favoriteBowler!.bowler)} className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left">
                <Badge name={rivals.favoriteBowler.bowler} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-medium text-mute">Most runs scored off</span>
                  <span className="block truncate font-semibold text-fg">{rivals.favoriteBowler.bowler}</span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block text-sm font-bold text-fg">{rivals.favoriteBowler.runs} ({rivals.favoriteBowler.balls})</span>
                  <span className="block text-[11px] text-mute">SR {rivals.favoriteBowler.strikeRate.toFixed(0)}</span>
                </span>
              </button>
            )}
            {rivals.toughestBatter && (
              <button onClick={() => openPlayer(rivals.toughestBatter!.batter)} className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left">
                <Badge name={rivals.toughestBatter.batter} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-medium text-mute">Most runs conceded to</span>
                  <span className="block truncate font-semibold text-fg">{rivals.toughestBatter.batter}</span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block text-sm font-bold text-out">{rivals.toughestBatter.runs} ({rivals.toughestBatter.balls})</span>
                  <span className="block text-[11px] text-mute">SR {rivals.toughestBatter.strikeRate.toFixed(0)}</span>
                </span>
              </button>
            )}
          </Card>
        )}
        {(parts.highest || parts.favorite) && (
          <Card>
            <p className="mb-3 text-sm font-semibold text-teal">Partnerships</p>
            <div className="grid grid-cols-2 gap-2">
              {parts.highest && (
                <button onClick={() => go("scorecard", parts.highest!.matchId)} className="press min-w-0 rounded-2xl bg-key p-3 text-left">
                  <span className="block text-[11px] font-medium text-mute">Highest stand</span>
                  <span className="block text-2xl font-extrabold text-fg tabular-nums">{parts.highest.runs}{parts.highest.unbroken ? "*" : ""}</span>
                  <span className="block truncate text-xs text-mute">w/ {parts.highest.partner}</span>
                  <span className="block truncate text-[11px] text-mute">{parts.highest.myRuns}+{parts.highest.partnerRuns}{parts.highest.extras > 0 ? `+${parts.highest.extras}` : ""} · {ord(parts.highest.wicket)} wkt</span>
                </button>
              )}
              {parts.favorite && (
                <button onClick={() => go("scorecard", parts.favorite!.bestMatchId)} className="press min-w-0 rounded-2xl bg-key p-3 text-left">
                  <span className="block text-[11px] font-medium text-mute">Top partner</span>
                  <span className="block text-2xl font-extrabold text-fg tabular-nums">{parts.favorite.runs}</span>
                  <span className="block truncate text-xs text-mute">w/ {parts.favorite.partner}</span>
                  <span className="block truncate text-[11px] text-mute">{plural(parts.favorite.stands, "stand")} · best {parts.favorite.best}{parts.favorite.bestUnbroken ? "*" : ""}</span>
                </button>
              )}
            </div>
            {(parts.topStands.length > 1 || parts.topPartners.length > 1) && (
              <div className="mt-2 space-y-2">
                <button onClick={() => setPartOpen(!partOpen)} aria-expanded={partOpen} className="press min-h-10 px-1 text-sm font-semibold text-sun">
                  {partOpen ? "Hide top 5 partnerships" : "Top 5 partnerships"}
                </button>
                {partOpen && (<>
                  {parts.topStands.length > 0 && parts.topPartners.length > 0 && (
                    <Segmented value={partTab} set={setPartTab} items={[{ v: "stands", label: "Single stand" }, { v: "partners", label: "Career pairs" }]} />
                  )}
                  <div className="overflow-hidden rounded-2xl border border-line">
                    {(partTab === "stands" || !parts.topPartners.length) ? parts.topStands.map((s, i) => (
                      <button key={`${s.matchId}-${s.wicket}-${s.partner}-${i}`} onClick={() => go("scorecard", s.matchId)}
                        className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-3 py-2 text-left first:border-0">
                        <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-fg">w/ {s.partner}</span>
                          <span className="block truncate text-xs text-mute">{s.myRuns} + {s.partnerRuns}{s.extras > 0 ? ` + ${s.extras} ext` : ""} · {ord(s.wicket)} wkt · {dateText(s.date)}</span>
                        </span>
                        <span className="shrink-0 text-right tabular-nums">
                          <span className="block text-base font-extrabold text-fg">{s.runs}{s.unbroken ? "*" : ""}</span>
                          <span className="block text-[11px] text-mute">{s.balls}b</span>
                        </span>
                      </button>
                    )) : parts.topPartners.map((pt, i) => (
                      <button key={pt.partner} onClick={() => go("scorecard", pt.bestMatchId)}
                        className="press flex min-h-14 w-full items-center gap-3 border-t border-line px-3 py-2 text-left first:border-0">
                        <span className={cx("w-5 text-sm font-bold tabular-nums", i ? "text-mute" : "text-sun")}>{i + 1}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-fg">{pt.partner}</span>
                          <span className="block truncate text-xs text-mute">{plural(pt.stands, "stand")} · {plural(pt.balls, "ball")} · best {pt.best}{pt.bestUnbroken ? "*" : ""}</span>
                        </span>
                        <span className="shrink-0 text-lg font-extrabold text-fg tabular-nums">{pt.runs}</span>
                      </button>
                    ))}
                  </div>
                </>)}
              </div>
            )}
          </Card>
        )}
        {p.recent.length > 0 && (
          <Card className="!p-0 overflow-hidden">
            <p className="px-4 pt-3 text-sm font-semibold text-teal">Recent matches</p>
            {p.recent.map((r) => (
              <button key={r.matchId} onClick={() => go("scorecard", r.matchId)} className="press flex w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left first:border-0">
                <span className="flex-1"><span className="block font-semibold text-fg">vs {r.vs}</span>
                  <span className="text-xs text-mute">{new Date(r.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span></span>
                <span className="text-right text-sm tabular-nums"><span className="block font-bold text-fg">{r.bat || "-"}</span><span className="text-mute">{r.bowl}</span></span>
              </button>
            ))}
          </Card>
        )}
      </main>
      {editing && <InfoEditor name={p.name} info={info} onClose={() => setEditing(false)} />}
    </div>
  );
}
