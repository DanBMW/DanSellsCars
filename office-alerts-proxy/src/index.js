/**
 * Same-origin-friendly proxy for the office TV arrival feed.
 * GitHub Pages calls GET /alerts with no secret.
 * This Worker injects X-Office-Display-Secret and forwards upstream.
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const allowed = String(env.ALLOW_ORIGIN || "https://dan-sells.co.uk")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (request.method === "OPTIONS") {
      return cors(new Response(null, { status: 204 }), origin, allowed);
    }

    if (request.method === "GET" && url.pathname === "/sold-emails") {
      return cors(await soldEmails(env), origin, allowed);
    }

    if (request.method === "GET" && url.pathname === "/tts") {
      return cors(await tts(url, origin, allowed), origin, allowed);
    }

    if (request.method !== "GET" || url.pathname !== "/alerts") {
      return cors(new Response("Not found", { status: 404 }), origin, allowed);
    }

    const secret = env.OFFICE_DISPLAY_SECRET;
    const upstreamUrl = env.UPSTREAM_ALERTS_URL;
    if (!secret || !upstreamUrl || upstreamUrl.includes("REPLACE")) {
      return cors(
        json({ error: "proxy not configured" }, 503),
        origin,
        allowed
      );
    }

    const since = url.searchParams.get("since");
    const target = new URL(upstreamUrl);
    if (since) target.searchParams.set("since", since);

    let upstream;
    try {
      upstream = await fetch(target.toString(), {
        method: "GET",
        headers: {
          "X-Office-Display-Secret": secret,
          Accept: "application/json",
        },
      });
    } catch (err) {
      return cors(
        json({ error: "upstream fetch failed", detail: String(err) }, 502),
        origin,
        allowed
      );
    }

    const body = await upstream.arrayBuffer();
    return cors(
      new Response(body, {
        status: upstream.status,
        headers: {
          "content-type":
            upstream.headers.get("content-type") ||
            "application/json; charset=utf-8",
          "cache-control": "no-store",
        },
      }),
      origin,
      allowed
    );
  },
};

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function cors(res, origin, allowed) {
  const headers = new Headers(res.headers);
  const ok =
    origin && allowed.includes(origin)
      ? origin
      : allowed[0] || "https://dan-sells.co.uk";
  // Reflect only allowlisted origins (TV pages are on dan-sells.co.uk)
  if (origin && allowed.includes(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("vary", "Origin");
  } else if (!origin) {
    // non-browser clients
    headers.set("access-control-allow-origin", ok);
  } else {
    headers.set("access-control-allow-origin", allowed[0] || ok);
    headers.set("vary", "Origin");
  }
  headers.set("access-control-allow-methods", "GET, OPTIONS");
  headers.set("access-control-allow-headers", "Content-Type");
  headers.set("cache-control", "no-store");
  return new Response(res.body, { status: res.status, headers });
}

/* ---- walk-in voice for the team board (16 December 2026) ----
 * GET /tts?q=<line> -> {clips: [base64 mp3], mime}. The board plays it through Web Audio, which the
 * LG wall screens allow (they block remote <audio> and speechSynthesis). British Google voice.
 * This route was live in September but never saved here, so the 9 December deploy of this file
 * removed it and the board fell back to the robot voice. KEEP IT IN THIS FILE.
 * Only for the board's own origins, at most 180 characters, cached a week per line.
 */
const TTS_MAX = 180;
const TTS_PIECE = 190;   // Google's limit per request is about 200 characters
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

