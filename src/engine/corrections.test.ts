import { describe, expect, it } from "vitest";
import { addBall, closeInnings, newMatch, replaceBatter, replaceBatterOptions, replaceBowler, replaceBowlerOptions, replay, result, setBowler, setOvers, startInnings, undo, yetToBat } from "./engine";
import type { BallInput, Match, Rules, Team } from "./types";

const rules: Rules = { overs: 2, extraRun: true, rebowl: true, freeHit: false, lastManStands: false, oneTipCatch: false, wall: "none", tipAndRun: false, maxOversPerBowler: null };
const team = (p: string, names: string[]): Team => ({ name: p, players: names.map((n, i) => ({ id: `${p}${i}`, name: n })) });
const play = (m: Match, ...b: BallInput[]) => b.reduce(addBall, m);
const r = (runs: number): BallInput => ({ runs });
const bowled = (newId: string | null): BallInput => ({ runs: 0, wicket: { kind: "bowled", out: "s", newId } });

function fresh(): Match {
  const m = newMatch([team("G", ["Asha", "Ravi", "Sam", "Tara"]), team("M", ["Neel", "Kabir", "Dev", "Zaid"])], rules);
  return startInnings(m, "G0", "G1", "M0");
}

describe("wrong batter picked", () => {
  it("swaps an opener before the first ball, and the wrong one can still bat later", () => {
    const m = replaceBatter(fresh(), "G0", "G2");
    const st = replay(m, 0);
    expect(st.striker).toBe("G2");
    expect(st.bat.has("G0")).toBe(false);
    expect(yetToBat(m, 0).map((p) => p.id)).toContain("G0");
  });

  it("after a few balls, the runs go to the player who really batted", () => {
    const m = replaceBatter(play(fresh(), r(4), r(2)), "G0", "G3");
    const st = replay(m, 0);
    expect(st.bat.get("G3")).toMatchObject({ runs: 6, balls: 2 });
    expect(st.runs).toBe(6);
  });

  it("fixes the wrong new batter after a wicket", () => {
    const m = replaceBatter(play(fresh(), bowled("G2")), "G2", "G3");
    const st = replay(m, 0);
    expect(st.striker).toBe("G3");
    expect(st.order).toEqual(["G0", "G1", "G3"]);
  });

  it("works on the non-striker too", () => {
    expect(replay(replaceBatter(fresh(), "G1", "G2"), 0).nonStriker).toBe("G2");
  });

  it("refuses someone who already batted, someone out, or a batter who isn't in", () => {
    const m = play(fresh(), bowled("G2"));
    expect(replaceBatterOptions(m).map((p) => p.id)).toEqual(["G3"]);
    expect(replaceBatter(m, "G2", "G0")).toBe(m);   // G0 is out
    expect(replaceBatter(m, "G0", "G3")).toBe(m);   // G0 isn't at the crease
  });

  it("undo still takes back the last ball afterwards", () => {
    const m = replaceBatter(play(fresh(), r(1)), "G1", "G2");
    expect(replay(undo(m).match, 0).runs).toBe(0);
  });
});

describe("wrong bowler picked", () => {
  it("moves this over's balls to the real bowler, who carries on", () => {
    const m = replaceBowler(play(fresh(), r(1), r(4)), "M1");
    const st = replay(m, 0);
    expect(st.bowl.has("M0")).toBe(false);
    expect(st.bowl.get("M1")).toMatchObject({ legal: 2, runs: 5 });
    expect(m.innings[0].bowler).toBe("M1");
  });

  it("at the end of an over, fixes the over just bowled", () => {
    const m = replaceBowler(play(fresh(), ...Array(6).fill(r(1))), "M2");
    expect(replay(m, 0).bowl.get("M2")?.legal).toBe(6);
  });

  it("won't hand an over to whoever bowled the one before it", () => {
    let m = play(fresh(), ...Array(6).fill(r(0)));
    m = play(setBowler(m, "M1"), r(1));
    expect(replaceBowlerOptions(m).map((p) => p.id)).not.toContain("M0");
    expect(replaceBowler(m, "M0")).toBe(m);
  });

  it("does nothing before a ball is bowled", () => {
    expect(replaceBowlerOptions(fresh())).toEqual([]);
  });
});

describe("cutting a match short", () => {
  it("fewer overs mid-innings ends the innings at the new length", () => {
    let m = play(fresh(), ...Array(6).fill(r(1)));
    m = setOvers(setBowler(m, "M1"), 1);
    expect(m.status).toBe("break");
  });

  it("ending an innings by hand sets the target from the score so far", () => {
    let m = closeInnings(play(fresh(), r(4), r(1)));
    m = startInnings(m, "M0", "M1", "G0");
    m = play(m, r(6));
    expect(result(m)?.winner).toBe(1);
  });
});
