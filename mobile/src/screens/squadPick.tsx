import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Check, Plus, Users } from "@/ui/icons";
import { useStore } from "@/lib/store";
import { track } from "@/lib/track";
import { EV } from "@shared/events";
import { newGroup } from "@shared/groups";
import { applyPick, groupCap, hasAll, preTicked, squadsFrom, withNames, type Squad } from "@shared/squadPick";
import { C, GhostButton, Num, Press, PrimaryButton, Sheet, Txt, tw } from "@/ui/ui";
import { Field } from "./setupParts";

const low = (s: string) => s.trim().toLowerCase();

function useSquads(): Squad[] {
  const teams = useStore((s) => s.teams), groups = useStore((s) => s.groups);
  return squadsFrom(teams, groups);
}

function Box({ on, off }: { on: boolean; off?: boolean }) {
  return (
    <View style={[tw`h-6 w-6 items-center justify-center rounded-md border`, { borderColor: on ? C.sun : C.line, backgroundColor: on ? C.sun : "transparent", opacity: off ? 0.4 : 1 }]}>
      {on && <Check size={15} color={C.ink} strokeWidth={3} />}
    </View>
  );
}

/** One row of saved teams and groups. Tapping one opens the player picker instead of adding everyone. */
export function SquadChips({ label, onPick }: { label: string; onPick: (s: Squad) => void }) {
  const squads = useSquads();
  if (!squads.length) return null;
  return (
    <View style={tw`mt-3`}>
      <Txt style={tw`mb-2 text-[12px] font-medium text-mute`}>{label}</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={tw`gap-2 pb-1`}>
        {squads.map((s) => (
          <Press key={`${s.kind}-${s.id}`} onPress={() => onPick(s)} accessibilityLabel={`Pick players from ${s.name}`}
            style={tw`min-h-10 flex-row items-center gap-1.5 rounded-full border border-line bg-key px-3.5`}>
            {s.kind === "group" && <Users size={14} color={C.teal} strokeWidth={2} />}
            <Txt style={tw`text-[13px] font-medium text-fg`}>{s.name} <Num style={tw`text-[12px] font-medium text-mute`}>· {s.names.length}</Num></Txt>
          </Press>
        ))}
      </ScrollView>
    </View>
  );
}

/** Tick who plays from a squad. Players already on the other side are shown but can't be picked twice. */
export function PickPlayersSheet({ squad, team, taken = [], takenLabel = "", onDone, onClose }: {
  squad: Squad; team: string[]; taken?: string[]; takenLabel?: string; onDone: (names: string[]) => void; onClose: () => void;
}) {
  const busy = new Set(taken.map(low));
  const free = squad.names.filter((n) => !busy.has(low(n)));
  const [ticked, setTicked] = useState(() => preTicked(squad, team));
  const on = new Set(ticked.map(low));
  const flip = (n: string) => setTicked(on.has(low(n)) ? ticked.filter((x) => low(x) !== low(n)) : [...ticked, n]);
  const all = free.length > 0 && free.every((n) => on.has(low(n)));
  const done = () => { track(EV.group_use, { where: "setup_pick", picked: ticked.length }); onDone(applyPick(team, squad, ticked)); onClose(); };
  return (
    <Sheet title={`Who's playing from ${squad.name}?`} onClose={onClose}
      footer={<PrimaryButton onPress={done}>{ticked.length ? `Done, ${ticked.length} player${ticked.length === 1 ? "" : "s"}` : "Done"}</PrimaryButton>}>
      {squad.names.length === 0 ? <Txt style={tw`text-sm text-mute`}>No players in {squad.name} yet.</Txt> : <>
        {free.length > 1 && (
          <Press onPress={() => setTicked(all ? ticked.filter((n) => !free.some((f) => low(f) === low(n))) : [...new Set([...ticked, ...free])])} style={tw`mb-1 min-h-11 flex-row items-center gap-3`}>
            <Box on={all} />
            <Txt style={tw`text-[15px] font-semibold text-fg`}>{all ? "Clear all" : "Select all"}</Txt>
          </Press>
        )}
        {squad.names.map((n) => {
          const off = busy.has(low(n)), yes = !off && on.has(low(n));
          return (
            <Press key={n} disabled={off} onPress={() => flip(n)} accessibilityRole="checkbox" accessibilityState={{ checked: yes, disabled: off }}
              style={tw`min-h-12 flex-row items-center gap-3 border-t border-line`}>
              <Box on={yes} off={off} />
              <Txt style={tw`flex-1 text-[15px] ${off ? "text-mute" : "text-fg"}`}>{n}</Txt>
              {off && <Txt style={tw`text-[12px] text-mute`}>In {takenLabel}</Txt>}
            </Press>
          );
        })}
      </>}
    </Sheet>
  );
}

