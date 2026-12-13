import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Dimensions, Easing, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path } from "react-native-svg";
import { FileText, Handshake, Image as ImageIcon, Pencil, RotateCcw, Share2, Star, Trophy, Undo2, type LucideIcon } from "@/ui/icons";
import * as E from "@shared/engine/engine";
import type { Match } from "@shared/engine/types";
import { canScore } from "@/lib/device";
import { useMatch, useStore } from "@/lib/store";
import { sendText, shareImage, sharePdf, shareText, type ImageKind } from "@/lib/share";
import { AdBanner } from "@/ui/AdBanner";
import { interstitialOnExit } from "@/lib/ads";
import { Badge, Board, ButtonRow, C, Card, GhostButton, Header, Num, Page, Press, PrimaryButton, ScoreHero, Txt, tw, NotFound } from "@/ui/ui";
import { SmallCard } from "@/ui/ScorecardImages";
import { MatchPoster, WinnerPoster } from "@/ui/Posters";
import { AwardsCard } from "@/ui/Charts";
import { playerOfTheMatch } from "@shared/mvp";
import { soloLines } from "@shared/share";
import { shouldPrompt } from "@shared/sharePrompt";
import { OpenersSheet, SoloTable, SoloTurnSheet } from "./sheets";
import { RenameSheet } from "./liveSheets";
import { canRematch, rematchMatch, tallyText } from "@shared/afterMatch";
import { SeriesAfterMatch } from "./Series";
import { track } from "@/lib/track";
import { EV } from "@shared/events";
import { askForReview } from "@/lib/review";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { setWeekly, weeklyOn } from "@/lib/weekly";
import { finishedReal, justFinished } from "@shared/nudges";
import { playFooter } from "@shared/playStore";

const FRAMES = 260;
const CONFETTI_MS = (FRAMES * 1000) / 60;
const PLACEHOLDER = /^player \d+$/i;
const colors = () => [C.sun, C.sun, C.teal, C.mute, C.fg];
const lbl = () => [tw`text-[12px] font-medium text-mute`, { letterSpacing: 0.4 }];

function Confetti() {
  const t = useRef(new Animated.Value(0)).current;
  const [done, setDone] = useState(false);
  const bits = useMemo(() => {
    const { width, height } = Dimensions.get("window");
    return Array.from({ length: 140 }, () => {
      const x = Math.random() * width, y = -20 - Math.random() * height * 0.6, vx = (Math.random() - 0.5) * 3, vy = 2 + Math.random() * 4;
      const r = Math.random() * Math.PI, vr = (Math.random() - 0.5) * 0.3, s = 6 + Math.random() * 8;
      return {
        s, col: colors()[Math.floor(Math.random() * colors().length)],
        tx: t.interpolate({ inputRange: [0, 1], outputRange: [x - s / 2, x - s / 2 + vx * FRAMES] }),
        ty: t.interpolate({ inputRange: [0, 1], outputRange: [y - s / 4, y - s / 4 + vy * FRAMES] }),
        rot: t.interpolate({ inputRange: [0, 1], outputRange: [`${r}rad`, `${r + vr * FRAMES}rad`] }),
      };
    });
  }, [t]);
  useEffect(() => {
    const a = Animated.timing(t, { toValue: 1, duration: (FRAMES * 1000) / 60, easing: Easing.linear, useNativeDriver: true });
    a.start(() => setDone(true));
    return () => a.stop();
  }, [t]);
  if (done) return null;
  return (
    <View pointerEvents="none" style={[tw`absolute inset-0`, { zIndex: 50, elevation: 50 }]}>
      {bits.map((b, i) => (
        <Animated.View key={i} style={{ position: "absolute", left: 0, top: 0, width: b.s, height: b.s / 2, backgroundColor: b.col,
          transform: [{ translateX: b.tx }, { translateY: b.ty }, { rotate: b.rot }] }} />
      ))}
    </View>
  );
}

function Preview({ m }: { m: Match }) {
  const [w, setW] = useState(0);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} accessibilityLabel="Scorecard to share"
      style={[tw`w-full rounded-3xl overflow-hidden`, { elevation: 10, shadowColor: "#000", shadowOpacity: 0.4, shadowRadius: 15, shadowOffset: { width: 0, height: 10 } }]}>
      {w > 0 && <SmallCard m={m} width={w} />}
    </View>
  );
}

/** WhatsApp mark drawn in the same outline style as the lucide icons. */
function WhatsApp({ size = 18, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
      <Path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
    </Svg>
  );
}

