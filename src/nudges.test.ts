import { describe, expect, it } from "vitest";
import { backupAskDue, backupAskIsNew, backupAskTitle, justFinished, RESULT_FRESH_MS, reviewAskDue, reviewUsedAfter, DAY_MS, feedbackMailto, finishedReal, parseStamp, pickLiveTip, showBackupPromo, snoozeOver, type LiveTip } from "./nudges";

const now = Date.UTC(2026, 10, 26);

describe("snoozeOver", () => {
  it("is over when never dismissed", () => expect(snoozeOver(null, now)).toBe(true));
  it("holds for 14 days after a dismissal", () => {
    expect(snoozeOver(now - 13 * DAY_MS, now)).toBe(false);
    expect(snoozeOver(now - 14 * DAY_MS + 1, now)).toBe(false);
  });
  it("ends at 14 days", () => expect(snoozeOver(now - 14 * DAY_MS, now)).toBe(true));
  it("ends when the clock went backwards", () => expect(snoozeOver(now + DAY_MS, now)).toBe(true));
});

describe("parseStamp", () => {
  it("reads a stored number", () => expect(parseStamp(String(now))).toBe(now));
  it("treats junk as never", () => {
    expect(parseStamp(null)).toBeNull();
    expect(parseStamp("abc")).toBeNull();
    expect(parseStamp("0")).toBeNull();
  });
});

describe("showBackupPromo", () => {
  const base = { supported: true, signedIn: false, matches: 2, dismissedAt: null, now };
  it("shows for a signed-out phone with two matches", () => expect(showBackupPromo(base)).toBe(true));
  it("hides with fewer than two matches", () => expect(showBackupPromo({ ...base, matches: 1 })).toBe(false));
  it("hides when signed in", () => expect(showBackupPromo({ ...base, signedIn: true })).toBe(false));
  it("hides without accounts", () => expect(showBackupPromo({ ...base, supported: false })).toBe(false));
  it("hides while snoozed and comes back after", () => {
    expect(showBackupPromo({ ...base, dismissedAt: now - DAY_MS })).toBe(false);
    expect(showBackupPromo({ ...base, dismissedAt: now - 15 * DAY_MS })).toBe(true);
  });
});

describe("pickLiveTip", () => {
  const none = new Set<LiveTip>();
  const ctx = { legal: 1, ballsThisOver: 1, canChangeOvers: true };
  it("waits for the first legal ball", () => expect(pickLiveTip(none, { ...ctx, legal: 0 })).toBeNull());
  it("starts with undo", () => expect(pickLiveTip(none, ctx)).toBe("undo"));
  it("shows fix-a-ball once there are balls to tap", () => {
    expect(pickLiveTip(new Set(["undo"]), ctx)).toBeNull();
    expect(pickLiveTip(new Set(["undo"]), { ...ctx, ballsThisOver: 2 })).toBe("fixBall");
  });
  it("shows overs after the first over, only when overs can change", () => {
    const seen = new Set<LiveTip>(["undo", "fixBall"]);
    expect(pickLiveTip(seen, { ...ctx, legal: 5 })).toBeNull();
    expect(pickLiveTip(seen, { ...ctx, legal: 6 })).toBe("overs");
    expect(pickLiveTip(seen, { ...ctx, legal: 6, canChangeOvers: false })).toBeNull();
  });
  it("is done when all are seen", () => expect(pickLiveTip(new Set(["undo", "fixBall", "overs"]), { ...ctx, legal: 20, ballsThisOver: 3 })).toBeNull());
});

describe("feedbackMailto", () => {
  it("encodes subject and version", () => {
    const url = feedbackMailto("App version 1.0.10 (android)");
    expect(url.startsWith("mailto:chalkesahil1015@gmail.com?subject=Gully%20Scorer%20feedback&body=")).toBe(true);
    expect(decodeURIComponent(url.split("body=")[1])).toContain("App version 1.0.10 (android)");
  });
});

