/* Dan Sells Finder config. Public values only.
   PREVIEW true: nothing leaves the browser. The enquiry form does not post, saved searches stay on this device,
   and no profile, alert or lead is written anywhere. Set false only at go live, once Dan has said yes. */
window.DS_FINDER = {
  PREVIEW: true,
  NAME: 'Dan Sells Finder',
  DAN_WA: '447827138197',
  /* Cal.com: the existing Cal.com events have the dealership site in their address, which public pages must not show.
     Empty = the Book a call button asks for a call on WhatsApp instead. Put a neutral event here (for example
     https://cal.com/dansells/call) once one exists. */
  CAL_URL: '',
  FORMSPREE: 'https://formspree.io/f/xqewleog',
  /* Where the stock files come from. '..' = this site (same origin). A preview served anywhere else can point at
     https://dan-sells.co.uk to read the live files (they are public and allow cross origin reads). */
  DATA_BASE: '..',
  /* the same Supabase project SwipeToDrive uses (public values, see swipe-drive/config.js) */
  SUPABASE_URL: 'https://dexqyqrbelmdjdhxaboq.supabase.co',
  /* true once funnel-lead accepts source 'dan-sells-finder' with the finder consent wording (TRACKER-BACKEND.md step 1) */
  FINDER_SOURCE_READY: false,
  HOME: { name: 'Sidcup', lat: 51.4263, lon: 0.1037 }
};
