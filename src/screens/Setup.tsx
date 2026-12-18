import { useEffect, useMemo, useState } from "react";
import * as E from "../engine/engine";
import type { Match, Player, Rules, Side, Team } from "../engine/types";
import { useStore } from "../store";
import { playerPool } from "../stats";
import { suggestNames, typedName, withoutTypedName } from "../nameSuggest";
import { nextRules, planned, seriesScore } from "../engine/series";
import { track } from "../track";
import { EV } from "../events";
import { flipCoin, noToss, tossWon } from "../toss";
import { flag, matchStartParams, presetIdOf } from "../matchEvents";
import { OpenersSheet } from "../sheets";
import { Badge, Card, cx, Header, PrimaryButton, Segmented, Sheet } from "../ui";
import { fairTeams, ratingsFor, type FairSplit } from "../records";
import { DEFAULT_RULES, buildTeams, roster, shuffled } from "../setupOptions";
import { ChaseCard, FairStrip, OversCard, RulesCardView, RulesEditor } from "../setupParts";

/** Splits "Rahul, Amit\nSam" into names, so a squad can be pasted in one go. */
const splitNames = (v: string) => v.split(/[,\n]/).map((n) => n.trim()).filter(Boolean);

function TeamCard({ label, name, setName, names, setNames, size, setSize, locked, lockName, other, known }: {
  label: string; name: string; setName: (s: string) => void; names: string[]; setNames: (n: string[]) => void;
  size: number; setSize: (n: number) => void; locked?: boolean; lockName?: boolean; other: string; known: string[];
}) {
  const saved = useStore((s) => s.teams).filter((t) => t.name !== other);
  const [v, setV] = useState("");
  const add = (list: string[]) => {
    const have = new Set(names.map((n) => n.toLowerCase()));
    const fresh = list.filter((n) => !have.has(n.toLowerCase()) && have.add(n.toLowerCase()));
    if (fresh.length) setNames([...names, ...fresh]);
  };
  const unnamed = Math.max(0, size - names.length);
  return (
    <Card>
      <label className="flex items-center gap-3">
        <Badge name={name || label} kind="team" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={label} maxLength={18} readOnly={locked || lockName} aria-label={`${label} name`}
          className="min-h-12 flex-1 rounded-2xl bg-key px-4 text-lg font-bold text-fg outline-none placeholder:text-mute focus:ring-2 focus:ring-sun" />
        {!locked && !lockName && <span className="text-mute" aria-hidden>✎</span>}
      </label>
      {!locked && !lockName && saved.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-xs font-semibold text-mute">Your teams</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {saved.map((t) => (
              <button key={t.id} onClick={() => { setName(t.name); setNames(t.players.map((p) => p.name)); }}
                className={cx("press shrink-0 rounded-full border px-3 py-2 text-sm font-semibold", t.name === name ? "border-sun bg-sun text-ink" : "border-line bg-key text-fg")}>
                {t.name} <span className="opacity-60">· {t.players.length}</span></button>
            ))}
          </div>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {names.map((n) => (
          <span key={n} className="flex min-h-10 items-center rounded-full bg-sun-soft pl-3 text-sm font-semibold text-fg">
            {n}
            {!locked && <button onClick={() => setNames(names.filter((x) => x !== n))} aria-label={`Remove ${n}`} className="press grid h-10 w-9 place-items-center text-mute">✕</button>}
          </span>
        ))}
        {Array.from({ length: unnamed }, (_, i) => (
          <span key={i} className="flex min-h-10 items-center rounded-full border border-dashed border-line px-3 text-sm text-mute">Player {names.length + i + 1}</span>
        ))}
      </div>
      {!locked && <>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(splitNames(v)); setV(""); }}>
          <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Type names, comma between" maxLength={300} enterKeyHint="done"
            className="min-h-12 flex-1 rounded-2xl border-2 border-line bg-panel px-4 text-base outline-none focus:border-sun" />
          <button className="press min-h-12 rounded-2xl bg-raised px-4 font-semibold text-white disabled:opacity-40" disabled={!v.trim()}>Add</button>
        </form>
        {suggestNames(known, typedName(v)).length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2" role="listbox" aria-label="Saved players that match">
            {suggestNames(known, typedName(v)).map((n) => <button key={n} role="option" aria-selected={false} onClick={() => { add([n]); setV(withoutTypedName(v)); }} className="press rounded-full border border-sun bg-sun-soft px-3 py-2 text-sm font-semibold text-fg">{n}</button>)}
          </div>
        )}
        {known.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-xs font-semibold text-mute">Played before, tap to add</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {known.slice(0, 30).map((n) => <button key={n} onClick={() => add([n])} className="press shrink-0 rounded-full border border-line bg-key px-3 py-2 text-sm font-semibold text-fg">+ {n}</button>)}
            </div>
          </div>
        )}
        <div className="mt-3 flex items-center gap-3 border-t border-line pt-3">
          <span className="flex-1"><span className="block text-sm font-semibold text-fg">{size} player{size === 1 ? "" : "s"}</span>
            <span className="block text-xs text-mute">{unnamed ? `${unnamed} without a name yet` : "Everyone's named"}</span></span>
          <button onClick={() => setSize(Math.max(1, names.length, size - 1))} disabled={size <= Math.max(1, names.length)} aria-label="One fewer player"
            className="press h-11 w-11 rounded-xl bg-key text-xl font-bold text-fg disabled:opacity-30">−</button>
          <button onClick={() => setSize(Math.min(15, size + 1))} aria-label="One more player" className="press h-11 w-11 rounded-xl bg-key text-xl font-bold text-fg">+</button>
        </div>
      </>}
    </Card>
  );
}

