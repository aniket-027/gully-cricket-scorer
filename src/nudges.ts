/** Small, pure rules for the help, tips and backup nudges. Shared by the app and the web. */

export const DAY_MS = 24 * 60 * 60 * 1000;
export const PROMO_SNOOZE_DAYS = 14;

/** True once the snooze from a dismissal has run out (or it was never dismissed). */
export function snoozeOver(dismissedAt: number | null, now: number, days = PROMO_SNOOZE_DAYS): boolean {
  if (dismissedAt === null || !Number.isFinite(dismissedAt)) return true;
  return now - dismissedAt >= days * DAY_MS || now < dismissedAt;
}

/** Reads a stored timestamp; anything unreadable counts as never dismissed. */
export function parseStamp(v: string | null | undefined): number | null {
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function showBackupPromo(p: { supported: boolean; signedIn: boolean; matches: number; dismissedAt: number | null; now: number }): boolean {
  return p.supported && !p.signedIn && p.matches >= 2 && snoozeOver(p.dismissedAt, p.now);
}

export const BACKUP_PROMO_TEXT = "Back up your matches. Sign in once and get them back on any phone.";

/** The app asks about backup twice at most: after the 3rd finished match, and again after the 10th. */
export const BACKUP_ASK_AT = [3, 10] as const;
export type BackupAsk = (typeof BACKUP_ASK_AT)[number];

/** Finished real matches. The demo and the practice over never count. */
export const finishedReal = (ms: readonly { status: string; demo?: true; practice?: true }[]): number =>
  ms.filter((m) => m.status === "done" && !m.demo && !m.practice).length;

/** The ask that is due now, or null. `asked` is the last one answered "Not now", 0 if none. Never after the 10-match ask. */
export function backupAskDue(p: { supported: boolean; signedIn: boolean; finished: number; asked: number }): BackupAsk | null {
  if (!p.supported || p.signedIn) return null;
  const due = [...BACKUP_ASK_AT].reverse().find((n) => p.finished >= n);
  return due !== undefined && due > p.asked ? due : null;
}

/** The backup ask is new on the match that first reaches its mark; that Result visit belongs to it alone. */
export const backupAskIsNew = (due: BackupAsk | null, finished: number) => due !== null && finished === due;

/** The Play review dialog gets two chances at most: the 2nd finished match (before the backup ask at 3), and the 6th. */
export const REVIEW_ASK_AT = [2, 6] as const;
export type ReviewAsk = (typeof REVIEW_ASK_AT)[number];

/**
 * The review chance due on this Result visit, or null. `used` is the last chance already spent (0, 2 or 6).
 * Only for a real match that just finished, and never on the visit where the backup ask first appears.
 */
export function reviewAskDue(p: { finished: number; used: number; justFinished: boolean; demo: boolean; backupIsNew: boolean }): ReviewAsk | null {
  if (!p.justFinished || p.demo || p.backupIsNew) return null;
  const due = [...REVIEW_ASK_AT].reverse().find((n) => p.finished >= n);
  return due !== undefined && due > p.used ? due : null;
}

/** What to remember once a chance is taken: a dialog that was requested ends it for good, a miss spends only that chance. */
export const reviewUsedAfter = (due: ReviewAsk, requested: boolean): number => (requested ? REVIEW_ASK_AT[REVIEW_ASK_AT.length - 1] : due);

/** Fresh enough to count as "just finished": reopening an old result never asks. */
export const RESULT_FRESH_MS = 10 * 60 * 1000;
export const justFinished = (m: { status: string; editedAt?: number; createdAt: number }, now: number) =>
  m.status === "done" && now - (m.editedAt ?? m.createdAt) <= RESULT_FRESH_MS;

export const backupAskTitle = (finished: number) => `Back up your ${finished} matches?`;
export const BACKUP_ASK_BODY = "Sign in once and get them back on any phone.";

export type LiveTip = "undo" | "fixBall" | "overs";
export const LIVE_TIPS: Record<LiveTip, string> = {
  undo: "Wrong tap? Undo takes back the last ball, and Redo puts it back.",
  fixBall: "Tap a ball in this over to fix it, like turning a 1 into a wide.",
  overs: "Tap the overs under the score to change the overs for this innings.",
};

/** The one tip to show now, in order of need, or null. Never before the first legal ball. */
export function pickLiveTip(seen: ReadonlySet<LiveTip>, ctx: { legal: number; ballsThisOver: number; canChangeOvers: boolean }): LiveTip | null {
  if (ctx.legal < 1) return null;
  if (!seen.has("undo")) return "undo";
  if (!seen.has("fixBall") && ctx.ballsThisOver >= 2) return "fixBall";
  if (!seen.has("overs") && ctx.canChangeOvers && ctx.legal >= 6) return "overs";
  return null;
}

export const FEEDBACK_EMAIL = "chalkesahil1015@gmail.com";

export function feedbackMailto(where: string): string {
  const body = `\n\n\n${where}`;
  return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent("Gully Scorer feedback")}&body=${encodeURIComponent(body)}`;
}

export const HELP_FAQ: { q: string; a: string }[] = [
  { q: "How do I start a match?", a: "Tap Start new match on Home. Add the two teams and players, pick the overs and rules, then start. You can also try a demo match first." },
  { q: "How do I score a ball?", a: "Tap the runs on the keypad after each ball: 0 to 6, or Out for a wicket. Tapped the wrong one? Undo takes back the last ball and Redo puts it back. Tap any ball in this over to fix it." },
  { q: "Wides, no-balls and other extras", a: "Tap Wide, No ball, Bye or Leg bye first, then the runs taken off that ball. A wide or no-ball adds a run and is bowled again." },
  { q: "Can I change the rules or overs mid-match?", a: "Yes. Tap the overs under the score, or open More and pick Change overs. Rules are under More too, and every change shows in the change log." },
  { q: "How do friends follow the match live?", a: "Tap Go live on the scoring screen and send the link on WhatsApp, or share the 6-letter code. Friends tap Watch a live match and type it in." },
  { q: "How do I move scoring to another phone?", a: "Open Go live and tap Move scoring to another phone, then send the link to that phone. It picks up from the same ball." },
  { q: "Will I lose my matches?", a: "Matches stay on this phone. Sign in once to back them up and get them back on any phone. You can also save a backup file from the account button." },
  { q: "What are Kitty and Gully Book?", a: "Kitty tracks who paid for the ball and splits the cost. Gully Book keeps records, milestones and bragging rights from every match." },
];
