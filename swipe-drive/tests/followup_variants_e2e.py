"""Follow up versions (Short, Medium, Friendly): the selector, the preview, Copy and open Outlook, WhatsApp and Copy message all follow the pick,
and the last pick is remembered on the device. Demo mode, fake data, nothing is sent. Usage: python3 tests/followup_variants_e2e.py BASE [SHOTDIR]"""
import asyncio, sys, urllib.parse
from playwright.async_api import async_playwright
BASE = sys.argv[1].rstrip('/') + '/'; SHOT = sys.argv[2] if len(sys.argv) > 2 else None
DEMO = "window.CT_CONFIG={MODE:'demo',DAN_WA:'447827138197',GOOGLE_LOGIN_ENABLED:false};"
SEED = """(function(){var d=JSON.parse(localStorage.getItem('ctDemoV1')||'{}');d.customers=(d.customers||[]).concat([{id:'c-fv1',name:'Ann Example',email:'ann@example.com',phone:'07700900123',owner_staff_id:null,models:['X1'],desk:{},comms_consent_at:new Date().toISOString(),created_at:new Date().toISOString()}]);localStorage.setItem('ctDemoV1',JSON.stringify(d));})()"""
res = []
def ok(c, m): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m)
async def shot(pg, n, top=True):
    await pg.evaluate("document.querySelector('%s').scrollIntoView({block:'%s'})" % ('.fx-h' if top else '.fx-actions', 'start' if top else 'end')); await pg.wait_for_timeout(150)
    if SHOT: await pg.screenshot(path=f'{SHOT}/{n}.png')
async def run(p, name, vp, mobile, stage):
    b = await p.chromium.launch(channel='chrome')
    ctx = await b.new_context(viewport=vp, is_mobile=mobile, has_touch=mobile, device_scale_factor=2, permissions=['clipboard-read', 'clipboard-write'])
    await ctx.add_init_script("localStorage.setItem('sdIntroSeen','1');localStorage.setItem('sd_cookie_consent_v1','no');localStorage.setItem('sd_discover_tutorial_v1','1');")
    await ctx.route('**/swipe-drive/config.js*', lambda r: r.fulfill(body=DEMO, content_type='text/javascript'))
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(BASE + '#signin'); await pg.wait_for_selector('#loader', state='hidden'); await pg.wait_for_selector('#siEmail'); await pg.fill('#siEmail', 'dan@example.com'); await pg.click('#signinForm button[type=submit]'); await pg.click('[data-demo=admin]')
    await pg.wait_for_timeout(1200); await pg.evaluate(SEED); await pg.evaluate("location.hash='#me'"); await pg.wait_for_timeout(400); await pg.evaluate("location.hash='#team'"); await pg.wait_for_timeout(1200)
    await pg.locator('.ct-c[data-cid="c-fv1"] [data-hub=followups]').click(); await pg.wait_for_timeout(1200)
    await pg.fill('#fx-p1', 'fake passphrase 123'); await pg.fill('#fx-p2', 'fake passphrase 123'); await pg.check('#fx-ack'); await pg.click('#fx-go'); await pg.wait_for_timeout(5000)
    await pg.select_option('#fx-stage', stage); await pg.click('#fx-save'); await pg.wait_for_selector('.fx-ver', timeout=8000); await pg.wait_for_timeout(400)
    labels = [t.split('\n')[0] for t in await pg.locator('.fx-vb').all_inner_texts()]
    ok(labels == ['Short', 'Medium', 'Friendly'], f'{name}: three versions in order {labels}')
    ok(await pg.locator('.fx-vb.on').get_attribute('data-v') == '1', f'{name}: Medium is the default')
    ok(await pg.locator('#fx-open').count() == 1 and await pg.locator('#fx-wa').count() == 1 and await pg.locator('#fx-copy').count() == 1, f'{name}: Outlook, WhatsApp and Copy buttons are all there')
    await pg.evaluate("window.__opened=null;EmailSignature.openEmail=function(m){window.__opened=m;return Promise.resolve(true)}")
    sizes = {}
    for i, v in enumerate(['Short', 'Medium', 'Friendly']):
        await pg.locator(f'.fx-vb[data-v="{i}"]').click(); await pg.wait_for_timeout(200)
        prev = (await pg.inner_text('.fx-prev')).strip(); sizes[v] = len(prev.split())
        ok(await pg.locator('.fx-vb.on').get_attribute('data-v') == str(i), f'{name}: {v} selected')
        ok('Daniel Cane' in prev and 'BMW Sales Executive' in prev and 'Hedin Automotive' in prev and 'Ruxley' in prev and 'gmail' not in prev.lower(), f'{name}: {v} email keeps the full signature')
        subj = await pg.inner_text('#fx-meta')
        await pg.click('#fx-open'); await pg.wait_for_timeout(200)
        m = await pg.evaluate("window.__opened")
        ok(m and m['subject'] in subj and 'Daniel Cane' in m['html'] and m['to'] == 'ann@example.com', f'{name}: Copy and open Outlook uses the {v} email')
        wa = urllib.parse.unquote((await pg.get_attribute('#fx-wa', 'href')).split('text=')[1])
        ok(wa.startswith('Hi Ann,') and wa.endswith('Dan') and 'wa.me/447827138197' not in wa and 'Daniel Cane' not in wa, f'{name}: WhatsApp text is the {v} version')
        await pg.click('#fx-copy'); await pg.wait_for_timeout(300)
        clip = await pg.evaluate("navigator.clipboard.readText()")
        ok(clip == wa, f'{name}: Copy message copies the {v} WhatsApp text')
        if i == 0: ok(len(wa.split('\n\n')) <= 4, f'{name}: Short WhatsApp is a few lines'); await shot(pg, f'{name}-short')
        if i == 1: await shot(pg, f'{name}-medium'); await shot(pg, f'{name}-medium-buttons', False)
        if i == 2: await shot(pg, f'{name}-friendly')
    ok(sizes['Short'] < sizes['Medium'] and sizes['Medium'] <= sizes['Friendly'] + 10, f'{name}: lengths step up {sizes}')
    stored = await pg.evaluate("Object.keys(localStorage).filter(k=>k.indexOf('dsf_fu_style_v1')===0).map(k=>localStorage.getItem(k))")
    ok(stored == ['2'], f'{name}: last choice remembered on the device {stored}')
    await pg.click('[data-close]'); await pg.wait_for_timeout(200); await pg.reload(); await pg.wait_for_timeout(1500)
    ok(await pg.evaluate("Object.keys(localStorage).filter(k=>k.indexOf('dsf_fu_style_v1')===0).map(k=>localStorage.getItem(k))") == ['2'], f'{name}: still remembered after a reload')
    ok(not errs, f'{name}: no page errors {errs}')
    await b.close()
async def main():
    async with async_playwright() as p:
        await run(p, 'mobile-initial', {'width': 375, 'height': 812}, True, 'm0')
        await run(p, 'desktop-initial', {'width': 1280, 'height': 900}, False, 'm0')
        await run(p, 'mobile-review', {'width': 375, 'height': 812}, True, 'm36')
asyncio.run(main())
print('passed', sum(res), 'of', len(res)); sys.exit(0 if all(res) else 1)
