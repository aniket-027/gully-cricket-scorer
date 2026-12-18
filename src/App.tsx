import { useEffect, useRef } from "react";
import { useStore } from "./store";
import { startAccountSync } from "./account";
import { track } from "./track";
import Home from "./screens/Home";
import Setup from "./screens/Setup";
import Live from "./screens/Live";
import Scorecard from "./screens/Scorecard";
import Result from "./screens/Result";
import { History, Stats } from "./screens/Lists";
import { Cup, Cups, NewCup } from "./screens/Cups";
import { PlayerProfile, Teams } from "./screens/Teams";
import { NewSeries, SeriesView } from "./screens/Series";
import Book from "./screens/Book";
import { decodeGroup } from "./groups";
import { InviteSheet } from "./groupsUi";

export default function App() {
  const screen = useStore((s) => s.screen);
  const loaded = useRef(false);
  useEffect(() => startAccountSync(), []);
  // The first view is already counted by gtag's own page_view on load.
  useEffect(() => {
    if (loaded.current) track("page_view", { page_title: `Scorer: ${screen}`, page_location: `${location.origin}${import.meta.env.BASE_URL}${screen}` });
    loaded.current = true;
  }, [screen]);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const inv = decodeGroup(q.get("group") ?? "");
    if (inv) { useStore.getState().setGroupInvite(inv); useStore.getState().go("teams"); history.replaceState(null, "", import.meta.env.BASE_URL); }
  }, []);
  const fallback = screen === "kitty" || screen === "watch" || screen === "join";
  return (
    <div className="mx-auto max-w-[480px]">
      {(screen === "home" || fallback) && <Home />}
      {screen === "setup" && <Setup />}
      {screen === "live" && <Live />}
      {screen === "scorecard" && <Scorecard />}
      {screen === "result" && <Result />}
      {screen === "history" && <History />}
      {screen === "stats" && <Stats />}
      {screen === "cups" && <Cups />}
      {screen === "newcup" && <NewCup />}
      {screen === "cup" && <Cup />}
      {screen === "teams" && <Teams />}
      {screen === "player" && <PlayerProfile />}
      {screen === "series" && <SeriesView />}
      {screen === "newseries" && <NewSeries />}
      {screen === "book" && <Book />}
      <InviteSheet />
    </div>
  );
}
