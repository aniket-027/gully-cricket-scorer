import { describe, expect, it } from "vitest";
import { addBall, newMatch, startInnings, stopLeaderWins } from "./engine/engine";
import { endSeries, newSeries, seriesScore, type Series } from "./engine/series";
import type { BallInput, Match, Rules, Team } from "./engine/types";
import { seriesAwards, seriesMatchLines, seriesPlayers, seriesText } from "./seriesReport";

const rules: Rules = { overs: 1, extraRun: true, rebowl: true, freeHit: false, lastManStands: false, oneTipCatch: false, wall: "none", tipAndRun: false, maxOversPerBowler: null };
const names: [string, string] = ["Mohalla XI", "Gali Boys"];
// Each match gets fresh player ids, the way setup makes them; names carry across.
let seq = 0;
const team = (side: string, ps: string[]): Team => { seq++; return { name: side, players: ps.map((n, i) => ({ id: `${side}${seq}-${i}`, name: n })) }; };
const play = (m: Match, b: BallInput[]) => b.reduce(addBall, m);
const r = (runs: number): BallInput => ({ runs });
const caught = (newId: string | null, fielderId: string): BallInput => ({ runs: 0, wicket: { kind: "caught", out: "s", newId, fielderId } });

/** Mohalla bat first. `aRuns` per ball for 6 balls, then Gali chase with `bBalls`. */
function game(s: Series, aBalls: BallInput[], bBalls: (A: Team, B: Team) => BallInput[], at: number, bName = "rohit"): Match {
  const A = team("A", ["Rohit", "Virat", "Player 3"]), B = team("B", ["Bumrah", "Shami", bName === "rohit" ? "Jaddu" : bName]);
  let m = newMatch([A, B], s.rules);
  m.createdAt = at; m.series = { id: s.id };
  m = startInnings(m, A.players[0].id, A.players[1].id, B.players[0].id);
  m = play(m, aBalls);
  m = startInnings(m, B.players[0].id, B.players[1].id, A.players[1].id);
  return play(m, bBalls(A, B));
}

describe("series summary across matches", () => {
  const s = newSeries("Sunday series", "a", "b", 3, rules);
  const m1 = game(s, [r(6), r(6), r(4), r(1), r(0), r(1)], (A) => [r(1), caught("B1-2", A.players[0].id), r(1), r(0), r(1), r(1)], 1);
  const m2 = game(s, [r(1), r(1), r(1), r(1), r(1), r(1)], () => [r(4), r(4)], 2);
  const m3 = game(s, [r(6), r(1), r(2), r(1), r(1), r(1)], () => [r(1), r(1), r(1), r(1), r(1), r(1)], 3);

  it("adds up each player by name even though every match has new ids", () => {
    const rohit = seriesPlayers(s, [m1, m2, m3]).find((p) => p.name === "Rohit")!;
    expect(rohit.matches).toBe(3);
    expect(rohit.sixes).toBe(3);
    expect(rohit.catches).toBe(1);
  });

  it("leaves out unnamed Player N placeholders", () => {
    expect(seriesPlayers(s, [m1, m2, m3]).some((p) => /^Player \d/.test(p.name))).toBe(false);
  });

  it("names a player of the series and the run, wicket and six leaders", () => {
    const awards = seriesAwards(s, [m1, m2, m3]);
    expect(awards[0].title).toBe("Player of the series");
    expect(awards.map((a) => a.title)).toEqual(expect.arrayContaining(["Most runs", "Most wickets", "Most sixes", "Safe hands"]));
    expect(awards.find((a) => a.title === "Most sixes")!.name).toBe("Rohit");
    expect(awards.find((a) => a.title === "Safe hands")!.name).toBe("Rohit");
  });

  it("lists each match with its result and player of the match", () => {
    const lines = seriesMatchLines(s, [m3, m1, m2]);
    expect(lines.map((l) => l.no)).toEqual([1, 2, 3]);
    expect(lines.every((l) => l.result && l.potm)).toBe(true);
  });

  it("a match still being scored shows as in progress and adds nothing", () => {
    let live = newMatch([team("A", ["Rohit", "Virat"]), team("B", ["Bumrah", "Shami"])], rules);
    live.series = { id: s.id }; live.createdAt = 4;
    live = play(startInnings(live, live.teams[0].players[0].id, live.teams[0].players[1].id, live.teams[1].players[0].id), [r(6)]);
    expect(seriesMatchLines(s, [m1, live]).at(-1)!.result).toBe("In progress");
    expect(seriesPlayers(s, [m1, live]).find((p) => p.name === "Rohit")!.matches).toBe(1);
  });

  it("a match called off with the leader winning on run rate counts like any result", () => {
    let m = newMatch([team("A", ["Rohit", "Virat"]), team("B", ["Bumrah", "Shami"])], rules);
    m.series = { id: s.id };
    m = play(startInnings(m, m.teams[0].players[0].id, m.teams[0].players[1].id, m.teams[1].players[0].id), [r(1), r(1), r(1), r(1), r(1), r(1)]);
    m = play(startInnings(m, m.teams[1].players[0].id, m.teams[1].players[1].id, m.teams[0].players[0].id), [r(4)]);
    m = stopLeaderWins(m);
    expect(m.status).toBe("done");
    expect(seriesScore(s, [m]).b).toBe(1);
    expect(seriesMatchLines(s, [m])[0].result).not.toBe("In progress");
  });

  it("share text has the score, every match and the awards", () => {
    const t = seriesText(endSeries(s), [m1, m2, m3], names);
    expect(t.split("\n")[0]).toBe("*Sunday series*");
    expect(t).toContain("Mohalla XI v Gali Boys");
    expect(t).toMatch(/win the series|Series tied/);
    expect(t).toContain("Match 3:");
    expect(t).toContain("Player of the series:");
    expect(t).toContain("play.google.com");
  });

  it("a player who switches sides between matches keeps one line for the series", () => {
    // Match 1: Jaddu sits in Gali's side. Match 2: teams reshuffled, Jaddu plays for the other side.
    const swap = (s2: Series, at: number) => {
      const A = team("A", ["Rohit", "Jaddu"]), B = team("B", ["Bumrah", "Shami"]);
      let m = newMatch([A, B], s2.rules); m.series = { id: s2.id }; m.createdAt = at;
      m = play(startInnings(m, A.players[0].id, A.players[1].id, B.players[0].id), [r(1), r(1), r(1), r(1), r(1), r(1)]);
      return play(startInnings(m, B.players[0].id, B.players[1].id, A.players[1].id), [r(0), r(0), r(0), r(0), r(0), r(0)]);
    };
    const jaddu = seriesPlayers(s, [m1, swap(s, 9)]).filter((p) => p.name === "Jaddu");
    expect(jaddu).toHaveLength(1);
    expect(jaddu[0].matches).toBe(1);   // match 1 he neither batted nor bowled
    expect(jaddu[0].legal).toBe(6);
  });

  it("doesn't repeat the teams when the series is named after them", () => {
    const named = newSeries("Mohalla XI v Gali Boys", "a", "b", 3, rules);
    expect(seriesText(named, [], names).match(/Mohalla XI v Gali Boys/g)).toHaveLength(1);
  });

  it("a series with nothing played still shares cleanly", () => {
    const t = seriesText(s, [], names);
    expect(t).toContain("3-match series");
    expect(t).not.toContain("Player of the series");
  });
});
