/* Customer journey (follow ups) UI. Part of SwipeToDrive, Dan's customer system. Hosted today in
   links.html (#fx-root); Dan Sells Finder can mount it anywhere with FollowUpsUI.mount(el).
   Needs followups-core.js. Data is end to end encrypted: only ciphertext reaches Supabase.
   Set window.FU_STORE to swap in a mock store. */
(function () {
  var F = window.FollowUps, root = null; if (!F) return;
  var AUTOLOCK_MS = 10 * 60 * 1000, key = null, vault = null, rows = [], recs = [], timer = null, sb = null, view = 'list', sel = null, variant = 1, uid = '';
  function today() { return F.iso(new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()))); }
  function e(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function nice(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }

  /* ---------- store: Supabase (ciphertext only) ---------- */
  var store = window.FU_STORE || {
    init: function () { var C = window.CT_CONFIG || {}; return import('https://esm.sh/@supabase/supabase-js@2').then(function (m) {
      sb = m.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'implicit' } }); }); },
    user: function () { return sb.auth.getSession().then(function (r) { return r.data.session && r.data.session.user; }); },
    signIn: function (email) { return sb.auth.signInWithOtp({ email: email, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname + '?fu=1' } }).then(function (r) { if (r.error) throw r.error; }); },
    signOut: function () { return sb.auth.signOut(); },
    getVault: function () { return sb.from('followup_vault').select('*').maybeSingle().then(function (r) { if (r.error) throw r.error; return r.data; }); },
    putVault: function (v) { return sb.from('followup_vault').insert(v).then(function (r) { if (r.error) throw r.error; }); },
    list: function () { return sb.from('followups').select('id,iv,ct,v').then(function (r) { if (r.error) throw r.error; return r.data; }); },
    put: function (row) { return sb.from('followups').upsert(row).then(function (r) { if (r.error) throw r.error; }); },
    del: function (id) { return sb.from('followups').delete().eq('id', id).then(function (r) { if (r.error) throw r.error; }); }
  };

  /* ---------- message version: Short, Medium or Friendly (0, 1, 2). The last choice is remembered on this device, per signed in user ---------- */
  function styleKey() { return 'dsf_fu_style_v1:' + uid; }
  function chosenStyle() { try { var v = parseInt(localStorage.getItem(styleKey()), 10); if (v >= 0 && v <= 2) return v; } catch (er) {} return 1; }
  function rememberStyle(v) { try { localStorage.setItem(styleKey(), String(v)); } catch (er) {} }
  function segHtml(cur) { return '<div class="fx-sub">Version</div><div class="fx-ver" role="group" aria-label="Message version">' + F.STYLES.map(function (st, i) {
    return '<button type="button" class="fx-vb' + (i === cur ? ' on' : '') + '" data-v="' + i + '" aria-pressed="' + (i === cur) + '"><b>' + st.label + '</b><small>' + st.hint + '</small></button>'; }).join('') + '</div>'; }
  function segBind(m, onPick) { var bs = m.querySelectorAll('.fx-vb'); bs.forEach(function (b) { b.onclick = function () { var v = +b.getAttribute('data-v'); rememberStyle(v);
    bs.forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); onPick(v); }; }); }
  function copyText(t, msgEl, done) { function ok() { if (msgEl) msgEl.textContent = done; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () { if (msgEl) msgEl.textContent = 'Could not copy. Long press the preview to copy it.'; });
    else if (msgEl) msgEl.textContent = 'Could not copy on this device.'; }

  /* ---------- lock handling ---------- */
  function lock(msg) { key = null; recs = []; undo = null; hand = []; clearTimeout(timer); render('unlock', msg || 'Locked. Enter your passphrase to continue.'); }
  function poke() { if (!key) return; clearTimeout(timer); timer = setTimeout(function () { lock('Locked after 10 minutes of no activity.'); }, AUTOLOCK_MS); }
  ['click', 'keydown', 'touchstart'].forEach(function (t) { document.addEventListener(t, poke, { passive: true }); });
  window.addEventListener('pagehide', function () { key = null; });

  function load() { return store.list().then(function (r) { rows = r; return Promise.all(r.map(function (x) { return F.decrypt(key, x).catch(function () { return null; }); })); })
    .then(function (d) { recs = d.filter(Boolean); }); }
  function save(rec) { return F.encrypt(key, rec).then(function (b) { return store.put({ id: rec.id, v: b.v, iv: b.iv, ct: b.ct }); })
    .then(function () { var i = recs.findIndex(function (r) { return r.id === rec.id; }); if (i >= 0) recs[i] = rec; else recs.push(rec); }); }

  /* ---------- screens ---------- */
  var ICON = '<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
  function shell(inner) { root.innerHTML = '<div class="fx">' + inner + '</div>'; }
  function render(s, msg) {
    if (s === 'signin') shell('<div class="fx-lock">' + ICON + '<div class="fx-h">Sign in to your follow ups</div><p class="fx-p">Use the same email you use for Dan Sells Finder. We will email you a sign in link.</p>'
      + '<input class="widget-input" id="fx-email" type="email" placeholder="Your email" autocomplete="username"><button class="fx-btn" id="fx-go">Email me a sign in link</button><p class="fx-msg">' + e(msg) + '</p></div>');
    if (s === 'create') shell('<div class="fx-lock">' + ICON + '<div class="fx-h">Create your follow ups passphrase</div><p class="fx-p">Customer details are encrypted on this device before they are saved. Only this passphrase can unlock them. It is never stored or sent anywhere.</p>'
      + '<input class="widget-input" id="fx-p1" type="password" placeholder="Passphrase (12 characters or more)" autocomplete="new-password"><input class="widget-input" id="fx-p2" type="password" placeholder="Type it again" autocomplete="new-password">'
      + '<label class="fx-warn"><input type="checkbox" id="fx-ack"> I understand that if I forget this passphrase, nobody can recover my follow ups, not even the site.</label><button class="fx-btn" id="fx-go">Create and unlock</button><p class="fx-msg">' + e(msg) + '</p></div>');
    if (s === 'unlock') shell('<div class="fx-lock">' + ICON + '<div class="fx-h">Follow ups are locked</div><p class="fx-p">End to end encrypted. Enter your passphrase to unlock on this device.</p>'
      + '<input class="widget-input" id="fx-pass" type="password" placeholder="Passphrase" autocomplete="current-password"><button class="fx-btn" id="fx-go">Unlock</button><p class="fx-msg">' + e(msg) + '</p>'
      + '<div class="fx-badges"><span>AES 256</span><span>600,000 round key</span><span>Auto locks</span></div></div>');
    if (s === 'app') return app(msg);
    var go = document.getElementById('fx-go'), inp = root.querySelector('input'); if (inp) inp.focus();
    root.querySelectorAll('input').forEach(function (i) { i.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') go.click(); }); });
    go.onclick = function () { var m = root.querySelector('.fx-msg'); m.textContent = 'Working...'; go.disabled = true;
      var p = s === 'signin' ? store.signIn(document.getElementById('fx-email').value.trim()).then(function () { m.textContent = 'Check your inbox and open the link on this device.'; })
        : s === 'create' ? create() : F.openVault(document.getElementById('fx-pass').value, vault).then(function (k) { key = k; return load(); }).then(function () { poke(); render('app'); });
      p.catch(function (er) { m.textContent = er.message || 'Something went wrong'; }).then(function () { go.disabled = false; }); };
  }
  function create() { var a = document.getElementById('fx-p1').value, b = document.getElementById('fx-p2').value;
    if (a !== b) return Promise.reject(new Error('The two passphrases do not match'));
    if (!document.getElementById('fx-ack').checked) return Promise.reject(new Error('Please tick to confirm you understand'));
    return F.makeVault(a).then(function (r) { return store.putVault(r.vault).then(function () { vault = r.vault; key = r.key; recs = []; poke(); render('app'); }); }); }

  var STATE = { overdue: 'Overdue', due: 'Due today', soon: 'Due soon', upcoming: 'Planned', planned: 'Planned', sent: 'Sent', skipped: 'Not tracked', stopped: 'Stopped' };
  function stageLabel(r) { var n = F.nextStage(r); return r.stopped ? 'Journey stopped' : n ? n.label : 'Journey complete'; }
  function card(r, t) { var st = F.status(r, t), d = r.due ? Math.round((new Date(r.due) - new Date(t)) / 864e5) : 0;
    var when = st === 'overdue' ? (-d) + ' days overdue' : st === 'due' ? 'Due today' : st === 'stopped' ? 'Stopped' : st === 'complete' ? 'Complete' : 'Due ' + nice(r.due);
    var tl = r.path === 'kit' ? '' : '<span class="fx-dots">' + F.timeline(r, t).map(function (x) { return '<i class="fx-d-' + x.state + '" title="' + e(x.label) + '"></i>'; }).join('') + '</span>';
    return '<div class="fx-row fx-' + st + '"><span class="fx-av">' + e((r.firstName[0] || '') + (r.lastName[0] || '')).toUpperCase() + '</span><button class="fx-who" data-tl="' + e(r.id) + '"><b>' + e(r.firstName + ' ' + r.lastName) + '</b><small>'
      + e(r.car || 'No car noted') + ' &middot; ' + e(stageLabel(r)) + (r.swipeCustomerId ? ' &middot; Dan Sells Finder' : '') + '</small>' + tl + '</button><span class="fx-when">' + when + '</span>'
      + (st === 'due' || st === 'overdue' ? '<button class="fx-btn fx-sm" data-send="' + e(r.id) + '">Send next follow up</button>' : '<button class="fx-ghost fx-sm" data-tl="' + e(r.id) + '">Journey</button>') + (r.path === 'kit' ? '' : '<button class="fx-ghost fx-sm fx-pbtn" data-prog="' + e(r.id) + '">Purchase progress</button>') + '</div>'; }

  function app(msg) {
    var t = today(), due = F.dueNow(recs, t), rest = F.sortByDue(recs.filter(function (r) { var s = F.status(r, t); return s === 'soon' || s === 'upcoming'; }));
    var soon = rest.filter(function (r) { return F.status(r, t) === 'soon'; }).length, other = recs.filter(function (r) { var s = F.status(r, t); return s === 'stopped' || s === 'complete'; });
    shell('<div class="fx-top"><div class="fx-stats"><div><b>' + due.length + '</b><span>Due now</span></div><div><b>' + soon + '</b><span>Next 14 days</span></div><div><b>' + (recs.length - other.length) + '</b><span>On a journey</span></div></div>'
      + '<div class="fx-actions"><button class="fx-btn" id="fx-add">+ Add customer</button><button class="fx-ghost" id="fx-rev">Review data</button><button class="fx-ghost" id="fx-exp">Encrypted backup</button><button class="fx-ghost" id="fx-lock">' + ICON + 'Lock</button></div></div>'
      + (msg && !window.axSnack ? '<p class="fx-msg">' + e(msg) + '</p>' : '')
      + '<div class="fx-sec">Send next follow up</div>' + (due.length ? due.map(function (r) { return card(r, t); }).join('') : '<p class="fx-empty">Nothing due. You are all caught up.</p>')
      + '<div class="fx-sec">Coming up</div>' + (rest.length ? rest.map(function (r) { return card(r, t); }).join('') : '<p class="fx-empty">No customers scheduled yet.</p>')
      + (other.length ? '<div class="fx-sec">Stopped or complete</div>' + other.map(function (r) { return card(r, t); }).join('') : '') + '<div id="fx-modal"></div>');
    if (msg && window.axSnack) window.axSnack(msg);
    if (pending) { var pf = pending; pending = null; setTimeout(function () { window.FollowUpsUI.addFor(pf); }, 0); } /* Android style snackbar when the links shell is present */
    document.getElementById('fx-lock').onclick = function () { lock(); };
    document.getElementById('fx-add').onclick = function () { form(null); };
    document.getElementById('fx-exp').onclick = function () { backup().catch(function (er) { render('app', 'Backup failed: ' + (er.message || er)); }); };
    document.getElementById('fx-rev').onclick = function () { review(); };
    root.querySelectorAll('[data-send]').forEach(function (b) { b.onclick = function () { send(b.getAttribute('data-send')); }; });
    root.querySelectorAll('[data-tl]').forEach(function (b) { b.onclick = function () { journey(b.getAttribute('data-tl')); }; });
    root.querySelectorAll('[data-prog]').forEach(function (b) { b.onclick = function () { progress(b.getAttribute('data-prog')); }; });
  }
  /* ---------- backup: read fresh from the store, so customers added since unlocking are in it ---------- */
  function backup() { return store.list().then(function (r) { rows = r; var blob = new Blob([F.exportBackup(vault, rows)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'followups-backup-' + today() + '.json'; a.click(); return rows.length; }); }

  /* ---------- review data: suggestions from followups-review.js. Nothing changes until Dan approves each one ---------- */
  var backedUp = false, hand = [], undo = null;
  function nextText(r) { var n = F.nextStage(r); return r.stopped ? 'stopped' : n && r.due ? n.label + ', ' + nice(r.due) : 'journey complete'; }
  function full(r) { return e(r.firstName + ' ' + (r.lastName || '')); }
  function handText(h) { return nice(h.out) + ' \u00b7 ' + (h.reg || 'no reg') + ' \u00b7 ' + (h.car || (h.type === 'new' ? 'New car' : 'Used car')); }
  function revCard(f, i) { var V = window.FollowUpsReview, r = recs.find(function (x) { return x.id === f.id; }), body = '', yes = 'Apply';
    if (f.kind === 'duplicate') { var o = recs.find(function (x) { return x.id === f.other; }); yes = 'Merge into one'; f.title = f.twoCars ? 'Same customer, two different cars?' : 'Looks like the same customer twice';
      body = [r, o].map(function (x, n) { return '<div class="fx-meta"><b>' + (n ? 'Second record' : 'Kept if merged') + ':</b> ' + full(x) + ', ' + e(x.car || 'no car') + (x.reg ? ' ' + e(x.reg) : '') + '<br>' + e(x.email) + (x.phone ? ', ' + e(x.phone) : '') + '<br>Next: ' + e(nextText(x)) + '</div>'; }).join('') + '<p class="fx-hint">Same ' + f.why.join(' and ') + '. Merging keeps the sent emails and notes from both, then removes the second record.</p>'; }
    if (f.kind === 'handover') { f.title = r.reg ? 'Went out on a different date' : f.sure ? 'Likely handover found' : 'Could be one of these handovers';
      body = '<div class="fx-sub">Handover</div><select class="widget-input" data-pick>' + (f.sure ? '' : '<option value="">Choose the right one</option>') + f.options.map(function (h, n) { return '<option value="' + n + '">' + e(handText(h)) + '</option>'; }).join('') + '</select><div class="fx-meta" data-diff></div>'; yes = 'Use this handover'; }
    if (f.kind === 'input') body = '<input class="widget-input" data-val type="' + (f.type || 'text') + '" value="' + e(f.value) + '">' + (f.field === 'start' ? '<p class="fx-hint">Every follow up is worked out from this date.</p>' : '');
    if (f.kind === 'patch') body = '<div class="fx-meta">' + e(f.from) + ' &rarr; <b>' + e(f.to) + '</b></div>';
    return '<div class="fx-dlg" style="max-width:none;margin-bottom:10px" data-f="' + i + '"><b>' + full(r) + '</b> <small class="fx-when">' + e(r.car || 'No car noted') + (r.start && r.path !== 'kit' ? ' &middot; collected ' + nice(r.start) : '') + '</small><div class="fx-sub">' + e(f.title) + '</div>' + body
      + '<p class="fx-msg" data-err></p><div class="fx-actions"><button class="fx-btn fx-sm" data-yes' + (f.kind === 'duplicate' && f.twoCars ? ' style="order:2"' : '') + '>' + yes + '</button><button class="fx-ghost fx-sm" data-no>' + (f.kind === 'duplicate' ? 'Keep both' : f.kind === 'handover' ? 'None of these' : 'Leave as it is') + '</button></div></div>'; }
  function review(msg) { var V = window.FollowUpsReview, t = today(), list = V.scan(recs, hand, t);
    shell('<div class="fx-top"><div><div class="fx-h">Review data</div><p class="fx-p">' + recs.length + ' customers checked. ' + (list.length ? list.length + (list.length === 1 ? ' thing' : ' things') + ' to look at.' : 'Nothing left to look at.') + ' Nothing changes until you approve it.</p></div><div class="fx-actions"><button class="fx-ghost" id="fx-rback">Back to follow ups</button></div></div>'
      + '<div class="fx-actions"><button class="' + (backedUp ? 'fx-ghost' : 'fx-btn') + '" id="fx-rbk">' + (backedUp ? '\u2713 Backup saved' : '1. Save a backup first') + '</button><label class="fx-ghost" style="cursor:pointer">' + (hand.length ? '\u2713 ' + hand.length + ' handover dates loaded' : '2. Load handover dates') + '<input type="file" id="fx-rf" accept=".json,application/json" hidden></label>' + (undo ? '<button class="fx-ghost" id="fx-undo">Undo last change</button>' : '') + '</div><p class="fx-msg" id="fx-rmsg">' + e(msg || '') + '</p>'
      + list.map(revCard).join('') + '<div id="fx-modal"></div>');
    function say(x) { document.getElementById('fx-rmsg').textContent = x; }
    document.getElementById('fx-rback').onclick = function () { undo = null; render('app'); };
    document.getElementById('fx-rbk').onclick = function () { backup().then(function (n) { backedUp = true; review('Backup of ' + n + ' customers saved to your downloads. It is still locked with your passphrase.'); }, function (er) { say('Backup failed: ' + (er.message || er)); }); };
    document.getElementById('fx-rf').onchange = function () { var fl = this.files[0]; if (!fl) return; fl.text().then(function (x) { hand = V.readHandovers(x); review('Handover dates loaded. They stay on this device.'); }).catch(function (er) { say(er.message || 'Could not read that file'); }); };
    if (undo) document.getElementById('fx-undo').onclick = function () { var u = undo; Promise.all(u.recs.map(save)).then(function () { undo = null; review('Put back as it was.'); }, function (er) { say('Could not undo: ' + (er.message || er)); }); };
    root.querySelectorAll('[data-f]').forEach(function (box) { var f = list[+box.getAttribute('data-f')], r = recs.find(function (x) { return x.id === f.id; }), pick = box.querySelector('[data-pick]');
      function err(x) { box.querySelector('[data-err]').textContent = x; }
      function patch() { if (f.kind === 'patch') return f.patch; if (f.kind === 'input') { var p = {}; p[f.field] = box.querySelector('[data-val]').value.trim(); return p; } return pick.value === '' ? null : V.handoverPatch(r, f.options[+pick.value]); }
      function diff() { var p = patch(), n = p && V.withPatch(r, p); box.querySelector('[data-diff]').innerHTML = n ? 'Collection date: ' + nice(r.start) + ' &rarr; <b>' + nice(n.start) + '</b><br>Next follow up: ' + e(nextText(r)) + ' &rarr; <b>' + e(nextText(n)) + '</b>' + (p.reg && p.reg !== r.reg ? '<br>Adds reg <b>' + e(p.reg) + '</b>' : '') + ('purchaseDate' in p ? '<br>Purchase date was after this handover, so it becomes <b>' + (p.purchaseDate ? nice(p.purchaseDate) : 'blank') + '</b>' : '') : ''; }
      if (pick) { pick.onchange = diff; diff(); }
      function done(list2, text) { undo = { recs: list2 }; review(text); }
      box.querySelector('[data-no]').onclick = function () { save(V.dismiss(r, f.key, today())).then(function () { done([r], 'Left as it is. It will not be suggested again.'); }, function (er) { err('Could not save: ' + (er.message || er)); }); };
      box.querySelector('[data-yes]').onclick = function () { if (!backedUp) return err('Save a backup first, using the button at the top.'); var b = this;
        if (f.kind === 'duplicate') { if (!b.getAttribute('data-sure')) { b.setAttribute('data-sure', '1'); b.textContent = 'Yes, merge them'; return; } var o = recs.find(function (x) { return x.id === f.other; });
          b.disabled = true; return save(V.merge(r, o)).then(function () { return store.del(o.id); }).then(function () { recs = recs.filter(function (x) { return x.id !== o.id; }); done([r, o], 'Merged into one record for ' + r.firstName + '.'); }).catch(function (er) { b.disabled = false; err('Could not merge: ' + (er.message || er)); }); }
        var p = patch(), n; if (!p) return err('Choose a handover first.'); if (f.kind === 'input' && !p[f.field]) return err('Please fill this in, or leave it as it is.');
        if (f.field === 'email' && !V.validEmail(p.email)) return err('That email address does not look right.');
        if (f.field === 'start' && r.purchaseDate && p.start < r.purchaseDate) return err('That is before the purchase date, ' + nice(r.purchaseDate) + '.');
        if (f.kind === 'input' && p[f.field] === f.value) return err('Nothing has changed. Choose Leave as it is if this is right.');
        try { n = V.withPatch(r, p); } catch (er) { return err(er.message); } b.disabled = true;
        save(n).then(function () { done([r], 'Updated ' + n.firstName + '. Next: ' + nextText(n) + '.'); }, function (er) { b.disabled = false; err('Could not save: ' + (er.message || er)); }); }; }); }

  function modal(html) { var m = document.getElementById('fx-modal'); m.innerHTML = '<div class="fx-ov"><div class="fx-dlg" role="dialog" aria-modal="true">' + html + '</div></div>';
    m.querySelectorAll('[data-close]').forEach(function (b) { b.onclick = function () { m.innerHTML = ''; }; }); return m; }
  function journey(id) { var r = recs.find(function (x) { return x.id === id; }), t = today(), tl = F.timeline(r, t);
    var m = modal('<div class="fx-h">' + e(r.firstName + ' ' + r.lastName) + '</div><div class="fx-sub">' + e(r.car || '') + (r.path === 'kit' ? ' &middot; Keep in touch' : ' &middot; ' + r.term + ' month agreement, collected ' + nice(r.start) + (r.purchaseDate ? ', bought ' + nice(r.purchaseDate) : '')) + '</div>'
      + '<ol class="fx-tl">' + tl.map(function (x) { return '<li class="fx-t-' + x.state + '"><span class="fx-tm">' + (x.m != null ? 'Month ' + x.m : '') + '</span><b>' + e(x.label) + '</b><small>' + STATE[x.state] + (x.date ? ' &middot; ' + nice(x.date) : '') + '</small></li>'; }).join('') + '</ol>'
      + (r.notes ? '<div class="fx-meta">' + e(r.notes) + '</div>' : '')
      + '<div class="fx-actions">' + (F.status(r, t) === 'due' || F.status(r, t) === 'overdue' ? '<button class="fx-btn" id="fx-js">Send next follow up</button>' : '')
      + (r.path === 'kit' ? '' : '<button class="fx-ghost" id="fx-jp">Purchase progress</button>') + '<button class="fx-ghost" id="fx-je">Edit</button><button class="fx-ghost' + (r.stopped ? '' : ' fx-danger') + '" id="fx-jstop">' + (r.stopped ? 'Resume journey' : 'Stop follow ups') + '</button><button class="fx-ghost" data-close>Close</button></div>');
    if (document.getElementById('fx-js')) document.getElementById('fx-js').onclick = function () { send(id); };
    document.getElementById('fx-je').onclick = function () { form(id); };
    if (document.getElementById('fx-jp')) document.getElementById('fx-jp').onclick = function () { progress(id); };
    document.getElementById('fx-jstop').onclick = function () { save(Object.assign({}, r, { stopped: !r.stopped })).then(function () { render('app', (r.stopped ? 'Journey resumed for ' : 'Follow ups stopped for ') + r.firstName + '.'); }); };
  }
  function form(id, pre) { var r = id ? recs.find(function (x) { return x.id === id; }) : (pre || {}), t = today(), path = r.path || 'journey';
    var m = modal('<div class="fx-h">' + (id ? 'Edit customer' : 'Add customer') + '</div>'
      + '<div class="fx-seg"><button data-p="journey" class="' + (path === 'journey' ? 'on' : '') + '">Bought a car</button><button data-p="kit" class="' + (path === 'kit' ? 'on' : '') + '">Keep in touch (not bought yet)</button></div>'
      + ['firstName:First name', 'lastName:Surname', 'email:Email address', 'phone:Mobile (optional)', 'car:Car e.g. BMW X1 xDrive23i M Sport', 'reg:Registration (optional)'].map(function (f) { f = f.split(':');
        return '<input class="widget-input" data-f="' + f[0] + '" placeholder="' + f[1] + '" value="' + e(r[f[0]] || '') + '" autocomplete="off">'; }).join('')
      + '<div id="fx-jf"><div class="fx-sub">Protection products they have (shown in the congratulations and initial follow up)</div><div class="fx-chips">'
      + (window.ProductEmail ? ProductEmail.PRODUCTS.map(function (p) { return '<button class="fx-chip' + ((r.products || []).indexOf(p.id) >= 0 ? ' on' : '') + '" data-pr="' + p.id + '">' + e(p.name) + '</button>'; }).join('') : '')
      + '</div><label class="fx-chk"><input type="checkbox" id="fx-incp"' + (!id || Array.isArray(r.products) ? ' checked' : '') + '> Include the product presentation in the initial follow up</label>' + (id ? '' : '<div class="fx-sub">Which email are you sending now?</div><select class="widget-input" data-f="stage" id="fx-stage"></select>'
      + '<div class="fx-sub">Date of this email</div><input class="widget-input" type="date" data-f="sentDate" id="fx-sent" value="' + t + '">')
      + '<div class="fx-two"><label><span class="fx-sub">Agreement term (months)</span><input class="widget-input" type="number" min="24" max="60" step="1" data-f="term" id="fx-term" value="' + (r.term || 48) + '"></label>'
      + '<label><span class="fx-sub">Collection date (journey starts here)</span><input class="widget-input" type="date" data-f="start" id="fx-start" value="' + (r.start || t) + '"></label></div>'
      + '<div class="fx-two"><label><span class="fx-sub">Purchase date</span><input class="widget-input" type="date" data-f="purchaseDate" id="fx-buy" value="' + (r.purchaseDate || '') + '"></label><span></span></div><p class="fx-hint" id="fx-hint"></p></div>'
      + '<input class="widget-input" data-f="swipeCustomerId" placeholder="Dan Sells Finder customer ID (optional link)" value="' + e(r.swipeCustomerId || '') + '" autocomplete="off">'
      + '<textarea class="widget-input" data-f="notes" placeholder="Private notes (encrypted)">' + e(r.notes || '') + '</textarea><p class="fx-msg" id="fx-ferr"></p>'
      + '<div class="fx-actions"><button class="fx-btn" id="fx-save">' + (id ? 'Save' : 'Save and open email') + '</button><button class="fx-ghost" data-close>Cancel</button></div>');
    var startTouched = !!id, buyTouched = !!id, warned = '';
    function sync() { var jf = document.getElementById('fx-jf'); jf.style.display = path === 'kit' ? 'none' : ''; if (path === 'kit') return;
      var term = +document.getElementById('fx-term').value || 48, sel = document.getElementById('fx-stage'), st; try { st = F.stagesFor(term); } catch (er) { document.getElementById('fx-hint').textContent = er.message; return; }
      if (sel) { var cur = sel.value || 'buy'; sel.innerHTML = st.map(function (s) { return '<option value="' + s.id + '"' + (s.id === cur ? ' selected' : '') + '>' + (s.m == null ? 'Purchase' : 'Month ' + s.m) + ': ' + s.label + '</option>'; }).join('');
        var at = st.filter(function (s) { return s.id === sel.value; })[0] || st[0];
        var sent = document.getElementById('fx-sent').value || t;
        if (!startTouched) document.getElementById('fx-start').value = at.kind === 'purchase' ? sent : F.addDays(F.addMonths(sent, -at.m), -(at.days || 0));
        if (!buyTouched) document.getElementById('fx-buy').value = at.kind === 'purchase' ? sent : '';
        var tmp = { start: document.getElementById('fx-start').value, purchaseDate: document.getElementById('fx-buy').value };
        var nx = st[st.indexOf(at) + 1];
        document.getElementById('fx-hint').textContent = (st.indexOf(at) > 0 ? 'Joining the journey at ' + at.label.toLowerCase() + '. Earlier emails are marked not tracked. ' : '') + (nx ? 'After this one, next is ' + nx.label.toLowerCase() + ' on ' + nice(F.planDate(tmp, nx)) + '.' : 'This is the last email in the journey.'); } }
    m.querySelectorAll('[data-pr]').forEach(function (b) { b.onclick = function () { b.classList.toggle('on'); }; });
    m.querySelectorAll('[data-p]').forEach(function (b) { b.onclick = function () { path = b.getAttribute('data-p'); m.querySelectorAll('[data-p]').forEach(function (x) { x.classList.toggle('on', x === b); }); sync(); }; });
    ['fx-stage', 'fx-sent', 'fx-term'].forEach(function (i) { var x = document.getElementById(i); if (x) x.addEventListener('input', sync); });
    document.getElementById('fx-start').addEventListener('input', function () { startTouched = true; sync(); });
    document.getElementById('fx-buy').addEventListener('input', function () { buyTouched = true; sync(); }); sync();
    document.getElementById('fx-save').onclick = function () { var f = {}; m.querySelectorAll('[data-f]').forEach(function (i) { f[i.getAttribute('data-f')] = i.value; }); f.path = path; if (!f.purchaseDate) delete f.purchaseDate;
      f.products = path === 'journey' && document.getElementById('fx-incp').checked ? [].map.call(m.querySelectorAll('[data-pr].on'), function (b) { return b.getAttribute('data-pr'); }) : null;
      var V = window.FollowUpsReview; if (V) { f.reg = V.regKey(f.reg); if (!f.firstName.trim() || !V.validEmail(f.email)) { document.getElementById('fx-ferr').textContent = !f.firstName.trim() ? 'First name is needed' : 'That email address does not look right'; return; }
        var twin = !id && recs.find(function (x) { return V.emailKey(x.email) === V.emailKey(f.email); }); if (twin && warned !== V.emailKey(f.email)) { warned = V.emailKey(f.email);
          document.getElementById('fx-ferr').textContent = twin.firstName + ' ' + twin.lastName + ' is already here with this email' + (twin.car ? ' (' + twin.car + ')' : '') + '. Press save again if this is a second car.'; return; } }
      var rec; try { if (id) { rec = F.withDue(Object.assign({}, r, f, { term: +f.term || 48 })); F.stagesFor(rec.term); } else rec = F.newRecord(f, t); }
      catch (er) { document.getElementById('fx-ferr').textContent = er.message; return; }
      save(rec).then(function () { if (id) return render('app', 'Saved. ' + (rec.due ? 'Next follow up ' + nice(rec.due) + '.' : ''));
        render('app', 'Saved ' + rec.firstName + '.'); send(rec.id, f.sentDate); }, function (er) { document.getElementById('fx-ferr').textContent = er.message; }); };
  }
  /* ---------- purchase progress (links.html Purchase Thank You chips). Saved on the encrypted record and, for SwipeToDrive
     customers, on customers.desk.purchase_progress via window.FU_PROGRESS so it restores anywhere. ---------- */
  function progHtml(p) { p = F.normProgress(p);
    function chip(id, on, label, kind) { return '<button type="button" class="fx-pc' + (on ? ' on' : '') + (kind ? ' fx-pc-' + kind : '') + '" data-pg="' + id + '" aria-pressed="' + !!on + '"><i></i>' + label + '</button>'; }
    return '<div class="fx-prog" id="fx-prog"><div class="fx-pt">Purchase progress <small>Tick what they have done so far. The link updates to match.</small></div>'
      + '<span class="fx-pl">What did they buy?</span><div class="fx-pr">' + chip('t-stock', p.type === 'stock', 'Stock New Car', 'one') + chip('t-order', p.type === 'order', 'Factory Order', 'one') + chip('t-used', p.type === 'used', 'BMW Used', 'one') + '</div>'
      + '<span class="fx-pl">Has the customer seen the car in person?</span><div class="fx-pr">' + chip('s-yes', p.seen === 'yes', 'Seen in person', 'one') + chip('s-no', p.seen === 'no', 'Not seen: add extra info', 'one') + '</div>'
      + '<span class="fx-pl">Documents</span><div class="fx-pr">' + chip('deposit', p.deposit, 'Deposit Paid') + chip('finance', p.finance === 'yes', 'Proposal Form') + chip('na', p.finance === 'na', 'N/A: Cash Buyer', 'one') + chip('order', p.order, 'Signed Order Form') + '</div>'
      + '<span class="fx-pl">Products taken <small>(anything not ticked gets a gentle mention)</small></span><div class="fx-pr">' + Object.keys(F.PCHIPS).map(function (k) { return chip('p-' + k, (p.products || []).indexOf(k) >= 0, e(F.PCHIPS[k])); }).join('') + '</div>'
      + '<div class="fx-plink"><b>Link</b> <code id="fx-plk"></code></div><p class="fx-hint" id="fx-pmsg">' + (p.updated_at ? '' : '') + '</p></div>'; }
  function progTap(p, id) { p = F.normProgress(p);
    if (id === 'deposit') p.deposit = !p.deposit; else if (id === 'order') p.order = !p.order;
    else if (id === 'finance') p.finance = p.finance === 'yes' ? 'no' : 'yes'; else if (id === 'na') p.finance = p.finance === 'na' ? 'no' : 'na';
    else if (id.indexOf('t-') === 0) { var t = id.slice(2); p.type = p.type === t ? null : t; } else if (id.indexOf('p-') === 0) { var pk = id.slice(2), l = (p.products || []).slice(), ix = l.indexOf(pk); if (ix >= 0) l.splice(ix, 1); else l.push(pk); p.products = l; p = F.normProgress(p); } else if (id.indexOf('s-') === 0) { var v = id.slice(2); p.seen = p.seen === v ? null : v; }
    return p; }
  function progStamp(when, by) { return when ? 'Last saved ' + new Date(when).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + (by ? ' by ' + by : '') : ''; }
  /* restore: the newest of the encrypted record and the SwipeToDrive customer record wins */
  function progRestore(rec) { var PROG = window.FU_PROGRESS; if (!PROG || !rec.swipeCustomerId) return Promise.resolve(rec);
    return PROG.get(rec.swipeCustomerId).then(function (d) { if (d && (!rec.progress || String(d.updated_at || '') > String(rec.progress.updated_at || ''))) rec.progress = d; return rec; }, function () { return rec; }); }
  var progT = null;
  function progSave(rec, msgEl) { clearTimeout(progT); progT = setTimeout(function () { var PROG = window.FU_PROGRESS, by = PROG && PROG.by ? PROG.by() : '';
      var np = F.normProgress(rec.progress); if (!np.token) np.token = F.newToken(); rec.progress = Object.assign(np, { updated_at: new Date().toISOString(), updated_by_name: by });
      Promise.all([save(rec), PROG && rec.swipeCustomerId ? PROG.set(rec.swipeCustomerId, rec.progress) : null])
        .then(function () { if (msgEl) msgEl.textContent = progStamp(rec.progress.updated_at, by) + (rec.swipeCustomerId ? ', on their Dan Sells Finder record too.' : '.'); },
          function (er) { if (msgEl) msgEl.textContent = 'Could not save: ' + (er.message || er); }); }, 500); }
  function progBind(m, rec, onChange) { var box = m.querySelector('#fx-prog'); if (!box) return;
    function paint() { var p = F.normProgress(rec.progress); box.querySelector('#fx-plk').textContent = F.tyLink(rec).replace('https://', '');
      box.querySelectorAll('[data-pg]').forEach(function (b) { var id = b.getAttribute('data-pg'), on = id === 'deposit' ? p.deposit : id === 'order' ? p.order : id === 'finance' ? p.finance === 'yes' : id === 'na' ? p.finance === 'na' : id.indexOf('t-') === 0 ? p.type === id.slice(2) : id.indexOf('p-') === 0 ? (p.products || []).indexOf(id.slice(2)) >= 0 : p.seen === id.slice(2);
        b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', !!on); }); }
    box.querySelector('#fx-pmsg').textContent = rec.progress && rec.progress.updated_at ? progStamp(rec.progress.updated_at, rec.progress.updated_by_name) : '';
    box.querySelectorAll('[data-pg]').forEach(function (b) { b.onclick = function () { var tk = F.normProgress(rec.progress).token || F.newToken(); rec.progress = Object.assign(progTap(rec.progress, b.getAttribute('data-pg')), { token: tk, updated_at: (rec.progress || {}).updated_at, updated_by_name: (rec.progress || {}).updated_by_name });
      paint(); box.querySelector('#fx-pmsg').textContent = 'Saving...'; progSave(rec, box.querySelector('#fx-pmsg')); if (onChange) onChange(); }; }); paint(); }
  function waBtn(rec, v, stage) { return '<a class="fx-wa" id="fx-wa" href="' + e(F.waLink(rec, rec.phone, v, stage)) + '" target="_blank" rel="noopener">Send by WhatsApp</a>'; }
  /* progress sheet: update the ticks any time after purchase and resend the updated link */
  function progress(id) { var r = recs.find(function (x) { return x.id === id; }); progRestore(r).then(function (rec) {
    var pv = chosenStyle(), buy = F.stagesFor(rec.term || 48).filter(function (x) { return x.kind === 'purchase'; })[0];
    var m = modal('<div class="fx-h">Purchase progress for ' + e(rec.firstName) + '</div><div class="fx-sub">' + e(rec.car || '') + '</div>' + progHtml(rec.progress) + segHtml(pv)
      + '<div class="fx-actions"><button class="fx-btn" id="fx-pmail">Copy and open Outlook</button>' + waBtn(rec, pv, buy) + '<button class="fx-ghost" id="fx-pcopy">Copy message</button><button class="fx-ghost" data-close>Close</button></div>');
    progBind(m, rec, function () { m.querySelector('#fx-wa').href = F.waLink(rec, rec.phone, pv, buy); });
    segBind(m, function (v) { pv = v; m.querySelector('#fx-wa').href = F.waLink(rec, rec.phone, pv, buy); });
    m.querySelector('#fx-pmail').onclick = function () { var mail = F.build(rec, pv, buy);
      window.EmailSignature.openEmail(mail).then(function (ok) { m.querySelector('#fx-pmsg') && (m.querySelector('#fx-pmsg').textContent = ok ? EmailSignature.TOAST : EmailSignature.TOAST_FAIL); }); };
    m.querySelector('#fx-pcopy').onclick = function () { copyText(F.waText(rec, pv, buy), m.querySelector('#fx-pmsg'), 'Copied.'); }; }); }
  var sendDate = null, pending = null;
  function send(id, onDate) { sel = recs.find(function (x) { return x.id === id; }); sendDate = onDate || today(); variant = chosenStyle(); var k = F.nextStage(sel); draw(); if (k && k.kind === 'purchase') { var was = JSON.stringify(sel.progress || null), me = sel; progRestore(sel).then(function () { if (sel === me && JSON.stringify(sel.progress || null) !== was && document.getElementById('fx-prog')) draw(); }); } }
  function metaHtml(mail) { return '<b>To:</b> ' + e(mail.to) + (mail.cc ? '<br><b>Cc:</b> ' + e(mail.cc) : '') + '<br><b>Subject:</b> ' + e(mail.subject); }
  function draw() { var stg = F.nextStage(sel), mail = F.build(sel, variant);
    var m = modal('<div class="fx-h">Send next follow up to ' + e(sel.firstName) + '</div><div class="fx-sub">' + e(stg.label) + (stg.m != null ? ' &middot; month ' + stg.m + ' of ' + sel.term : '') + '</div>' + segHtml(variant)
      + (stg.kind === 'purchase' ? progHtml(sel.progress) : '') + '<div class="fx-meta" id="fx-meta">' + metaHtml(mail) + '</div><div class="fx-prev">' + mail.html + '</div>'
      + (stg.kind === 'initial' && !mail.products && window.dashOpen ? '<p class="fx-hint">Tip: send the Product presentation email too. <a href="#p=presentation">Open it</a></p>' : '')
      + '<p class="fx-msg" id="fx-smsg">Nothing sends from here. The email is copied, then Outlook opens a new message. Long press in the body and tap Paste, then press Send.</p>'
      + '<div class="fx-actions"><button class="fx-btn" id="fx-open">Copy and open Outlook</button>' + waBtn(sel, variant, stg) + '<button class="fx-ghost" id="fx-copy">Copy message</button><button class="fx-ok" id="fx-done">Mark as sent</button><button class="fx-ghost" data-close>Close</button></div>');
    function repaint() { mail = F.build(sel, variant); m.querySelector('.fx-prev').innerHTML = mail.html; m.querySelector('#fx-meta').innerHTML = metaHtml(mail); m.querySelector('#fx-wa').href = F.waLink(sel, sel.phone, variant, stg); }
    segBind(m, function (v) { variant = v; repaint(); });
    document.getElementById('fx-copy').onclick = function () { copyText(F.waText(sel, variant, stg), document.getElementById('fx-smsg'), 'Message copied. Paste it into WhatsApp or a text.'); };
    if (stg.kind === 'purchase') progBind(m, sel, repaint);
    document.getElementById('fx-open').onclick = function () {
      window.EmailSignature.openEmail(mail).then(function (ok) {
        var el = document.getElementById('fx-smsg');
        if (el) el.textContent = (ok ? EmailSignature.TOAST : EmailSignature.TOAST_FAIL) + ' Once sent, press Mark as sent.';
      }); };
    document.getElementById('fx-done').onclick = function () { var n = F.markSent(sel, sendDate, variant); save(n).then(function () { render('app', 'Marked as sent. ' + (n.due ? 'Next for ' + n.firstName + ': ' + stageLabel(n).toLowerCase() + ' on ' + nice(n.due) + '.' : n.firstName + ' has completed the journey.')); }); };
  }

  /* ---------- start ---------- */
  function start() { if (/[?&]fu=1/.test(location.search) && window.dashOpen) window.dashOpen('followups'); store.init().then(store.user).then(function (u) { if (!u) return render('signin'); uid = String(u.id || u.email || '');
    return store.getVault().then(function (v) { vault = v; render(v ? 'unlock' : 'create'); }); })
    .catch(function (er) { shell('<p class="fx-msg">Follow ups could not load: ' + e(er.message || er) + '</p>'); }); }
  window.FollowUpsUI = { mount: function (el) { root = el; start(); }, open: function (id) { journey(id); }, progress: function (id) { progress(id); },
    /* open Add customer prefilled (from a SwipeToDrive customer record); waits for unlock if locked. The customer id is stored inside the encrypted record. */
    addFor: function (pre) { var ex = pre && pre.swipeCustomerId && recs.find(function (r) { return r.swipeCustomerId === pre.swipeCustomerId; });
      if (key && root && root.querySelector('#fx-add')) { if (ex) journey(ex.id); else form(null, pre); } else pending = pre; } };
  var host = document.getElementById('fx-root'); if (host && !window.FU_DEFER) window.FollowUpsUI.mount(host);
})();