/** Icon and label laid out for the inside of a button. */
function IconLabel({ icon: I, mark, children, tone = C.fg, strong, oneLine }: { icon?: LucideIcon; mark?: ReactNode; children: string; tone?: string; strong?: boolean; oneLine?: boolean }) {
  return (
    <View style={[tw`flex-row items-center justify-center gap-2`, oneLine && { alignSelf: "stretch" }]}>
      {mark}
      {I && <I size={18} color={tone} strokeWidth={2} />}
      <Txt numberOfLines={oneLine ? 1 : 2} adjustsFontSizeToFit={oneLine} minimumFontScale={0.7} maxFontSizeMultiplier={oneLine ? 1.3 : 1.6} style={[tw`text-center ${strong ? "text-[16px] font-semibold" : "text-[14px] font-medium"}`, { color: tone, flexShrink: 1 }]}>{children}</Txt>
    </View>
  );
}

/** The evening's running score and a one-tap rematch: same teams and rules, straight to the openers. */
function Rematch({ m }: { m: Match }) {
  const { matches, add, put, go } = useStore();
  const [next, setNext] = useState<Match | null>(null);
  const tally = tallyText(matches, m);
  const start = (n: Match) => { track(EV.rematch); add(n); put(n); setNext(null); go("live", n.id); };
  return (
    <>
      {tally && (
        <Card style={tw`items-center p-3`}>
          <Txt style={lbl()}>This evening</Txt>
          <Txt style={tw`mt-1 text-center text-[15px] font-semibold text-fg`}>{tally}</Txt>
        </Card>
      )}
      {rematchShown(m) && <PrimaryButton tone="navy" onPress={() => setNext(rematchMatch(m))}><IconLabel icon={RotateCcw} oneLine>{E.isSolo(m) ? "Rematch, same players and rules" : "Rematch, same teams and rules"}</IconLabel></PrimaryButton>}
      {next && (E.isSolo(next) ? <SoloTurnSheet match={next} onClose={() => setNext(null)} onStart={start} />
        : <OpenersSheet match={next} onClose={() => setNext(null)} onStart={start} />)}
    </>
  );
}

function PotmCard({ name, line }: { name: string; line: string }) {
  return (
    <View style={[tw`rounded-[22px] overflow-hidden border`, { borderColor: C.sunLine }]}>
      <LinearGradient colors={[C.sunSoft, C.panel]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={tw`p-4`}>
        <Txt style={[lbl(), { color: C.sun }]}>Player of the match</Txt>
        <View style={tw`mt-2.5 flex-row items-center gap-3`}>
          <Badge name={name} size={44} />
          <View style={tw`flex-1`}>
            <Txt style={tw`text-[17px] font-semibold text-fg`} numberOfLines={1}>{name}</Txt>
            <Num style={tw`mt-0.5 text-[12px] font-medium text-teal`}>{line}</Num>
          </View>
          <Star size={20} color={C.sun} strokeWidth={2} />
        </View>
      </LinearGradient>
    </View>
  );
}

function PosterTile({ m, kind, label }: { m: Match; kind: ImageKind; label: string }) {
  const [w, setW] = useState(0);
  return (
    <Press onPress={() => shareImage(m, kind)} accessibilityLabel={`Send ${label.toLowerCase()}`} style={tw`flex-1 overflow-hidden rounded-[18px] border border-line bg-panel`}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: "100%", aspectRatio: 360 / 450 }}>
        {w > 0 && (kind === "match" ? <MatchPoster m={m} width={w} /> : <WinnerPoster m={m} width={w} />)}
      </View>
      <View style={tw`flex-row items-center gap-2 px-3 py-2.5`}>
        <Txt numberOfLines={2} maxFontSizeMultiplier={1.3} style={tw`flex-1 text-[13px] font-medium leading-4 text-fg`}>{label}</Txt>
        <Share2 size={16} color={C.teal} strokeWidth={2} />
      </View>
    </Press>
  );
}

