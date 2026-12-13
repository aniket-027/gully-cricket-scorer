import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, BackHandler, Easing, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { useKeepAwake } from "expo-keep-awake";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeftRight, ChevronLeft, ChevronRight, ClipboardList, Heart, Lightbulb, Mic, MicOff, MoreHorizontal, Radio, Redo2, Star, Timer, Undo2, type LucideIcon } from "@/ui/icons";
import * as E from "@shared/engine/engine";
import type { Ball, BallInput, Extra, Match, Surface, WicketKind } from "@shared/engine/types";
import * as K from "@shared/liveKit";
import { useShallow } from "zustand/react/shallow";
import { useMatch, useStore } from "@/lib/store";
import { useLivePrefs, type LivePrefs } from "@/lib/livePrefs";
import { say } from "@/lib/speak";
import { BowlerSheet, EditBallSheet, FrenchNextSheet, Note, OpenersSheet, OversSheet, RainSheet, RetireSheet, SoloTable, SoloTurnSheet, WicketSheet } from "./sheets";
import { AddPlayerSheet, BallLostSheet, ChangeLogSheet, Chip, DidRunSheet, OverthrowSheet, PairsStrip, PenaltySheet, PlayerLeftSheet, RenameSheet, RulesSheet, TurfChip, TurfSheet, WagonSheet, WrongBatterSheet, WrongBowlerSheet } from "./liveSheets";
import { FirstBallCoach, LiveTips } from "@/ui/guide";
import { BallChip, Beams, Board, buzz, C, Card, ChaseRing, ConfirmSheet, IconButton, LiveDot, LivePill, Num, Press, PrimaryButton, Sheet, Toggle, Txt, tw, NotFound } from "@/ui/ui";
import { Crease } from "@/ui/gully";
import { listen, parse, voiceSupported } from "@/lib/voice";
import { liveSupported, newCode, newLiveKey, newMoveToken, scoreLink, watchLink } from "@/lib/live";
import { canScore, deviceId, movedAway } from "@/lib/device";
import { copyText, sendText } from "@/lib/share";
import { track } from "@/lib/track";
import { EV } from "@shared/events";
import { ballChipLabel, ballMilestones, scoreSpeech } from "@shared/liveMoments";
import { tossLine } from "@shared/toss";
import { ballSfx } from "@shared/sfx";
import { PRACTICE_DONE_BODY, PRACTICE_DONE_TITLE, PRACTICE_START, PRACTICE_STEPS, PRACTICE_TEXT, practiceNext, practiceTarget, type PracticeAction, type PracticeStep } from "@shared/practice";
import { useSfx } from "@/lib/sfx";
import { endPractice } from "@/lib/demo";

/** Keypad faces sit a step above the panel; C.keyLine gives each key a 3:1 edge so it reads in sunlight. */
type Toast = { text: string; key: number; redo?: boolean };

const lbl = () => ({ fontSize: 12, letterSpacing: 0.6, color: C.mute });

