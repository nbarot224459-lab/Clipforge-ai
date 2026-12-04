// Clipforge AI — private host.
// The whole app lives inside this Worker, so every request goes through
// Sign in with Freebuff. There are no public assets to fetch around the gate.
import { createFreebuffAuth } from '@freebuff/auth';
import appHtml from '../public/app.html';
import checkHtml from '../check.html';
import type { FreebuffAuth } from '@freebuff/auth';

interface Env {
  FREEBUFF_CLIENT_ID: string;
  FREEBUFF_ISSUER?: string;
  APP_ORIGIN: string;
}

let auth: FreebuffAuth | undefined;
let app: ((request: Request, env: Env) => Promise<Response>) | undefined;

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#090a0e">
<title>${title}</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:22px;
  background:radial-gradient(circle at 50% 0%,#12161f 0%,#090a0e 62%);color:#f5f5f1;
  font-family:Inter,ui-sans-serif,system-ui,Arial,sans-serif;-webkit-font-smoothing:antialiased}
.card{width:100%;max-width:400px;background:#12151d;border:1px solid #2b3140;border-radius:14px;
  padding:28px;box-shadow:0 30px 80px rgba(0,0,0,.6)}
.logo{font-weight:900;letter-spacing:3px;font-size:15px;margin-bottom:20px}
.logo span{color:#c7ff62}
.tag{color:#c7ff62;font-size:9px;letter-spacing:3px;text-transform:uppercase}
h1{font-size:21px;letter-spacing:-.4px;margin:9px 0 10px}
p{color:#9aa2ae;font-size:13px;line-height:1.65;margin:0 0 18px}
a.btn{display:flex;align-items:center;justify-content:center;text-decoration:none;background:#c7ff62;
  color:#10130b;font-weight:800;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;
  border-radius:8px;padding:15px;min-height:50px}
.small{color:#6f7785;font-size:10.5px;line-height:1.6;margin:16px 0 0}
</style></head><body><div class="card">${body}</div></body></html>`;
}

function signInPage(origin: string): string {
  return page('CLIPFORGE AI — private', `
    <div class="logo">CLIPFORGE<span> AI</span></div>
    <div class="tag">Private workspace</div>
    <h1>This is your channel.</h1>
    <p>Clipforge is locked to your Freebuff account. Sign in to open the autopilot. Your clips,
       schedule and PIN stay on your own device — nothing about your channel is stored here.</p>
    <a class="btn" href="/auth/freebuff/signin?returnTo=/">Sign in with Freebuff</a>
    <p class="small">Only the signed-in owner gets the app. Everything else gets this page.</p>
  `);
}

function setup(env: Env) {
  auth ??= createFreebuffAuth({
    clientId: env.FREEBUFF_CLIENT_ID,
    issuer: env.FREEBUFF_ISSUER,
    baseUrl: env.APP_ORIGIN,
  });
  const signedIn = auth;

  app ??= signedIn.wrap(async (request: Request, current: Env) => {
    const url = new URL(request.url);
    // Public on purpose: the check page has to work even when sign-in is broken.
    if (url.pathname === '/check' || url.pathname === '/check.html') {
      return new Response(request.method === 'HEAD' ? null : checkHtml, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }

    const isPage = url.pathname === '/' || url.pathname === '/index.html';
    // Browsers, link unfurlers and some mobile data savers issue HEAD first.
    const isRead = request.method === 'GET' || request.method === 'HEAD';
    const user = await signedIn.getUser(request);

    if (!user) {
      if (isRead && isPage) {
        return new Response(request.method === 'HEAD' ? null : signInPage(current.APP_ORIGIN), {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'private, no-store',
            'X-Robots-Tag': 'noindex, nofollow',
            'Referrer-Policy': 'no-referrer',
          },
        });
      }
      return new Response(request.method === 'HEAD' ? null : 'Sign in required', {
        status: 401,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }

    if (!isRead) return new Response('Not found', { status: 404 });

    if (url.pathname === '/favicon.ico') {
      return new Response(null, { status: 204 });
    }

    if (isPage) {
      return new Response(request.method === 'HEAD' ? null : appHtml, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'private, no-store',
          'X-Robots-Tag': 'noindex, nofollow',
          'Referrer-Policy': 'no-referrer',
        },
      });
    }

    return new Response('Not found', { status: 404 });
  });

  return app;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return setup(env)(request, env);
  },
};
