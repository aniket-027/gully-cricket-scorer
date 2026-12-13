import { describe, expect, it } from "vitest";
import { applyPick, hasAll, preTicked, squadsFrom, withNames, type Squad } from "./squadPick";

const sunday: Squad = { kind: "group", id: "g", name: "Sunday", names: ["Asha", "Ravi", "Sam", "Neel"] };

describe("picking players from a team or group", () => {
  it("lists saved teams first, then groups", () => {
    const s = squadsFrom([{ id: "t", name: "Office", players: [{ id: "1", name: "Kim" }] }], [{ id: "g", name: "Sunday", players: [{ id: "2", name: "Asha" }] }]);
    expect(s.map((x) => `${x.kind}:${x.name}:${x.names.join()}`)).toEqual(["team:Office:Kim", "group:Sunday:Asha"]);
  });
  it("ticks only the squad players already on this team", () => {
    expect(preTicked(sunday, ["ravi", "Zed"])).toEqual(["Ravi"]);
  });
  it("keeps players from elsewhere and adds the ticked ones in squad order", () => {
    expect(applyPick(["Zed", "Ravi"], sunday, ["Sam", "Asha"])).toEqual(["Zed", "Asha", "Sam"]);
  });
  it("unticking everyone removes only the squad's players", () => {
    expect(applyPick(["Zed", "Ravi"], sunday, [])).toEqual(["Zed"]);
  });
  it("adds new names once, ignoring case, and stops at the cap", () => {
    const out = withNames([{ id: "1", name: "Asha" }], ["asha", "Ravi", " ravi ", "Sam"], 2);
    expect(out.map((p) => p.name)).toEqual(["Asha", "Ravi"]);
  });
  it("knows when a squad already has every name", () => {
    expect(hasAll(sunday, ["sam", "Neel"])).toBe(true);
    expect(hasAll(sunday, ["Sam", "Kim"])).toBe(false);
  });
});
