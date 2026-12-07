/* "WhatsApp me the model you want": a small bottom sheet that builds a useful WhatsApp message first.
   Any link with data-wa-figures opens it. The link's own href still works without JavaScript, and with
   ctrl/cmd/middle click. Everything in the sheet is optional. The final button is a real wa.me link, so the
   site's existing whatsapp_click event fires on it as on every other WhatsApp link. */
(function () {
  var WA = 'https://wa.me/447827138197?text=';
  var MODELS = ['1 Series', '2 Series', '3 Series', '4 Series', '5 Series', 'X1', 'X2', 'X3', 'X5', 'iX1', 'i4', 'i5', 'iX', 'Other'];
  var PAY = [['u300', 'Under \u00a3300'], ['300', '\u00a3300-\u00a3400'], ['400', '\u00a3400-\u00a3500'], ['500', '\u00a3500+'], ['cash', 'Outright / cash'], ['unsure', 'Not sure yet']];
  var S = { model: '', other: '', pay: '', typed: '', px: '', reg: '' };
  var root, opener, built = false;
  function $(s, r) { return (r || root).querySelector(s); }
  function track(e, p) { try { if (window.gtag) window.gtag('event', e, Object.assign({ page: (location.pathname.split('/').pop() || 'index.html'), transport_type: 'beacon' }, p || {})); } catch (x) {} }
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  function modelText() {
    var m = S.other.trim() || (S.model && S.model !== 'Other' ? S.model : '');
    return m;
  }
  function payText() {
    var t = S.typed.replace(/\D/g, '').slice(0, 5);
    if (t) return 'I\u2019d like to pay around \u00a3' + Number(t).toLocaleString('en-GB') + ' a month';
    return { u300: 'I\u2019d like to pay under \u00a3300 a month', '300': 'I\u2019d like to pay \u00a3300-\u00a3400 a month', '400': 'I\u2019d like to pay \u00a3400-\u00a3500 a month',
      '500': 'I\u2019d like to pay \u00a3500 or more a month', cash: 'I\u2019d like to pay outright', unsure: 'I\u2019m not sure yet how I\u2019d like to pay' }[S.pay] || '';
  }
  function pxText() {
    if (S.px === 'yes') { var r = S.reg.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); if (r.length === 7) r = r.slice(0, 4) + ' ' + r.slice(4); return 'I have a part exchange' + (r ? ' (' + r + ')' : ''); }
    if (S.px === 'no') return 'I don\u2019t have a part exchange';
    return '';
  }
  function message() {
    var m = modelText(), out = 'Hi Dan, I\u2019m after a new BMW' + (m ? ' ' + m : '') + '.';
    var bits = [payText(), pxText()].filter(Boolean);
    if (bits.length) out += ' ' + bits.join(', and ') + '.';
    return out + ' Could you send me your current figures?';
  }
  function refresh() {
    var msg = message();
    $('#waSheetMsg').textContent = msg;
    $('#waSheetGo').href = WA + encodeURIComponent(msg);
    $('#waSheetReg').hidden = S.px !== 'yes';
    $('#waSheetOther').hidden = S.model !== 'Other';
    root.querySelectorAll('[data-k]').forEach(function (b) { b.setAttribute('aria-pressed', S[b.getAttribute('data-k')] === b.getAttribute('data-v') ? 'true' : 'false'); });
  }
  function chips(k, items) {
    return items.map(function (it) { var v = Array.isArray(it) ? it[0] : it, l = Array.isArray(it) ? it[1] : it;
      return '<button type="button" class="was-chip" data-k="' + k + '" data-v="' + esc(v) + '" aria-pressed="false">' + esc(l) + '</button>'; }).join('');
  }
  function build() {
    root = document.createElement('div'); root.className = 'was-bg'; root.id = 'waSheetBg'; root.hidden = true;
    root.innerHTML = '<div class="was" role="dialog" aria-modal="true" aria-labelledby="waSheetH" tabindex="-1">' +
      '<div class="was-grab" aria-hidden="true"></div>' +
      '<button type="button" class="was-close" id="waSheetClose" aria-label="Close">Close</button>' +
      '<h2 id="waSheetH">Tell me what you&rsquo;re after</h2>' +
      '<p class="was-sub">Three quick taps and your WhatsApp message is written for you. Skip anything you like.</p>' +
      '<fieldset class="was-g"><legend><b>1</b> Which model?</legend><div class="was-chips">' + chips('model', MODELS) + '</div>' +
      '<label class="was-f" id="waSheetOther" hidden>Or type it<input id="waSheetOtherIn" type="text" maxlength="40" autocomplete="off" placeholder="e.g. M340i Touring"/></label></fieldset>' +
      '<fieldset class="was-g"><legend><b>2</b> How would you like to pay?</legend><div class="was-chips">' + chips('pay', PAY) + '</div>' +
      '<label class="was-f">Or type a monthly budget (\u00a3)<input id="waSheetTyped" type="text" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="e.g. 400"/></label></fieldset>' +
      '<fieldset class="was-g"><legend><b>3</b> Part exchange?</legend><div class="was-chips">' + chips('px', [['yes', 'Yes'], ['no', 'No']]) + '</div>' +
      '<label class="was-f" id="waSheetReg" hidden>Reg (optional)<input id="waSheetRegIn" type="text" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="AB12 CDE"/></label></fieldset>' +
      '<div class="was-foot"><p class="was-prev-l">Your message</p><p class="was-prev" id="waSheetMsg" aria-live="polite"></p>' +
      '<a class="btn-fill was-go" id="waSheetGo" href="#" target="_blank" rel="noopener">Open WhatsApp</a>' +
      '<a class="was-skip" id="waSheetSkip" href="#" target="_blank" rel="noopener">Skip, just open WhatsApp</a></div></div>';
    document.body.appendChild(root);
    root.addEventListener('click', function (e) {
      if (e.target === root || e.target.id === 'waSheetClose') return close();
      var b = e.target.closest('[data-k]');
      if (b) { var k = b.getAttribute('data-k'), v = b.getAttribute('data-v'); S[k] = S[k] === v ? '' : v; if (k === 'pay') S.typed = $('#waSheetTyped').value = ''; if (k === 'model' && v !== 'Other') { S.other = ''; $('#waSheetOtherIn').value = ''; } refresh(); return; }
      if (e.target.id === 'waSheetGo') { track('wa_sheet_send', { model: modelText() || 'none', pay: S.typed ? 'typed' : (S.pay || 'none'), part_exchange: S.px || 'none' }); setTimeout(close, 300); }
      if (e.target.id === 'waSheetSkip') { track('wa_sheet_skip'); setTimeout(close, 300); }
    });
    $('#waSheetOtherIn').addEventListener('input', function () { S.other = this.value; refresh(); });
    $('#waSheetTyped').addEventListener('input', function () { S.typed = this.value; if (this.value) S.pay = ''; refresh(); });
    $('#waSheetRegIn').addEventListener('input', function () { S.reg = this.value; this.value = this.value.toUpperCase(); refresh(); });
    document.addEventListener('keydown', function (e) {
      if (root.hidden) return;
      if (e.key === 'Escape') return close();
      if (e.key === 'Tab') {
        var f = Array.prototype.filter.call(root.querySelectorAll('button,a[href],input'), function (x) { return !x.hidden && x.offsetParent !== null && !(x.closest && x.closest('[hidden]')); });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === root.firstChild)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    built = true;
  }
  function open(a) {
    if (!built) build();
    opener = a; root.hidden = false; document.body.style.overflow = 'hidden';
    $('#waSheetSkip').href = WA + encodeURIComponent('Hi Dan, could you send me your current new BMW figures?');
    refresh();
    requestAnimationFrame(function () { root.classList.add('open'); });
    $('.was').focus();
    track('wa_sheet_open');
  }
  function close() {
    if (!built || root.hidden) return;
    root.classList.remove('open'); root.hidden = true; document.body.style.overflow = '';
    try { if (opener) opener.focus(); } catch (x) {}
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-wa-figures]');
    if (!a || e.defaultPrevented) return;
    e.preventDefault(); open(a);
  });
  /* With JavaScript on, the opener stops being a wa.me link (so the sitewide whatsapp_click event fires only when
     the message is actually opened from the sheet); without it, the original wa.me link still works. */
  function arm() { document.querySelectorAll('a[data-wa-figures]').forEach(function (a) { if (a.getAttribute('href').indexOf('wa.me') > -1) { a.setAttribute('data-wa-href', a.getAttribute('href')); a.setAttribute('href', '#whatsapp-figures'); a.removeAttribute('target'); a.setAttribute('role', 'button'); } }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arm); else arm();
  window.dsWaFigures = { message: message, state: S };
})();