/** Highlights preview and every way to send the match: images, text, posters and the PDF scoresheet. */
function Sharing({ m, text, textLabel }: { m: Match; text: () => void; textLabel: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Preview m={m} />
      <PrimaryButton onPress={() => shareImage(m, "full")}><IconLabel mark={<WhatsApp color={C.ink} />} tone={C.ink} strong>Send full scorecard on WhatsApp</IconLabel></PrimaryButton>
      <ButtonRow labels={["Send highlights", textLabel]} icon size={14}>
        <GhostButton onPress={() => shareImage(m, "card")}><IconLabel icon={ImageIcon}>Send highlights</IconLabel></GhostButton>
        <GhostButton onPress={text}><IconLabel icon={Share2}>{textLabel}</IconLabel></GhostButton>
      </ButtonRow>
      <View style={tw`mt-2 flex-row items-center justify-between`}>
        <Txt style={lbl()}>Posters</Txt>
      </View>
      <View style={tw`flex-row gap-2`}>
        <PosterTile m={m} kind="match" label="Match poster" />
        <PosterTile m={m} kind="winner" label="Winner poster" />
      </View>
      <GhostButton disabled={busy} onPress={async () => { setBusy(true); await sharePdf(m); setBusy(false); }}>
        <IconLabel icon={FileText}>{busy ? "Making the PDF…" : "Save scoresheet as PDF"}</IconLabel>
      </GhostButton>
    </>
  );
}

/** Each side's total, first-batting side first, as on the scorecard. */
function scores(m: Match) {
  const first = E.firstBatting(m), order = [first, first === 0 ? 1 : 0] as const;
  return order.map((side) => {
    if (E.isTest(m)) return { side, score: E.sideScore(m, side) ?? "Yet to bat", overs: "" };
    const i = m.innings.findIndex((inn) => inn.bat === side && !inn.superOver);
    if (i < 0) return { side, score: "Yet to bat", overs: "" };
    const st = E.replay(m, i);
    return { side, score: `${st.runs}/${st.wickets}`, overs: `${E.oversText(st.legal, st.bpo)} ov` };
  });
}

const rematchShown = (m: Match) => canRematch(m) && canScore(m);

/** Five seconds into a fresh result, hands over to the Play review rule. Leaving or undoing before then cancels it. */
function ReviewAsk({ m }: { m: Match }) {
  const ok = !m.demo && m.status === "done" && canScore(m);
  useEffect(() => {
    if (!ok) return;
    const t = setTimeout(() => void askForReview(m.id), 5000);
    return () => clearTimeout(t);
  }, [ok, m.id]);
  return null;
}

/** Right after a match ends, once the celebration is over: one tap to send the scorecard to the group chat. */
function ShareAsk({ m, delay }: { m: Match; delay: number }) {
  const [want] = useState(() => !m.demo && shouldPrompt(m));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!want) return;
    const t = setTimeout(() => setOpen(true), delay);
    return () => clearTimeout(t);
  }, [want, delay]);
  if (!open) return null;
  return (
    <Card style={tw`gap-3 p-4`}>
      <Txt accessibilityLiveRegion="polite" style={tw`text-[16px] font-semibold text-fg`}>Send the result to your group?</Txt>
      <PrimaryButton onPress={() => { track(EV.result_prompt, { act: "send" }); void shareImage(m, "full"); setOpen(false); }}>
        <IconLabel mark={<WhatsApp color={C.ink} />} tone={C.ink} strong>Send scorecard on WhatsApp</IconLabel>
      </PrimaryButton>
      <GhostButton onPress={() => setOpen(false)}>Not now</GhostButton>
    </Card>
  );
}

const REMINDER_ASKED = "gully-weekly-asked";

/** Most players drop off after a match or two. Once, on a fresh real result, offer the Sunday game reminder. */
function ReminderAsk({ m }: { m: Match }) {
  const finished = useStore((s) => finishedReal(s.matches));
  const [open, setOpen] = useState(false);
  const fresh = !m.demo && canScore(m) && justFinished(m, Date.now());
  useEffect(() => {
    if (!fresh || finished < 1) return;
    let gone = false;
    void Promise.all([AsyncStorage.getItem(REMINDER_ASKED), weeklyOn()])
      .then(([asked, on]) => { if (!gone && !asked && !on) setOpen(true); }).catch(() => {});
    return () => { gone = true; };
  }, [fresh, finished]);
  const answer = (on: boolean) => {
    void AsyncStorage.setItem(REMINDER_ASKED, "1").catch(() => {});
    setOpen(false);
    if (on) void setWeekly(true).then((now) => track(EV.weekly_reminder, { on: now ? 1 : 0, from: "result" }));
  };
  if (!open) return null;
  return (
    <Card style={tw`gap-3 p-4`}>
      <Txt style={tw`text-[16px] font-semibold text-fg`}>Play again next week?</Txt>
      <Txt style={tw`text-[14px] leading-5 text-teal`}>Get a reminder every Sunday evening to plan the next game.</Txt>
      <PrimaryButton onPress={() => answer(true)}>Remind me on Sundays</PrimaryButton>
      <GhostButton onPress={() => answer(false)}>No thanks</GhostButton>
    </Card>
  );
}

