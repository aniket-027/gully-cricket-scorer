import { Component, useEffect, useState, type ReactNode } from "react";
import * as E from "../engine/engine";
import type { Match } from "../engine/types";
import { fingerprint, watch, type LiveState } from "../live";
import { track } from "../track";
import { EV } from "../events";
import { stamp, useStore } from "../store";
import { deviceId } from "../device";
import { Badge, BallChip, Card, Header, LivePill, PrimaryButton } from "../ui";
import { SoloTable } from "../sheets";
import { PairsStrip } from "../liveSheets";
import { oversLine } from "../liveKit";
import { playLink } from "../playStore";

export default function Watch() {
  const { watchCode, watchKey, go } = useStore();
  const [live, setLive] = useState<LiveState | null>(null);
  const [status, setStatus] = useState("CONNECTING");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => (watchCode ? watch(watchCode, watchKey, setLive, setStatus) : undefined), [watchCode, watchKey]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(t); }, []);
  if (!watchCode) return null;

  const m = live?.match;
  const ago = live ? Math.max(0, Math.round((now - live.at) / 1000)) : 0;
  const done = m?.status === "done";

  return (
    <div className="min-h-screen pb-10">
      <Header title="Watching live" back={() => go("home")} right={done ? undefined : <LivePill />}>
        {m && m.innings.length > 0 ? <Safe><Board m={m} /></Safe> : (
          <div className="stadium mt-3 rounded-3xl px-5 py-6 text-center text-white">
            <p className="text-sm font-semibold text-white/80">Match code</p>
            <p className="mt-1 text-4xl font-extrabold tracking-[0.2em]">{watchCode}</p>
            <p className="mt-3 text-sm text-white/80">
              {m ? "The scorer is setting up the match." : status === "SUBSCRIBED" ? "Waiting for the scorer. Their app needs to be open." : "Connecting..."}
            </p>
          </div>
        )}
      </Header>
      <main className="mx-auto max-w-[480px] space-y-3 px-4 pt-4">
        {m && m.innings.length > 0 && <Safe><Details m={m} /></Safe>}
        {live && !done && (
          <p className="text-center text-xs text-mute">
            {ago < 60 ? `Updated ${ago < 5 ? "just now" : `${ago}s ago`}` : "No update for a while. The scorer's phone may be locked."}
          </p>
        )}
        {!watchKey && <p className="text-center text-xs text-mute">Joined by code. Open the scorer's link to be sure it's really them.</p>}
        <GetApp />
        <PrimaryButton tone="navy" onClick={() => go("home")}>Stop watching</PrimaryButton>
      </main>
    </div>
  );
}

/** Every viewer has a phone and a gully match of their own: offer the app right under the score. */
function GetApp() {
  if (!/android/i.test(navigator.userAgent)) return null;
  return (
    <Card className="space-y-3 text-center">
      <p className="text-[15px] font-semibold">Want to score your own match like this?</p>
      <p className="text-sm text-mute">Gully Cricket Scorer is free on Google Play. No login needed.</p>
      <a href={playLink("watch_page")} target="_blank" rel="noopener" onClick={() => track(EV.get_app, { from: "watch" })}
        className="press flex min-h-14 w-full items-center justify-center rounded-2xl bg-sun text-[17px] font-bold text-ink">Get the app</a>
    </Card>
  );
}