describe("backup ask after finished matches", () => {
  const base = { supported: true, signedIn: false, finished: 3, asked: 0 };
  it("stays quiet before the 3rd finished match", () => {
    for (const finished of [0, 1, 2]) expect(backupAskDue({ ...base, finished })).toBeNull();
  });
  it("asks once the 3rd match is finished", () => expect(backupAskDue(base)).toBe(3));
  it("keeps the first ask up until it is answered", () => expect(backupAskDue({ ...base, finished: 7 })).toBe(3));
  it("stays quiet after Not now, all the way to 9 matches", () => {
    for (const finished of [3, 4, 9]) expect(backupAskDue({ ...base, finished, asked: 3 })).toBeNull();
  });
  it("asks one more time at 10 matches", () => {
    expect(backupAskDue({ ...base, finished: 10, asked: 3 })).toBe(10);
    expect(backupAskDue({ ...base, finished: 14, asked: 3 })).toBe(10);
  });
  it("never asks again after the 10-match ask", () => {
    for (const finished of [10, 11, 50, 500]) expect(backupAskDue({ ...base, finished, asked: 10 })).toBeNull();
  });
  it("asks a long-time player only once", () => {
    expect(backupAskDue({ ...base, finished: 12 })).toBe(10);
    expect(backupAskDue({ ...base, finished: 12, asked: 10 })).toBeNull();
  });
  it("never asks a signed-in phone or one without accounts", () => {
    expect(backupAskDue({ ...base, finished: 10, signedIn: true })).toBeNull();
    expect(backupAskDue({ ...base, finished: 10, supported: false })).toBeNull();
  });
  it("counts only finished real matches", () => {
    const ms = [
      { status: "done" }, { status: "done" }, { status: "live" }, { status: "break" },
      { status: "done", demo: true as const }, { status: "done", demo: true as const, practice: true as const },
    ];
    expect(finishedReal(ms)).toBe(2);
    expect(backupAskDue({ ...base, finished: finishedReal(ms) })).toBeNull();
    expect(backupAskDue({ ...base, finished: finishedReal([...ms, { status: "done" }]) })).toBe(3);
  });
  it("puts the count in the title", () => expect(backupAskTitle(3)).toBe("Back up your 3 matches?"));
});

describe("in-app review ask", () => {
  const base = { finished: 2, used: 0, justFinished: true, demo: false, backupIsNew: false };
  it("stays quiet before the 2nd finished match", () => {
    for (const finished of [0, 1]) expect(reviewAskDue({ ...base, finished })).toBeNull();
  });
  it("is due on the 2nd finished match", () => expect(reviewAskDue(base)).toBe(2));
  it("waits a match when the backup ask first shows on this one", () => {
    expect(reviewAskDue({ ...base, finished: 3, backupIsNew: true })).toBeNull();
    expect(reviewAskDue({ ...base, finished: 4 })).toBe(2);
  });
  it("only counts the backup ask as new on the match that reaches its mark", () => {
    expect(backupAskIsNew(3, 3)).toBe(true);
    expect(backupAskIsNew(3, 4)).toBe(false);
    expect(backupAskIsNew(10, 10)).toBe(true);
    expect(backupAskIsNew(null, 3)).toBe(false);
  });
  it("never asks for a demo, a practice over or an old result", () => {
    expect(reviewAskDue({ ...base, demo: true })).toBeNull();
    expect(reviewAskDue({ ...base, justFinished: false })).toBeNull();
  });
  it("after a missed first chance, waits for the 6th match", () => {
    const used = reviewUsedAfter(2, false);
    expect(used).toBe(2);
    for (const finished of [3, 4, 5]) expect(reviewAskDue({ ...base, finished, used })).toBeNull();
    expect(reviewAskDue({ ...base, finished: 6, used })).toBe(6);
    expect(reviewAskDue({ ...base, finished: 9, used })).toBe(6);
  });
  it("never asks again once the dialog was requested", () => {
    const used = reviewUsedAfter(2, true);
    for (const finished of [3, 6, 9, 30]) expect(reviewAskDue({ ...base, finished, used })).toBeNull();
  });
  it("never asks again after the second chance, hit or miss", () => {
    for (const requested of [true, false]) {
      const used = reviewUsedAfter(6, requested);
      for (const finished of [6, 9, 100]) expect(reviewAskDue({ ...base, finished, used })).toBeNull();
    }
  });
  it("gives a long-time player one chance only", () => {
    expect(reviewAskDue({ ...base, finished: 20 })).toBe(6);
    expect(reviewAskDue({ ...base, finished: 21, used: reviewUsedAfter(6, false) })).toBeNull();
  });
  it("treats a match as just finished for ten minutes", () => {
    const now = 1_000_000_000;
    expect(justFinished({ status: "done", createdAt: 0, editedAt: now - 5000 }, now)).toBe(true);
    expect(justFinished({ status: "done", createdAt: 0, editedAt: now - RESULT_FRESH_MS - 1 }, now)).toBe(false);
    expect(justFinished({ status: "live", createdAt: 0, editedAt: now }, now)).toBe(false);
    expect(justFinished({ status: "done", createdAt: now - 1000 }, now)).toBe(true);
  });
});
