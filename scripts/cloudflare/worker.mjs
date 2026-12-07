/* Tiny front door for the static site on Cloudflare Workers, so URLs behave exactly as they do on GitHub Pages today:
 *   /stock         -> serves stock.html           (Pages does this; Cloudflare's own "clean URLs" would instead redirect /stock.html away)
 *   /stock.html    -> served as it is, no redirect
 *   /finder        -> 301 /finder/                (folder with an index.html)
 *   /finder/       -> serves finder/index.html
 *   /cars/av72yek/ -> 301 /cars/AV72YEK/          (reg pages are upper case)
 *   anything else  -> 404 with the site's own 404.html
 * It only runs for paths WITHOUT a dot (wrangler.jsonc: run_worker_first), so images, scripts, JSON and every .html file are
 * plain static assets: free, unlimited and never counted against the Worker's daily request allowance. */
export default {
  async fetch(request, env) {
    const url = new URL(request.url), p = url.pathname;
    const ok = (r) => r.status === 200 || r.status === 304;   /* 304 = the browser already has it (If-None-Match): still a hit */
    const asset = (path) => env.ASSETS.fetch(new Request(new URL(path, url).toString(), request));
    const notFound = async () => { const r = await asset('/404.html'); return new Response(r.body, { status: 404, headers: r.headers }); };

    const car = /^\/cars\/([A-Za-z0-9]+)\/?$/.exec(p);
    if (car && car[1] !== car[1].toUpperCase()) return Response.redirect(url.origin + '/cars/' + car[1].toUpperCase() + '/' + url.search, 301);

    if (p.endsWith('/')) { const r = await asset(p + 'index.html'); return ok(r) ? r : notFound(); }
    const page = await asset(p + '.html'); if (ok(page)) return page;
    const folder = await asset(p + '/index.html'); if (ok(folder)) return Response.redirect(url.origin + p + '/' + url.search, 301);
    return notFound();
  },
};