export default function Live() {
  useKeepAwake();
  const m = useMatch();
  const { go, put, redo, ball, undo, redoBall, undoNote } = useStore(useShallow((s) => ({ go: s.go, put: s.put, redo: s.redo, ball: s.ball, undo: s.undo, redoBall: s.redoBall, undoNote: s.undoNote })));
  const [armed, setArmed] = useState<Extra | null>(null);
  const [wicket, setWicket] = useState<Extra | null | false>(false);
  const [wicketKind, setWicketKind] = useState<WicketKind | null>(null);
  const [edit, setEdit] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const [share, setShare] = useState(false);
  const [openers, setOpeners] = useState(false);
  const [turnOpen, setTurnOpen] = useState(false);
  const [pickBowler, setPickBowler] = useState(false);
  const [oversOpen, setOversOpen] = useState(false);
  const [rainOpen, setRainOpen] = useState(false);
  const [retireOpen, setRetireOpen] = useState(false);
  const [retireFor, setRetireFor] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [touched, setTouched] = useState(false);
  const [missed, setMissed] = useState(false);
  const [wall, setWall] = useState<Surface | null>(null);
  const [ot, setOt] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [didRun, setDidRun] = useState<BallInput | null>(null);
  const [wagon, setWagon] = useState<{ idx: number; evIdx: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [milestone, setMilestone] = useState<{ text: string; key: number } | null>(null);
  const [rename, setRename] = useState<string | null | false>(false);
  const [outFlash, setOutFlash] = useState(0);
  const [fourPop, setFourPop] = useState(0);
  const [mic, setMic] = useState(false);
  const [heard, setHeard] = useState("");
  const stopRef = useRef<() => void>(() => {});
  const topRef = useRef<ScrollViewInstance>(null);
  const latest = useRef(m);
  latest.current = m;
  const micOn = useRef(mic);
  micOn.current = mic;
  const prefs = useLivePrefs((s) => (m ? s.prefs[m.id] : undefined)) ?? NO_PREFS;
  const setPrefs = useLivePrefs((s) => s.setPrefs);
  const sound = useLivePrefs((s) => s.sound), setSound = useLivePrefs((s) => s.setSound);
  const playSfx = useSfx(sound);
  const { width, height, fontScale } = useWindowDimensions();
  const wide = width >= 360, keyH = height >= 780 ? 66 : 62;
  const insets = useSafeAreaInsets();
  // How hard the top area is squeezed so it fits above the keypad: 0 roomy, 1 compact, 2 tight. Key sizes never change.
  const baseFit = height < 700 ? 2 : height < 780 || (fontScale > 1.1 && height < 860) ? 1 : 0;
  const [bump, setBump] = useState(0);
  const viewH = useRef(0);
  useEffect(() => { setBump(0); }, [width, height, fontScale]);
  const fit = Math.min(2, baseFit + bump);

  const practice = !!m?.practice;
  const [pStep, setPStep] = useState<PracticeStep>(PRACTICE_START);
  const [pDone, setPDone] = useState(false);
  const practiceId = useRef<string | null>(null);
  if (m?.practice) practiceId.current = m.id;
  // The practice match is throwaway: it goes with the screen, however the screen was left.
  useEffect(() => () => { const id = practiceId.current; if (id) useStore.getState().remove(id); }, []);
  useEffect(() => {
    if (pStep !== "done") return;
    const t = setTimeout(() => setPDone(true), 900);
    return () => clearTimeout(t);
  }, [pStep]);

  // The ball that ends the match holds on a "Match over" card with Undo, so a wrong last tap is easy to take back.
  const doneNow = m?.status === "done";
  const sawLive = useRef(!doneNow);
  const [overCard, setOverCard] = useState(false);
  useEffect(() => {
    if (!doneNow) { sawLive.current = true; setOverCard(false); return; }
    if (!sawLive.current) { go("result"); return; }
    setOverCard(true);
    const t = setTimeout(() => go("result"), 2200);
    return () => clearTimeout(t);
  }, [doneNow, go]);
  useEffect(() => {
    if (!undoNote || Date.now() - undoNote.key > 2000) return;
    setToast({ text: undoNote.text, key: undoNote.key, redo: true });
    AccessibilityInfo.announceForAccessibility(undoNote.text);
  }, [undoNote]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  const overDone = !!m && m.status === "live" && m.innings.length > 0 && E.needsBowler(m, m.innings.length - 1);
  const [bowlerDue, setBowlerDue] = useState(overDone);
  // Let the last ball's FOUR or SIX land before the bowler sheet slides over it.
  useEffect(() => {
    if (!overDone) { setBowlerDue(false); return; }
    const t = setTimeout(() => setBowlerDue(true), 700);
    return () => clearTimeout(t);
  }, [overDone]);
  const waiting = overDone && !bowlerDue;
  const locked = !!m && !canScore(m);
  useEffect(() => () => stopRef.current(), []);
  useEffect(() => { if (locked && mic) { stopRef.current(); setMic(false); } }, [locked, mic]);
  // A stray Back mid-match used to drop straight to Home; ask first while the match is still being scored here.
  const mustAsk = !!m && m.status === "live" && !m.practice && !locked;
  const askLeave = () => (mustAsk ? setLeaving(true) : go("home"));
  useEffect(() => {
    if (!mustAsk) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { setLeaving(true); return true; });
    return () => sub.remove();
  }, [mustAsk]);
  if (!m || !m.innings.length) return <NotFound what="match" />;

  const idx = m.innings.length - 1, inn = m.innings[idx], st = E.replay(m, idx);
  const tgt = E.target(m, idx), batTeam = m.teams[inn.bat], fieldTeam = m.teams[E.otherSide(inn.bat)];
  const bpo = st.bpo, overNo = Math.floor(st.legal / bpo);
  const thisOver = st.legal % bpo === 0 && st.legal > 0 && !E.needsBowler(m, idx) ? [] : (st.overs[overNo] ?? []);
  const shownOver = thisOver.length ? thisOver : (st.overs[overNo - 1] ?? []);
  const overStart = inn.events.length - (thisOver.length ? countEvents(inn.events, thisOver.length) : 0);

  const french = E.isFrench(m), pairs = E.isPairs(m);
  const mustTouch = E.mustRunMode(m.rules) === "touch" && !m.rules.noRunning && !french;
  const walls = K.wallKeys(m.rules);

  // In practice only the tap the step asks for goes through; anything else is ignored.
  function gate(a: PracticeAction): boolean {
    if (!practice) return true;
    const next = practiceNext(pStep, a);
    if (!next) { buzz("warn"); AccessibilityInfo.announceForAccessibility(PRACTICE_TEXT[pStep].text); return false; }
    if (next === "done") track(EV.practice_done);
    setPStep(next);
    return true;
  }
  const skipPractice = () => { track(EV.practice_skip, { step: PRACTICE_TEXT[pStep].n }); endPractice(false); };

  function show(input: BallInput, before?: Match, after?: Match) {
    const out = !!input.wicket || (!!before && !!after && K.ballWasOut(before, after));
    // Voice scoring holds an old closure, so the switch and the mic are read live.
    const sfx = ballSfx(input, out, { on: useLivePrefs.getState().sound, mic: micOn.current });
    if (sfx) playSfx(sfx);
    if (out) { setOutFlash(Date.now()); buzz("warn"); }
    else if (!input.extra && !input.wall && (input.runs === 4 || input.runs === 6)) { setFourPop(Date.now()); buzz("heavy"); }
    else buzz("tap");
  }
  const clearMods = () => { setArmed(null); setTouched(false); setMissed(false); setWall(null); setOt(0); };
  // After any ball: what the rules did, the spoken line, and the wagon wheel tap.
  function afterBall(before: Match, after: Match, input: BallInput) {
    // Voice scoring holds an old closure, so read the live values; speech would also be heard as a score.
    const now = useLivePrefs.getState().prefs[before.id] ?? NO_PREFS, i = before.innings.length - 1;
    setNotice(K.ballNotice(before, after, input));
    const ms = ballMilestones(before, after).map((x) => x.text);
    if (ms.length) { setMilestone({ text: ms.join(". "), key: Date.now() }); buzz("light"); }
    const line = K.commentary(before, after, input);
    if (now.speak && !micOn.current) say([line, ...ms].filter(Boolean).join(". "));
    AccessibilityInfo.announceForAccessibility([line, ...ms, after.status === "done" ? "" : scoreSpeech(after)].filter(Boolean).join(". "));
    if (now.wagon && K.wantsZone(input) && after.status !== "done" && after.innings[i]) setWagon({ idx: i, evIdx: after.innings[i].events.length - 1 });
  }
  function commit(input: BallInput) {
    const before = m!, after = E.addBall(before, input);
    ball(before.id, input); show(input, before, after); clearMods();
    retireCheck(before, after); afterBall(before, after, input);
  }
  function score(runs: number) {
    if (!gate({ t: "run", runs })) return;
    const input: BallInput = {
      runs, ...(armed && { extra: armed }), ...(touched && { touched: true as const }), ...(missed && { missed: true as const }),
      ...(wall && { wall }), ...(ot > 0 && { overthrow: ot }),
    };
    if (E.mustRunPrompt(m!.rules, input)) { setDidRun(input); return; }
    commit(input);
  }
  function confirmWicket(next: Match, input: BallInput) {
    gate({ t: "wicket" });
    const full: BallInput = { ...input, ...(touched && { touched: true as const }), ...(missed && { missed: true as const }) };
    const after = E.addBall(next, full);
    put(after); useStore.setState({ redo: [] }); retireCheck(next, after);
    show(full); setWicket(false); setWicketKind(null); clearMods(); afterBall(next, after, full);
  }

  // Only the ball that takes a batter to the retire-at score opens the sheet, so closing it sticks.
  function retireCheck(before: Match, after: Match) {
    const i = after.innings.length - 1, id = after.status === "live" ? E.dueToRetire(after, i) : null;
    if (id && (E.replay(before, i).bat.get(id)?.runs ?? 0) < (after.rules.retireAt ?? 0)) { setRetireFor(id); setRetireOpen(true); }
  }
  const closeRetire = () => { setRetireOpen(false); setRetireFor(null); };

  function toggleMic() {
    if (mic) { track(EV.voice_off); stopRef.current(); setMic(false); setHeard(""); return; }
    track(EV.voice_on);
    stopRef.current = listen((said) => {
      const cur = latest.current, cmd = parse(said);
      track(EV.voice_command, { understood: cmd ? 1 : 0, kind: cmd?.kind ?? "none" });
      setHeard(cmd ? `Heard "${said}"` : `Heard "${said}", not a score`);
      if (!cmd || !cur || cur.status !== "live") return;
      if (cmd.kind === "undo") useStore.getState().undo(cur.id);
      else if (cmd.kind === "out") setWicket(cmd.extra ?? null);
      else if (!E.needsBowler(cur, cur.innings.length - 1)) {
        const after = E.addBall(cur, cmd.input);
        useStore.getState().ball(cur.id, cmd.input); show(cmd.input, cur, after); retireCheck(cur, after); afterBall(cur, after, cmd.input);
      }
    }, () => { setMic(false); setHeard("Mic is blocked. Allow it in your phone settings."); });
    setMic(true);
  }

  const name = (id: string | null) => E.playerName(m, id);
  const bat = (id: string | null) => (id ? st.bat.get(id) : undefined);
  const bowler = st.bowl.get(inn.bowler);
  const need = tgt !== null ? tgt - st.runs : 0, left = E.ballsLeft(m, idx) ?? 0;
  const label = E.inningsLabel(m, idx);
  const test = E.isTest(m), status = E.testStatus(m), ballsLeft = E.matchBallsLeft(m);
  // A Test's 4th innings has nothing to declare for: it ends in a result or a draw.
  const canDeclare = test && idx < 3;
  const capText = ballsLeft !== null ? ` · ${E.oversText(ballsLeft, bpo)} overs left in the match` : "";
  const last = inn.events[inn.events.length - 1];
  // Odd runs usually swap ends, but a short run or a misfield can leave them where they were.
  const oddRuns = m.status === "live" && last?.t === "ball" && last.runs % 2 === 1 && !last.wicket && !!st.nonStriker ? last : null;
  const editing = edit !== null ? inn.events[edit] : undefined;
  const chasing = !test && tgt !== null;
  const crr = E.runRate(st.runs, st.legal, bpo);
  const scoring = !locked && m.status === "live";
  const showMic = voiceSupported && !locked && !practice;
  const solo = E.isSolo(m), me = bat(inn.striker), upNext = solo ? E.nextBatter(m) : null;
  const canRain = !test && !solo && !E.isPairs(m) && m.status === "live" && m.innings.length === 2 && idx === 1 && !inn.superOver;
  const turnLeft = solo ? E.turnBallsLeft(m) : null, livesLeft = solo ? E.livesLeft(m) : 0;
  const rounds = french ? 1 : m.rules.rounds ?? 1, round = solo ? E.soloRound(m) : 0, turns = m.teams[0].players.length * rounds;
  const badges = m.status === "live" ? K.nextBallBadges(m, st) : [];
  const ump = E.umpire(m), guard = m.status === "live" ? K.protectedNote(m, st) : null;
  const leader = E.stopLeaderWins(m) !== m;
  const anyArmed = !!armed || !!wall || ot > 0;
  const armedText = [armed && { wd: "Wide", nb: "No ball", b: "Byes", lb: "Leg byes" }[armed], wall && `${K.SURFACE_NAME[wall]} (${E.wallValue(m.rules, wall)})`, ot > 0 && `overthrow +${ot}`]
    .filter(Boolean).join(", ");
  const keyLabel = (r: number) => (armed ? extraLabel(armed, r) : wall ? `${K.SURFACE_NAME[wall]}${r ? `+${r}` : ""}` : String(r));
  const notBatted = !solo && m.status === "break" ? E.notBattedYet(m, inn.bat) : [];
  const turf = prefs.turfEnd ?? null;
  const onTurfAlert = (text: string) => { buzz("warn"); setNotice(text); };
  // A swap is one of the things Undo takes back, so say it happened: an unseen swap would make the next Undo look like it did nothing.
  const swap = () => {
    const n = E.swapStrike(m);
    put(n);
    const text = `Strike swapped. ${name(E.replay(n, idx).striker)} on strike`;
    setToast({ text, key: Date.now() });
    AccessibilityInfo.announceForAccessibility(text);
  };
  const closeMore = (then: () => void) => () => { setMore(false); then(); };

  const armedHint = armed === "wd" || armed === "nb" ? "tap runs taken, 0 if none" : wall ? "tap runs they ran too, 0 if none" : "tap runs they ran";
  const padB = fit === 2 ? "mb-1.5" : "mb-2";
  // One line always: the keys already show Wd, Wd+1 and so on, so the strip only names what is armed.
  const strip = anyArmed ? (
    <View style={tw`${padB} min-h-11 flex-row items-center gap-1.5 rounded-[18px] border border-sun bg-sun-soft py-1 pl-3 pr-1`}>
      <Txt numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.15} accessibilityLabel={`${armedText}: ${armedHint}`}
        style={tw`flex-1 text-[12px] font-medium text-fg`}>{armedText}: tap the runs</Txt>
      <Press onPress={() => { if (gate({ t: "cancel" })) clearMods(); }} style={tw`min-h-9 items-center justify-center rounded-full bg-panel px-3.5`}>
        <Txt maxFontSizeMultiplier={1.2} numberOfLines={1} style={tw`text-[13px] font-semibold text-teal`}>Cancel</Txt>
      </Press>
    </View>
  ) : null;
  // A small toggle instead of a full row: most odd-run balls do cross, so it only needs a tap when they didn't.
  const crossChip = oddRuns ? <Chip on={!!oddRuns.stay} onPress={() => put(E.setCrossed(m, !!oddRuns.stay))} a11y={oddRuns.stay ? "Batters didn't cross, tap if they crossed" : "Tap if batters didn't cross"}>Didn't cross</Chip> : null;
  const otChip = <Chip on={ot > 0} onPress={() => { if (!practice) setPanel("ot"); }}>{ot > 0 ? `Overthrow +${ot}` : "Overthrow"}</Chip>;
  const capT = fit ? 1.15 : 1.6, capN = fit ? 1.15 : 1.4;
  const gapT = fit === 2 ? "mt-1.5" : fit ? "mt-2" : "mt-3";
  const sideLines = fit === 2 && !chasing;
  const pT = practice ? practiceTarget(pStep) : null;
  const mark = (hit: boolean): "glow" | "dim" | undefined => (practice ? (hit ? "glow" : "dim") : undefined);
  const toastBody = toast ? (
    <View accessibilityLiveRegion="polite" style={[tw`w-full flex-row items-center gap-2 rounded-[18px] border border-line py-1.5 pl-3.5 pr-1.5`, { maxWidth: 480, minHeight: 48, backgroundColor: C.raised }]}>
      {toast.redo ? <Undo2 size={16} color={C.sun} strokeWidth={2.2} /> : <ArrowLeftRight size={16} color={C.sun} strokeWidth={2.2} />}
      <Press onPress={() => setToast(null)} haptic={false} hitSlop={0} accessibilityLabel={`${toast.text}. Tap to hide`} style={tw`min-h-9 flex-1 justify-center`}>
        <Txt style={tw`text-[13px] font-medium leading-[18px] text-fg`} numberOfLines={2} maxFontSizeMultiplier={1.15}>{toast.text}</Txt>
      </Press>
      {toast.redo && redo.length > 0 && !practice && (
        <Press onPress={() => { setToast(null); redoBall(m.id); }} accessibilityLabel="Redo, put it back" style={tw`min-h-10 flex-row items-center gap-1 rounded-full bg-panel px-3.5`}>
          <Redo2 size={15} color={C.sun} strokeWidth={2.2} />
          <Txt maxFontSizeMultiplier={1.3} style={tw`text-[13px] font-semibold text-sun`}>Redo</Txt>
        </Press>
      )}
    </View>
  ) : null;
  return (
    <View style={tw`flex-1 bg-cream`}>
      <Beams />
      <ScrollView ref={topRef} style={tw`flex-1`} contentContainerStyle={{ flexGrow: 1, paddingBottom: scoring ? (fit ? 6 : 14) : 24 + insets.bottom }} keyboardShouldPersistTaps="handled"
        onLayout={(e) => { viewH.current = e.nativeEvent.layout.height; }}
        onContentSizeChange={(_w, h) => {
          if (!scoring || viewH.current <= 0 || h <= viewH.current + 2) return;
          // Still too tall when fully squeezed, like with a tip showing: keep the "This over" dots in view, not the header.
          if (fit < 2) setBump((b) => Math.min(2, b + 1)); else topRef.current?.scrollToEnd({ animated: false });
        }}>
        <View style={[tw`w-full self-center px-5`, { maxWidth: 480, paddingTop: fit ? insets.top + 4 : Math.max(14, insets.top + 6) }]}>
          <View style={tw`flex-row items-center justify-between gap-3`}>
            <IconButton icon={ChevronLeft} onPress={() => (practice ? skipPractice() : askLeave())} label={practice ? "Skip practice" : "Back"} size={38} />
            <View style={tw`flex-1 items-center`}>
              {solo ? (
                <Txt style={tw`text-[13px] text-teal`} numberOfLines={1}>{name(inn.striker)} {m.status === "live" ? "batting" : "· turn over"}</Txt>
              ) : (
                <Txt maxFontSizeMultiplier={capT} style={tw`text-[13px] text-teal`} numberOfLines={1}>
                  {batTeam.name} {tgt !== null ? <>chasing <Num style={tw`text-[13px] text-teal`}>{tgt}</Num></> : "batting"}
                </Txt>
              )}
              <View style={tw`mt-0.5 flex-row items-center gap-1.5`}>
                <LivePill /><Txt maxFontSizeMultiplier={capT} numberOfLines={1} style={tw`shrink text-[11px] text-mute`}>· {solo
                  ? french ? <>French cricket, turn <Num style={tw`text-[11px] text-mute`}>{idx + 1}</Num></>
                  : <>{rounds > 1 ? <>Round <Num style={tw`text-[11px] text-mute`}>{round}</Num> of <Num style={tw`text-[11px] text-mute`}>{rounds}</Num>, turn </> : "Turn "}<Num style={tw`text-[11px] text-mute`}>{idx + 1}</Num> of <Num style={tw`text-[11px] text-mute`}>{turns}</Num></>
                  : label}</Txt>
              </View>
            </View>
            {showMic ? <MicButton on={mic} onPress={toggleMic} /> : <View style={{ width: 38 }} />}
          </View>
          {practice && pStep !== "done" && (
            <View style={[tw`mt-2 flex-row items-center gap-3 rounded-2xl py-2 pl-3 pr-2`, { backgroundColor: C.sunSoft, borderWidth: 1, borderColor: C.sun }]}>
              <Lightbulb size={18} color={C.sun} strokeWidth={2.2} />
              <View style={tw`flex-1`}>
                <Txt maxFontSizeMultiplier={1.15} style={tw`text-[11px] font-medium text-sun`}>Practice · step {PRACTICE_TEXT[pStep].n} of {PRACTICE_STEPS}</Txt>
                <Txt accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.15} style={tw`text-[14px] font-semibold leading-5 text-fg`}>{PRACTICE_TEXT[pStep].text}</Txt>
              </View>
              <Press onPress={skipPractice} accessibilityLabel="Skip practice" style={tw`min-h-10 items-center justify-center rounded-full bg-panel px-3.5`}>
                <Txt maxFontSizeMultiplier={1.15} style={tw`text-[13px] font-semibold text-teal`}>Skip</Txt>
              </Press>
            </View>
          )}

          {solo ? (
            <View style={tw`mt-5`}>
              <View style={tw`flex-row items-end gap-3`}>
                <ScoreRoll runs={st.runs} wickets={null} size={wide ? 64 : 56} pop={fourPop} />
                <Txt style={[tw`text-[14px] text-teal`, { marginBottom: 8 }]}>off <Num style={tw`text-[14px] text-fg`}>{me?.balls ?? 0}</Num> ball{me?.balls === 1 ? "" : "s"}</Txt>
              </View>
              {m.status === "live" && (
                <View style={tw`mt-3 flex-row flex-wrap gap-2`}>
                  <StatChip icon={Timer} tone={turnLeft !== null && turnLeft <= 3 ? "sun" : "plain"}>
                    {turnLeft === null ? "No ball limit" : <><Num style={tw`text-[13px] ${turnLeft <= 3 ? "text-sun" : "text-fg"}`}>{turnLeft}</Num> ball{turnLeft === 1 ? "" : "s"} left</>}
                  </StatChip>
                  <StatChip icon={Heart} tone={livesLeft === 1 && inn.wicketLimit > 1 ? "out" : "plain"}>
                    <Num style={tw`text-[13px] ${livesLeft === 1 && inn.wicketLimit > 1 ? "text-out" : "text-fg"}`}>{livesLeft}</Num> {livesLeft === 1 ? "life" : "lives"} left
                  </StatChip>
                </View>
              )}
            </View>
          ) : <>
          <View style={tw`${gapT} flex-row items-center gap-4`}>
            {chasing && (
              <View accessible accessibilityLabel={`Need ${Math.max(0, need)} off ${left} ball${left === 1 ? "" : "s"}`}>
                <ChaseRing done={st.runs / (tgt || 1)} size={fit === 2 ? 84 : fit ? 96 : wide ? 118 : 104}>
                  <Num maxFontSizeMultiplier={capN} style={tw`${fit === 2 ? "text-[20px]" : "text-[24px]"} font-bold`}>{Math.max(0, need)}</Num>
                  <Txt maxFontSizeMultiplier={capT} style={lbl()}>off <Num maxFontSizeMultiplier={capN} style={[lbl(), { fontWeight: "500" }]}>{left}</Num></Txt>
                </ChaseRing>
              </View>
            )}
            <View style={sideLines ? tw`flex-1 flex-row items-center gap-3` : tw`flex-1`}>
              <ScoreRoll runs={st.runs} wickets={st.wickets} size={fit === 2 ? 40 : fit ? 48 : chasing ? 54 : wide ? 60 : 54} pop={fourPop} />
              <View style={sideLines ? tw`flex-1` : null}>
              <Press disabled={inn.superOver || test || solo || m.status !== "live" || practice} onPress={() => setOversOpen(true)} accessibilityLabel="Change the overs for this innings" haptic={false}>
                <Num maxFontSizeMultiplier={capN} style={[tw`${sideLines ? "" : "mt-1"} text-[13px] text-teal`, { fontWeight: "500" }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  {K.oversLine(m, idx, st)}{inn.balls ? "" : " ov"}
                  {chasing ? ` · RRR ${left && need > 0 ? ((need * bpo) / left).toFixed(2) : "-"}` : !test ? ` · CRR ${crr.toFixed(2)}` : ""}
                </Num>
              </Press>
              {chasing ? (
                <Num maxFontSizeMultiplier={capN} numberOfLines={1} style={[tw`mt-0.5 text-[12px] text-mute`, { fontWeight: "500" }]}>Target {tgt}{st.penalties ? ` · incl. ${st.penalties} pen` : ""}</Num>
              ) : test ? (
                status ? <Txt style={tw`mt-0.5 text-[12px] font-medium text-sun`}>{status}<Txt style={tw`text-mute`}>{capText}</Txt></Txt>
                  : <Num style={[tw`mt-0.5 text-[12px] text-mute`, { fontWeight: "500" }]}>CRR {crr.toFixed(2)}{capText}</Num>
              ) : (
                <Num maxFontSizeMultiplier={capN} numberOfLines={1} style={[tw`mt-0.5 text-[12px] text-mute`, { fontWeight: "500" }]}>Projected {Math.round(crr * ((st.maxBalls ?? inn.overs * bpo) / bpo))}{st.penalties ? ` · incl. ${st.penalties} pen` : ""}</Num>
              )}
              </View>
            </View>
          </View>
          {!test && tgt === null && !!tossLine(m) && idx === 0 && st.legal === 0 && fit < 2 && !practice && (
            <Txt style={tw`mt-2 text-[12px] text-mute`}>{tossLine(m)}</Txt>
          )}
          </>}
          {/* The sharing pill rides on the crease line so it costs no row above the keypad. */}
          {(!practice || !!m.live) && <View style={tw`${gapT} flex-row items-center gap-3`}>
            <Crease style={tw`flex-1`} />
            {!!m.live && (
              <View style={tw`flex-row items-center gap-1.5 rounded-full border border-line bg-panel px-3 py-1`}>
                <LiveDot size={6} /><Txt style={tw`text-[12px] text-teal`}>Sharing live · <Num style={tw`text-[12px] text-fg`}>{m.live}</Num></Txt>
              </View>
            )}
          </View>}
          <FirstBallCoach show={!practice && st.legal === 0 && idx === 0 && useStore.getState().matches.length <= 1} />
          {!locked && !practice && m.status === "live" && <LiveTips legal={st.legal} ballsThisOver={thisOver.length} canChangeOvers={!inn.superOver && !test && !solo} />}
          {((st.freeHit && m.status === "live") || badges.length > 0 || !!turf) && (
            <View style={tw`mt-3 flex-row flex-wrap gap-2`}>
              {st.freeHit && m.status === "live" && (
                <View style={tw`rounded-full border border-sun px-3 py-1`}><Txt style={tw`text-[12px] font-semibold text-sun`}>Free hit</Txt></View>
              )}
              {badges.map((b) => (
                <View key={b} style={tw`rounded-full border border-sun px-3 py-1`}><Txt style={tw`text-[12px] font-semibold text-sun`}>{b}</Txt></View>
              ))}
              {!!turf && <TurfChip end={turf} onPress={() => setPanel("turf")} onAlert={onTurfAlert} />}
            </View>
          )}

          {!!heard && <Txt style={tw`mt-3 text-center text-[13px] text-teal`}>{heard}</Txt>}
          {mic && !heard && <Txt style={tw`mt-3 text-center text-[13px] text-teal`}>Listening. Say "four", "wide", "out" or "undo"</Txt>}
          {!!notice && <Note style="mt-3" weight="font-medium">{notice}</Note>}

          {locked ? (<>
            <Card style={tw`mt-4`}>
              <Txt style={tw`text-[13px] text-mute`}>On strike: <Txt style={tw`font-semibold text-fg`}>{name(st.striker)}</Txt> <Num style={tw`text-[13px] text-fg`}>{bat(st.striker)?.runs ?? 0} ({bat(st.striker)?.balls ?? 0})</Num> · Bowler: <Txt style={tw`font-semibold text-fg`}>{name(inn.bowler)}</Txt></Txt>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={tw`mt-3`} contentContainerStyle={tw`flex-row items-center gap-2`}>
                {shownOver.map((b, i) => <BallChip key={i} b={b} size={30} label={ballChipLabel(b, i + 1, false)} />)}
              </ScrollView>
            </Card>
            <Locked match={m} />
          </>) : m.status === "break" && solo ? (
            <View style={tw`mt-5`}>
              <Card style={tw`items-center p-5`}>
                <Txt style={lbl()}>Turn over</Txt>
                <Txt style={tw`mt-1.5 text-center text-[16px] font-semibold`}>{name(inn.striker)}</Txt>
                <Board style={{ fontSize: 44, lineHeight: 48, marginTop: 4 }}>{st.runs}</Board>
                <Txt style={tw`mt-1 text-center text-[14px] text-teal`}>off <Num style={tw`text-[14px] text-fg`}>{me?.balls ?? 0}</Num>, {turnEnd(m, idx)}</Txt>
                {rounds > 1 && <Txt style={tw`mt-1 text-center text-[12px] text-mute`}>Next up: round <Num style={tw`text-[12px] text-mute`}>{round}</Num> of <Num style={tw`text-[12px] text-mute`}>{rounds}</Num></Txt>}
              </Card>
              <Txt style={[lbl(), tw`mt-5 mb-2`]}>Standings</Txt>
              <Card style={tw`p-0 overflow-hidden`}><SoloTable match={m} highlight={upNext} /></Card>
              <View style={tw`mt-5`}><PrimaryButton onPress={() => setTurnOpen(true)}>{french ? "Who bats next?" : `Start ${name(upNext)}'s turn`}</PrimaryButton></View>
              {french && <Wide onPress={() => setPanel("frenchStop")} border mt>Stop, most runs wins</Wide>}
              <Wide onPress={() => undo(m.id)} icon={Undo2} color="text-teal" mt>Undo last ball</Wide>
            </View>
          ) : m.status === "break" && test ? (
            <Card style={tw`mt-5 items-center p-5`}>
              <Txt style={lbl()}>{inn.declared ? "Declared" : "Innings over"}</Txt>
              <Txt style={tw`mt-1 text-center text-[16px] font-semibold`}>{batTeam.name} <Num style={tw`text-[28px]`}>{E.inningsScore(m, idx)}</Num></Txt>
              <Txt style={tw`mt-1 text-center font-semibold text-sun`}>{status}</Txt>
              {!!capText && <Txt style={tw`mt-1 text-center text-[13px] text-mute`}>{capText.slice(3)}</Txt>}
              {notBatted.length > 0 && <Txt style={tw`mt-2 text-center text-[13px] text-mute`}>Yet to bat for {batTeam.name}: {notBatted.map((p) => p.name).join(", ")}</Txt>}
              <View style={tw`mt-5 w-full`}><PrimaryButton onPress={() => setOpeners(true)}>{`Start the ${["", "2nd", "3rd", "4th"][idx + 1]} innings`}</PrimaryButton></View>
              <Wide onPress={() => setStopping(true)} border mt>Stop the match, call it a draw</Wide>
              <Wide onPress={() => undo(m.id)} icon={Undo2} color="text-teal" mt>Undo last ball</Wide>
            </Card>
          ) : m.status === "break" ? (
            <Card style={tw`mt-5 items-center p-5`}>
              <Txt style={lbl()}>{inn.superOver ? "Super over break" : "Innings break"}</Txt>
              <Txt style={tw`mt-1 text-center text-[16px] font-semibold`}>{batTeam.name} <Num style={tw`text-[28px]`}>{st.runs}/{st.wickets}</Num></Txt>
              <Txt style={tw`mt-1 text-center text-teal`}>{fieldTeam.name} need <Num style={tw`font-bold text-sun`}>{st.runs + 1}</Num> off <Num style={tw`text-teal`}>{inn.balls ?? inn.overs * bpo}</Num> balls</Txt>
              {notBatted.length > 0 && <Txt style={tw`mt-2 text-center text-[13px] text-mute`}>Didn't get a bat: {notBatted.map((p) => p.name).join(", ")}</Txt>}
              <View style={tw`mt-5 w-full`}><PrimaryButton onPress={() => setOpeners(true)}>Start the chase</PrimaryButton></View>
              {!inn.superOver && <Wide onPress={() => setOversOpen(true)} border mt>Change overs (<Num style={tw`text-fg`}>{m.rules.overs}</Num>)</Wide>}
              <Wide onPress={() => undo(m.id)} icon={Undo2} color="text-teal" mt>Undo last ball</Wide>
            </Card>
          ) : (
            <>
              {solo ? <SoloStrip match={m} batting={inn.striker} next={upNext} /> : <Card style={[tw`${gapT}`, { paddingVertical: 2, paddingHorizontal: 14 }, fit > 0 && { paddingTop: fit === 2 ? 2 : 8, paddingBottom: fit === 2 ? 2 : 8 }]}>
                {[st.striker, st.nonStriker].map((id, i) => id ? (
                  <Press key={id} onPress={() => { if (i === 1 && !practice) swap(); }} haptic={i === 1 && !practice}
                    onLongPress={() => { if (practice) return; buzz("tap"); setRename(id); }} delayLongPress={450}
                    accessibilityLabel={i === 0 ? `${name(id)}, on strike` : `${name(id)}, tap to swap strike`} accessibilityHint="Hold to rename"
                    accessibilityActions={[{ name: "longpress", label: "Rename" }]} onAccessibilityAction={() => setRename(id)}
                    style={[tw`flex-row items-center ${fit === 2 ? "py-1" : fit ? "py-1.5" : "py-2"}`, i === 0 && { borderBottomWidth: 1, borderBottomColor: C.line }]}>
                    <View style={tw`w-3.5 items-start`}>
                      {i === 0
                        ? <View accessibilityLabel="On strike" style={tw`h-1.5 w-1.5 rounded-full bg-sun`} />
                        : <ArrowLeftRight size={10} color={C.mute} strokeWidth={2.2} />}
                    </View>
                    <Txt maxFontSizeMultiplier={capT} style={tw`flex-1 text-[15px] ${i === 0 ? "font-semibold text-fg" : "text-teal"}`} numberOfLines={1}>{name(id)}</Txt>
                    <Num maxFontSizeMultiplier={capN} style={tw`text-[18px] ${i === 0 ? "font-bold text-fg" : "text-teal"}`}>{bat(id)?.runs ?? 0}</Num>
                    <Num maxFontSizeMultiplier={capN} style={[tw`ml-1.5 text-[12px] text-mute`, { minWidth: 30, fontWeight: "500" }]}>({bat(id)?.balls ?? 0})</Num>
                    {!!bat(id)?.outs && <Txt style={tw`ml-1 text-[11px] text-out`}>out <Num style={tw`text-[11px] text-out`}>{bat(id)!.outs}</Num>×</Txt>}
                  </Press>
                ) : (
                  <View key={i} style={tw`flex-row items-center py-2.5`}>
                    <View style={tw`w-3.5`} /><Txt style={tw`text-[13px] text-mute`}>Batting alone</Txt>
                  </View>
                ))}
              </Card>}

              {pairs && <PairsStrip match={m} idx={idx} />}
              {!!guard && <Txt style={tw`mt-2 text-[12px] text-mute`}>{guard}</Txt>}

              <OverTrack fit={fit} over={shownOver} current={(thisOver.length > 0 || !shownOver.length) && !french} bpo={bpo}
                title={`${french ? "Balls" : thisOver.length || !shownOver.length ? "This over" : `Over ${overNo}`} · ${name(inn.bowler)}`}
                figures={bowler ? `${E.oversText(bowler.legal, bpo)}-${bowler.maidens}-${bowler.runs}-${bowler.wickets}` : "0.0-0-0-0"}
                umpire={ump?.name ?? null} rules={m.rules} onEdit={thisOver.length && !practice ? (i) => setEdit(overStart + eventIndex(inn.events, overStart, i)) : undefined} />

              {canDeclare && (
                <Press onPress={() => setEnding(true)} disabled={waiting}
                  style={tw`mt-3 min-h-11 w-full items-center justify-center rounded-2xl border border-line px-4`}>
                  <Txt style={tw`text-[14px] font-medium text-fg`}>Declare {batTeam.name}'s innings</Txt>
                </Press>
              )}
            </>
          )}
        </View>
      </ScrollView>

      {scoring && (
        <View style={[tw`rounded-t-[28px] border-t px-3.5 ${fit === 2 ? "pt-2" : "pt-3"}`, { backgroundColor: C.panel, borderColor: C.line, paddingBottom: Math.max(18, insets.bottom + 10) }]}>
          <View style={[tw`w-full self-center`, { maxWidth: 480 }]}>
            {/* Tools sit in the fixed panel so a tall top area can never push them out of view. */}
            <View style={tw`-mt-1 ${padB} flex-row items-center justify-between border-b border-line pb-1.5`}>
              <Tool onPress={() => redoBall(m.id)} icon={Redo2} label="Redo" disabled={!redo.length || practice} />
              {!solo && <Tool onPress={swap} icon={ArrowLeftRight} label="Swap" disabled={!st.nonStriker || practice} />}
              <Tool onPress={() => go("scorecard")} icon={ClipboardList} label="Scorecard" disabled={practice} />
              {liveSupported && <Tool onPress={() => setShare(true)} icon={Radio} label={m.live ? "Live on" : "Go live"} on={!!m.live} disabled={practice} />}
              <Tool onPress={() => setMore(true)} icon={MoreHorizontal} label="More" disabled={practice} />
            </View>
            {/* The undo strip lies over the tools row: the "This over" dots stay in view and the keypad never moves. */}
            {!!toastBody && <View style={{ position: "absolute", top: -6, left: 0, right: 0, zIndex: 5, elevation: 5 }}>{toastBody}</View>}
            {/* With only the overthrow chip, the strip takes its row so arming doesn't grow the panel. */}
            {anyArmed && !mustTouch && !m.rules.missesOut && !walls.length ? (
              <View style={tw`flex-row items-center gap-1.5`}>
                <View style={tw`flex-1`}>{strip}</View>
                <View style={tw`${padB}`}>{otChip}</View>
              </View>
            ) : (
              <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={tw`${padB}`} contentContainerStyle={{ gap: 6 }} keyboardShouldPersistTaps="handled">
              {mustTouch && <Chip on={touched} onPress={() => setTouched((v) => !v)}>Bat touched</Chip>}
              {!!m.rules.missesOut && <Chip on={missed} onPress={() => setMissed((v) => !v)} a11y="Missed">
                <Txt style={{ fontSize: 12, fontWeight: missed ? "600" : "500", color: missed ? C.ink : C.teal }}>Missed <Num style={{ fontSize: 12, color: missed ? C.ink : C.teal }}>{st.misses.get(st.striker ?? "") ?? 0}/{m.rules.missesOut}</Num></Txt>
              </Chip>}
              {walls.map((w) => (
                <Chip key={w} on={wall === w} onPress={() => setWall((x) => (x === w ? null : w))} a11y={`${K.SURFACE_NAME[w]} wall`}>
                  <Txt style={{ fontSize: 12, fontWeight: wall === w ? "600" : "500", color: wall === w ? C.ink : C.teal }}>{K.SURFACE_NAME[w]} <Num style={{ fontSize: 12, color: wall === w ? C.ink : C.teal }}>{E.wallValue(m.rules, w)}</Num></Txt>
                </Chip>
              ))}
              {crossChip}
              {otChip}
            </ScrollView>
            {strip}
              </>
            )}
            <View style={tw`${padB} flex-row gap-1.5`}>
              {(["wd", "nb", "b", "lb"] as Extra[]).map((x) => (
                <ExtraPill key={x} onPress={() => { if (gate({ t: "extra", extra: x })) setArmed(x); }} disabled={waiting || !!armed} active={armed === x}
                  mark={mark(pT?.kind === "extra" && pT.extra === x)} label={{ wd: "Wide", nb: "No ball", b: "Bye", lb: "Leg bye" }[x]} />
              ))}
              <ExtraPill onPress={() => score(5)} disabled={waiting} num flex={0} mark={mark(false)}
                label={anyArmed ? keyLabel(5) : "5"} a11y={`5, ${anyArmed ? keyLabel(5) : "Overthrow"}`} />
            </View>
            {/* The ring is a border the keypad always has, so arming never shifts the keys. */}
            <View style={[tw`-mx-1 rounded-[22px] border-2 p-0.5`, { gap: 7, borderColor: anyArmed ? C.sun : "transparent" }]}>
              <View style={{ flexDirection: "row", gap: 7 }}>
                {[0, 1, 2, 3].map((r) => <Key key={r} h={keyH} disabled={waiting} onPress={() => score(r)} label={keyLabel(r)} mark={mark(pT?.kind === "run" && pT.runs === r)} />)}
              </View>
              <View style={{ flexDirection: "row", gap: 7 }}>
                <Key h={keyH} disabled={waiting} onPress={() => score(4)} label="4" sub={anyArmed ? keyLabel(4) : undefined} a11y={`4, ${anyArmed ? keyLabel(4) : "Four"}`} kind="four" mark={mark(pT?.kind === "run" && pT.runs === 4)} />
                <Key h={keyH} disabled={waiting} onPress={() => score(6)} label="6" sub={anyArmed ? keyLabel(6) : undefined} a11y={`6, ${anyArmed ? keyLabel(6) : "Six"}`} kind="six" mark={mark(pT?.kind === "run" && pT.runs === 6)} />
                <Key h={keyH} disabled={waiting} onPress={() => { if (gate({ t: "out" })) setWicket(armed); }} label="Out" kind="out" haptic mark={mark(pT?.kind === "out")} />
                <Key h={keyH} onPress={() => { if (gate({ t: "undo" })) undo(m.id); }} label="Undo" kind="icon" haptic mark={mark(pT?.kind === "undo")} />
              </View>
            </View>
          </View>
        </View>
      )}

      {!!outFlash && <OutFlash key={outFlash} />}
      {!!toastBody && !scoring && (
        <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom + 8, alignItems: "center", paddingHorizontal: 16, zIndex: 40, elevation: 40 }}>
          {toastBody}
        </View>
      )}
      {!!milestone && <MilestoneBanner key={milestone.key} text={milestone.text} top={insets.top + 8} onDone={() => setMilestone(null)} />}
      {overCard && m.status === "done" && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: C.scrim, zIndex: 70, elevation: 70, justifyContent: "center", padding: 20 }]}>
          <Card style={[tw`w-full items-center self-center p-5`, { maxWidth: 420 }]}>
            <Txt accessibilityRole="header" style={lbl()}>Match over</Txt>
            <Txt accessibilityLiveRegion="assertive" style={tw`mt-2 text-center text-[20px] font-semibold text-fg`}>{E.result(m)?.text ?? "Match over"}</Txt>
            {!locked && (
              <View style={tw`mt-5 w-full`}>
                <Press onPress={() => undo(m.id)} accessibilityLabel="Undo last ball"
                  style={[tw`w-full flex-row items-center justify-center gap-2 rounded-2xl border px-5`, { minHeight: 60, borderColor: C.keyLine, backgroundColor: C.raised }]}>
                  <Undo2 size={22} color={C.fg} strokeWidth={2.2} />
                  <Txt style={tw`text-[17px] font-semibold text-fg`}>Undo last ball</Txt>
                </Press>
              </View>
            )}
            <Wide onPress={() => go("result")} color="text-teal" mt>See the result</Wide>
          </Card>
        </View>
      )}

      {practice && pDone && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: C.scrim, zIndex: 70, elevation: 70, justifyContent: "center", padding: 20 }]}>
          <Card style={[tw`w-full items-center self-center p-5`, { maxWidth: 420 }]}>
            <Txt accessibilityRole="header" accessibilityLiveRegion="assertive" style={tw`text-center text-[22px] font-semibold text-fg`}>{PRACTICE_DONE_TITLE}</Txt>
            <Txt style={tw`mt-2 text-center text-[14px] leading-5 text-teal`}>{PRACTICE_DONE_BODY}</Txt>
            <View style={tw`mt-5 w-full`}><PrimaryButton onPress={() => endPractice(true)}>Start a real match</PrimaryButton></View>
            <Wide onPress={() => endPractice(false)} color="text-teal" mt>Back to Home</Wide>
          </Card>
        </View>
      )}

      {!locked && m.status === "live" && (pickBowler || bowlerDue) && !retireOpen && !wagon && !didRun && rename === false && <BowlerSheet match={m} onPick={(n) => { put(n); setPickBowler(false); }}
        onUndo={E.needsBowler(m, idx) ? () => undo(m.id) : undefined}
        onClose={E.needsBowler(m, idx) ? undefined : () => setPickBowler(false)}
        onEnd={!test ? () => setEnding(true) : canDeclare ? () => setEnding(true) : undefined} endLabel={test ? "Declare instead" : solo ? "End turn instead" : undefined} />}
      {ending && <ConfirmSheet title={test ? "Declare?" : solo ? "End this turn?" : "End this innings?"} yes={test ? "Declare" : solo ? "End turn" : "End innings"} danger onClose={() => setEnding(false)}
        onYes={() => { put(E.closeInnings(m)); setPickBowler(false); useStore.setState({ redo: [] }); }}
        body={<Body>{solo
          ? <>{name(inn.striker)} finishes on <B>{st.runs}</B> off <B>{me?.balls ?? 0}</B>.{upNext || french ? "" : " That ends the match."} You can undo it.</>
          : test
          ? <>{batTeam.name} declare on <B>{st.runs}/{st.wickets}</B>. {fieldTeam.name} bat next. You can undo it.</>
          : <>{batTeam.name} finish on <B>{st.runs}/{st.wickets}</B> in <B>{E.oversText(st.legal, bpo)}</B> overs.{tgt !== null ? " That ends the match." : ""} You can undo it.</>}</Body>} />}
      {leaving && <ConfirmSheet title="Leave the match?" body="The match is saved. Open it from Home to carry on scoring." yes="Leave" onYes={() => go("home")} onClose={() => setLeaving(false)} />}
      {stopping && <ConfirmSheet title="Stop the match?" yes="Call it a draw" danger onClose={() => setStopping(false)}
        onYes={() => { put(E.stopMatch(m)); setStopping(false); setPickBowler(false); useStore.setState({ redo: [] }); }}
        body={<Body>Ends as a draw. You can undo it.</Body>} />}
      {panel === "frenchStop" && <ConfirmSheet title="Stop the game?" yes="Stop, most runs wins" danger onClose={() => setPanel(null)}
        onYes={() => { put(E.stopMatch(m)); setPickBowler(false); useStore.setState({ redo: [] }); }}
        body={<Body>French cricket goes on until you stop it. Whoever has the most runs wins. You can undo it.</Body>} />}
      {panel === "leader" && <ConfirmSheet title="Stop now?" yes="Stop, leader wins" danger onClose={() => setPanel(null)}
        onYes={() => { put(E.stopLeaderWins(m)); setPickBowler(false); useStore.setState({ redo: [] }); }}
        body={<Body>The match ends here and the side ahead on runs per ball wins. You can undo it.</Body>} />}
      {rainOpen && <RainSheet match={m} onClose={() => setRainOpen(false)} onSave={(n) => { track(EV.rain_rule); put(n); setRainOpen(false); }} />}
      {oversOpen && <OversSheet match={m} onClose={() => setOversOpen(false)} onSave={(n) => { put(n); setOversOpen(false); }} />}
      {retireOpen && <RetireSheet match={m} batter={retireFor} onClose={closeRetire} onSave={(n) => { put(n); closeRetire(); useStore.setState({ redo: [] }); }} />}
      {wicket !== false && <WicketSheet match={m} extra={wicket} preset={wicketKind} onDone={confirmWicket} onClose={() => { gate({ t: "closeWicket" }); setWicket(false); setWicketKind(null); }} />}
      {didRun && <DidRunSheet match={m} input={didRun} onClose={() => setDidRun(null)}
        onRan={(r) => { const input = { ...didRun, runs: r }; setDidRun(null); commit(input); }}
        onOut={() => { setWicketKind("didn't run"); setWicket(didRun.extra ?? null); setDidRun(null); }} />}
      {wagon && !locked && <WagonSheet box={K.boxMode(m.rules)} onSkip={() => setWagon(null)}
        onPick={(z) => { const cur = latest.current; if (cur) { track(EV.wagon_zone_set); put(K.setZone(cur, wagon.idx, wagon.evIdx, z)); } setWagon(null); }} />}
      {edit !== null && editing?.t === "ball" && (
        <EditBallSheet ball={editing} onClose={() => setEdit(null)}
          onSave={(p) => { put(E.editBall(m, idx, edit, p)); setEdit(null); }} />
      )}
      {turnOpen && (french
        ? <FrenchNextSheet match={m} onClose={() => setTurnOpen(false)} onStart={(n) => { put(n); setTurnOpen(false); useStore.setState({ redo: [] }); }} />
        : <SoloTurnSheet match={m} onClose={() => setTurnOpen(false)} onStart={(n) => { put(n); setTurnOpen(false); useStore.setState({ redo: [] }); }} />)}
      {openers && <OpenersSheet match={m} onClose={() => setOpeners(false)} onStart={(n) => { put(n); setOpeners(false); useStore.setState({ redo: [] }); }} />}
      {share && <ShareSheet match={m} onClose={() => setShare(false)} />}
      {rename !== false && <RenameSheet match={m} id={rename} onClose={() => setRename(false)} onSave={(n) => put(n)} />}
      {panel === "ot" && <OverthrowSheet value={ot} onClose={() => setPanel(null)} onPick={(n) => { setOt(n); setPanel(null); }} />}
      {panel === "rules" && <RulesSheet match={m} onClose={() => setPanel(null)} onSave={(n) => { put(n); useStore.setState({ redo: [] }); setPanel(null); }} />}
      {panel === "log" && <ChangeLogSheet match={m} onClose={() => setPanel(null)} />}
      {panel === "lost" && <BallLostSheet match={m} onClose={() => setPanel(null)} onSave={(n) => { put(n); useStore.setState({ redo: [] }); setNotice("Ball lost. Dead ball, the over carries on."); }} />}
      {panel === "penalty" && <PenaltySheet match={m} onClose={() => setPanel(null)} onSave={(n) => { put(n); useStore.setState({ redo: [] }); }} />}
      {panel === "add" && <AddPlayerSheet match={m} onClose={() => setPanel(null)} onSave={(n) => put(n)} />}
      {panel === "wrongBat" && <WrongBatterSheet match={m} onClose={() => setPanel(null)} onSave={(n) => { put(n); useStore.setState({ redo: [] }); }} />}
      {panel === "wrongBowl" && <WrongBowlerSheet match={m} onClose={() => setPanel(null)} onSave={(n) => { put(n); useStore.setState({ redo: [] }); }} />}
      {panel === "left" && <PlayerLeftSheet match={m} onClose={() => setPanel(null)}
        onSave={(n, id) => { put(n); useStore.setState({ redo: [] }); if (n.status === "live" && id === inn.bowler && !solo) setPickBowler(true); }} />}
      {panel === "turf" && <TurfSheet end={turf} onClose={() => setPanel(null)} onSet={(end) => { if (end) track(EV.turf_timer_set, { minutes: Math.round((end - Date.now()) / 60000) }); setPrefs(m.id, { turfEnd: end }); }} />}
      {more && (
        <Sheet title="Quick options" onClose={() => setMore(false)}>
          <View style={{ borderTopWidth: 1, borderTopColor: C.line }}>
            <Row onPress={closeMore(() => setPickBowler(true))}>Change bowler</Row>
            {!solo && E.replaceBatterOptions(m).length > 0 && <Row onPress={closeMore(() => setPanel("wrongBat"))}>Wrong batter picked</Row>}
            {!solo && E.replaceBowlerOptions(m).length > 0 && <Row onPress={closeMore(() => setPanel("wrongBowl"))}>Wrong bowler picked</Row>}
            {!inn.superOver && !test && !solo && <Row onPress={closeMore(() => setOversOpen(true))}>Change overs (<Num style={tw`text-[15px] text-fg`}>{inn.overs}</Num>)</Row>}
            {canRain && <Row onPress={closeMore(() => setRainOpen(true))}>{`Rain rule${m.revisedTarget ? ` (target ${m.revisedTarget})` : ""}`}</Row>}
            {!solo && <Row onPress={closeMore(() => setRetireOpen(true))}>Retire a batter</Row>}
            {!test && <Row accent onPress={closeMore(() => setEnding(true))}>{solo ? "End turn" : "End innings"}</Row>}
            {canDeclare && <Row accent onPress={closeMore(() => setEnding(true))}>Declare innings</Row>}
            {test && <Row onPress={closeMore(() => setStopping(true))}>Stop the match, call it a draw</Row>}
            {french && <Row onPress={closeMore(() => setPanel("frenchStop"))}>Stop, most runs wins</Row>}
          </View>
          <Txt style={[lbl(), tw`mt-5 mb-1`]}>Match day</Txt>
          <View style={{ borderTopWidth: 1, borderTopColor: C.line }}>
            <Row onPress={closeMore(() => setPanel("lost"))}>Ball lost</Row>
            {!solo && <Row onPress={closeMore(() => setPanel("penalty"))}>Penalty runs</Row>}
            <Row onPress={closeMore(() => setPanel("add"))}>Add a player</Row>
            <Row onPress={closeMore(() => setRename(null))}>Rename a player</Row>
            <Row onPress={closeMore(() => setPanel("left"))}>Player left</Row>
            {leader && <Row onPress={closeMore(() => setPanel("leader"))}>Stop now, leader wins</Row>}
            <Row onPress={closeMore(() => setPanel("rules"))}>Rules</Row>
            <Row onPress={closeMore(() => setPanel("log"))}>Change log</Row>
          </View>
          <Txt style={[lbl(), tw`mt-5`]}>On this phone</Txt>
          <Toggle on={!!prefs.wagon} set={(v) => { if (v) track(EV.wagon_wheel_on); setPrefs(m.id, { wagon: v }); }} label="Wagon wheel" hint="Tap where each shot went." />
          <Toggle on={!!prefs.speak} set={(v) => { if (v) track(EV.commentary_on); setPrefs(m.id, { speak: v }); }} label="Spoken commentary" hint={mic ? "Quiet while the mic is on, so it doesn't score itself." : "Says each ball out loud."} />
          <Toggle on={sound} set={(v) => { if (v) track(EV.sound_on); setSound(v); }} label="Sound effects" hint={mic ? "Quiet while the mic is on." : "A bat sound on 4 and 6, a wicket sound on Out."} />
          <Row onPress={closeMore(() => setPanel("turf"))}>{turf ? `Turf timer, ends ${new Date(turf).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Turf timer"}</Row>
        </Sheet>
      )}
    </View>
  );
}

function ShareSheet({ match: m, onClose }: { match: Match; onClose: () => void }) {
  const put = useStore((s) => s.put);
  const [copied, setCopied] = useState(false);
  const move = (extra: Partial<Match> = {}) => { track(EV.handover_start); put({ ...m, ...extra, scorer: deviceId(), handover: newMoveToken() }); onClose(); };
  const moveButton = (onPress: () => void) => <Wide onPress={onPress} border>Move scoring to another phone</Wide>;
  if (!m.live) return (
    <Sheet title="Share this match live" onClose={onClose}>
      <Txt style={tw`text-[14px] leading-5 text-teal`}>Anyone with the code or link follows every ball. Keep this app open.</Txt>
      <View style={tw`mt-4 gap-2`}>
        <PrimaryButton onPress={() => void newLiveKey().then((k) => { track(EV.live_share_start); put({ ...m, live: newCode(), ...k }); })}>Start live sharing</PrimaryButton>
        {moveButton(() => void newLiveKey().then((k) => move({ live: newCode(), ...k })))}
      </View>
    </Sheet>
  );
  const link = watchLink(m.live, m.liveFp);
  const msg = `Watch ${matchName(m)} live, ball by ball: ${link}`;
  return (
    <Sheet title="You're live" onClose={onClose}>
      <View style={tw`items-center rounded-[22px] border border-line bg-panel p-5`}>
        <Txt style={lbl()}>Match code</Txt>
        <Num selectable style={[tw`mt-1 text-[48px] text-sun`, { letterSpacing: 8, lineHeight: 56 }]}>{m.live}</Num>
        <Txt selectable style={tw`mt-1 text-center text-xs text-teal`}>{link}</Txt>
      </View>
      <View style={tw`mt-4 gap-2`}>
        <PrimaryButton onPress={() => void sendText(msg)}>Send link on WhatsApp</PrimaryButton>
        <Wide onPress={() => { void copyText(link).then(() => setCopied(true)); }} border>{copied ? "Copied" : "Copy link"}</Wide>
        {m.liveKey && moveButton(() => move())}
        <Wide onPress={() => { track(EV.live_share_stop); put({ ...m, live: undefined, liveKey: undefined, liveFp: undefined, scorer: undefined, handover: undefined }); onClose(); }} color="text-out">Stop sharing</Wide>
      </View>
    </Sheet>
  );
}

/** Shown instead of the keypad on a phone that doesn't hold the pen right now. */
function Locked({ match: m }: { match: Match }) {
  const { put, go } = useStore(useShallow((s) => ({ put: s.put, go: s.go })));
  const [copied, setCopied] = useState(false);
  const [takeBack, setTakeBack] = useState(false);
  const waiting = !!m.handover && !movedAway(m);
  const link = waiting && m.live && m.liveKey ? scoreLink(m.live, m.liveKey, m.handover!) : "";
  const text = `Take over scoring ${matchName(m)} on your phone: ${link}`;
  return (
    <Card style={tw`mt-3`}>
      {waiting ? (<>
        <Txt style={tw`text-[16px] font-semibold text-fg`}>Moving scoring to another phone</Txt>
        <Txt style={tw`mt-1 text-[14px] leading-5 text-teal`}>Scoring pauses here. Send the link to the new scorer only.</Txt>
        <Note style="mt-3">Send it only to the new scorer, not to the group. The app opens it once, but the link holds this match's scoring key.</Note>
        <View style={tw`mt-4 gap-2`}>
          <PrimaryButton onPress={() => void sendText(text)}>Send on WhatsApp</PrimaryButton>
          <Wide onPress={() => { void copyText(link).then(() => setCopied(true)); }} border>{copied ? "Copied" : "Copy link"}</Wide>
          <Wide onPress={() => put({ ...m, handover: undefined })} color="text-teal">Cancel, keep scoring here</Wide>
        </View>
      </>) : (<>
        <Txt style={tw`text-[16px] font-semibold text-fg`}>Scoring is on another phone</Txt>
        <Txt style={tw`mt-1 text-[14px] leading-5 text-teal`}>This phone follows every ball. To score here again, ask that phone to move scoring back to you.</Txt>
        <View style={tw`mt-4 gap-2`}>
          <PrimaryButton tone="navy" onPress={() => go("scorecard")}>Full scorecard</PrimaryButton>
          <Wide onPress={() => setTakeBack(true)} color="text-teal">Take scoring back</Wide>
        </View>
      </>)}
      {takeBack && <ConfirmSheet title="Take scoring back?" yes="Score on this phone" onClose={() => setTakeBack(false)}
        onYes={() => { track(EV.take_scoring_back); put({ ...m, scorer: deviceId(), handover: undefined }); setTakeBack(false); }}
        body={<Body>Only do this if the other phone can't score any more, like a dead battery. That phone will stop scoring.</Body>} />}
    </Card>
  );
}

const matchName = (m: Match) => (E.isSolo(m) ? "our gully match" : `${m.teams[0].name} vs ${m.teams[1].name}`);

/** Solo: how a finished turn ended, "out" or "not out, lost 1 life". */
function turnEnd(m: Match, idx: number) {
  const inn = m.innings[idx], st = E.replay(m, idx);
  if (st.wickets >= inn.wicketLimit) return "out";
  return st.wickets ? `not out, lost ${st.wickets} ${st.wickets === 1 ? "life" : "lives"}` : "not out";
}

/** Solo: a small outlined fact under the score, lime when the turn is nearly over, red on the last life. */
function StatChip({ icon: I, tone, children }: { icon: LucideIcon; tone: "plain" | "sun" | "out"; children: ReactNode }) {
  const line = tone === "sun" ? C.sun : tone === "out" ? C.outLine : C.line, ink = tone === "sun" ? C.sun : tone === "out" ? C.out : C.teal;
  return (
    <View style={[tw`flex-row items-center gap-1.5 rounded-full border px-3 py-1.5`, { borderColor: line, backgroundColor: tone === "out" ? C.outBg : C.panel }]}>
      <I size={14} color={ink} strokeWidth={2.2} />
      <Txt style={[tw`text-[13px] font-medium`, { color: tone === "plain" ? C.fg : ink }]}>{children}</Txt>
    </View>
  );
}

/** Solo: the top three so far and who bats next, where the two batters sit in a team match. */
function SoloStrip({ match: m, batting, next }: { match: Match; batting: string; next: string | null }) {
  const rows = E.soloStandings(m).slice(0, 3);
  return (
    <Card style={[tw`mt-3`, { paddingVertical: 2, paddingHorizontal: 14 }]}>
      <View style={tw`flex-row`}>
        {rows.map((r, i) => (
          <View key={r.id} style={[tw`flex-1 py-2.5`, i > 0 && { borderLeftWidth: 1, borderLeftColor: C.line, paddingLeft: 10 }]}>
            <View style={tw`flex-row items-center gap-1.5`}>
              {r.id === batting ? <View accessibilityLabel="Batting" style={tw`h-1.5 w-1.5 rounded-full bg-sun`} /> : <Num style={[tw`text-[11px] text-mute`, { fontWeight: "500" }]}>{i + 1}</Num>}
              <Txt style={tw`flex-1 text-[13px] ${r.id === batting ? "font-semibold text-fg" : "text-teal"}`} numberOfLines={1}>{r.name}</Txt>
            </View>
            <Num style={tw`mt-0.5 text-[18px] ${r.id === batting ? "text-fg" : "text-teal"}`}>{r.runs}</Num>
          </View>
        ))}
      </View>
      <View style={[tw`flex-row items-center py-2.5`, { borderTopWidth: 1, borderTopColor: C.line }]}>
        {next
          ? <Txt style={tw`text-[13px] text-mute`}>Up next: <Txt style={tw`font-semibold text-fg`}>{E.playerName(m, next)}</Txt></Txt>
          : <Txt style={tw`text-[13px] text-mute`}>Last turn of the match</Txt>}
      </View>
    </Card>
  );
}

function countEvents(events: Match["innings"][number]["events"], balls: number) {
  let seen = 0, i = events.length;
  while (i > 0 && seen < balls) { i--; if (events[i].t === "ball") seen++; }
  return events.length - i;
}
function eventIndex(events: Match["innings"][number]["events"], start: number, ballIdx: number) {
  let seen = -1;
  for (let i = start; i < events.length; i++) if (events[i].t === "ball" && ++seen === ballIdx) return i - start;
  return 0;
}

function extraLabel(x: Extra, r: number) {
  if (x === "wd") return r ? `Wd+${r}` : "Wd";
  if (x === "nb") return r ? `Nb+${r}` : "Nb";
  return `${r}${x === "b" ? "B" : "LB"}`;
}

/** 34dp chips plus 7dp slop make a 48dp target for fixing a ball. */
const CHIP = 34;

/** Six slots: balls bowled as chips (extras inline), the next ball outlined in lime, the rest empty. */
function OverTrack({ over, current, bpo, title, figures, umpire, rules, onEdit, fit = 0 }: {
  over: Ball[]; current: boolean; bpo: number; title: string; figures: string; umpire: string | null; rules: Match["rules"]; onEdit?: (i: number) => void; fit?: number;
}) {
  const cap = fit ? 1.15 : 1.4;
  const runs = over.reduce((n, b) => n + E.ballTotal(b, rules), 0);
  const legal = over.filter((b) => E.isLegal(b, rules)).length;
  const open = current ? Math.max(0, bpo - legal) : 0;
  return (
    <View style={tw`${fit === 2 ? "mt-2" : fit ? "mt-3" : "mt-4"}`}>
      <View style={tw`flex-row items-center justify-between gap-3`}>
        <Txt maxFontSizeMultiplier={cap} style={[lbl(), tw`flex-1`]} numberOfLines={1}>{title}</Txt>
        <Num maxFontSizeMultiplier={cap} style={[tw`text-[12px] text-teal`, { fontWeight: "500" }]}>{runs} run{runs === 1 ? "" : "s"} <Num maxFontSizeMultiplier={cap} style={[tw`text-[12px] text-mute`, { fontWeight: "500" }]}>· {figures}</Num></Num>
      </View>
      {!!umpire && <Txt style={tw`mt-1 text-[12px] text-mute`}>Umpire this over: <Txt style={tw`font-medium text-fg`}>{umpire}</Txt></Txt>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={tw`${fit === 2 ? "mt-1" : "mt-2"}`} contentContainerStyle={[tw`flex-row items-center py-1`, { gap: 7 }]}>
        {over.map((b, i) => <BallChip key={i} b={b} size={CHIP} hitSlop={7} onPress={onEdit ? () => onEdit(i) : undefined} label={ballChipLabel(b, i + 1, !!onEdit)} />)}
        {Array.from({ length: open }, (_, i) => (
          <View key={`s${i}`} style={[{ width: CHIP, height: CHIP, borderRadius: CHIP, borderWidth: 1.5 },
            i === 0 ? { borderColor: C.sun, backgroundColor: C.sunSoft, shadowColor: C.sun, shadowOpacity: 0.5, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } }
              : { borderColor: C.line }]} />
        ))}
      </ScrollView>
    </View>
  );
}

function MicButton({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityLabel="Score by voice" accessibilityState={{ checked: on }}
      style={{ width: 38, height: 38, borderRadius: 38, alignItems: "center", justifyContent: "center",
        backgroundColor: on ? C.outBg : C.sun, borderWidth: on ? 1 : 0, borderColor: C.outLine }}>
      {on ? <MicOff size={18} color={C.out} strokeWidth={2.2} /> : <Mic size={18} color={C.ink} strokeWidth={2.2} />}
      {on && <View style={tw`absolute -right-0.5 -top-0.5`}><Pulse /></View>}
    </Press>
  );
}

/** Practice: the key to tap gets a lit edge inside its own box, the rest fade. Sizes stay as they are. */
type Mark = "glow" | "dim" | undefined;

function ExtraPill({ label, onPress, active, disabled, num, flex = 1, a11y, mark }: {
  label: string; onPress: () => void; active?: boolean; disabled?: boolean; num?: boolean; flex?: number; a11y?: string; mark?: Mark;
}) {
  const color = active ? C.ink : C.teal;
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityLabel={a11y ?? label} accessibilityState={{ selected: !!active, disabled: !!disabled }}
      style={[{ flexGrow: flex, flexShrink: 1, flexBasis: "auto", minWidth: num ? 46 : 44, minHeight: 40, borderRadius: 99, borderWidth: 1, borderColor: active ? C.sun : C.keyLine, backgroundColor: active ? C.sun : C.key,
        alignItems: "center", justifyContent: "center", paddingHorizontal: 10 }, active && { opacity: 1 },
        mark === "glow" && { borderColor: C.sun, borderWidth: 2, paddingHorizontal: 9 }, mark === "dim" && !active && !disabled && { opacity: 0.4 }]}>
      {num
        ? <Num style={{ fontSize: 14, color }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.3}>{label}</Num>
        : <Txt style={{ fontSize: 13, fontWeight: active ? "600" : "500", color }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.3}>{label}</Txt>}
    </Press>
  );
}

type KeyKind = "plain" | "four" | "six" | "out" | "icon";
const keyLook = (): Record<KeyKind, { bg: string; line: string; fg: string }> => ({
  plain: { bg: C.keyFill, line: C.keyLine, fg: C.fg },
  four: { bg: C.keyFill, line: C.keyLine, fg: C.sun },
  six: { bg: C.sun, line: C.sun, fg: C.ink },
  out: { bg: C.outBg, line: C.outKeyLine, fg: C.out },
  icon: { bg: C.keyFill, line: C.keyLine, fg: C.fg },
});

/** Score keys buzz from show() once the ball is in, so the press itself stays silent. */
function Key({ label, sub, onPress, kind = "plain", haptic = false, disabled, h, a11y, mark }: {
  label: string; sub?: string; onPress: () => void; kind?: KeyKind; haptic?: boolean; disabled?: boolean; h: number; a11y?: string; mark?: Mark;
}) {
  const look = keyLook()[kind];
  return (
    <Press onPress={onPress} haptic={haptic} disabled={disabled} accessibilityLabel={a11y ?? label}
      style={[{ flex: 1, height: h, borderRadius: 18, borderWidth: 1, borderColor: look.line, backgroundColor: look.bg, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
        mark === "glow" && { borderColor: C.sun, borderWidth: 3, paddingHorizontal: 2 }, mark === "dim" && !disabled && { opacity: 0.4 }]}>
      {kind === "icon" ? <Undo2 size={22} color={look.fg} strokeWidth={2.2} />
        : kind === "out" ? <Txt style={{ fontSize: 16, fontWeight: "600", color: look.fg }}>{label}</Txt>
        : <Num adjustsFontSizeToFit numberOfLines={1} minimumFontScale={0.6} style={{ fontSize: 24, color: look.fg }}>{label}</Num>}
      {sub && <Num style={{ fontSize: 10, color: look.fg, opacity: 0.8, fontWeight: "500" }} numberOfLines={1}>{sub}</Num>}
    </Press>
  );
}

function Tool({ icon: I, label, onPress, disabled, on }: { icon: LucideIcon; label: string; onPress: () => void; disabled?: boolean; on?: boolean }) {
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityLabel={label} style={tw`min-h-11 flex-1 items-center justify-center gap-0.5`}>
      <I size={18} color={on ? C.sun : C.teal} strokeWidth={2} />
      <Txt style={tw`text-[12px] font-medium ${on ? "text-sun" : "text-teal"}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.3}>{label}</Txt>
    </Press>
  );
}

