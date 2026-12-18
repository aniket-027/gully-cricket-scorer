import { Sheet } from "./ui";

const FAQ: { q: string; a: string }[] = [
  { q: "How do I start a match?", a: "Tap Start new match on Home. Add the two teams and players, pick the overs and rules, then start." },
  { q: "How do I score a ball?", a: "Tap the runs on the keypad after each ball: 0 to 6, or Out for a wicket. Tapped the wrong one? Undo takes back the last ball and Redo puts it back. Tap any ball in this over to fix it." },
  { q: "Wides, no-balls and other extras", a: "Tap Wide, No ball, Bye or Leg bye first, then the runs taken off that ball. A wide or no-ball adds a run and is bowled again." },
  { q: "Can I change the rules or overs mid-match?", a: "Yes. Tap the overs under the score, or open More and pick Change overs. Rules are under More too, and every change shows in the change log." },
  { q: "Will I lose my matches?", a: "Matches stay on this browser and update automatically from your group's archive. You can also save or restore a backup file from the Backup button on Home." },
  { q: "What is Gully Book?", a: "Gully Book keeps records, partnerships, matchup stats, milestones and bragging rights from every match." },
];

/** Quick scoring FAQ without feedback or sign-in prompts. */
export function HelpSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Help" onClose={onClose}>
      <p className="mb-1 text-xs font-medium text-mute">Questions people ask</p>
      <div className="border-t border-line">
        {FAQ.map((f) => (
          <details key={f.q} className="border-b border-line">
            <summary className="flex min-h-12 cursor-pointer items-center py-3 text-[15px] font-medium text-fg">{f.q}</summary>
            <p className="pb-3 text-sm leading-6 text-teal">{f.a}</p>
          </details>
        ))}
      </div>
    </Sheet>
  );
}
