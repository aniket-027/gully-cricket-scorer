import { uid } from "./engine/engine";
import type { Player } from "./engine/types";
import { MAX_GROUP_PLAYERS } from "./groups";

/** A saved team or a group, as one list to pick players from. */
export interface Squad { kind: "team" | "group"; id: string; name: string; names: string[] }

const low = (s: string) => s.trim().toLowerCase();

export const squadsFrom = (teams: { id: string; name: string; players: Player[] }[], groups: { id: string; name: string; players: Player[] }[]): Squad[] => [
  ...teams.map((t) => ({ kind: "team" as const, id: t.id, name: t.name, names: t.players.map((p) => p.name) })),
  ...groups.map((g) => ({ kind: "group" as const, id: g.id, name: g.name, names: g.players.map((p) => p.name) })),
];

/** Who starts ticked: this squad's players already on the team. */
export const preTicked = (squad: Squad, team: string[]) => {
  const on = new Set(team.map(low));
  return squad.names.filter((n) => on.has(low(n)));
};

/** The team after picking: players from elsewhere stay, then the ticked ones in squad order. */
export function applyPick(team: string[], squad: Squad, ticked: string[]): string[] {
  const fromSquad = new Set(squad.names.map(low)), keep = new Set(ticked.map(low));
  const others = team.filter((n) => !fromSquad.has(low(n)));
  const have = new Set(others.map(low));
  return [...others, ...squad.names.filter((n) => keep.has(low(n)) && !have.has(low(n)))];
}

/** Adds names a squad doesn't have yet (ignoring case). Groups stop at their size cap. */
export function withNames(players: Player[], names: string[], cap = Infinity): Player[] {
  const have = new Set(players.map((p) => low(p.name))), out = [...players];
  for (const n of names) {
    const t = n.trim();
    if (!t || have.has(low(t)) || out.length >= cap) continue;
    have.add(low(t));
    out.push({ id: uid(), name: t });
  }
  return out;
}

export const groupCap = (kind: Squad["kind"]) => (kind === "group" ? MAX_GROUP_PLAYERS : Infinity);

/** True when every name is already in the squad, so the add-to sheet shows it as done. */
export const hasAll = (squad: Squad, names: string[]) => {
  const have = new Set(squad.names.map(low));
  return names.every((n) => have.has(low(n)));
};