/** Tick who turned up today from everyone saved, then split them into two fair teams or at random. */
function PickPlayers({ names, chosen, onClose, onSplit, onFair }: {
  names: string[]; chosen: string[]; onClose: () => void; onSplit: (names: string[]) => void; onFair: (names: string[]) => void;
}) {
  const [on, setOn] = useState(() => new Set(chosen.map((n) => n.toLowerCase())));
  const picked = names.filter((n) => on.has(n.toLowerCase()));
  const flip = (n: string) => { const next = new Set(on), k = n.toLowerCase(); if (!next.delete(k)) next.add(k); setOn(next); };
  return (
    <Sheet title="Who's playing today?" onClose={onClose}
      footer={<div className="grid grid-cols-2 gap-2">
        <PrimaryButton disabled={picked.length < 2} onClick={() => onFair(picked)}>Fair teams</PrimaryButton>
        <PrimaryButton tone="navy" disabled={picked.length < 2} onClick={() => onSplit(picked)}>Split {picked.length} at random</PrimaryButton>
      </div>}>
      <div className="mb-3 flex items-center justify-between text-sm">
        <span className="text-mute">{picked.length} picked</span>
        <button onClick={() => setOn(new Set(picked.length === names.length ? [] : names.map((n) => n.toLowerCase())))} className="press min-h-10 font-semibold text-sun">
          {picked.length === names.length ? "Clear all" : "Pick all"}</button>
      </div>
      <div className="flex flex-wrap gap-2">
        {names.map((n) => (
          <button key={n} onClick={() => flip(n)} aria-pressed={on.has(n.toLowerCase())}
            className={cx("press min-h-11 rounded-full border px-4 text-sm font-semibold", on.has(n.toLowerCase()) ? "border-sun bg-sun text-ink" : "border-line bg-key text-fg")}>
            {on.has(n.toLowerCase()) ? "✓ " : ""}{n}</button>
        ))}
      </div>
    </Sheet>
  );
}

const sameList = (x: string[], y: string[]) => x.length === y.length && x.every((n, i) => n.toLowerCase() === y[i].toLowerCase());

/** Keep only standard limited-overs cricket rules, last man stands, one-tip catch, and common player bowling flag. */
function standardRules(r: Rules, hasCommon = true): Rules {
  const overs = Math.max(1, Number.isFinite(r.overs) && r.overs >= 1 ? Math.round(r.overs) : DEFAULT_RULES.overs);
  const maxOversPerBowler = r.maxOversPerBowler ? Math.min(overs, Math.max(1, Math.round(r.maxOversPerBowler))) : null;
  return {
    overs,
    extraRun: r.extraRun ?? true,
    rebowl: r.rebowl ?? true,
    freeHit: !!r.freeHit,
    lastManStands: !!r.lastManStands,
    oneTipCatch: !!r.oneTipCatch,
    wall: "none",
    tipAndRun: false,
    maxOversPerBowler,
    ...(hasCommon && r.commonCantBowl ? { commonCantBowl: true } : {}),
  };
}

