/* reception-rota.js - who covers the showroom (reception desk or the desk by the
 * halo) each shift. Pure functions, so the scheduled job (scripts/reception-mail.js),
 * the browser page (reception.html) and scripts/test-reception.js run the same rules.
 *
 * Rules (Dan):
 *   - sales executives only, so the handover team (Chloe and Molly) are never
 *     put on reception; anyone off, on holiday or away is left out, using the
 *     shift calendar's own availability (ShiftRota.staffOn);
 *   - three shifts across the day, two people on each (Dan, 17 November 2026).
 *     Each shift is two seats with their own id (am and am2, mid and mid2,
 *     pm and pm2), so everything that works per shift (the cover email, I
 *     cannot cover, take, assign, nudge, the history) works per seat unchanged;
 *   - nobody sits in both seats of one shift. A double shift is allowed only
 *     with a gap between the two (morning and afternoon, never back to back),
 *     and only when nobody free is on no shift yet;
 *   - fair: people with fewest recent reception shifts first, then people who
 *     have not already covered a shift today, so one person does not get the
 *     whole day when someone else is free;
 *   - a person who says they cannot cover is taken off that shift and the next
 *     fair person is put on, with the reason going to the managers;
 *   - each shift has two locations: place 1 is HALO, place 2 is Reception.
 *     A shift with only one person on, in either place, is HALO.
 *
 * Shift hours are a guess until Dan confirms them: see SHIFTS below.
 */
