import { AdEventType, InterstitialAd, TestIds } from "react-native-google-mobile-ads";

// Test unit until EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID is set.
const UNIT = process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID || TestIds.INTERSTITIAL;
const EVERY = 2;              // one interstitial per this many match summaries closed
const GAP_MS = 3 * 60 * 1000; // and never closer together than this

let ad: InterstitialAd | null = null, ready = false, closed = 0, last = 0;

function load() {
  ready = false;
  ad = InterstitialAd.createForAdRequest(UNIT, { requestNonPersonalizedAdsOnly: true });
  ad.addAdEventListener(AdEventType.LOADED, () => { ready = true; });
  ad.addAdEventListener(AdEventType.CLOSED, load);
  ad.addAdEventListener(AdEventType.ERROR, () => { ready = false; });
  ad.load();
}

/** Start fetching the next interstitial; call once at app start. */
export function warmInterstitial() { if (!ad) load(); }

/** Call when the user leaves a match summary. Shows at most one ad per EVERY exits and per GAP_MS. */
export function interstitialOnExit() {
  closed++;
  if (!ad || !ready || closed % EVERY || Date.now() - last < GAP_MS) return;
  last = Date.now();
  ready = false;
  try { void ad.show(); } catch { /* ad expired or not loaded */ }
}