/** Undo sits right under the result, where a wrong last ball gets noticed. */
function UndoLast({ m }: { m: Match }) {
  const undo = useStore((s) => s.undo);
  if (!canScore(m)) return null;
  return <GhostButton onPress={() => undo(m.id)}><IconLabel icon={Undo2} tone={C.teal}>Undo last ball</IconLabel></GhostButton>;
}

/** Placeholder names don't count in stats, so offer to name them while everyone is still around. */
function NamePlayers({ m }: { m: Match }) {
  const put = useStore((s) => s.put);
  const [open, setOpen] = useState(false);
  if (m.demo || !canScore(m) || !m.teams.some((t) => t.players.some((p) => PLACEHOLDER.test(p.name)))) return null;
  return (
    <Card style={tw`gap-3 p-4`}>
      <Txt style={tw`text-[14px] leading-5 text-teal`}>Players called Player 1, Player 2 don't count in your stats. Name them and this match counts.</Txt>
      <GhostButton onPress={() => setOpen(true)}><IconLabel icon={Pencil}>Name the players</IconLabel></GhostButton>
      {open && <RenameSheet match={m} id={null} onClose={() => setOpen(false)} onSave={put} />}
    </Card>
  );
}

/** The demo never counts. Offer to clear it away and set up a real match. */
function DemoDone({ m }: { m: Match }) {
  const { go, remove } = useStore();
  if (!m.demo) return null;
  return (
    <Card style={tw`gap-3 p-4`}>
      <Txt style={tw`text-[14px] leading-5 text-teal`}>That was the demo. It doesn't count in your stats or the Gully Book.</Txt>
      <PrimaryButton onPress={() => { go("home"); remove(m.id); setTimeout(() => go("setup"), 60); }}>Delete the demo, start a real match</PrimaryButton>
    </Card>
  );
}