/** Under the Add box: save the players just typed into any teams or groups, or a new group. */
export function AddToSquads({ names, onDone }: { names: string[]; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  if (!names.length) return null;
  const who = names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names.length} players`;
  return (<>
    <Press onPress={() => setOpen(true)} style={tw`mt-2 min-h-10 flex-row items-center gap-1.5 self-start`} accessibilityLabel={`Add ${who} to a group`}>
      <Plus size={15} color={C.sun} strokeWidth={2.4} />
      <Txt style={tw`text-[13px] font-semibold text-sun`}>Add {who} to a group</Txt>
    </Press>
    {open && <AddToSquadsSheet names={names} onClose={() => setOpen(false)} onSaved={onDone} />}
  </>);
}

function AddToSquadsSheet({ names, onClose, onSaved }: { names: string[]; onClose: () => void; onSaved: () => void }) {
  const squads = useSquads();
  const { teams, groups, putTeam, putGroup } = useStore();
  const [picked, setPicked] = useState<string[]>([]);
  const [fresh, setFresh] = useState("");
  const key = (s: Squad) => `${s.kind}-${s.id}`;
  const save = () => {
    for (const s of squads) {
      if (!picked.includes(key(s))) continue;
      if (s.kind === "team") { const t = teams.find((x) => x.id === s.id); if (t) putTeam({ ...t, players: withNames(t.players, names) }); }
      else { const g = groups.find((x) => x.id === s.id); if (g) putGroup({ ...g, players: withNames(g.players, names, groupCap("group")) }); }
    }
    if (fresh.trim()) putGroup(newGroup(fresh, names));
    track(EV.group_use, { where: "setup_add_to", squads: picked.length + (fresh.trim() ? 1 : 0) });
    onSaved(); onClose();
  };
  const count = picked.length + (fresh.trim() ? 1 : 0);
  return (
    <Sheet title="Add to groups" onClose={onClose}
      footer={<PrimaryButton disabled={!count} onPress={save}>{count ? `Add to ${count} ${count === 1 ? "group" : "groups"}` : "Pick a group"}</PrimaryButton>}>
      <Txt style={tw`mb-2 text-[13px] text-mute`}>{names.join(", ")}</Txt>
      {squads.map((s) => {
        const done = hasAll(s, names), on = done || picked.includes(key(s));
        return (
          <Press key={key(s)} disabled={done} onPress={() => setPicked(on ? picked.filter((k) => k !== key(s)) : [...picked, key(s)])}
            accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: done }} style={tw`min-h-12 flex-row items-center gap-3 border-t border-line`}>
            <Box on={on} off={done} />
            <Txt style={tw`flex-1 text-[15px] text-fg`}>{s.name}</Txt>
            <Txt style={tw`text-[12px] text-mute`}>{done ? "Already in" : s.kind === "group" ? "Group" : "Team"}</Txt>
          </Press>
        );
      })}
      <View style={tw`mt-3`}>
        <Field value={fresh} onChangeText={setFresh} placeholder="Or name a new group" maxLength={24} accessibilityLabel="New group name" />
      </View>
      <GhostButton onPress={onClose}>Cancel</GhostButton>
    </Sheet>
  );
}
