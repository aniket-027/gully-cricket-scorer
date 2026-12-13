import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { applyTheme, themeMode, type ThemeMode } from "@/ui/ui";

const KEY = "gully-theme";

/** `mode` changes remount the whole app, since styles are built from the palette at render. */
export const useTheme = create<{ mode: ThemeMode }>(() => ({ mode: themeMode }));

export async function loadTheme() {
  const v = await AsyncStorage.getItem(KEY).catch(() => null);
  const mode: ThemeMode = v === "light" ? "light" : "dark";
  applyTheme(mode);
  useTheme.setState({ mode });
}

export function setTheme(mode: ThemeMode) {
  applyTheme(mode);
  useTheme.setState({ mode });
  void AsyncStorage.setItem(KEY, mode).catch(() => {});
}