async function tts(url, origin, allowed) {
  if (!origin || !allowed.includes(origin)) return json({ error: "forbidden" }, 403);
  const text = String(url.searchParams.get("q") || "").replace(/\s+/g, " ").trim().slice(0, TTS_MAX);
  if (!text) return json({ error: "no text" }, 400);

  const cache = caches.default;
  const key = "https://dansells-cache.invalid/tts/en-GB/" + encodeURIComponent(text.toLowerCase());
  const kept = await cache.match(key);
  if (kept) return new Response(kept.body, { headers: { "content-type": "application/json; charset=utf-8" } });

  const clips = [];
  for (const piece of splitText(text, TTS_PIECE)) {
    const g = "https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en-GB&q=" + encodeURIComponent(piece);
    let r;
    try {
      r = await fetch(g, { headers: { "User-Agent": UA, Accept: "*/*", Referer: "https://translate.google.com/" } });
    } catch (err) {
      return json({ error: "voice fetch failed" }, 502);
    }
    const type = r.headers.get("content-type") || "";
    if (!r.ok || !type.includes("audio")) return json({ error: "voice unavailable", status: r.status }, 502);
    clips.push(toBase64(await r.arrayBuffer()));
  }
  const body = JSON.stringify({ clips, mime: "audio/mpeg", voice: "google-en-GB" });
  await cache.put(key, new Response(body, {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=604800" },
  }));
  return new Response(body, { headers: { "content-type": "application/json; charset=utf-8" } });
}

function splitText(text, max) {
  if (text.length <= max) return [text];
  const out = [];
  let cur = "";
  for (const word of text.split(" ")) {
    if ((cur + " " + word).trim().length > max) { if (cur) out.push(cur); cur = word; }
    else cur = (cur + " " + word).trim();
  }
  if (cur) out.push(cur);
  return out;
}

function toBase64(buf) {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/* ---- sold emails (Nathan's feed, 10 December 2026) ----
 * GET /sold-emails -> upstream GET /v1/sold-emails with the same secret as the alerts.
 * Nathan's app is on a free plan and asks for one read every 5 to 15 minutes, never one per
 * viewer. So the answer is kept in this Worker's cache and Nathan is asked again only when the
 * kept copy is over SOLD_FRESH_S old, however many boards and phones are open. If his feed
 * fails or rate limits (429), the last good copy is served (up to a day old) and the next try
 * waits SOLD_BACKOFF_S. No customer details are in the feed (Nathan leaves them out).
 */
const SOLD_FRESH_S = 600;
const SOLD_BACKOFF_S = 300;
const SOLD_KEY = "https://dansells-cache.invalid/sold-emails";

async function soldEmails(env) {
  const cache = caches.default;
  const kept = await cache.match(SOLD_KEY);
  const now = Date.now();
  if (kept) {
    const fetched = Number(kept.headers.get("x-fetched-at")) || 0;
    const retryAt = Number(kept.headers.get("x-retry-at")) || 0;
    if (now - fetched < SOLD_FRESH_S * 1000 || now < retryAt) return soldOut(kept, fetched);
  }
  const secret = env.OFFICE_DISPLAY_SECRET;
  const base = env.UPSTREAM_ALERTS_URL ? new URL(env.UPSTREAM_ALERTS_URL).origin : "";
  if (!secret || !base) return json({ error: "proxy not configured" }, 503);

  let upstream = null;
  try {
    upstream = await fetch(base + "/v1/sold-emails", {
      headers: { "X-Office-Display-Secret": secret, Accept: "application/json" },
    });
  } catch (err) {
    upstream = null;
  }
  if (upstream && upstream.ok) {
    const body = await upstream.text();
    const fresh = new Response(body, {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "public, max-age=86400",
        "x-fetched-at": String(now),
      },
    });
    await cache.put(SOLD_KEY, fresh.clone());
    return soldOut(fresh, now);
  }
  const status = upstream ? upstream.status : 502;
  if (kept) {
    // Keep serving the last good copy and leave Nathan alone for a while.
    const fetched = Number(kept.headers.get("x-fetched-at")) || 0;
    const body = await kept.text();
    await cache.put(SOLD_KEY, new Response(body, {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "public, max-age=86400",
        "x-fetched-at": String(fetched),
        "x-retry-at": String(now + SOLD_BACKOFF_S * 1000),
      },
    }));
    return soldOut(new Response(body, { headers: kept.headers }), fetched, status);
  }
  return json({ error: "sold feed unavailable", status }, status === 401 || status === 503 ? status : 502);
}

function soldOut(res, fetched, upstreamStatus) {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "x-fetched-at": new Date(fetched).toISOString(),
  });
  if (upstreamStatus) headers.set("x-upstream-status", String(upstreamStatus));
  return new Response(res.body, { status: 200, headers });
}