type Panel = "ot" | "rules" | "log" | "lost" | "penalty" | "add" | "left" | "turf" | "leader" | "frenchStop" | "wrongBat" | "wrongBowl";
const NO_PREFS: LivePrefs = {};

/** Hairline list row for sheets. */
function Row({ children, onPress, accent }: { children: ReactNode; onPress: () => void; accent?: boolean }) {
  return (
    <Press onPress={onPress} style={[tw`min-h-12 flex-row items-center gap-3 py-3`, { borderBottomWidth: 1, borderBottomColor: C.line }]}>
      <Txt style={tw`flex-1 text-[15px] ${accent ? "font-semibold text-sun" : "text-fg"}`}>{children}</Txt>
      <ChevronRight size={18} color={C.mute} strokeWidth={2} />
    </Press>
  );
}

/** Full-width secondary button: hairline-outlined or plain text with an optional icon. */
function Wide({ children, onPress, border, mt, icon: I, color = "text-fg" }: { children: ReactNode; onPress: () => void; border?: boolean; mt?: boolean; icon?: LucideIcon; color?: string }) {
  return (
    <Press onPress={onPress} style={tw`min-h-11 w-full flex-row items-center justify-center gap-2 rounded-2xl px-4 ${border ? "border border-line" : ""} ${mt ? "mt-2" : ""}`}>
      {I && <I size={18} color={color === "text-out" ? C.out : C.teal} strokeWidth={2.2} />}
      <Txt numberOfLines={1} style={[tw`text-[14px] font-medium ${color}`, { flexShrink: 1 }]}>{children}</Txt>
    </Press>
  );
}