/** Opened from a hand-over link: waits for the scorer's phone, then carries on scoring here. */
export function JoinScoring() {
  const { joinCode, joinKey, joinToken, go, watchMatch } = useStore();
  const [status, setStatus] = useState("CONNECTING");
  const [fpShown, setFp] = useState<string | null>(null);
  useEffect(() => {
    if (!joinCode || !joinKey) return;
    let stop = () => {}, got = false, gone = false;
    void fingerprint(joinKey.x, joinKey.y).then((fp) => {
      if (gone) return;
      setFp(fp);
      stop = watch(joinCode, fp, ({ match }) => {
        if (got) return;
        got = true;
        if (!replays(match)) { setStatus("BAD"); return; }
        // The link works once: the sender's phone holds the same token until it's used or cancelled.
        if (!joinToken || match.handover !== joinToken) { setStatus("USED"); return; }
        const s = useStore.getState(), mine = s.matches.find((x) => x.id === match.id);
        // Only a phone already scoring with this same key may have its copy replaced; anything else lands as a new match.
        const same = mine && mine.liveKey?.x === joinKey.x && mine.liveKey?.y === joinKey.y;
        const keep: Match = same ? ((mine.editedAt ?? 0) > (match.editedAt ?? 0) ? mine : match) : { ...match, id: mine ? E.uid() : match.id, cup: undefined };
        s.adopt(stamp({ ...keep, live: joinCode, liveKey: joinKey, liveFp: fp, scorer: deviceId, handover: undefined }, keep));
        useStore.setState({ redo: [] });
        track(EV.move_scoring_in);
        go("live", keep.id);
      }, setStatus);
    });
    return () => { gone = true; stop(); };
  }, [joinCode, joinKey, joinToken, go]);
  if (!joinCode) return null;
  return (
    <div className="min-h-screen pb-10">
      <Header title="Move scoring here" back={() => go("home")}>
        <div className="stadium mt-3 rounded-3xl px-5 py-6 text-center text-white">
          <p className="text-sm font-semibold text-white/80">Match code</p>
          <p className="mt-1 text-4xl font-extrabold tracking-[0.2em]">{joinCode}</p>
          <p className="mt-3 text-sm text-white/80">
            {status === "BAD" ? "That match couldn't be read. Ask for a fresh link."
              : status === "USED" ? "Link already used. Ask for a new one."
              : status === "SUBSCRIBED" ? "Getting the match. Keep the other app open." : "Connecting..."}
          </p>
        </div>
      </Header>
      <main className="mx-auto max-w-[480px] space-y-3 px-4 pt-4">
        <p className="text-center text-sm text-mute">Scoring moves here. The other phone follows.</p>
        {status === "USED" && fpShown && <PrimaryButton onClick={() => watchMatch(joinCode, fpShown)}>Just watch the match</PrimaryButton>}
        <PrimaryButton tone="navy" onClick={() => go("home")}>Cancel</PrimaryButton>
      </main>
    </div>
  );
}

function replays(m: Match) {
  try { m.innings.forEach((_, i) => E.replay(m, i)); return typeof m.id === "string" && m.id.length > 0; } catch { return false; }
}

