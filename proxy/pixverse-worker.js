// Clipforge video engine proxy — one small Cloudflare Worker.
//
// Why it exists: neither engine accepts calls from a web page. PixVerse
// (app-api.pixverse.ai) sends no CORS headers, and Higgsfield
// (api.higgsfield.ai) says its key must stay server-side. This Worker adds the
// browser permission, keeps the keys in secrets, and passes the calls on. It also
// hands the finished video back to the page, because the engines' own file links
// are closed to browsers too.
//
// Engines and their secrets:
//   Higgsfield -> HIGGSFIELD_KEY, the key id and secret joined with a colon
//                 (key_id:key_secret, from console.higgsfield.ai -> API keys)
//   PixVerse   -> PIXVERSE_API_KEY, your key from platform.pixverse.ai
//
// Setup, once (the app has this as five numbered steps too):
//  1. dash.cloudflare.com → Workers & Pages → Create → Start with Hello World.
//  2. Replace everything in the code editor with this file, then Deploy.
//  3. On the Worker: Settings → Variables and Secrets → Add → type Secret,
//     name HIGGSFIELD_KEY (or PIXVERSE_API_KEY), paste the value, Save.
//  4. Copy the Worker address (https://<name>.<account>.workers.dev) into
//     Clipforge → Producer → Video engine URL, press SAVE THE URL.
//  5. Press CHECK THE ENGINE. It reports which engine has its key.
//
// The keys never reach the browser: the page only ever talks to this Worker.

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
      return Response.json({
        ok: true,
        engines: {
          pixverse: Boolean(env.PIXVERSE_API_KEY),
          higgsfield: Boolean(env.HIGGSFIELD_KEY),
        },
      }, { headers: cors });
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

    // Higgsfield (official API, api.higgsfield.ai): submit a text-to-video
    // request, then read that request's status. The key id and secret arrive
    // joined with a colon in HIGGSFIELD_KEY and never leave here.
    if (url.pathname === '/hf/video' || url.pathname === '/hf/status') {
      if (!env.HIGGSFIELD_KEY) {
        return Response.json({ error: 'Add HIGGSFIELD_KEY as a secret on this Worker.' }, { status: 500, headers: cors });
      }
      const hfHeaders = {
        Authorization: 'Key ' + env.HIGGSFIELD_KEY,
        'Content-Type': 'application/json',
      };
      let path = '/requests/' + encodeURIComponent(url.searchParams.get('id') || '') + '/status';
      let init = { method: 'GET', headers: hfHeaders };
      if (url.pathname === '/hf/video') {
        if (request.method !== 'POST') {
          return Response.json({ error: 'Submit a clip with POST.' }, { status: 405, headers: cors });
        }
        const body = await request.json().catch(() => ({}));
        path = '/kling-video/v2.5-turbo/pro/text-to-video';
        init = {
          method: 'POST',
          headers: hfHeaders,
          body: JSON.stringify({
            prompt: String(body.prompt || '').slice(0, 2500),
            duration: Number(body.duration) === 10 ? 10 : 5,
            cfg_scale: 0.5,
            negative_prompt: 'blur, distortion, on-screen text, watermark',
          }),
        };
      }
      const hfRes = await fetch('https://api.higgsfield.ai' + path, init);
      const hfText = await hfRes.text();
      return new Response(hfText, { status: hfRes.status, headers: Object.assign({ 'Content-Type': 'application/json' }, cors) });
    }

    // PixVerse: the original passthrough, kept so an older setup still works.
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