function ruleSummaryText(r: Rules, common: string): string {
  return [
    r.extraRun && "Wide +1",
    r.rebowl && "Re-bowl",
    r.freeHit && "Free hit",
    r.lastManStands && "Last man stands",
    r.oneTipCatch && "One-tip catch",
    r.maxOversPerBowler && `${r.maxOversPerBowler} overs a bowler`,
    common.trim() && `${common.trim()} plays both sides${r.commonCantBowl ? ", can't bowl" : ""}`,
  ].filter(Boolean).join(" · ");
}

interface Fair { pool: string[]; common: string | null; seed: number; split: FairSplit }

export default function Setup() {
  const { go, add, put, fixture, cups, teams, matches, saveTeam, lastSetup, seriesPlay, series: allSeries } = useStore();
  const cup = fixture ? cups.find((c) => c.id === fixture.cupId) : undefined;
  const fx = cup?.fixtures.find((f) => f.id === fixture?.fixtureId);
  const series = !cup && seriesPlay ? allSeries.find((x) => x.id === seriesPlay) : undefined;
  const last = cup || series ? null : lastSetup;
  const lastTeams = last && last.rules.format !== "solo" && last.rules.format !== "french" ? last : null;
  const [rules, setRules] = useState<Rules>(() => (last ? standardRules(last.rules, !!lastTeams?.common?.trim()) : standardRules(DEFAULT_RULES, false)));
  const [a, setA] = useState(lastTeams?.a ?? "Team A"), [b, setB] = useState(lastTeams?.b ?? "Team B");
  const [na, setNa] = useState<string[]>(lastTeams?.na ?? []), [nb, setNb] = useState<string[]>(lastTeams?.nb ?? []);
  const [sa, setSa] = useState(lastTeams?.sa ?? lastTeams?.size ?? 6), [sb, setSb] = useState(lastTeams?.sb ?? lastTeams?.size ?? 6);
  const [common, setCommon] = useState(lastTeams?.common ?? "");
  const [fair, setFair] = useState<Fair | null>(null);
  const [chaseOn, setChaseOn] = useState(false), [chaseSide, setChaseSide] = useState<Side>(1);
  const [target, setTarget] = useState(""), [down, setDown] = useState(0);
  const clear = () => {
    setA("Team A"); setB("Team B"); setNa([]); setNb([]); setSa(6); setSb(6); setCommon("");
    setRules(standardRules(DEFAULT_RULES, false)); setFair(null); setChaseOn(false);
    useStore.setState({ lastSetup: null });
  };
  const [tossWinner, setTossWinner] = useState<Side | null>(null);
  const [face, setFace] = useState<string | null>(null);
  const [skipToss, setSkipToss] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const [pending, setPending] = useState<Match | null>(null);
  const [tossOpen, setTossOpen] = useState(false);
  const [showRules, setShowRules] = useState(false);
  useEffect(() => {
    if (!cup || !fx) return;
    const ta = teams.find((t) => t.id === fx.a), tb = teams.find((t) => t.id === fx.b);
    if (ta) { setA(ta.name); setNa(ta.players.map((p) => p.name)); }
    if (tb) { setB(tb.name); setNb(tb.players.map((p) => p.name)); }
    setRules(standardRules(cup.rules, false));
  }, [cup, fx, teams]);
  useEffect(() => {
    if (!series) return;
    const ta = teams.find((t) => t.id === series.a), tb = teams.find((t) => t.id === series.b);
    if (ta) { setA(ta.name); setNa(ta.players.map((p) => p.name)); }
    if (tb) { setB(tb.name); setNb(tb.players.map((p) => p.name)); }
    setRules(standardRules(nextRules(series, matches), false));
    // Only when the series changes: later edits to the players here are kept.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series?.id]);
  const seriesNo = series ? seriesScore(series, matches) : null;

  // Naming players sets that team's size, so nobody gets "Player 5" padding they didn't ask for.
  useEffect(() => { if (na.length) setSa(na.length); }, [na.length]);
  useEffect(() => { if (nb.length) setSb(nb.length); }, [nb.length]);
  const taken = new Set([...na, ...nb, common.trim()].map((n) => n.toLowerCase()));
  const pool = playerPool(matches, teams).filter((n) => n.toLowerCase() !== common.trim().toLowerCase());
  const known = pool.filter((n) => !taken.has(n.toLowerCase()));
  const [picking, setPicking] = useState(false);
  function shuffle(names = [...na, ...nb]) {
    const list = shuffled(names), half = Math.ceil(list.length / 2);
    setNa(list.slice(0, half)); setNb(list.slice(half)); setSa(Math.max(1, half)); setSb(Math.max(1, list.length - half));
  }
  function fairSplit(names: string[], given: string | null, seed: number) {
    track(EV.fair_teams, { reshuffle: flag(seed > 0) });
    const split = fairTeams(names, ratingsFor(matches, names, "limited"), { common: given, seed });
    setNa(split.a); setNb(split.b); setSa(Math.max(1, split.a.length)); setSb(Math.max(1, split.b.length));
    if (split.common) setCommon(split.common);
    setFair({ pool: names, common: given, seed, split });
  }
  const fairShown = fair && sameList(na, fair.split.a) && sameList(nb, fair.split.b) ? fair : null;

  const built = useMemo(() => buildTeams(a, b, na, nb, sa, sb, common), [a, b, na, nb, sa, sb, common]);
  const matchRules = (): Rules => standardRules(rules, !!common.trim());
  const card = useMemo(() => E.rulesCard(E.newMatch(built.teams, standardRules(rules, !!common.trim()))), [rules, built, common]);
  const chasing = chaseOn && !cup && !series;
  const targetRuns = Number(target) || 0;
  const chaseLine = chasing && targetRuns > 0
    ? `${(chaseSide === 0 ? a : b) || "Team"} need ${targetRuns} to win. ${chaseSide === 0 ? b || "Team B" : a || "Team A"} lost ${down} wicket${down === 1 ? "" : "s"}.` : null;

  function flip() {
    setFlipping(true); setTossWinner(null); setFace(null);
    setTimeout(() => { const c = flipCoin(); setTossWinner(c.winner); setFace(c.face); setFlipping(false); }, 1300);
  }
  const closeToss = () => { if (!flipping) { setTossOpen(false); setTossWinner(null); setFace(null); setSkipToss(false); } };
  const teamName = (sd: Side) => (sd === 0 ? a : b).trim() || (sd === 0 ? "Team A" : "Team B");
  function saveTeams(pair: Team[], c: Player | null) {
    for (const t of pair) if (!/^team [ab]$/i.test(t.name)) saveTeam(t.name, t.players.filter((p) => p.id !== c?.id));
  }
  function begin(t: Match["toss"]) {
    const { teams: pair, common: c } = buildTeams(a, b, na, nb, sa, sb, common);
    const m = E.newMatch(pair, matchRules());
    m.toss = t;
    if (cup && fx) m.cup = { id: cup.id, fixtureId: fx.id };
    if (series) m.series = { id: series.id };
    saveTeams(pair, c);
    closeToss();
    setPending(m);
  }
  function beginChase() {
    const { teams: pair, common: c } = buildTeams(a, b, na, nb, sa, sb, common);
    const ordered: [Team, Team] = chaseSide === 1 ? pair : [pair[1], pair[0]];
    saveTeams(pair, c);
    setPending(E.startChase(ordered, matchRules(), targetRuns, down));
  }
  function launch(m: Match, quick = false) {
    const preset = presetIdOf(m.rules, "teams", false);
    track(EV.match_start, matchStartParams(m, preset, quick));
    add(m); put(m); go("live", m.id);
  }
  /** Placeholder teams and the last match's kept rules, straight to the first ball. */
  function quickMatch() {
    const r = lastSetup ? standardRules(lastSetup.rules, false) : standardRules(DEFAULT_RULES, false);
    const n = Math.max(2, lastTeams ? Math.max(lastTeams.sa ?? lastTeams.size, lastTeams.sb ?? lastTeams.size) : 6);
    const pair: [Team, Team] = [{ name: "Team A", players: roster([], n) }, { name: "Team B", players: roster([], n) }];
    const m = E.newMatch(pair, r);
    const [s, ns] = pair[0].players;
    launch(E.startInnings(m, s.id, ns.id, pair[1].players[0].id), true);
  }

  const on = ruleSummaryText(standardRules(rules, !!common.trim()), common);
  const chaseReady = !chasing || targetRuns > 0;

  return (
    <div className="min-h-screen pb-36">
      <Header title={cup ? cup.name : series ? series.name : "New Match"} back={() => { useStore.setState({ fixture: null, seriesPlay: null }); go(cup ? "cup" : series ? "series" : "home"); }} />
      <main className="mx-auto max-w-[480px] space-y-3 px-4 pt-4">
        {!cup && !series && <button onClick={quickMatch} className="press flex w-full items-center gap-3 rounded-2xl border border-line bg-panel px-4 py-3 text-left">
          <span className="text-xl" aria-hidden>⚡</span>
          <span className="flex-1"><span className="block font-semibold text-fg">Quick match</span>
            <span className="block text-xs text-mute">Team A vs Team B, Player 1, 2, 3... {lastSetup ? "Your last rules" : "Standard rules"}. Straight to the first ball.</span></span>
          <span className="text-mute" aria-hidden>→</span>
        </button>}
        {lastTeams && <div className="flex items-center justify-between gap-3 rounded-2xl bg-sun-soft px-4 py-2 text-sm text-fg">
          <span>Filled in from your last match</span>
          <button onClick={clear} className="press min-h-10 shrink-0 font-semibold text-sun">Start fresh</button>
        </div>}
        {series && seriesNo && <div className="rounded-2xl bg-sun-soft px-4 py-3 text-sm text-fg">
          <p className="font-bold">Match {seriesNo.played + 1}{planned(series) ? ` of ${planned(series)}` : ""}</p>
          <p className="text-fg/80">{seriesNo.text([a, b])}. Teams are filled in from the series. Overs and rules start as last match and can be changed.</p>
        </div>}

        <TeamCard label="Team A" name={a} setName={setA} names={na} setNames={setNa} size={sa} setSize={setSa} locked={!!cup} lockName={!!series} other={b} known={known} />
        <div className="flex flex-wrap items-center justify-center gap-3">
          <span className="text-xs font-extrabold tracking-[0.3em] text-mute">VS</span>
          {!cup && !series && na.length + nb.length >= 2 && <>
            <button onClick={() => shuffle()} className="press min-h-10 rounded-full border border-line bg-key px-3 text-sm font-semibold text-fg">🔀 Shuffle teams</button>
            <button onClick={() => fairSplit([...na, ...nb], common.trim() || null, 0)} className="press min-h-10 rounded-full border border-line bg-key px-3 text-sm font-semibold text-fg">⚖️ Fair teams</button>
          </>}
        </div>
        {fairShown && <FairStrip a={a || "Team A"} b={b || "Team B"} ratingA={fairShown.split.ratingA} ratingB={fairShown.split.ratingB}
          onReshuffle={() => fairSplit(fairShown.pool, fairShown.common, fairShown.seed + 1)} />}
        {!cup && !series && pool.length >= 2 && <button onClick={() => setPicking(true)} className="press min-h-12 w-full rounded-2xl border-2 border-dashed border-sun bg-sun-soft font-semibold text-fg">
          Pick today's players from {pool.length} saved</button>}
        <TeamCard label="Team B" name={b} setName={setB} names={nb} setNames={setNb} size={sb} setSize={setSb} locked={!!cup} lockName={!!series} other={a} known={known} />

        <OversCard rules={rules} setRules={setRules} />

        <Card className="!p-0 overflow-hidden">
          <button onClick={() => setShowRules(!showRules)} className="press flex w-full items-center gap-3 px-4 py-4 text-left">
            <span className="flex-1"><span className="block font-semibold text-fg">Match rules</span>
              <span className="block text-xs text-mute">{on || "Standard cricket"}</span></span>
            <span className={cx("text-mute transition-transform", showRules && "rotate-180")}>⌄</span>
          </button>
          {showRules && <div className="border-t border-line">
            <RulesEditor rules={rules} setRules={setRules} common={common} setCommon={setCommon} />
          </div>}
        </Card>

        {!cup && !series && <ChaseCard on={chaseOn} setOn={setChaseOn} side={chaseSide} setSide={setChaseSide} target={target} setTarget={setTarget}
          down={down} setDown={setDown} a={a} b={b} maxDown={Math.max(0, (chaseSide === 0 ? sb : sa) - 1)} />}
        <RulesCardView lines={card} extra={chaseLine} />
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] bg-gradient-to-t from-cream from-60% to-transparent px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-8">
        {chasing
          ? <PrimaryButton disabled={!chaseReady} onClick={beginChase}>{chaseReady ? "Agree rules, start the chase →" : "Enter the target"}</PrimaryButton>
          : <PrimaryButton onClick={() => setTossOpen(true)}>Agree rules, next: toss →</PrimaryButton>}
      </div>

      {tossOpen && (
        <Sheet title={skipToss ? "Who bats first?" : "Toss"} onClose={closeToss}>
          {skipToss ? (
            <div className="grid gap-2">
              <p className="mb-1 text-sm text-fg/70">No toss today. Pick the side that bats first.</p>
              {([0, 1] as Side[]).map((sd) => (
                <PrimaryButton key={sd} tone={sd === 0 ? undefined : "navy"} onClick={() => begin(noToss(sd))}>{teamName(sd)} bat first</PrimaryButton>
              ))}
              <button onClick={() => setSkipToss(false)} className="press min-h-12 w-full rounded-2xl font-semibold text-mute">Back to the toss</button>
            </div>
          ) : (
            <div>
              <div className={cx("mx-auto my-2 grid h-28 w-28 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffd2b0,#ff8a3d_55%,#c25a1c)] text-lg font-extrabold text-fg shadow-[0_10px_30px_-8px_rgba(255,138,61,.6)]", flipping && "coin-flip")}>
                {flipping ? "" : face ?? "TOSS"}
              </div>
              <p className="mb-2 mt-3 text-sm font-semibold text-fg">Who won the toss?</p>
              <Segmented<Side> value={tossWinner ?? (-1 as Side)} set={(v) => { if (!flipping) { setTossWinner(v); setFace(null); } }}
                items={([0, 1] as Side[]).map((sd) => ({ v: sd, label: teamName(sd) }))} />
              {tossWinner !== null && !flipping ? (
                <>
                  <p className="mb-2 mt-4 text-sm font-semibold text-fg">{teamName(tossWinner)} chose to</p>
                  <div className="grid grid-cols-2 gap-2">
                    <PrimaryButton onClick={() => begin(tossWon(tossWinner, "bat"))}>Bat first</PrimaryButton>
                    <PrimaryButton tone="navy" onClick={() => begin(tossWon(tossWinner, "bowl"))}>Bowl first</PrimaryButton>
                  </div>
                </>
              ) : <p className="mt-3 text-sm text-mute">Tossed a real coin? Tap who won. No coin? Flip one here.</p>}
              <button disabled={flipping} onClick={flip} className="press mt-4 min-h-12 w-full rounded-2xl border border-line font-semibold text-fg">{flipping ? "Flipping..." : "Flip a coin for us"}</button>
              <button disabled={flipping} onClick={() => setSkipToss(true)} className="press mt-1 min-h-12 w-full rounded-2xl font-semibold text-mute">Skip toss, pick who bats</button>
            </div>
          )}
        </Sheet>
      )}
      {picking && <PickPlayers names={[...new Set([...na, ...nb, ...pool])]} chosen={[...na, ...nb]} onClose={() => setPicking(false)}
        onSplit={(list) => { shuffle(list); setPicking(false); }} onFair={(list) => { fairSplit(list, common.trim() || null, 0); setPicking(false); }} />}
      {pending && <OpenersSheet match={pending} onClose={() => setPending(null)}
        onStart={(m) => {
          if (!m.cup && !m.series) useStore.setState({ lastSetup: { a, b, na, nb, size: Math.max(sa, sb), sa, sb, rules: matchRules(), common } });
          launch(m);
        }} />}
    </div>
  );
}
