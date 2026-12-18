/** Your live GitHub Pages URL for WhatsApp share footers and image labels. */
const SITE_URL = "https://aniket-027.github.io/gully-cricket-scorer/";

export const playLink = (_source?: string) => SITE_URL;

/** Last line of every text share: a tappable link to your site on WhatsApp. */
export const playFooter = (source?: string) => `Score & view stats: ${playLink(source)}`;

/** Images can't carry a clickable link, so they show a clean label instead. */
export const PLAY_IMAGE_LINE = "Scored with Gully Cricket Scorer";
export const PLAY_SHORT_LINE = "aniket-027.github.io";
