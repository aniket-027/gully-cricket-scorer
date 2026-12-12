/** The Play listing, tagged with where the visitor came from so Play Console can show which shares bring installs. */
export const playLink = (source: string) =>
  `https://play.google.com/store/apps/details?id=com.sahilchalke.gullyscorer&referrer=utm_source%3D${encodeURIComponent(source)}%26utm_medium%3Dshare`;

/** Last line of every text share: a tappable install link on WhatsApp. */
export const playFooter = (source: string) => `Score your own match free: ${playLink(source)}`;

/** Images can't carry a link, so they name the app and where to find it. */
export const PLAY_IMAGE_LINE = "Scored with Gully Cricket Scorer, free on Google Play";
export const PLAY_SHORT_LINE = "Free on Google Play";