// A bad update must not blank the viewer's screen; the next good one renders again.
class Safe extends Component<{ children: ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() { return { err: true }; }
  componentDidUpdate(prev: { children: ReactNode }) { if (prev.children !== this.props.children && this.state.err) this.setState({ err: false }); }
  render() { return this.state.err ? <p className="py-4 text-center text-sm text-mute">Couldn't read the last update. Waiting for the next ball.</p> : this.props.children; }
}

function Board({ m }: { m: NonNullable<LiveState["match"]> }) {
  const idx = m.innings.length - 1, inn = m.innings[idx], st = E.replay(m, idx);
  const tgt = E.target(m, idx), batTeam = m.teams[inn.bat];
  const need = tgt !== null ? tgt - st.runs : 0, left = E.ballsLeft(m, idx) ?? 0;
  const res = E.result(m), test = E.isTest(m), status = E.testStatus(m), solo = E.isSolo(m);
  const label = E.inningsLabel(m, idx), who = E.playerName(m, inn.striker);
  return (
    <div className="stadium mt-3 overflow-hidden rounded-3xl px-5 pb-5 pt-4 text-white">
      <div className="flex items-center gap-2 text-[13px] font-medium text-white/85">
        {solo ? <><Badge name={who} size={28} /><span className="truncate">{who} {m.status === "live" ? "batting" : "· turn over"}{E.isFrench(m) ? " · French cricket" : ""}</span></>
          : <><Badge name={batTeam.name} size={28} kind="team" /><span className="truncate">{batTeam.name} · {label}</span></>}
      </div>
      <p className="mt-2 flex items-baseline gap-2">
        {solo ? <>
          <span key={st.runs} className="roll text-[64px] font-extrabold leading-none tracking-tight tabular-nums">{st.runs}</span>
          <span className="text-xl font-semibold text-white/85 tabular-nums">off {st.bat.get(inn.striker)?.balls ?? 0}</span>
        </> : <>
          <span key={st.runs + "-" + st.wickets} className="roll text-[64px] font-extrabold leading-none tracking-tight tabular-nums">{st.runs}/{st.wickets}</span>
          <span className="text-xl font-semibold text-white/85 tabular-nums">({oversLine(m, idx, st)})</span>
        </>}
      </p>
      <p className="mt-2 text-[13px] text-white/85">
        {res ? <b className="text-sun">{res.text}</b>
          : solo ? <>{m.status === "break" ? "Between turns" : `${E.livesLeft(m)} ${E.livesLeft(m) === 1 ? "life" : "lives"} left`}</>
          : test ? <>{m.status === "break" ? "Innings break · " : ""}{status ?? `Run rate ${E.runRate(st.runs, st.legal, st.bpo).toFixed(2)}`}</>
          : m.status === "break" ? <>Innings break · {m.teams[E.otherSide(inn.bat)].name} need {st.runs + 1}</>
          : tgt !== null ? <>Need <b className="text-sun">{Math.max(0, need)}</b> off <b className="text-sun">{left}</b> ball{left === 1 ? "" : "s"} · Target {tgt}</>
          : <>Run rate {E.runRate(st.runs, st.legal, st.bpo).toFixed(2)}</>}
        {st.penalties > 0 && <> · incl. {st.penalties} penalty run{st.penalties === 1 ? "" : "s"}</>}
      </p>
    </div>
  );
}

function Details({ m }: { m: NonNullable<LiveState["match"]> }) {
  const idx = m.innings.length - 1, inn = m.innings[idx], st = E.replay(m, idx);
  const name = (id: string | null) => E.playerName(m, id);
  const bowler = st.bowl.get(inn.bowler), ump = E.umpire(m), solo = E.isSolo(m);
  const overNo = Math.floor(st.legal / st.bpo);
  const over = st.overs[overNo]?.length ? st.overs[overNo] : (st.overs[overNo - 1] ?? []);
  const others = solo ? [] : m.innings.slice(0, idx).map((x, i) => ({ x, st: E.replay(m, i) }));
  return (
    <>
      {m.status === "live" && !solo && (
        <div className="grid grid-cols-2 gap-3">
          {[st.striker, st.nonStriker].map((id, i) => id ? (
            <div key={id} className={i === 0 ? "rounded-3xl border-2 border-sun bg-panel p-3" : "rounded-3xl border-2 border-transparent bg-panel p-3"}>
              <span className="flex items-center gap-1 text-[15px] font-semibold text-fg">{i === 0 && <span aria-label="On strike">🏏</span>}<span className="truncate">{name(id)}</span></span>
              <span className="text-sm font-medium text-teal tabular-nums">{st.bat.get(id)?.runs ?? 0} ({st.bat.get(id)?.balls ?? 0}){st.bat.get(id)?.outs ? ` · out ${st.bat.get(id)!.outs}×` : ""}</span>
            </div>
          ) : <div key={i} />)}
        </div>
      )}
      {E.isPairs(m) && <PairsStrip match={m} idx={idx} />}
      <Card className="!p-3">
        <div className="flex items-center justify-between text-sm">
          <span className="text-mute">Bowler: <b className="font-semibold text-fg">{name(inn.bowler)}</b></span>
          <span className="font-semibold text-teal tabular-nums">{bowler ? `${E.oversText(bowler.legal, st.bpo)}-${bowler.maidens}-${bowler.runs}-${bowler.wickets}` : "0.0-0-0-0"}</span>
        </div>
        {ump && <p className="mt-1 text-xs text-mute">Umpire this over: <b className="font-semibold text-fg">{ump.name}</b></p>}
        <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 text-xs font-semibold text-mute">{E.isFrench(m) ? "Balls" : over.length ? `Over ${st.overs[overNo]?.length ? overNo + 1 : overNo}` : "New over"}</span>
          {over.map((b, i) => <BallChip key={i} b={b} />)}
        </div>
      </Card>
      {others.map(({ x, st: s }, i) => (
        <Card key={i} className="flex items-center gap-3 !p-3">
          <Badge name={m.teams[x.bat].name} size={34} kind="team" />
          <span className="flex-1 truncate font-semibold text-teal">{m.teams[x.bat].name}{x.superOver ? " (super over)" : ""}</span>
          <span className="font-bold text-fg tabular-nums">{E.inningsScore(m, i)} ({E.oversText(s.legal, s.bpo)})</span>
        </Card>
      ))}
      {solo && <Card className="!p-0 overflow-hidden"><p className="px-3 pt-3 pb-2 text-sm font-semibold text-teal">Standings</p><SoloTable match={m} highlight={m.status === "live" ? inn.striker : null} /></Card>}
      {!solo && <Card className="!p-3">
        <p className="mb-2 text-sm font-semibold text-teal">Batting · {m.teams[inn.bat].name}</p>
        {[...st.bat.entries()].map(([id, b]) => (
          <div key={id} className="flex items-center justify-between border-t border-line py-2 text-sm first:border-0">
            <span className="font-semibold text-fg">{name(id)}{b.out ? "" : " *"}</span>
            <span className="tabular-nums text-fg"><b>{b.runs}</b> <span className="text-mute">({b.balls})</span></span>
          </div>
        ))}
      </Card>}
      <Card className="!p-0 overflow-hidden">
        <p className="px-3 pt-3 pb-2 text-sm font-semibold text-teal">{solo ? "Bowling this turn" : `Bowling · ${m.teams[E.otherSide(inn.bat)].name}`}</p>
        <table className="w-full text-sm">
          <thead><tr className="bg-key text-left text-xs text-fg">
            <th className="px-3 py-2 font-semibold">Bowler</th>{["O", "M", "R", "W", "Wd", "Nb", "Econ"].map((h) => <th key={h} className="px-1 py-2 text-right font-semibold last:pr-3">{h}</th>)}
          </tr></thead>
          <tbody>{st.bowlOrder.map((id) => { const b = st.bowl.get(id)!, on = m.status === "live" && id === inn.bowler; return (
            <tr key={id} className="border-t border-line">
              <td className={on ? "px-3 py-2.5 font-semibold text-sun" : "px-3 py-2.5 font-semibold text-fg"}>{name(id)}{on ? " *" : ""}</td>
              {[E.oversText(b.legal, st.bpo), b.maidens, b.runs].map((v, k) => <td key={k} className="px-1 text-right tabular-nums">{v}</td>)}
              <td className="px-1 text-right font-bold text-fg tabular-nums">{b.wickets}</td>
              <td className="px-1 text-right tabular-nums">{b.wides}</td>
              <td className="px-1 text-right tabular-nums">{b.noBalls}</td>
              <td className="px-1 pr-3 text-right tabular-nums">{E.runRate(b.runs, b.legal, st.bpo).toFixed(1)}</td>
            </tr>); })}</tbody>
        </table>
        {!st.bowlOrder.length && <p className="px-3 py-3 text-sm text-mute">No balls yet.</p>}
      </Card>
    </>
  );
}
