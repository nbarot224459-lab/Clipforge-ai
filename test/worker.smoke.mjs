// Proves the gate: without a session, nothing but the sign-in page comes back.
import worker from '../dist/worker.js';

const origin = 'https://clipforge-ai-p6rdaw.freebuff.site';
const env = {
  FREEBUFF_CLIENT_ID: '392c22d9-3805-4960-acac-bc83b49a7f31',
  FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
  APP_ORIGIN: origin,
};

const check = async (path, expected) => {
  const res = await worker.fetch(new Request(origin + path), env, {});
  const body = await res.text();
  const ok = res.status === expected;
  console.log(
    `${ok ? 'PASS' : 'FAIL'} ${res.status} ${path} -> ${res.headers.get('content-type')} ${ok ? '' : '(wanted ' + expected + ')'}`
  );
  if (!ok) process.exitCode = 1;
  return { res, body };
};

const home = await check('/', 200);
if (!home.body.includes('Sign in with Freebuff')) {
  console.error('FAIL sign-in page is missing its sign-in link');
  process.exitCode = 1;
}
if (home.body.includes('CLIPFORGE<span> AI</span>') && home.body.includes('RUN AUTOPILOT')) {
  console.error('FAIL the app HTML leaked to a signed-out visitor');
  process.exitCode = 1;
}

await check('/index.html', 200);
await check('/app.html', 401);
await check('/.env', 401);
await check('/robots.txt', 401);

const post = await worker.fetch(new Request(origin + '/', { method: 'POST' }), env, {});
console.log(`${post.status === 401 ? 'PASS' : 'FAIL'} ${post.status} POST / (wants 401)`);
if (post.status !== 401) process.exitCode = 1;

if (!process.exitCode) console.log('\nAll gate checks passed.');
