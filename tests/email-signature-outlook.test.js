const assert = require('assert');
const { EventEmitter } = require('events');

function loadSig() {
  delete require.cache[require.resolve('../email-signature.js')];
  return require('../email-signature.js');
}

const mail = {
  to: 'jo@example.com',
  cc: 'Sergio.Garaguso@hedinautomotive.co.uk',
  subject: 'Your new BMW',
  html: '<p>Hello Jo</p>',
  text: 'Hello Jo'
};

const SIG = loadSig();
assert.ok(SIG.composeUrl({ to: mail.to, cc: mail.cc, subject: mail.subject, mobile: true })
  .startsWith('ms-outlook://compose?to=jo%40example.com'));
assert.ok(SIG.composeUrl({ to: mail.to, cc: mail.cc, subject: mail.subject, mobile: true })
  .includes('cc=Sergio.Garaguso%40hedinautomotive.co.uk'));
assert.ok(SIG.composeUrl({ to: mail.to, cc: mail.cc, subject: mail.subject, mobile: true })
  .includes('subject=Your%20new%20BMW'));
assert.ok(!/body=/.test(SIG.composeUrl({ to: mail.to, cc: mail.cc, subject: mail.subject, mobile: true })));
assert.strictEqual(
  SIG.composeUrl({ to: mail.to, cc: mail.cc, subject: mail.subject, mobile: false }),
  'mailto:jo%40example.com?cc=Sergio.Garaguso%40hedinautomotive.co.uk&subject=Your%20new%20BMW'
);
assert.strictEqual(
  SIG.webComposeUrl(mail),
  'https://outlook.office.com/mail/deeplink/compose?to=jo%40example.com&cc=Sergio.Garaguso%40hedinautomotive.co.uk&subject=Your%20new%20BMW'
);
assert.ok(!/body=/.test(SIG.webComposeUrl(mail)));
assert.ok(SIG.isMobileUa('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'));
assert.ok(SIG.isMobileUa('Mozilla/5.0 (Linux; Android 14)'));
assert.ok(!SIG.isMobileUa('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'));
console.log('compose URLs ok');

function installDom(opts) {
  const clicks = [];
  const listeners = new EventEmitter();
  let hidden = !!opts.hidden;
  const body = {
    appendChild(el) { this._child = el; return el; },
    removeChild(el) { if (this._child === el) this._child = null; return el; }
  };
  const document = {
    body,
    hidden,
    addEventListener(type, fn) { listeners.on(type, fn); },
    removeEventListener(type, fn) { listeners.off(type, fn); },
    createElement(tag) {
      const el = {
        tagName: tag,
        href: '',
        target: '',
        rel: '',
        style: { cssText: '' },
        click() { clicks.push({ href: el.href, target: el.target, rel: el.rel }); }
      };
      return el;
    }
  };
  const location = { href: 'https://dan-sells.co.uk/swipe-drive/#followups' };
  let copyStarted = 0, copyResolve, copyReject;
  const copyGate = new Promise((res, rej) => { copyResolve = res; copyReject = rej; });
  const clipboardWrites = [];
  const clipboard = {
    write(items) {
      copyStarted++;
      clipboardWrites.push(items);
      return copyGate;
    },
    writeText(t) {
      copyStarted++;
      clipboardWrites.push(t);
      return copyGate;
    }
  };
  global.ClipboardItem = function (x) { this.x = x; };
  global.document = document;
  global.location = location;
  global.window = global;
  const nav = global.navigator;
  const prevClip = Object.getOwnPropertyDescriptor(nav, 'clipboard');
  const prevUA = Object.getOwnPropertyDescriptor(nav, 'userAgent');
  Object.defineProperty(nav, 'clipboard', { configurable: true, enumerable: true, value: clipboard });
  Object.defineProperty(nav, 'userAgent', { configurable: true, enumerable: true, value: opts.ua || 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' });
  const timers = [];
  const realSetTimeout = global.setTimeout;
  const realClear = global.clearTimeout;
  if (opts.fakeTimers) {
    global.setTimeout = function (fn, ms) { timers.push({ fn, ms }); return timers.length; };
    global.clearTimeout = function () {};
  }
  return {
    clicks, location, clipboardWrites,
    get copyStarted() { return copyStarted; },
    resolveCopy() { copyResolve(); return copyGate; },
    rejectCopy() { copyReject(new Error('blocked')); return copyGate.catch(() => {}); },
    hide() { hidden = true; document.hidden = true; listeners.emit('visibilitychange'); },
    runTimers() { timers.slice().forEach(t => t.fn()); },
    timers,
    restore() {
      delete global.document; delete global.location;
      delete global.window; delete global.ClipboardItem;
      if (prevClip) Object.defineProperty(nav, 'clipboard', prevClip); else delete nav.clipboard;
      if (prevUA) Object.defineProperty(nav, 'userAgent', prevUA); else delete nav.userAgent;
      global.setTimeout = realSetTimeout; global.clearTimeout = realClear;
    }
  };
}

(async function () {
  let env = installDom({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', fakeTimers: true });
  try {
    const S = loadSig();
    const opened = [];
    const done = S.openEmail(Object.assign({ mobile: true }, mail));
    assert.strictEqual(env.copyStarted, 1, 'copy starts in the same turn');
    assert.strictEqual(env.clicks.length, 1, 'Outlook app is opened before copy settles');
    assert.ok(env.clicks[0].href.startsWith('ms-outlook://compose?to=jo%40example.com'));
    assert.ok(!/body=/.test(env.clicks[0].href));
    assert.strictEqual(env.clicks[0].target, '_blank');
    assert.strictEqual(env.location.href, 'https://dan-sells.co.uk/swipe-drive/#followups', 'staff page is not navigated');
    await env.resolveCopy();
    assert.strictEqual(await done, true);
    env.hide();
    env.runTimers();
    assert.strictEqual(env.clicks.length, 1, 'no web fallback if Outlook opened');
    console.log('mobile: open app in the same tap, no page navigation, no fallback ok');
  } finally { env.restore(); }

  env = installDom({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', fakeTimers: true });
  try {
    const S = loadSig();
    const done = S.openEmail(Object.assign({ mobile: true }, mail));
    assert.ok(env.clicks[0].href.startsWith('ms-outlook://compose?'));
    await env.resolveCopy();
    await done;
    env.runTimers();
    assert.strictEqual(env.clicks.length, 2, 'web fallback if the app did not take over');
    assert.ok(env.clicks[1].href.startsWith('https://outlook.office.com/mail/deeplink/compose?to=jo%40example.com'));
    assert.ok(!/body=/.test(env.clicks[1].href));
    console.log('mobile: Outlook on the web fallback ok');
  } finally { env.restore(); }

  env = installDom({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', fakeTimers: true });
  try {
    const S = loadSig();
    const done = S.openEmail(Object.assign({ mobile: false }, mail));
    assert.strictEqual(env.copyStarted, 1);
    assert.strictEqual(env.clicks.length, 0);
    assert.ok(env.location.href.startsWith('mailto:jo%40example.com?cc=Sergio.Garaguso%40hedinautomotive.co.uk&subject='));
    assert.ok(!/body=/.test(env.location.href));
    await env.rejectCopy();
    assert.strictEqual(await done, false);
    env.runTimers();
    assert.strictEqual(env.clicks.length, 0, 'desktop has no web fallback timer');
    console.log('desktop: mailto in the same tap even if copy is blocked ok');
  } finally { env.restore(); }

  console.log('all email-signature outlook tests passed');
})().catch(err => { console.error(err); process.exit(1); });
