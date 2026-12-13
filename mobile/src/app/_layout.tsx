import "@/lib/polyfills";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Stack, useNavigationContainerRef } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useFonts } from "expo-font";
// Per-weight imports: the package index requires all 18 weights, which all ship in the APK.
import { Poppins_400Regular } from "@expo-google-fonts/poppins/400Regular";
import { Poppins_500Medium } from "@expo-google-fonts/poppins/500Medium";
import { Poppins_600SemiBold } from "@expo-google-fonts/poppins/600SemiBold";
import { Poppins_700Bold } from "@expo-google-fonts/poppins/700Bold";
import { Poppins_800ExtraBold } from "@expo-google-fonts/poppins/800ExtraBold";
import { useStore } from "@/lib/store";
import { navigate, screenOf, setNavRef, stackNames } from "@/lib/nav";
import { initDevice } from "@/lib/device";
import { trackScreen } from "@/lib/track";
import { initCrash } from "@/lib/crash";
import mobileAds from "react-native-google-mobile-ads";
import { warmInterstitial } from "@/lib/ads";
import { startAccountSync } from "@/lib/account";
import { liveSupported, publish } from "@/lib/live";
import { linkOpened } from "@/lib/links";
import { ShareHost } from "@/ui/ShareHost";
import { Onboarding } from "@/ui/Onboarding";
import { InviteSheet } from "@/screens/groups";
import { C } from "@/ui/ui";
import { loadTheme, useTheme } from "@/lib/theme";
import { dropPractice } from "@shared/practice";

// A practice over left behind by a closed app is cleared before anything shows it.
function clearPractice() {
  const s = useStore.getState(), kept = dropPractice(s.matches);
  if (kept === s.matches) return;
  const gone = !kept.some((m) => m.id === s.viewId);
  useStore.setState({ matches: kept, ...(gone && ["live", "scorecard", "result"].includes(s.screen) ? { screen: "home" as const, viewId: null } : {}) });
}

void SplashScreen.preventAutoHideAsync();
initCrash();

// Keeps one broadcast channel open per match that is being shared, and pushes every change.
function LivePublisher() {
  const matches = useStore((s) => s.matches);
  const pubs = useRef(new Map<string, ReturnType<typeof publish>>());
  useEffect(() => {
    const want = new Map(matches.filter((m) => m.live).map((m) => [m.live!, m.id]));
    for (const [code, p] of pubs.current) if (!want.has(code)) { p.stop(); pubs.current.delete(code); }
    for (const [code, id] of want) {
      const p = pubs.current.get(code);
      if (p) p.push();
      else {
        const find = () => useStore.getState().matches.find((m) => m.id === id);
        pubs.current.set(code, publish(code, find, (remote) => {
          const cur = find();
          if (cur) useStore.getState().adopt({ ...remote, id: cur.id, cup: cur.cup, live: cur.live, liveKey: cur.liveKey, liveFp: cur.liveFp });
        }));
      }
    }
  }, [matches]);
  useEffect(() => () => { for (const p of pubs.current.values()) p.stop(); pubs.current.clear(); }, []);
  return null;
}

// A corrupt or unreadable saved state never fires onFinishHydration, so don't wait on it forever.
const hydrated = () => new Promise<void>((done) => {
  if (useStore.persist.hasHydrated()) return done();
  const off = useStore.persist.onFinishHydration(() => { off(); done(); });
  setTimeout(() => { off(); done(); }, 4000);
});

export default function Root() {
  const [fonts] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, Poppins_800ExtraBold });
  const [ready, setReady] = useState(false);
  const resume = useRef<ReturnType<typeof useStore.getState>["screen"]>("home");
  const nav = useNavigationContainerRef();
  const mode = useTheme((s) => s.mode);

  useEffect(() => {
    void Promise.all([initDevice(), hydrated(), loadTheme()]).then(() => { clearPractice(); resume.current = useStore.getState().screen; setReady(true); });
  }, []);
  useEffect(() => { setNavRef(nav); }, [nav]);
  useEffect(() => { void mobileAds().initialize().then(warmInterstitial).catch(() => {}); }, []);
  useEffect(() => (ready ? startAccountSync() : undefined), [ready]);

  // Mirror the top route into the store, which screens read for the tab bar and resume-on-reopen.
  useEffect(() => nav.addListener("state", () => {
    const names = stackNames(nav.getRootState() as Parameters<typeof stackNames>[0]);
    const top = names[names.length - 1];
    if (top) { useStore.setState({ screen: screenOf(top) }); trackScreen(screenOf(top)); }
  }), [nav]);

  useEffect(() => {
    if (!ready || !fonts) return;
    void SplashScreen.hideAsync();
    // Let the navigator mount before moving it. Share links are routed by +native-intent.
    const t = setTimeout(() => { if (!linkOpened() && resume.current !== "home") navigate(resume.current); }, 50);
    return () => clearTimeout(t);
  }, [ready, fonts]);

  if (!ready || !fonts) return <View style={{ flex: 1, backgroundColor: C.cream }} />;
  return (
    <GestureHandlerRootView key={mode} style={{ flex: 1, backgroundColor: C.cream }}>
      <SafeAreaProvider>
        <StatusBar style={mode === "light" ? "dark" : "light"} />
        {/* Covered screens (Home under Live) would otherwise re-run their stats on every ball. */}
        <Stack screenOptions={{ headerShown: false, freezeOnBlur: true, animation: "slide_from_right", animationDuration: 320, contentStyle: { backgroundColor: C.cream } }}>
          {["cups", "teams", "stats"].map((n) => <Stack.Screen key={n} name={n} options={{ animation: "fade", animationDuration: 220 }} />)}
          {["setup", "newcup", "newseries", "join"].map((n) => <Stack.Screen key={n} name={n} options={{ animation: "fade_from_bottom", animationDuration: 320 }} />)}
        </Stack>
        {liveSupported && <LivePublisher />}
        <ShareHost />
        <Onboarding />
        <InviteSheet />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
