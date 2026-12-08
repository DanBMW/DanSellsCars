/* Revvy on Dan Sells Finder. The same Revvy as SwipeToDrive (persona.js small talk, revvy-character.js mascot), now
   guiding a guest through their requirements, explaining matches and handing warm leads to Dan: WhatsApp first,
   then a call, then the enquiry form. Rule based, runs in the browser, never quotes prices or finance of its own. */
(function () {
  'use strict';
  var F = function () { return window.dsFinder; }, M = window.ctMatch;
  function $(s) { return document.querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var log, quick, step = null, opened = false, multi = [];
  function rebrand(t) { return String(t).replace(/SwipeToDrive's/g, 'Dan Sells Finder\u2019s').replace(/SwipeToDrive/g, 'Dan Sells Finder'); }
  /* the text sits in its own span: revvy-character.js puts the mascot in front of each bot bubble and must not be wiped */
  function say(html, cb, ms) { var t = document.createElement('div'); t.className = 'g-m bot'; t.innerHTML = '<span class="tx typing"><i></i><i></i><i></i></span>'; log.appendChild(t); log.scrollTop = log.scrollHeight;
    setTimeout(function () { var x = t.querySelector('.tx'); x.className = 'tx'; x.innerHTML = html; log.scrollTop = log.scrollHeight; if (cb) cb(); }, ms == null ? 420 : ms); }
  function me(text) { var d = document.createElement('div'); d.className = 'g-m me'; d.textContent = text; log.appendChild(d); log.scrollTop = log.scrollHeight; }
  function buttons(list) { quick.innerHTML = list.map(function (b, i) { return b.href ? '<a class="' + (b.cls || '') + '" target="_blank" rel="noopener" href="' + esc(b.href) + '">' + esc(b.t) + '</a>' : '<button type="button" class="' + (b.cls || '') + '" data-i="' + i + '">' + esc(b.t) + '</button>'; }).join('');
    quick._list = list; }
  quickClick = function (e) { var b = e.target.closest('button[data-i]'); if (!b) return; var it = quick._list[+b.dataset.i]; if (it.echo !== false) me(it.t); it.go(); };
  var quickClick;

  /* ---------- the guided set up ---------- */
  function set(p) { F().setReq(p); }
  var STEPS = {
    pay: function () { say('First things first. How would you like to pay?', function () { buttons([
      { t: 'Monthly', go: function () { set({ budget_type: 'monthly', flexible: false }); ask('monthly'); } },
      { t: 'Cash', go: function () { set({ budget_type: 'cash', flexible: false }); ask('cash'); } },
      { t: 'Not sure yet', go: function () { set({ flexible: true }); say('No problem. Dan can talk you through the options. I will show everything for now.', function () { ask('body'); }); } }]); }); },
    monthly: function () { say('Roughly what monthly payment feels comfortable?', function () { buttons([300, 400, 500, 650, 800, 1000].map(function (n) { return { t: '\u00a3' + n, go: function () { set({ monthly_gbp: n }); ask('body'); } }; })); }); },
    cash: function () { say('And roughly what is your budget?', function () { buttons([15000, 25000, 35000, 50000, 75000, 100000].map(function (n) { return { t: '\u00a3' + n / 1000 + 'k', go: function () { set({ cash_gbp: n }); ask('body'); } }; })); }); },
    body: function () { multi = F().R.body.slice(); say('What shape suits you? Pick as many as you like.', function () { multiButtons(F().BODIES, 'body', 'fuel'); }); },
    fuel: function () { multi = F().R.fuel.slice(); say('Any fuel in mind? Electric and hybrid cars can save a lot on running costs.', function () { multiButtons(F().FUELS, 'fuel', 'used'); }); },
    used: function () { say('Brand new, used, or happy with either?', function () { buttons([
      { t: 'Either', go: function () { set({ new_used: 'either' }); ask('specs'); } }, { t: 'Used', go: function () { set({ new_used: 'used' }); ask('specs'); } }, { t: 'Brand new', go: function () { set({ new_used: 'new' }); ask('specs'); } }]); }); },
    specs: function () { multi = (F().R.specs_must || []).slice(); say('Is there anything you really must have? I will only show cars that have it, or that might and need checking.', function () {
      multiButtons(F().TOP_SPECS.slice(0, 8).map(function (k) { return [k, window.dsFinderScore.specLabel(k)]; }), 'specs', 'done', 'Nothing essential'); }); },
    done: function () { finish(); }
  };
  function ask(k) { step = k; STEPS[k](); }
  function multiButtons(opts, key, next, none) {
    function draw() { buttons(opts.map(function (o) { var on = multi.indexOf(o[0]) !== -1; return { t: (on ? '\u2713 ' : '') + o[1], cls: on ? 'pri' : '', echo: false, go: function () { var i = multi.indexOf(o[0]); if (i === -1) multi.push(o[0]); else multi.splice(i, 1); draw(); } }; })
      .concat([{ t: multi.length ? 'Done' : (none || 'Any is fine'), cls: 'wa', echo: false, go: function () {
        me(multi.length ? opts.filter(function (o) { return multi.indexOf(o[0]) !== -1; }).map(function (o) { return o[1]; }).join(', ') : (none || 'Any is fine'));
        if (key === 'specs') set({ specs: unique((F().R.specs || []).filter(function (k) { return F().R.specs_must.indexOf(k) === -1; }).concat(multi)), specs_must: multi.slice() });
        else { var p = {}; p[key] = multi.slice(); set(p); }
        ask(next); } }])); }
    draw(); }
  function unique(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }

  /* ---------- results, explanations and the hand off ---------- */
  function top() { var st = F().state; if (!st.ready) return null; return F().rank(); }   /* the page's own ranking: same numbers as the results */
  function mini(x) { var c = x.car, m = F().monthlyOf(c), FS = window.dsFinderScore, got = FS.matched(x.s), unk = (x.s.specUnknown || []);
    return '<span class="mini" data-car="' + esc(c.id || c.reg) + '"><b>' + esc(F().carTitle(c)) + (x.s.pct != null ? '\u00a0\u00b7 ' + x.s.pct + '%' : '') + '</b><small>' + (c.price_gbp ? F().gbp(c.price_gbp) : '') + (m ? ' or ' + F().gbp2(m) + ' a month, representative example' : ' \u00b7 Ask for a quote') + '</small>' +
      (got.length || unk.length ? '<span class="mini-why" aria-label="What it matches">' + got.map(function (w) { return '<i>' + esc(w) + '</i>'; }).join('') + unk.map(function (w) { return '<i class="u">' + esc(w) + '?</i>'; }).join('') + '</span>' : '') + '</span>'; }
  function finish() { step = null; F().ready().then(function () { var r = top(), n = r.list.length;
    if (!n) { say('Nothing ticks every must have right now. The usual culprit is: <b>' + esc(Object.keys(r.out).sort(function (a, b) { return r.out[b] - r.out[a]; })[0] || 'budget') + '</b>. You can loosen that, or track this search and Dan will tell you when the right car lands.', handoff); return; }
    var best = r.list[0];
    var strong = r.list.filter(function (x) { return x.s.pct == null || x.s.pct >= 80; }).length;
    say((strong ? 'I found <b>' + strong + '</b> strong match' + (strong === 1 ? '' : 'es') + ' (80% or more) out of ' + n + ' cars that fit your must haves.' : 'I found <b>' + n + '</b> car' + (n === 1 ? '' : 's') + ' that fit your must haves.') + ' Your best match:' + mini(best) + (best.s.specUnknown && best.s.specUnknown.length ? 'Ticks with a question mark are not confirmed yet, Dan will check them.' : ''), function () {
      buttons([{ t: 'Show my matches', cls: 'pri', go: function () { F().results(); close(); } }, { t: 'Why is it a match?', go: function () { explain(best); } }, { t: 'Speak to Dan', go: handoff }, { t: 'Track this search', go: function () { F().openTrack(); } }]); }); }); }
  function explain(x) { x = x || (F().state.open) || (top() && top().list[0]); if (!x) return say('Open a car and ask me again, and I will break its score down for you.');
    var parts = x.s.parts.map(function (p) { return esc(p.label) + ' ' + (Math.round(p.got * 10) / 10) + ' of ' + p.max + (p.text ? ' (' + esc(p.text.toLowerCase()) + ')' : ''); });
    say('Here is how ' + esc(F().carTitle(x.car)) + ' scores ' + x.s.pct + '%: ' + parts.join(', ') + '. Match % is the points it earns out of the points available for what you set.' + (x.s.notes.length ? ' ' + esc(x.s.notes.join('. ')) + ', so Dan will double check that.' : ''), function () {
      buttons([{ t: 'WhatsApp Dan about it', cls: 'wa', href: F().waHref(x.car, x.s) }, { t: 'Open the car', go: function () { F().openCar(x.car.id || x.car.reg); close(); } }, { t: 'Speak to Dan', go: handoff }]); }); }
  function handoff() { var o = F().state.open, c = o && o.car, s = o && o.s;
    say('Dan at Hedin Ruxley BMW is the real person behind this. He is quickest on WhatsApp, or you can book a call or send an enquiry.' + (c ? ' I will mention the ' + esc(F().carTitle(c)) + ' so he knows what you are looking at.' : ' I will pass on what you are after.'), function () {
      buttons([{ t: 'WhatsApp Dan', cls: 'wa', href: F().waHref(c, s) }, { t: 'Book a call', href: F().callHref(c) }, { t: 'Send an enquiry', go: function () { F().openEnq(c ? (c.id || c.reg) : ''); } }]); }); }

  /* ---------- typed messages ---------- */
  function parse(t) { var p = {}, s = t.toLowerCase(), m;
    if ((m = s.match(/\u00a3?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\s*(?:a|per|\/|p)\s*(?:month|m\b|pm)|(?:\u00a3)?(\d[\d,]*)\s*(?:pcm|pm|monthly)\b/))) { p.budget_type = 'monthly'; p.monthly_gbp = Math.round(parseFloat((m[1] || m[3]).replace(/,/g, '')) * (m[2] ? 1000 : 1)); p.flexible = false; }
    else if ((m = s.match(/(?:\u00a3\s*(\d[\d,]*)\s*(k)?|(\d+)\s*k\b|(\d{2},\d{3}))/)) && !/miles/.test(s.slice(m.index, m.index + m[0].length + 7))) { var v = parseFloat((m[1] || m[3] || m[4]).replace(/,/g, '')) * (m[2] || m[3] ? 1000 : 1); if (v >= 5000) { p.budget_type = 'cash'; p.cash_gbp = v; p.flexible = false; } else if (v >= 100) { p.budget_type = 'monthly'; p.monthly_gbp = v; p.flexible = false; } }
    var body = []; [['suv', /\bsuv|4x4|crossover/], ['hatchback', /hatch/], ['saloon', /saloon|gran coup/], ['estate', /estate|touring/], ['coupe', /coup|convertible|cabrio/], ['mpv', /mpv|tourer|people carrier/]].forEach(function (b) { if (b[1].test(s)) body.push(b[0]); }); if (body.length) p.body = body;
    var fuel = []; [['electric', /electric|\bev\b|\bbev\b/], ['phev', /plug.?in|phev/], ['hybrid', /hybrid/], ['petrol', /petrol/], ['diesel', /diesel/]].forEach(function (f) { if (f[1].test(s)) fuel.push(f[0]); }); if (fuel.indexOf('phev') !== -1 && (s.match(/hybrid/g) || []).length < 2) fuel = fuel.filter(function (x) { return x !== 'hybrid'; }); if (fuel.length) p.fuel = fuel;
    var models = []; (s.match(/\b(\d)\s*series\b|\b(x\d|ix\d?|i\d|z4|xm|m\d)\b/g) || []).forEach(function (x) { x = x.replace(/\s+/g, ' ').trim(); var a = /^(\d) ?series$/.exec(x); models.push(a ? a[1] + ' Series' : /^ix/.test(x) ? 'iX' + x.slice(2) : /^i\d/.test(x) ? x : x.toUpperCase()); }); if (models.length) p.models = models;
    var specs = []; [['feat:heated', /heated seat/], ['sp:carplay', /carplay|apple car/], ['feat:revcam', /camera/], ['feat:pano', /panoramic|pano|sunroof|glass roof/], ['feat:hud', /head.?up|hud/], ['feat:acc', /adaptive cruise/], ['sp:leather', /leather/], ['feat:towbar', /tow/], ['feat:xdrive', /xdrive|4wd|awd|all wheel|four wheel/], ['trim:M Sport', /m sport/], ['feat:seven', /7 seat|seven seat/]].forEach(function (k) { if (k[1].test(s)) specs.push(k[0]); });
    if (specs.length) { p.specs = unique((F().R.specs || []).concat(specs)); p.specs_must = /must|need|essential|has to/.test(s) ? unique((F().R.specs_must || []).concat(specs)) : F().R.specs_must; }
    if (/\bbrand new\b|\bnew car\b|\bnew one\b/.test(s)) p.new_used = 'new'; else if (/\bused\b|second.?hand|pre.?owned/.test(s)) p.new_used = 'used';
    if ((m = s.match(/(?:under|less than|below|max(?:imum)?)\s*(\d+)\s*(k)?\s*miles/))) p.max_miles = +m[1] * (m[2] ? 1000 : 1);
    if ((m = s.match(/\b(20[12]\d)\b(?: or newer| onwards|\+)?/))) p.year_from = +m[1];
    return p; }
  /* what a typed message added, in words, so Revvy can say so */
  function addedText(a, b) { var out = [], M2 = window.ctMatch, FS = window.dsFinderScore;
    (b.models || []).forEach(function (m) { if ((a.models || []).indexOf(m) === -1) out.push(m); });
    (b.fuel || []).forEach(function (f) { if ((a.fuel || []).indexOf(f) === -1) out.push(FS.FUEL_LABEL[f].toLowerCase()); });
    (b.body || []).forEach(function (x) { if ((a.body || []).indexOf(x) === -1) out.push(FS.BODY_LABEL[x]); });
    (b.specs || []).forEach(function (k) { if ((a.specs || []).indexOf(k) === -1) out.push(FS.specLabel(k).toLowerCase()); });
    if (b.monthly_gbp !== a.monthly_gbp && b.budget_type === 'monthly') out.push('a budget of ' + F().gbp(b.monthly_gbp) + ' a month');
    if (b.cash_gbp !== a.cash_gbp && b.budget_type === 'cash') out.push('a budget of ' + F().gbp(b.cash_gbp));
    if (!out.length) return '';
    return out.length === 1 ? out[0] : out.slice(0, -1).join(', ') + ' and ' + out[out.length - 1]; }
  function onText(t) {
    var s = t.toLowerCase();
    if (/\b(why|explain|how.*score|match %|percent)\b/.test(s)) return explain();
    if (/\b(dan|human|person|someone|call me|phone|speak|talk to|whatsapp|book)\b/.test(s)) return handoff();
    if (/\b(finance|apr|deposit|pcp|hp|lease|interest)\b/.test(s)) return say('I never quote finance myself. Where a car has the lender\u2019s full representative example we show its monthly figure, otherwise it says Ask for a quote and Dan works one out for you.', handoff);
    if (/\b(track|alert|notify|let me know|tell me when|save)\b/.test(s)) { say('Good idea. Track this search and you will hear first when a new match lands.'); return F().openTrack(); }
    if (/\b(show|results|matches|see them|go)\b/.test(s) && !Object.keys(parse(t)).length) { F().results(); return close(); }
    var p = parse(t);
    if (Object.keys(p).length) { var before = JSON.parse(JSON.stringify(F().R)); set(p); var got = F().summary().map(function (x) { return x[0]; }).join(', ');
      var added = addedText(before, F().R);
      return say((added ? 'I have added ' + esc(added) + ' to your search' + (F().state.ready && !document.querySelector('#viewRes').hidden ? ' and re-ranked your matches' : '') + '. ' : '') + 'Your search is now: ' + esc(got) + '.', function () { var next = !F().req().budget_type || (!F().R.flexible && !F().R.monthly_gbp && !F().R.cash_gbp) ? 'pay' : null; if (step && STEPS[step]) ask(step); else if (next) ask(next); else finish(); }); }
    var st = window.Revvy && window.Revvy.smalltalk && window.Revvy.smalltalk(t);
    if (st) return say(esc(rebrand(st.say)), function () { if (step) ask(step); });
    say('I am only a simple bot, so I will pass that one to Dan. Meanwhile, tell me what you are after, for example \u201chybrid SUV under \u00a3500 a month with heated seats\u201d.', function () {
      buttons([{ t: 'Ask Dan on WhatsApp', cls: 'wa', href: 'https://wa.me/' + (window.DS_FINDER || {}).DAN_WA + '?text=' + encodeURIComponent('Hi Dan, ' + t) }, { t: 'Set it up step by step', go: function () { ask('pay'); } }]); }); }

  function open(mode) { $('#chat').hidden = false; $('#revvyFab').hidden = true;
    if (!opened) { opened = true;
      say('Hi, I\u2019m Revvy, Dan\u2019s finder assistant. I\u2019m a bot, and Dan reads every lead himself. I can set up your search, explain any match and put you in touch with Dan.', function () {
        if (mode === 'setup') ask('pay'); else buttons([{ t: 'Set up my search', cls: 'pri', go: function () { ask('pay'); } }, { t: 'Explain my top match', go: function () { explain(); } }, { t: 'Speak to Dan', go: handoff }]); }, 250); }
    else if (mode === 'setup') ask('pay');
    setTimeout(function () { $('#chatText').focus({ preventScroll: true }); }, 50); }
  function close() { $('#chat').hidden = true; $('#revvyFab').hidden = false; }
  function init() { log = $('#chatLog'); quick = $('#chatQuick');
    quick.addEventListener('click', function (e) { quickClick(e); });
    log.addEventListener('click', function (e) { var m = e.target.closest('[data-car]'); if (m) { F().openCar(m.dataset.car); } });
    $('#revvyFab').addEventListener('click', function () { open(); }); $('#chatClose').addEventListener('click', close);
    $('#chatForm').addEventListener('submit', function (e) { e.preventDefault(); var t = $('#chatText').value.trim(); if (!t) return; $('#chatText').value = ''; me(t); quick.innerHTML = ''; onText(t); });
    window.addEventListener('dsf:car', function () { if (!$('#chat').hidden) { /* keep the chat in step with the car on screen */ } }); }
  window.dsfRevvy = { open: open, close: close, explain: explain, handoff: handoff, parse: parse };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
