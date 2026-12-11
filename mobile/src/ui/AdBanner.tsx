import { useState } from "react";
import { View } from "react-native";
import { BannerAd, BannerAdSize, TestIds } from "react-native-google-mobile-ads";

// Test unit until EXPO_PUBLIC_ADMOB_BANNER_ID is set. Never place this on the live scoring screen.
// Each placement may have its own unit for per-screen reporting; Expo inlines only literal env names.
const BASE = process.env.EXPO_PUBLIC_ADMOB_BANNER_ID || TestIds.ADAPTIVE_BANNER;
const UNITS = {
  home: process.env.EXPO_PUBLIC_ADMOB_BANNER_HOME_ID || BASE,
  lists: process.env.EXPO_PUBLIC_ADMOB_BANNER_LISTS_ID || BASE,
  result: process.env.EXPO_PUBLIC_ADMOB_BANNER_RESULT_ID || BASE,
  teams: process.env.EXPO_PUBLIC_ADMOB_BANNER_TEAMS_ID || BASE,
  profile: process.env.EXPO_PUBLIC_ADMOB_BANNER_PROFILE_ID || BASE,
};

/** One adaptive banner in the same spots as the web app's AdBox; collapses if no ad loads. */
export function AdBanner({ slot = "home" }: { slot?: keyof typeof UNITS }) {
  const [shown, setShown] = useState(true);
  const [width, setWidth] = useState(0);
  if (!shown) return null;
  // Adaptive banners default to the device width, which overflows padded pages, so size to the slot.
  return (
    <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ alignSelf: "stretch", alignItems: "center", marginVertical: 12, borderRadius: 16, overflow: "hidden" }}>
      {width > 0 && (
        <BannerAd unitId={UNITS[slot]} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} width={width}
          requestOptions={{ requestNonPersonalizedAdsOnly: true }} onAdFailedToLoad={() => setShown(false)} />
      )}
    </View>
  );
}
