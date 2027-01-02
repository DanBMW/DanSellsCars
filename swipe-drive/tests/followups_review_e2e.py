"""Review data screen with made up customers in demo mode: nothing real is read or sent. Usage: followups_review_e2e.py BASE [SHOTDIR]"""
import asyncio, json, sys
from playwright.async_api import async_playwright
BASE = sys.argv[1].rstrip('/') + '/'; SHOT = sys.argv[2] if len(sys.argv) > 2 else None
DEMO = "window.CT_CONFIG={MODE:'demo',DAN_WA:'447827138197',GOOGLE_LOGIN_ENABLED:false};"
SEED = """async()=>{const F=FollowUps,T=F.iso(new Date()),ago=n=>F.addDays(T,-n),v=await F.makeVault('fake passphrase 123'),rows={};
const mk=o=>F.newRecord(Object.assign({firstName:'Ann',lastName:'Example',email:'ann@example.com',car:'BMW X1',stage:'m0',sentDate:ago(20)},o),T);
const L=[F.markSent(mk({}),ago(20),1),mk({email:'ANN@example.com',phone:'07700900123',notes:'Second note'}),mk({firstName:'bob',lastName:'sample',email:'bob@example.com',car:'BMW X5'}),mk({firstName:'Cat',lastName:'Test',email:'cat@example.com',car:'BMW i4',purchaseDate:ago(40)})];
L[3].email='cat@example';for(const r of L){const b=await F.encrypt(v.key,r);rows[r.id]={id:r.id,v:b.v,iv:b.iv,ct:b.ct}}localStorage.setItem('ctFuDemoV1',JSON.stringify({vault:v.vault,rows}));return ago(12)}"""
res = []
def ok(c, m): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(channel='chrome'); ctx = await b.new_context(viewport={'width': 412, 'height': 900}, device_scale_factor=2, accept_downloads=True)
        await ctx.add_init_script("localStorage.setItem('sdIntroSeen','1');localStorage.setItem('sd_cookie_consent_v1','no');localStorage.setItem('sd_discover_tutorial_v1','1');")
        await ctx.route('**/swipe-drive/config.js*', lambda r: r.fulfill(body=DEMO, content_type='text/javascript'))
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE + '#signin'); await pg.wait_for_selector('#loader', state='hidden'); await pg.fill('#siEmail', 'dan@example.com'); await pg.click('#signinForm button[type=submit]'); await pg.click('[data-demo=admin]'); await pg.wait_for_timeout(800)
        out = await pg.evaluate(SEED); await pg.evaluate("location.hash='#followups'"); await pg.fill('#fx-pass', 'fake passphrase 123'); await pg.click('#fx-go'); await pg.click('#fx-rev', timeout=20000)
        count = lambda: pg.evaluate("Object.keys(JSON.parse(localStorage.ctFuDemoV1).rows).length")
        ok('4 customers checked' in await pg.inner_text('#fx-root'), 'review opens on all customers')
        await pg.locator('[data-f] [data-yes]').first.click(); ok('Save a backup first' in await pg.inner_text('#fx-root') and await count() == 4, 'nothing can be applied before a backup')
        async with pg.expect_download() as dl: await pg.click('#fx-rbk')
        bk = json.load(open(await (await dl.value).path(), encoding='utf-8')); ok(len(bk['rows']) == 4 and 'example.com' not in json.dumps(bk), 'backup holds every customer, still encrypted')
        hf = json.dumps({'kind': 'handover-dates', 'rows': [{'out': out, 'reg': 'AB76CDE', 'type': 'used', 'car': 'G05 X5 xDrive45e', 'order_date': None}]})
        await pg.set_input_files('#fx-rf', files=[{'name': 'h.json', 'mimeType': 'application/json', 'buffer': hf.encode()}]); await pg.wait_for_selector('[data-pick]')
        if SHOT: await pg.screenshot(path=f'{SHOT}/review.png', full_page=True)
        dup = pg.locator('[data-f]', has_text='same customer twice'); await dup.locator('[data-yes]').click(); ok(await count() == 4, 'merging asks twice'); await dup.locator('[data-yes]').click(); await pg.wait_for_selector('#fx-undo'); ok(await count() == 3, 'duplicate merged')
        await pg.click('#fx-undo'); await pg.wait_for_selector('#fx-rmsg:has-text("Put back")'); ok(await count() == 4, 'undo brings the second record back')
        h = pg.locator('[data-f]', has=pg.locator('[data-pick]')); ok('AB76CDE' in await h.inner_text() and 'Next follow up' in await h.inner_text(), 'handover shows what will change'); await h.locator('[data-yes]').click(); await pg.wait_for_selector('#fx-rmsg:has-text("Updated")'); ok(await pg.locator('[data-pick]').count() == 0, 'handover applied')
        em = pg.locator('[data-f]', has_text='Email address'); await em.locator('[data-val]').fill('still bad'); await em.locator('[data-yes]').click(); ok('does not look right.' in await em.inner_text(), 'bad email refused'); await em.locator('[data-val]').fill('cat@example.com'); await em.locator('[data-yes]').click(); await pg.wait_for_selector('#fx-rmsg:has-text("Updated")')
        await pg.locator('[data-f]', has_text='Tidy').locator('[data-yes]').click(); await pg.wait_for_selector('#fx-rmsg:has-text("Updated Bob")')
        await pg.locator('[data-f]', has_text='same customer twice').locator('[data-no]').click(); await pg.wait_for_selector('text=Nothing left to look at'); ok(True, 'keep both is remembered')
        await pg.click('#fx-rback'); ok('Bob Sample' in await pg.inner_text('#fx-root'), 'back on the list with the tidied name'); ok(not errs, f'no page errors {errs}')
        await b.close()
    print(f'{sum(res)}/{len(res)} passed'); sys.exit(0 if all(res) else 1)
asyncio.run(main())
