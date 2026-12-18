import { useState, type ReactNode } from "react";
import type { Rules, Side } from "./engine/types";
import { Card, cx, Pill, Segmented, Stepper, Toggle } from "./ui";

const OVERS = [3, 4, 5, 6, 10];

const Label = ({ children, className }: { children: ReactNode; className?: string }) =>
  <p className={cx("mb-2 text-sm font-semibold text-teal", className)}>{children}</p>;

/** Overs per innings for standard limited-overs matches. */
export function OversCard({ rules, setRules }: { rules: Rules; setRules: (r: Rules) => void }) {
  const [picked, setCustom] = useState(false), custom = picked || !OVERS.includes(rules.overs);
  const setOvers = (overs: number) => setRules({
    ...rules,
    overs,
    maxOversPerBowler: rules.maxOversPerBowler ? Math.min(overs, rules.maxOversPerBowler) : null,
  });
  return (
    <Card>
      <p className="mb-3 font-semibold text-fg">Overs</p>
      <Label>Overs an innings</Label>
      <div className="grid grid-cols-6 gap-2">
        {OVERS.map((o) => <Pill key={o} active={!custom && rules.overs === o} onClick={() => { setCustom(false); setOvers(o); }}>{o}</Pill>)}
        <Pill active={custom} onClick={() => setCustom(true)}>…</Pill>
      </div>
      {custom && <div className="mt-2"><Stepper value={rules.overs} set={setOvers} min={1} max={50} /></div>}
    </Card>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="pt-4">
      <p className="text-xs font-semibold text-mute">{title}</p>
      <div className="divide-y divide-line">{children}</div>
    </div>
  );
}

/** A toggle that opens a stepper underneath when it is on. */
function ToggleStep({ on, set, label, hint, value, setValue, min, max, unit }: {
  on: boolean; set: (v: boolean) => void; label: string; hint?: string; value: number; setValue: (n: number) => void; min?: number; max: number; unit?: string;
}) {
  return (
    <div className="py-1">
      <Toggle on={on} set={set} label={label} hint={hint} />
      {on && <div className="pb-2">{unit && <p className="mb-1 text-xs text-mute">{unit}</p>}<Stepper value={value} set={setValue} min={min} max={max} /></div>}
    </div>
  );
}

/** Standard cricket rules plus last man stands, one-tip catch, and common player. */
export function RulesEditor({ rules, setRules, common, setCommon }: {
  rules: Rules; setRules: (r: Rules) => void; common: string; setCommon: (s: string) => void;
}) {
  const r = <K extends keyof Rules>(k: K) => (v: Rules[K]) => setRules({ ...rules, [k]: v });
  const overs = Math.max(1, rules.overs);
  return (
    <div className="px-4 pb-4">
      <Section title="Wickets">
        <Toggle on={rules.oneTipCatch} set={r("oneTipCatch")} label="One-tip one-hand catch is out" />
      </Section>
      <Section title="Extras">
        <Toggle on={rules.extraRun} set={r("extraRun")} label="Wide and no-ball give 1 run" />
        <Toggle on={rules.rebowl} set={r("rebowl")} label="Wide and no-ball bowled again" />
        <Toggle on={rules.freeHit} set={r("freeHit")} label="Free hit after a no-ball" hint="Only run out on the next ball" />
      </Section>
      <Section title="Players">
        <Toggle on={rules.lastManStands} set={r("lastManStands")} label="Last man stands" hint="The last batter bats alone" />
        <div className="py-3">
          <p className="font-semibold text-fg">Common player</p>
          <p className="mt-0.5 text-xs text-mute">Odd number of players? One person plays for both teams. They bat in both innings and can bowl for either side, but not while batting.</p>
          <input value={common} onChange={(e) => setCommon(e.target.value)} placeholder="Name (optional)" maxLength={20}
            className="mt-2 min-h-12 w-full rounded-2xl border-2 border-line bg-panel px-4 text-base outline-none focus:border-sun" />
          {common.trim() && <Toggle on={!!rules.commonCantBowl} set={r("commonCantBowl")} label="Common player can't bowl" hint="Bats for both sides, never bowls" />}
        </div>
        <ToggleStep on={rules.maxOversPerBowler !== null} set={(v) => r("maxOversPerBowler")(v ? Math.max(1, Math.ceil(overs / 5)) : null)}
          label="Limit overs per bowler" value={rules.maxOversPerBowler ?? 1} setValue={r("maxOversPerBowler")} max={overs} />
      </Section>
    </div>
  );
}

/** The split fairTeams gave: each side's rating total and a reshuffle for the next fair split. */
export function FairStrip({ a, b, ratingA, ratingB, onReshuffle }: { a: string; b: string; ratingA: number; ratingB: number; onReshuffle: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-sun-soft px-4 py-2 text-sm text-fg">
      <span className="flex-1">Fair teams: {a} <b className="tabular-nums">{ratingA}</b> · {b} <b className="tabular-nums">{ratingB}</b></span>
      <button onClick={onReshuffle} className="press min-h-10 shrink-0 font-semibold text-sun">Reshuffle</button>
    </div>
  );
}

/** Start in the second innings: one side already batted and set a target. */
export function ChaseCard({ on, setOn, side, setSide, target, setTarget, down, setDown, a, b, maxDown }: {
  on: boolean; setOn: (v: boolean) => void; side: Side; setSide: (s: Side) => void; target: string; setTarget: (s: string) => void;
  down: number; setDown: (n: number) => void; a: string; b: string; maxDown: number;
}) {
  return (
    <Card className="!py-1">
      <Toggle on={on} set={setOn} label="Chasing a target" hint="The first innings was played already. Start straight at the chase" />
      {on && <div className="space-y-3 border-t border-line pb-3 pt-3">
        <div>
          <Label>Who's chasing</Label>
          <Segmented<Side> value={side} set={setSide} items={[{ v: 0, label: a || "Team A" }, { v: 1, label: b || "Team B" }]} />
        </div>
        <label className="block">
          <span className="mb-2 block text-sm font-semibold text-teal">Target</span>
          <input value={target} onChange={(e) => setTarget(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" placeholder="Runs to win"
            className="min-h-12 w-full rounded-2xl border-2 border-line bg-panel px-4 text-lg font-bold tabular-nums outline-none focus:border-sun" />
        </label>
        <div>
          <Label>Wickets the first side lost</Label>
          <Stepper value={down} set={setDown} min={0} max={Math.max(0, maxDown)} />
        </div>
      </div>}
    </Card>
  );
}

/** The rules both captains agree to, as rulesCard words them. They lock once the first innings starts. */
export function RulesCardView({ lines, extra }: { lines: string[]; extra?: string | null }) {
  return (
    <Card>
      <p className="font-semibold text-fg">Rules card</p>
      <p className="text-xs text-mute">Both captains agree to these. They lock when the first innings starts.</p>
      <ul className="mt-2 space-y-1.5 text-sm text-fg">
        {extra && <li className="flex gap-2"><span className="text-sun">•</span>{extra}</li>}
        {lines.map((l) => <li key={l} className="flex gap-2"><span className="text-sun">•</span>{l}</li>)}
      </ul>
    </Card>
  );
}
