/* Dan Sells Finder config. Public values only.
   PREVIEW true: nothing leaves the browser. The enquiry form does not post, saved searches stay on this device,
   and no profile, alert or lead is written anywhere. Set false only at go live, once Dan has said yes. */
window.DS_FINDER = {
  PREVIEW: false,
  NAME: 'Dan Sells Finder',
  DAN_WA: '447827138197',
  /* Book a call opens WhatsApp with a call request (Dan, 1 Dec 2026). No booking page link on the finder. */
  FORMSPREE: 'https://formspree.io/f/xqewleog',
  /* Where the stock files come from. '..' = this site (same origin). A preview served anywhere else can point at
     https://dan-sells.co.uk to read the live files (they are public and allow cross origin reads). */
  DATA_BASE: '..',
  /* the same Supabase project SwipeToDrive uses (public values, see swipe-drive/config.js) */
  SUPABASE_URL: 'https://dexqyqrbelmdjdhxaboq.supabase.co',
  /* true once funnel-lead accepts source 'dan-sells-finder' with the finder consent wording (TRACKER-BACKEND.md step 1) */
  FINDER_SOURCE_READY: true,
  HOME: { name: 'Sidcup', lat: 51.4263, lon: 0.1037 }
};