const Body = ({ children }: { children: ReactNode }) => <Txt style={tw`text-[15px] leading-6 text-teal`}>{children}</Txt>;
const B = ({ children }: { children: ReactNode }) => <Num style={tw`text-[15px] text-fg`}>{children}</Num>;

/** The main score: rolls up on every change, and pops a little on a four. */
function ScoreRoll({ runs, wickets, size, pop }: { runs: number; wickets: number | null; size: number; pop: number }) {
  const t = useRef(new Animated.Value(1)).current;
  const s = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    t.setValue(0);
    Animated.timing(t, { toValue: 1, duration: 250, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [runs, wickets, t]);
  useEffect(() => {
    if (!pop) return;
    s.setValue(1);
    Animated.sequence([
      Animated.timing(s, { toValue: 1.14, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(s, { toValue: 1, speed: 14, bounciness: 8, useNativeDriver: true }),
    ]).start();
  }, [pop, s]);
  const shift = t.interpolate({ inputRange: [0, 1], outputRange: [size * 0.3, 0] });
  return (
    <Animated.View style={{ alignSelf: "flex-start", maxWidth: "100%", opacity: t, transform: [{ translateY: shift }, { scale: s }] }}>
      <Board numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ fontSize: size, lineHeight: size * 1.02 }}>{wickets === null ? runs : `${runs}/${wickets}`}</Board>
    </Animated.View>
  );
}

/** A short red wash over the screen on a wicket; never catches taps. */
function OutFlash() {
  const o = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.timing(o, { toValue: 1, duration: 80, useNativeDriver: true }),
      Animated.timing(o, { toValue: 0, duration: 380, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [o]);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.out, opacity: o.interpolate({ inputRange: [0, 1], outputRange: [0, 0.28] }), zIndex: 50, elevation: 50 }]} />;
}