(function (root) {
  'use strict';

  /* three shifts a day. Times are local (UK). Dan to confirm. */
  var BASE = {
    weekday: [
      { id: 'am', from: '09:00', to: '12:00' },
      { id: 'mid', from: '12:00', to: '15:00' },
      { id: 'pm', from: '15:00', to: '18:00' }
    ],
    sat: [
      { id: 'am', from: '09:00', to: '12:00' },
      { id: 'mid', from: '12:00', to: '14:00' },
      { id: 'pm', from: '14:00', to: '17:00' }
    ]
  };
  /* people on each shift. The first seat keeps the shift's own id, so days
     planned before 17 November (one person a shift) still read the same. */
  var SEATS = 2;
  function seated(list) {
    var out = [];
    list.forEach(function (s) {
      for (var i = 1; i <= SEATS; i++) out.push({ id: i === 1 ? s.id : s.id + i, from: s.from, to: s.to, base: s.id, seat: i });
    });
    return out;
  }
  var SHIFTS = { weekday: seated(BASE.weekday), sat: seated(BASE.sat) };
  /* two seats at the same time (the same shift) */
  function sameTime(a, b) { return minsOf(a.from) < minsOf(b.to) && minsOf(b.from) < minsOf(a.to); }
  /* place 1 covers HALO, place 2 covers Reception. A lone person on the shift is always at HALO. */
  var LOCATIONS = { 1: 'HALO', 2: 'Reception' };
  function isHeld(row) {
    return !!(row && row.personId && (row.status === 'assigned' || row.status === 'covering'));
  }
  function heldCount(day, shifts, s, upcoming) {
    upcoming = upcoming || {};
    return shifts.filter(function (x) { return sameTime(x, s); }).filter(function (x) {
      if (upcoming[x.id]) return true;
      return isHeld((day || {})[x.id]);
    }).length;
  }
  function locationOf(seat, opts) {
    opts = opts || {};
    if (opts.alone) return LOCATIONS[1];
    return LOCATIONS[seat] || LOCATIONS[1];
  }
  /* too close for one person to do both: the same time, or back to back with no gap */
  function tooClose(a, b) { return minsOf(a.from) <= minsOf(b.to) && minsOf(b.from) <= minsOf(a.to); }
  var REASONS = {
    cannot: 'I cannot cover right now',
    notin: 'I am not in today',
    offsite: 'I am off site',
    customer: "I'm with a customer now, cannot cover",
    other: 'Other'
  };
  /* why a cover segment is on the history record */
  var COVER_REASONS = {
    planned: 'planned',
    took_over: 'took over',
    reallocated: 'reallocated',
    handed_back: 'handed back'
  };
  var NEVER = ['chloe', 'molly']; /* handover team, not sales executives */
  /* appointments: the booking feed gives a start time only, so each one is taken as this long */
  var APPT_MINS = 120;
  /* the feed's first names to team ids */
  var APPT_NAMES = { Carl: 'carl', Clive: 'clive', Daniel: 'dan', Danny: 'danny', Mon: 'mon', Tomiwa: 'tomi', Karis: 'karis', Patryk: 'patryk' };

  function shiftsFor(dow) {
    /* dow: 1 Monday .. 6 Saturday, 0 Sunday (closed, no shifts), or the three letter name the lockup
       calendar gives ('mon'..'sun'). The names were not read before, so Saturday got weekday hours. */
    var NUM = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
    if (typeof dow === 'string') dow = NUM.hasOwnProperty(dow.toLowerCase()) ? NUM[dow.toLowerCase()] : dow;
    if (dow === 0) return [];
    return dow === 6 ? SHIFTS.sat : SHIFTS.weekday;
  }

  /* the pool for a day: available sales people, minus the handover team and
     anyone the config excludes, in team order */
  function poolFor(available, team, exclude, date) {
    var skip = (exclude || []).concat(NEVER);
    var LR = (typeof LockupRota !== 'undefined' ? LockupRota : (typeof require === 'function' ? require('./lockup-rota.js') : null));
    return (available || []).filter(function (id) {
      if (skip.indexOf(id) >= 0) return false;
      if (LR && LR.coverReady && !LR.coverReady(id, date, team)) return false;
      return true;
    })
      .sort(function (a, b) {
        var ta = (team && team[a]) || {}, tb = (team && team[b]) || {};
        return ((ta.order || 0) - (tb.order || 0)) || (a < b ? -1 : 1);
      });
  }

  /* plan one day.
     opts = { shifts, available, team, exclude, history, declined, existing }
       shifts    the day's shifts (shiftsFor)
       available ids on the sales team that day (ShiftRota.staffOn)
       history   { id: reception shifts in the last 30 days }
       declined  { shiftId: [ids who said they cannot cover that shift] }
       existing  { shiftId: id } already put on and still standing; these are kept
     returns { assignments: { shiftId: id|null }, short: [shiftId] } */
  /* who held two or more seats on the most recent earlier day with a plan, within the last
     three days (so Saturday counts for Monday, Sunday being closed). all = reception/<date>/<seat>. */
  function doubledBefore(all, date) {
    var prev = Object.keys(all || {}).filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d) && d < date; }).sort().pop();
    if (!prev) return [];
    var gap = (Date.parse(date + 'T12:00:00Z') - Date.parse(prev + 'T12:00:00Z')) / 864e5;
    if (gap > 3) return [];
    var n = {};
    Object.keys(all[prev] || {}).forEach(function (k) {
      if (k.charAt(0) === '_') return;
      var p = all[prev][k] && all[prev][k].personId;
      if (p) n[p] = (n[p] || 0) + 1;
    });
    return Object.keys(n).filter(function (p) { return n[p] >= 2; }).sort();
  }

  function planDay(opts) {
    var shifts = opts.shifts || [], pool = poolFor(opts.available, opts.team, opts.exclude, opts.date);
    var hist = opts.history || {}, declined = opts.declined || {}, existing = opts.existing || {}, busy = opts.busy || {};
    /* who did two shifts on the last working day (Dan, 25 November 2026: "try and avoid giving people double
       shifts 2 days in a row"). Only ever a preference: they go behind anyone else for a SECOND shift today,
       never for a first, and never at the cost of an empty seat. */
    var dbl = {}; (opts.doubledBefore || []).forEach(function (id) { dbl[id] = 1; });
    var out = {}, short = [], today = {}, skip = opts.skip || [];
    var byId = {}; shifts.forEach(function (s) { byId[s.id] = s; });
    /* is this person on a seat too close to s (same shift, or back to back) */
    var near = function (id, s) { return Object.keys(out).some(function (k) { return out[k] === id && k !== s.id && byId[k] && tooClose(byId[k], s); }); };
    /* keep standing assignments as they are */
    shifts.forEach(function (s) { if (existing[s.id] && pool.indexOf(existing[s.id]) >= 0) { out[s.id] = existing[s.id]; today[existing[s.id]] = (today[existing[s.id]] || 0) + 1; } });
    shifts.forEach(function (s) {
      if (out[s.id] || skip.indexOf(s.id) >= 0) return;
      var no = declined[s.id] || [];
      var free = function (id) { return no.indexOf(id) < 0 && !clashes(busy, id, s); };
      /* a second shift only with a gap: never both seats of one shift, never back to back.
         Fewest shifts today sorts first, so a double only happens when nobody else is free. */
      var cand = pool.filter(function (id) { return free(id) && !near(id, s); });
      var pairable = shifts.some(function (o) { return o.id !== s.id && !sameTime(o, s) && !tooClose(o, s); });
      if (!cand.length) { out[s.id] = null; short.push(s.id); return; }
      cand.sort(function (a, b) {
        /* a first shift in a seat that could become half of a double (morning or afternoon) also goes to
           somebody else first, so they land on midday, which touches both and can never be doubled */
        var ra = dbl[a] && ((today[a] || 0) > 0 || pairable) ? 1 : 0, rb = dbl[b] && ((today[b] || 0) > 0 || pairable) ? 1 : 0;
        return ((today[a] || 0) - (today[b] || 0)) || (ra - rb) || ((hist[a] || 0) - (hist[b] || 0)) || (pool.indexOf(a) - pool.indexOf(b));
      });
      out[s.id] = cand[0];
      today[cand[0]] = (today[cand[0]] || 0) + 1;
    });
    return { assignments: out, short: short };
  }

  /* reasons that are not a why on their own: the person must add words (Dan, 17 November 2026:
     "if someone cannot cover they need to say why"). The other three name the reason themselves. */
  function needsWords(kind) { return kind === 'cannot' || kind === 'other'; }

  /* what a covering person can answer, and what it does to the day */
  function answer(kind, reason) {
    if (kind === 'covering') return { status: 'covering', reassign: false };
    if (!REASONS[kind]) return null;
    var r = String(reason || '').trim(); /* the words are kept for every reason, not only Other */
    if (needsWords(kind) && !r) return null; /* "I cannot cover right now" and Other must say why */
    return { status: 'declined', reassign: true, reason: REASONS[kind], reasonText: r.slice(0, 500) };
  }

  /* deep link into reception.html for one shift action (covering / cannot / here / away) */
  var SITE = 'https://dan-sells.co.uk/reception.html';
  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function coverPageUrl(opts) {
    opts = opts || {};
    var q = [];
    if (TEST_ONLY || opts.test) q.push('test=1');
    if (opts.date) q.push('date=' + encodeURIComponent(opts.date));
    if (opts.shift) q.push('shift=' + encodeURIComponent(opts.shift));
    if (opts.action) q.push('action=' + encodeURIComponent(opts.action));
    return SITE + (q.length ? '?' + q.join('&') : '');
  }
  function mailBtn(href, label, kind) {
    var base = 'display:block;text-align:center;text-decoration:none;font-weight:800;padding:14px;border-radius:12px;font-size:17px;';
    var style = kind === 'danger'
      ? base + 'background:#fff;color:#c0392b;border:2px solid #c0392b;margin-top:10px'
      : base + 'background:#4d94d8;color:#fff;border:0';
    return '<a href="' + escHtml(href) + '" style="' + style + '">' + escHtml(label) + '</a>';
  }

  /* a personal link (Dan, 17 November 2026): no sign in, one person, one seat, one day.
     The token is minted by the job (scripts/reception-mail.js) and only ever travels on
     the private email queue, never anywhere world readable. */
  var LINK_SITE = 'https://dan-sells.co.uk/cover.html';
  var TOKEN_RE = /^[A-Za-z0-9_-]{24,64}$/;
  function linkUrl(token, action, test) {
    return LINK_SITE + '?t=' + encodeURIComponent(token) + (action ? '&a=' + encodeURIComponent(action) : '') + (test ? '&test=1' : '');
  }
  /* the tap links for an email: the personal link when there is one, else the signed in page */
  function tapLinks(shift, opts) {
    opts = opts || {};
    if (opts.token) return { covering: linkUrl(opts.token, 'covering', opts.test), cannot: linkUrl(opts.token, 'cannot', opts.test), open: linkUrl(opts.token, '', opts.test) };
    return {
      covering: coverPageUrl({ date: opts.date, shift: shift.id, action: 'covering' }),
      cannot: coverPageUrl({ date: opts.date, shift: shift.id, action: 'cannot' }),
      open: coverPageUrl({ date: opts.date, shift: shift.id })
    };
  }

  /* the wording of the cover email, as Dan asked: "you are on showroom cover,
     please cover showroom until ##:##". opts.date makes the tap links open that day. */
  function coverEmail(name, shift, opts) {
    opts = opts || {};
    var L = tapLinks(shift, opts);
    var covering = L.covering, cannot = L.cannot, open = L.open;
    var loc = locationOf(shift.seat, opts);
    var subject = 'Showroom cover at ' + loc + ', ' + shift.from + ' to ' + shift.to;
    var text = 'Hi ' + name + ',\n\nYou are on showroom cover at ' + loc + '. Please cover showroom until ' + shift.to + '.\n\n' +
      'I am covering:\n' + covering + '\n\n' +
      'I cannot cover:\n' + cannot + '\n\n' +
      'Open showroom cover:\n' + open;
    var html = '<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;color:#12263a">' +
      '<div style="background:#0b1220;color:#fff;border-radius:14px 14px 0 0;padding:18px 20px;font-size:18px;font-weight:800">Showroom cover at ' + escHtml(loc) + ', ' + escHtml(shift.from) + ' to ' + escHtml(shift.to) + '</div>' +
      '<div style="border:1px solid #d9e3ee;border-top:0;border-radius:0 0 14px 14px;padding:20px">' +
      '<p style="margin:0 0 12px">Hi ' + escHtml(name) + ',</p>' +
      '<p style="margin:0 0 16px">You are on showroom cover at ' + escHtml(loc) + '. Please cover showroom until ' + escHtml(shift.to) + '.</p>' +
      mailBtn(covering, 'I am covering', 'primary') +
      mailBtn(cannot, 'I cannot cover', 'danger') +
      '<p style="color:#6b7a8c;font-size:12px;margin:16px 0 0">Hedin BMW Ruxley showroom cover</p></div></div>';
    return { subject: subject, text: text, html: html, coveringUrl: covering, cannotUrl: cannot };
  }

  /* every 15 minutes until they answer (Dan, 17 November 2026: "up the ante"). n is the
     reminder number; from the third the managers are copied in on a separate note. */
  function nagEmail(name, shift, opts) {
    opts = opts || {};
    var L = tapLinks(shift, opts), n = opts.n || 1;
    var loc = locationOf(shift.seat, opts);
    var subject = (n >= 3 ? 'Still waiting: ' : 'Reminder: ') + 'are you covering the showroom at ' + loc + ', ' + shift.from + ' to ' + shift.to + '?';
    var line = n >= 3
      ? 'Hi ' + name + ', this is reminder ' + n + '. You still have not said whether you are covering the showroom at ' + loc + ' until ' + shift.to + ', and the managers have been told.'
      : 'Hi ' + name + ', you are on showroom cover at ' + loc + ' until ' + shift.to + ' and have not confirmed yet.';
    var ask = 'Please tap one of these now. You will get this every 15 minutes until you do.';
    var text = line + '\n\n' + ask + '\n\nI am covering:\n' + L.covering + '\n\nI cannot cover:\n' + L.cannot;
    var html = '<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;color:#12263a">' +
      '<div style="background:' + (n >= 3 ? '#8a1c12' : '#0b1220') + ';color:#fff;border-radius:14px 14px 0 0;padding:18px 20px;font-size:18px;font-weight:800">' + escHtml(subject) + '</div>' +
      '<div style="border:1px solid #d9e3ee;border-top:0;border-radius:0 0 14px 14px;padding:20px">' +
      '<p style="margin:0 0 12px">' + escHtml(line) + '</p>' +
      '<p style="margin:0 0 16px">' + escHtml(ask) + '</p>' +
      mailBtn(L.covering, 'I am covering', 'primary') +
      mailBtn(L.cannot, 'I cannot cover', 'danger') +
      '<p style="color:#6b7a8c;font-size:12px;margin:16px 0 0">Hedin BMW Ruxley showroom cover. No sign in needed: this link is yours alone.</p></div></div>';
    return { subject: subject, text: text, html: html };
  }
  /* the managers' email at the start of each shift (Dan, 17 November 2026): who should be on,
     whether each has confirmed, and a one tap Nudge for each person on, with no sign in.
     rows: [{ seat, name, state: covering|assigned|declined|open|short|absent, nudgeUrl? }] */
  var STATE_WORDS = {
    covering: 'Confirmed, covering', assigned: 'Not confirmed yet', absent: 'Nudged, not answered yet',
    declined: 'Cannot cover, being replaced', open: 'Nobody yet, being filled', short: 'Nobody free, please choose someone'
  };
  function startEmail(shift, rows, opts) {
    opts = opts || {};
    var on = rows.filter(function (r) { return r.name && (r.state === 'covering' || r.state === 'assigned' || r.state === 'absent'); });
    var ok = rows.filter(function (r) { return r.state === 'covering'; }).length;
    var subject = 'Showroom ' + shift.from + ' to ' + shift.to + ': ' + (on.length ? on.map(function (r) { return r.name; }).join(' and ') : 'nobody on') + (ok === rows.length ? '' : ' (' + ok + ' of ' + rows.length + ' confirmed)');
    var lines = ['Showroom cover ' + shift.from + ' to ' + shift.to + ' starts now. Who should be in the showroom:', ''];
    function placeOf(r, i) {
      var seat = r.seatNum || (i + 1);
      var loc = locationOf(seat, { alone: !!(r.name) && on.length <= 1 });
      return 'Place ' + seat + ', ' + loc;
    }
    rows.forEach(function (r, i) {
      lines.push(placeOf(r, i) + ': ' + (r.name || 'Nobody') + ', ' + (STATE_WORDS[r.state] || r.state) + '.');
      if (r.nudgeUrl) lines.push('Not in the showroom? Nudge ' + r.name + ': ' + r.nudgeUrl);
    });
    lines.push('', 'Open showroom cover: ' + PAGE_URL);
    var rowHtml = rows.map(function (r, i) {
      var tone = r.state === 'covering' ? '#2ea56a' : (r.state === 'assigned' || r.state === 'absent') ? '#c98a00' : '#c0392b';
      return '<div style="border:1px solid #d9e3ee;border-left:6px solid ' + tone + ';border-radius:12px;padding:14px;margin:0 0 12px">' +
        '<div style="font-size:13px;color:#6b7a8c">' + escHtml(placeOf(r, i)) + '</div>' +
        '<div style="font-size:18px;font-weight:800;margin:2px 0">' + escHtml(r.name || 'Nobody') + '</div>' +
        '<div style="font-size:15px;color:' + tone + ';font-weight:700">' + escHtml(STATE_WORDS[r.state] || r.state) + '</div>' +
        (r.nudgeUrl ? '<div style="margin-top:10px">' + mailBtn(r.nudgeUrl, 'Nudge ' + r.name + ', not in the showroom', 'danger') + '</div>' : '') +
        '</div>';
    }).join('');
    var html = '<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;color:#12263a">' +
      '<div style="background:#0b1220;color:#fff;border-radius:14px 14px 0 0;padding:18px 20px;font-size:18px;font-weight:800">Showroom ' + escHtml(shift.from) + ' to ' + escHtml(shift.to) + ' starts now</div>' +
      '<div style="border:1px solid #d9e3ee;border-top:0;border-radius:0 0 14px 14px;padding:20px">' +
      '<p style="margin:0 0 14px">Who should be in the showroom. If someone is not there, tap Nudge: they get a Where are you? email straight away, with no sign in for you or for them.</p>' +
      rowHtml + mailBtn(PAGE_URL, 'Open showroom cover', 'primary') +
      '<p style="color:#6b7a8c;font-size:12px;margin:16px 0 0">Hedin BMW Ruxley showroom cover. The Nudge links are for managers only, please do not forward.</p></div></div>';
    return { subject: subject, text: lines.join('\n'), html: html };
  }
  function unconfirmedNote(name, shift, mins, opts) {
    opts = opts || {};
    var loc = locationOf(shift.seat, opts);
    var line = name + ' has not confirmed showroom cover at ' + loc + ', ' + shift.from + ' to ' + shift.to + ' after ' + mins + ' minutes of reminders. They are still being asked every 15 minutes.';
    return { subject: name + ' has not confirmed showroom cover at ' + loc + ', ' + shift.from + ' to ' + shift.to, text: line };
  }

  /* "where are you" nudge: tap I am here, or say you cannot be in */
  function absentEmail(name, shift, opts) {
    opts = opts || {};
    /* with a personal link: I am here, or the cannot cover reasons, with no sign in */
    var here = opts.token ? linkUrl(opts.token, 'here', opts.test) : coverPageUrl({ date: opts.date, shift: shift.id, action: 'here' });
    var away = opts.token ? linkUrl(opts.token, 'cannot', opts.test) : coverPageUrl({ date: opts.date, shift: shift.id, action: 'away' });
    var loc = locationOf(shift.seat, opts);
    var line = 'Hi ' + name + ', you are not in the showroom. You are on showroom cover at ' + loc + ', ' + shift.from + ' to ' + shift.to + '.';
    var text = line + '\n\nI am here:\n' + here + '\n\nI cannot be in:\n' + away;
    var html = '<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;color:#12263a">' +
      '<div style="background:#0b1220;color:#fff;border-radius:14px 14px 0 0;padding:18px 20px;font-size:18px;font-weight:800">Where are you? &#128064;</div>' +
      '<div style="border:1px solid #d9e3ee;border-top:0;border-radius:0 0 14px 14px;padding:20px">' +
      '<p style="margin:0 0 16px">' + escHtml(line) + '</p>' +
      mailBtn(here, 'I am here', 'primary') +
      mailBtn(away, 'I cannot be in', 'danger') +
      '<p style="color:#6b7a8c;font-size:12px;margin:16px 0 0">Hedin BMW Ruxley showroom cover</p></div></div>';
    return { subject: 'Where are you? \ud83d\udc40', text: text, html: html, hereUrl: here, awayUrl: away };
  }

  /* the email to managers when someone cannot cover */
  /* the email to managers when a shift has nobody free: the names they can choose from, and why the others are not */
  /* the page managers and cover people open, and a plain date for emails: "Thursday 5 November" */
  var PAGE_URL = 'https://dan-sells.co.uk/reception.html';
  function longDate(iso) {
    var p = String(iso || '').split('-').map(Number);
    if (p.length !== 3 || p.some(isNaN)) return String(iso || '');
    return new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  }

  function shortNote(shift, free, onOther, booked, names, places) {
    var nm = function (id) { return (names || {})[id] || id; };
    var lines = [];
    lines.push(places > 1
      ? 'Nobody free is left for either place on showroom cover ' + shift.from + ' to ' + shift.to + '. Please choose two people.'
      : 'Nobody free is left for showroom cover ' + shift.from + ' to ' + shift.to + '. Please choose someone.');
    lines.push('');
    lines.push('Free and not on a shift yet: ' + (free.length ? free.map(nm).join(', ') : 'nobody'));
    lines.push('Free but already on another shift today (fine if there is a gap between): ' + (onOther.length ? onOther.map(nm).join(', ') : 'nobody'));
    lines.push('With an appointment over this shift: ' + (booked.length ? booked.map(nm).join(', ') : 'nobody'));
    lines.push('');
    lines.push('Assign on reception.html (managers, Assign under the shift).');
    return { subject: 'Showroom not covered ' + shift.from + ' to ' + shift.to + ': please choose', text: lines.join('\n') };
  }

  function managerNote(name, shift, reason, reasonText) {
    return {
      subject: name + ' cannot cover the showroom ' + shift.from + ' to ' + shift.to,
      text: name + ' said: ' + reason + (reasonText ? ': ' + reasonText : '') + '. The next person has been put on.'
    };
  }

  function minsOf(t) { return +String(t).slice(0, 2) * 60 + +String(t).slice(3, 5); }
  function hmOf(m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }

  /* one day of the booking feed ({ busy: [{ name, times: ['HH:MM'] }] }) as busy intervals per team id.
     Returns { busy, unknown } where unknown lists feed names with no team id. */
  function busyIntervals(day) {
    var busy = {}, unknown = [];
    ((day && day.busy) || []).forEach(function (b) {
      var id = APPT_NAMES[b.name];
      if (!id) { unknown.push(b.name); return; }
      busy[id] = (busy[id] || []).concat((b.times || []).map(function (t) {
        var from = minsOf(t);
        return { from: hmOf(from), to: hmOf(from + APPT_MINS) };
      }));
    });
    return { busy: busy, unknown: unknown };
  }

  /* does this person have an appointment during this shift */
  function clashes(busy, id, shift) {
    var list = (busy || {})[id] || [];
    return list.some(function (a) { return minsOf(a.from) < minsOf(shift.to) && minsOf(a.to) > minsOf(shift.from); });
  }

  /* bank the time someone DID cover before they handed a shift back.
     opts = { nowMins, confirmMins }. confirmMins is when they tapped "I am covering" (UK clock mins);
     if they never confirmed, credit runs from the shift start once the shift has begun.
     Returns { from, to, minutes } or null when nothing to bank (e.g. they declined before the shift). */
  function bankCover(shift, opts) {
    opts = opts || {};
    if (!shift || opts.nowMins == null) return null;
    var fromM = minsOf(shift.from), toM = minsOf(shift.to), now = opts.nowMins;
    var start;
    if (opts.confirmMins != null) start = Math.max(fromM, opts.confirmMins);
    else {
      if (now <= fromM) return null;
      start = fromM;
    }
    var end = Math.min(now, toM);
    if (end <= start) return null;
    return { from: hmOf(start), to: hmOf(end), minutes: end - start };
  }

  /* remaining slot after a hand-back or take-over, from now (or shift start) to the shift end */
  function remainCover(shift, nowMins) {
    if (!shift || nowMins == null) return null;
    var fromM = minsOf(shift.from), toM = minsOf(shift.to);
    var start = Math.max(fromM, nowMins);
    if (start >= toM) return null;
    return { from: hmOf(start), to: shift.to, minutes: toM - start };
  }

  /* management's totals from the log.
     Entries: { kind: on|skip|absent|cover, personId, date, shift, from, to, reason? }.
     A planned/reallocated/took_over "on" counts unless skipped or tagged absent.
     A "cover" (handed_back partial) always adds its minutes on top, so a mid-shift
     decline still credits the time they did. Returns one row per person, most time first. */
  function stats(log, team, from, to) {
    var rows = {}, void_ = {};
    function row(id) { return rows[id] || (rows[id] = { id: id, name: ((team || {})[id] || {}).name || id, shifts: 0, minutes: 0, skips: 0, absent: 0, handed: 0 }); }
    var entries = Object.keys(log || {}).map(function (k) { return log[k]; }).filter(function (e) { return e && e.personId && e.date >= from && e.date <= to; });
    entries.forEach(function (e) { if (e.kind === 'skip' || e.kind === 'absent') void_[e.personId + '|' + e.date + '|' + e.shift] = true; });
    entries.forEach(function (e) {
      if (e.kind === 'skip') row(e.personId).skips++;
      else if (e.kind === 'absent') row(e.personId).absent++;
      else if (e.kind === 'cover') {
        var r = row(e.personId);
        var m = e.minutes != null ? e.minutes : Math.max(0, minsOf(e.to) - minsOf(e.from));
        r.minutes += m;
        if (e.reason === 'handed_back') r.handed += m;
        else { r.shifts++; }
      } else if (e.kind === 'on' && !void_[e.personId + '|' + e.date + '|' + e.shift]) {
        var r2 = row(e.personId); r2.shifts++; r2.minutes += Math.max(0, minsOf(e.to) - minsOf(e.from));
      }
    });
    Object.keys(team || {}).forEach(function (id) { if ((team[id] || {}).active !== false && NEVER.indexOf(id) < 0) row(id); });
    return Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (a, b) { return (b.minutes - a.minutes) || (a.name < b.name ? -1 : 1); });
  }

  /* durable cover history for managers: every on/cover segment in the date window, newest first */
  function historyRows(log, team, from, to) {
    var out = [];
    Object.keys(log || {}).forEach(function (k) {
      var e = log[k];
      if (!e || !e.personId || e.date < from || e.date > to) return;
      if (e.kind !== 'on' && e.kind !== 'cover') return;
      var reason = e.reason || (e.kind === 'cover' ? 'handed_back' : 'planned');
      var mins = e.minutes != null ? e.minutes : Math.max(0, minsOf(e.to) - minsOf(e.from));
      out.push({
        key: k, personId: e.personId, name: ((team || {})[e.personId] || {}).name || e.personId,
        date: e.date, shift: e.shift, from: e.from, to: e.to, minutes: mins,
        reason: reason, reasonLabel: COVER_REASONS[reason] || reason, ts: e.ts || 0,
        replacedPersonId: e.replacedPersonId || ''
      });
    });
    return out.sort(function (a, b) { return (b.date < a.date ? -1 : b.date > a.date ? 1 : 0) || (b.ts - a.ts); });
  }

  /* normalise a person name for matching walk-in / booking feed names to team ids */
  function normName(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  /* Match an office-alerts / walk-in taker name to a team id.
     Prefers fullName, then short name, then APPT_NAMES first-name map, then a unique first name. */
  function matchPersonByName(name, team) {
    var n = normName(name);
    if (!n) return null;
    var ids = Object.keys(team || {});
    var i, p, full, short, exact = null, firstHits = [];
    var first = n.split(' ')[0];
    for (i = 0; i < ids.length; i++) {
      p = team[ids[i]] || {};
      full = normName(p.fullName);
      short = normName(p.name);
      if (full && full === n) return ids[i];
      if (short && short === n) exact = exact || ids[i];
      if (full && (full === first || full.indexOf(first + ' ') === 0)) firstHits.push(ids[i]);
      else if (short && short === first) firstHits.push(ids[i]);
    }
    if (exact) return exact;
    var rawFirst = String(name || '').trim().split(/\s+/)[0];
    if (rawFirst && APPT_NAMES[rawFirst]) return APPT_NAMES[rawFirst];
    if (firstHits.length === 1) return firstHits[0];
    return null;
  }

  /* The shift whose window contains nowMins, or null outside every window (heads-up does not count). */
  function activeShiftAt(shifts, nowMins) {
    return activeShiftsAt(shifts, nowMins)[0] || null;
  }
  /* every seat whose window contains nowMins (both seats of the shift that is on) */
  function activeShiftsAt(shifts, nowMins) {
    return (shifts || []).filter(function (s) { return nowMins >= minsOf(s.from) && nowMins < minsOf(s.to); });
  }

  /* When a walk-in-taken alert names the person currently on the active cover shift,
     return the same reallocate payload the managers' "unable" button writes. Otherwise null.
     opts = { alertId, kind, assignedTo, customer, team, shifts, nowMins, day, handled, ts } */
  function walkinCoverReallocate(opts) {
    opts = opts || {};
    var alertId = String(opts.alertId || '');
    if (alertId && opts.handled && opts.handled[alertId]) return null;
    var kind = String(opts.kind || '').toLowerCase().replace(/[\s_]+/g, '-');
    if (kind !== 'walk-in-taken' && kind !== 'walkin-taken'
        && kind !== 'walkin-arrived-taken' && kind !== 'walk-in-arrived-taken'
        && kind !== 'walkin-waiting-taken' && kind !== 'walk-in-waiting-taken') return null;
    var pid = matchPersonByName(opts.assignedTo, opts.team);
    if (!pid) return null;
    /* the seat on the active shift this person holds (two people a shift since 17 November) */
    var shift = activeShiftsAt(opts.shifts, opts.nowMins).filter(function (s) { return ((opts.day || {})[s.id] || {}).personId === pid; })[0];
    if (!shift) return null;
    var rec = (opts.day || {})[shift.id] || {};
    if (!rec.personId || rec.status === 'declined' || rec.status === 'short' || rec.status === 'open') return null;
    /* a reallocate already queued and not yet handled: do not stack another */
    if (rec.reallocate && rec.reallocate.ts !== rec.reallocateHandledTs) return null;
    var cust = String(opts.customer || '').trim().slice(0, 80);
    return {
      shiftId: shift.id,
      personId: pid,
      alertId: alertId,
      reallocate: {
        personId: pid,
        text: cust ? ('Took a walk-in (' + cust + ')') : 'Took a walk-in',
        by: 'walkin',
        ts: opts.ts || Date.now(),
        alertId: alertId
      }
    };
  }

  /* email when someone takes (or is given) a shift that already had a person */
  function takenEmail(name, takerName, shift, opts) {
    opts = opts || {};
    var open = coverPageUrl({ date: opts.date, shift: shift.id });
    var subject = 'Showroom cover taken ' + shift.from + ' to ' + shift.to;
    var text = 'Hi ' + name + ',\n\n' + takerName + ' has taken your showroom cover ' + shift.from + ' to ' + shift.to + '. You are no longer on that shift.\n\nOpen showroom cover:\n' + open;
    var html = '<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;color:#12263a">' +
      '<div style="background:#0b1220;color:#fff;border-radius:14px 14px 0 0;padding:18px 20px;font-size:18px;font-weight:800">Showroom cover taken</div>' +
      '<div style="border:1px solid #d9e3ee;border-top:0;border-radius:0 0 14px 14px;padding:20px">' +
      '<p style="margin:0 0 12px">Hi ' + escHtml(name) + ',</p>' +
      '<p style="margin:0 0 16px">' + escHtml(takerName) + ' has taken your showroom cover ' + escHtml(shift.from) + ' to ' + escHtml(shift.to) + '. You are no longer on that shift.</p>' +
      mailBtn(open, 'Open showroom cover', 'primary') +
      '<p style="color:#6b7a8c;font-size:12px;margin:16px 0 0">Hedin BMW Ruxley showroom cover</p></div></div>';
    return { subject: subject, text: text, html: html };
  }

  /* cover runs in the practice copy only, whatever the lockup's live switch says, and its emails go only to
     the two test addresses (Dan and Nathan). Change this to false only when Dan says it goes live. */
  var TEST_ONLY = false;
  /* one-off corrections to who is in on a day, on top of the shift calendar. Tomi has appointments on Friday 6
     November, his usual day off, so he is assumed in for that day. Danny is in on Wednesday 25 November, his usual
     day off (Dan, 25 November). Remove a line once the rota itself is corrected. */
  var ONE_OFF_IN = { '2026-11-06': ['tomi'], '2026-11-25': ['danny'], '2026-12-17': ['patryk'] };
/* public rota: one row a shift, initials only, no names, emails, notes or reasons.
   day = reception/<date> as stored; team = lockup config team by id.
   A shift whose holder stepped off (status declined) carries endedAt, the London time
   they handed it back, so the public copy shows when they finished. */
function initialsOf(name) {
  var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  var first = parts[0].charAt(0), last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
  return (first + last).toUpperCase();
}
function londonHm(ts) {
  if (typeof ts !== 'number') return null;
  var parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(ts));
  var h = '', m = '';
  parts.forEach(function (p) { if (p.type === 'hour') h = p.value; if (p.type === 'minute') m = p.value; });
  return h.padStart(2, '0') + ':' + m;
}
function publicRota(day, date, dow, team) {
  return shiftsFor(dow).map(function (s) {
    var rec = (day || {})[s.id] || {};
    var t = (team || {})[rec.personId] || {};
    var row = { date: date, shift: s.id, from: s.from, to: s.to, initials: null, status: 'short', endedAt: null };
    if (rec.personId && (rec.status === 'assigned' || rec.status === 'covering')) {
      row.initials = initialsOf(t.fullName || t.name || rec.personId);
      row.status = rec.status === 'covering' ? 'covering' : 'assigned';
    } else if (rec.status === 'declined') {
      row.status = 'stepped_off';
      row.endedAt = londonHm(rec.ts);
    }
    return row;
  });
}

