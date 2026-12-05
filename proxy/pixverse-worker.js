// Clipforge video engine proxy — one small Cloudflare Worker.
//
// Why it exists: the video engine's API (app-api.pixverse.ai) sends no CORS
// headers, so a browser page can never call it directly. This Worker adds the
// browser permission, keeps the API key in a secret, and passes the calls on.
// It also hands the finished video back to the page, because the engine's own
// file link is closed to browsers too.
//
// Setup, once (the app has this as five numbered steps too):
//  1. dash.cloudflare.com → Workers & Pages → Create → Start with Hello World.
//  2. Replace everything in the code editor with this file, then Deploy.
//  3. On the Worker: Settings → Variables and Secrets → Add →
//     type Secret, name PIXVERSE_API_KEY, value your key from platform.pixverse.ai.
//  4. Copy the Worker address (https://<name>.<account>.workers.dev) into
//     Clipforge → Producer → Video engine URL, then press CHECK THE ENGINE.
//
// The key never reaches the browser: the page only ever talks to this Worker.

export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'content-type',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '/health') {
      return Response.json({ ok: true, engine: 'pixverse', key: Boolean(env.PIXVERSE_API_KEY) }, { headers: cors });
    }
    if (url.pathname === '/download') {
      const target = url.searchParams.get('url') || '';
      if (!/^https:\/\//i.test(target)) {
        return Response.json({ error: 'Only https links can be fetched.' }, { status: 400, headers: cors });
      }
      const file = await fetch(target);
      if (!file.ok) return Response.json({ error: 'That link answered ' + file.status + '.' }, { status: 502, headers: cors });
      const head = Object.assign({ 'Content-Type': file.headers.get('Content-Type') || 'video/mp4' }, cors);
      const size = file.headers.get('Content-Length');
      if (size) head['Content-Length'] = size;
      return new Response(file.body, { status: 200, headers: head });
    }
    if (!env.PIXVERSE_API_KEY) {
      return Response.json({ error: 'Add PIXVERSE_API_KEY as a secret on this Worker.' }, { status: 500, headers: cors });
    }
    const init = {
      method: request.method,
      headers: {
        'API-KEY': env.PIXVERSE_API_KEY,
        'Ai-trace-id': crypto.randomUUID(),
        'Content-Type': 'application/json',
      },
    };
    if (request.method === 'POST') init.body = await request.text();
    const res = await fetch('https://app-api.pixverse.ai' + url.pathname + url.search, init);
    const text = await res.text();
    return new Response(text, { status: res.status, headers: Object.assign({ 'Content-Type': 'application/json' }, cors) });
  },
};