/** A milestone, like a fifty or a hat-trick: a small banner up top for about 2s. It never takes taps, so scoring carries on. */
function MilestoneBanner({ text, top, onDone }: { text: string; top: number; onDone: () => void }) {
  const o = useRef(new Animated.Value(0)).current;
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const a = Animated.sequence([
      Animated.timing(o, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.delay(1700),
      Animated.timing(o, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]);
    a.start(({ finished }) => { if (finished) done.current(); });
    return () => a.stop();
  }, [o]);
  const shift = o.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] });
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", top, left: 16, right: 16, alignItems: "center", zIndex: 45, elevation: 45, opacity: o, transform: [{ translateY: shift }] }}>
      <View accessibilityLiveRegion="polite" style={[tw`flex-row items-center gap-2 rounded-full border border-sun px-4 py-2`, { backgroundColor: C.sunSoft, maxWidth: 440 }]}>
        <Star size={16} color={C.sun} strokeWidth={2.2} />
        <Txt style={tw`text-[14px] font-semibold text-fg`} numberOfLines={2} maxFontSizeMultiplier={1.3}>{text}</Txt>
      </View>
    </Animated.View>
  );
}

/** Pulsing red dot on the mic button while it listens. */
function Pulse() {
  const o = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(o, { toValue: 0.3, duration: 500, useNativeDriver: true }),
      Animated.timing(o, { toValue: 1, duration: 500, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [o]);
  return <Animated.View style={{ width: 9, height: 9, borderRadius: 9, backgroundColor: C.out, opacity: o }} />;
}