var api = { doubledBefore: doubledBefore, needsWords: needsWords, startEmail: startEmail, LOCATIONS: LOCATIONS, locationOf: locationOf, isHeld: isHeld, heldCount: heldCount, STATE_WORDS: STATE_WORDS, linkUrl: linkUrl, tapLinks: tapLinks, nagEmail: nagEmail, unconfirmedNote: unconfirmedNote, TOKEN_RE: TOKEN_RE, LINK_SITE: LINK_SITE, SEATS: SEATS, BASE: BASE, sameTime: sameTime, tooClose: tooClose, activeShiftsAt: activeShiftsAt, PAGE_URL: PAGE_URL, longDate: longDate, shortNote: shortNote, TEST_ONLY: TEST_ONLY, ONE_OFF_IN: ONE_OFF_IN, RECEPTION_ROOT: TEST_ONLY ? 'lockupTest' : 'lockup', RECEPTION_LOG: TEST_ONLY ? 'receptionLogTest' : 'receptionLog', busyIntervals: busyIntervals, clashes: clashes, APPT_MINS: APPT_MINS, APPT_NAMES: APPT_NAMES, stats: stats, historyRows: historyRows, bankCover: bankCover, remainCover: remainCover, COVER_REASONS: COVER_REASONS, takenEmail: takenEmail, minsOf: minsOf, hmOf: hmOf, SHIFTS: SHIFTS, REASONS: REASONS, NEVER: NEVER, shiftsFor: shiftsFor, poolFor: poolFor, planDay: planDay, answer: answer, coverEmail: coverEmail, absentEmail: absentEmail, coverPageUrl: coverPageUrl, SITE: SITE, managerNote: managerNote, normName: normName, matchPersonByName: matchPersonByName, activeShiftAt: activeShiftAt, walkinCoverReallocate: walkinCoverReallocate, publicRota: publicRota, initialsOf: initialsOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ReceptionRota = api;
})(this);
