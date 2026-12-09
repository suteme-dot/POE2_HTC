// This site's own settings, in one place. Change them here (README.ja.md explains each).
//
// The original app is "POE2 How To Craft" (AGPL-3.0). Its licence requires that this modified version
// keeps that credit and lets everyone who uses the site get its source, which is what `sourceUrl` and
// `original` are for — the footer shows both.

export const SITE = {
  /** The site's name, as the header and the page title show it. Keep index.html's <title> in step. */
  name: 'PoE2 クラフト計算（日本語版）',
  /**
   * Where the "ご意見・要望" button goes: a Google Form, say. Empty hides the button. Nothing is sent
   * from this site itself — the button only opens this page in a new tab.
   */
  feedbackUrl: '',
  /** This site's source code, which the AGPL requires every user can reach. */
  sourceUrl: 'https://github.com/suteme-dot/poe2_htc',
  /** The app this one is built from. */
  original: { name: 'POE2 How To Craft', url: 'https://github.com/Dboire9/POE2_HTC', licence: 'AGPL-3.0' },
} as const;