export default function Result() {
  const m = useMatch();
  const { go, put } = useStore();
  const [superOver, setSuperOver] = useState(false);
  useEffect(() => { if (m && m.status !== "done") go("live"); }, [m, go]);
  if (!m) return <NotFound what="match" />;
  if (m.status !== "done") return null;

  if (E.isSolo(m)) return <SoloResult m={m} />;
  const res = E.result(m)!, aw = E.awards(m), potm = playerOfTheMatch(m);
  const winner = res.winner !== null ? m.teams[res.winner].name : null;
  const canSuper = res.tie && m.innings.length === 2;

  const margin = winner && res.text.startsWith(`${winner} won `) ? res.text.slice(winner.length + 5) : null;
  const date = new Date(m.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  return (
    <View style={tw`flex-1`}>
      <Page>
        <Header title="Match summary" back={() => { go("home"); interstitialOnExit(); }} />
        <View style={tw`gap-3 px-4 pt-1`}>
          <View style={tw`items-center`}>
            <Num style={[lbl(), tw`font-medium`]}>{`${date} · ${E.formatText(m)}`}</Num>
            <View style={tw`mt-4 h-16 w-16 rounded-full items-center justify-center ${winner ? "bg-sun" : "border border-line bg-key"}`}>
              {winner ? <Trophy size={30} color={C.ink} strokeWidth={2} /> : <Handshake size={28} color={C.teal} strokeWidth={2} />}
            </View>
            <Txt accessibilityRole="header" style={[tw`mt-3 px-2 text-center text-[26px] font-bold text-fg`, { letterSpacing: -0.4, lineHeight: 32 }]}>
              {winner ? `${winner} win` : res.text}
            </Txt>
            {!!margin && <Txt style={tw`mt-0.5 text-center text-[14px] text-teal`}>{margin}</Txt>}
          </View>
          <ScoreHero wall style={tw`mt-2`}>
            {scores(m).map(({ side, score, overs }, i) => {
              const won = res.winner === side;
              return (
                <View key={side} style={[tw`flex-row items-center justify-between gap-3 ${i ? "pt-2.5" : "pb-2.5 border-b border-line"}`]}>
                  <View style={tw`flex-1`}>
                    <Txt style={tw`text-[14px] ${won ? "font-semibold text-fg" : "text-teal"}`} numberOfLines={1}>{m.teams[side].name}</Txt>
                    {!!overs && <Num style={tw`mt-0.5 text-[11px] font-medium text-mute`}>{overs}</Num>}
                  </View>
                  {won
                    ? <Board style={{ fontSize: 30, lineHeight: 34 }} numberOfLines={1} adjustsFontSizeToFit>{score}</Board>
                    : <Num style={tw`text-[20px] ${res.winner === null ? "text-fg" : "text-teal"}`}>{score}</Num>}
                </View>
              );
            })}
          </ScoreHero>
          <UndoLast m={m} />
          {canSuper && canScore(m) && <PrimaryButton tone="navy" onPress={() => setSuperOver(true)}>Play a super over</PrimaryButton>}
          <DemoDone m={m} />
          <Rematch m={m} />
          <ReviewAsk m={m} />
          <ShareAsk m={m} delay={winner ? CONFETTI_MS : 500} />
          <NamePlayers m={m} />
          <ReminderAsk m={m} />
          {m.series && <SeriesAfterMatch m={m} />}
          {potm && <PotmCard name={potm.name} line={potm.line} />}
          <View style={tw`flex-row gap-2`}>
            <Card style={tw`flex-1 p-3`}>
              <Txt style={lbl()}>Top scorer</Txt>
              <Txt style={tw`mt-1.5 text-[14px] font-semibold text-fg`} numberOfLines={1}>{aw.topScorer?.name ?? "-"}</Txt>
              <Num style={tw`mt-0.5 text-[13px] text-sun`}>{aw.topScorer?.line ?? ""}</Num>
            </Card>
            <Card style={tw`flex-1 p-3`}>
              <Txt style={lbl()}>Best bowling</Txt>
              <Txt style={tw`mt-1.5 text-[14px] font-semibold text-fg`} numberOfLines={1}>{aw.bestBowler?.name ?? "-"}</Txt>
              <Num style={tw`mt-0.5 text-[13px] text-sun`}>{aw.bestBowler?.line ?? ""}</Num>
            </Card>
          </View>
          <AwardsCard m={m} />
          <Sharing m={m} text={() => void shareText(m)} textLabel="Send as text" />
          <GhostButton onPress={() => go("scorecard")}><IconLabel tone={C.teal}>Full scorecard</IconLabel></GhostButton>
          {m.series ? null : m.cup
            ? <PrimaryButton tone="navy" onPress={() => { useStore.setState({ cupId: m.cup!.id }); go("cup"); }}>Back to the cup</PrimaryButton>
            : rematchShown(m) ? null : <PrimaryButton tone="navy" onPress={() => go("setup")}>Play again, same teams</PrimaryButton>}
          <View style={tw`pt-3`}><AdBanner slot="result" /></View>
        </View>
      </Page>
      {winner && <Confetti />}
      {superOver && <OpenersSheet match={m} onClose={() => setSuperOver(false)} onStart={(n) => { put(n); setSuperOver(false); go("live"); }} />}
    </View>
  );
}

/** Solo standings as WhatsApp text. */
const soloText = (m: Match) =>
  [`Gully cricket, ${E.formatText(m)}`, E.result(m)?.text ?? "", "", ...soloLines(m), "", playFooter("solo_text")].join("\n");

const BOWL: [string, number][] = [["O", 36], ["W", 30], ["R", 34], ["Econ", 44]];

function SoloResult({ m }: { m: Match }) {
  const { go } = useStore();
  const res = E.result(m)!, rows = E.soloStandings(m), potm = playerOfTheMatch(m);
  const winner = rows.find((r) => r.id === res.winnerId), second = winner ? rows.find((r) => r.id !== winner.id) : undefined;
  const bowlers = rows.filter((r) => r.bowled > 0).sort((a, b) => b.wickets - a.wickets || a.conceded - b.conceded);
  const date = new Date(m.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  function again() {
    const names = m.teams[0].players.map((p) => p.name);
    useStore.setState({ lastSetup: { a: "", b: "", na: names, nb: [], size: names.length, rules: m.rules, common: "" } });
    go("setup");
  }
  return (
    <View style={tw`flex-1`}>
      <Page>
        <Header title="Match summary" back={() => { go("home"); interstitialOnExit(); }} />
        <View style={tw`gap-3 px-4 pt-1`}>
          <View style={tw`items-center`}>
            <Num style={[lbl(), tw`font-medium`]}>{`${date} · ${E.formatText(m)}`}</Num>
            <View style={tw`mt-4 h-16 w-16 rounded-full items-center justify-center ${winner ? "bg-sun" : "border border-line bg-key"}`}>
              {winner ? <Trophy size={30} color={C.ink} strokeWidth={2} /> : <Handshake size={28} color={C.teal} strokeWidth={2} />}
            </View>
            <Txt accessibilityRole="header" style={[tw`mt-3 px-2 text-center text-[26px] font-bold text-fg`, { letterSpacing: -0.4, lineHeight: 32 }]}>
              {winner ? `${winner.name} wins` : res.text}
            </Txt>
            {winner && <Txt style={tw`mt-0.5 px-2 text-center text-[14px] text-teal`}>{res.text}</Txt>}
          </View>
          {winner && (
            <ScoreHero wall style={tw`mt-2`}>
              <View style={tw`flex-row items-center justify-between gap-3`}>
                <View style={tw`flex-1`}>
                  <Txt style={tw`text-[14px] font-semibold text-fg`} numberOfLines={1}>{winner.name}</Txt>
                  <Num style={tw`mt-0.5 text-[11px] font-medium text-mute`}>{`${winner.balls} balls · SR ${winner.strikeRate.toFixed(0)}`}</Num>
                </View>
                <Board style={{ fontSize: 40, lineHeight: 44 }} numberOfLines={1} adjustsFontSizeToFit>{winner.runs}</Board>
              </View>
              {second && (
                <View style={tw`mt-2.5 flex-row items-center justify-between gap-3 border-t border-line pt-2.5`}>
                  <Txt style={tw`flex-1 text-[14px] text-teal`} numberOfLines={1}>{second.name}</Txt>
                  <Num style={tw`text-[20px] text-teal`}>{second.runs}</Num>
                </View>
              )}
            </ScoreHero>
          )}
          <UndoLast m={m} />
          <DemoDone m={m} />
          <Rematch m={m} />
          <ReviewAsk m={m} />
          <ShareAsk m={m} delay={winner ? CONFETTI_MS : 500} />
          <NamePlayers m={m} />
          <ReminderAsk m={m} />
          {potm && <PotmCard name={potm.name} line={potm.line} />}
          <Txt style={[lbl(), tw`mt-2`]}>Standings</Txt>
          <Card style={tw`p-0 overflow-hidden`}><SoloTable match={m} full highlight={res.winnerId} /></Card>
          <Txt style={[lbl(), tw`mt-2`]}>Bowling</Txt>
          <Card style={tw`p-0 overflow-hidden`}>
            <View style={tw`flex-row items-center px-3.5 py-2.5`}>
              <Txt style={tw`flex-1 text-[12px] font-medium text-mute`}>Bowler</Txt>
              {BOWL.map(([h, w]) => <Txt key={h} style={[tw`text-right text-[12px] font-medium text-mute`, { width: w }]}>{h}</Txt>)}
            </View>
            {bowlers.map((r) => {
              const vals = [E.oversText(r.bowled, E.ballsPerOver(m.rules)), r.wickets, r.conceded, E.runRate(r.conceded, r.bowled, E.ballsPerOver(m.rules)).toFixed(1)];
              return (
                <View key={r.id} style={tw`flex-row items-center border-t border-line px-3.5 py-3`}>
                  <Txt style={tw`flex-1 min-w-0 pr-1 text-[14px] font-medium text-fg`} numberOfLines={1}>{r.name}</Txt>
                  {vals.map((v, k) => <Num key={k} style={[k === 1 ? tw`text-[16px] text-fg` : tw`text-[13px] text-teal`, { textAlign: "right", width: BOWL[k][1] }]}>{String(v)}</Num>)}
                </View>
              );
            })}
          </Card>
          <AwardsCard m={m} />
          <Sharing m={m} text={() => { track(EV.share, { what: "text" }); void sendText(soloText(m)); }} textLabel="Send standings as text" />
          <GhostButton onPress={() => go("scorecard")}><IconLabel tone={C.teal}>Full scorecard</IconLabel></GhostButton>
          {rematchShown(m) ? null : <PrimaryButton tone="navy" onPress={again}><IconLabel icon={RotateCcw}>Play again, same players</IconLabel></PrimaryButton>}
          <View style={tw`pt-3`}><AdBanner slot="result" /></View>
        </View>
      </Page>
      {winner && <Confetti />}
    </View>
  );
}
