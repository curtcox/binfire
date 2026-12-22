import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('shared/web/index.html').match(/<script>([\s\S]*?)<\/script>/)[1];
const registry = read('shared/web/registry.js');
const cases = JSON.parse(read('shared/fixtures/hashbin.json')).fetch;

async function openFallback({ cid = '', limit, status, bodyB64, path = '/c' }, hint = '') {
  const messages = [];
  const redirects = [];
  const requests = [];
  let cancelled = false;
  const element = () => ({
    setAttribute() {},
    append(node) { messages.push(node.textContent); },
    replaceChildren(node) { messages.splice(0, messages.length, node.textContent); },
  });
  const main = element();
  const location = new URL(`https://binfire.app${path}${hint}#${cid}`);
  location.replace = url => redirects.push(url);
  const browser = {
    window: {}, location, addEventListener() {}, URLSearchParams,
    document: { getElementById: () => main, createElement: element },
    AbortController, setTimeout, clearTimeout, atob, btoa, crypto, TextDecoder,
    fetch(url, options) {
      requests.push(url);
      assert.equal(options.credentials, 'omit');
      assert.equal(options.referrerPolicy, 'no-referrer');
      const bytes = Buffer.from(bodyB64, 'base64url');
      let offset = 0;
      const body = new ReadableStream({
        pull(controller) {
          if (offset === bytes.length) return controller.close();
          const chunk = bytes.subarray(offset, offset + 7);
          offset += chunk.length;
          controller.enqueue(chunk);
        },
        cancel() { cancelled = true; },
      }, { highWaterMark: 0 });
      return new Response(body, { status });
    },
  };
  runInNewContext(registry, browser);
  browser.window.BINFIRE_CONFIG.maxStateBytes = limit;
  await runInNewContext(page, browser);
  return { messages, redirects, requests, cancelled, config: browser.window.BINFIRE_CONFIG };
}

const failureMessages = {
  'invalid-cid': 'valid content ID',
  'too-large': 'size limit',
  mismatch: 'do not match',
  'not-found': 'not found',
  unavailable: 'unavailable',
  'rate-limited': 'rate limiting',
  'http-error': 'could not serve',
};

for (const fixture of cases) {
  test(`browser CID fallback handles ${fixture.name}`, async () => {
    const { requests, redirects, messages, cancelled, config } = await openFallback(fixture);
    assert.deepEqual(requests, fixture.request ? [`${config.content}/${fixture.cid}`] : []);
    if (fixture.ok && fixture.request) {
      assert.deepEqual(redirects, [`https://python.hashbin.page/#${fixture.cid}`]);
    } else {
      assert.deepEqual(redirects, []);
      assert.ok(messages.join(' ').includes(fixture.ok ? 'Open this document with' : failureMessages[fixture.error]));
    }
    if (fixture.error === 'too-large' && fixture.request) assert.ok(cancelled);
  });
}

test('an app hint is applied only after the CID is verified', async () => {
  const hint = '?app=python';
  const valid = cases.find(fixture => fixture.name === 'verified body');
  const mismatch = cases.find(fixture => fixture.name === 'body does not match');
  assert.deepEqual((await openFallback(valid, hint)).redirects, [`https://python.hashbin.page/#${valid.cid}`]);
  assert.deepEqual((await openFallback(mismatch, hint)).redirects, []);
});

test('the OAuth return has a browser landing page and share links require the app scheme', async () => {
  const oauth = await openFallback({ path: '/oauth' }, '?code=x&state=y');
  assert.equal(oauth.messages[0], 'Return to binfire');
  assert.deepEqual(oauth.redirects, []);
  const share = await openFallback({ path: '/share', cid: 't=x' });
  assert.equal(share.messages[0], 'Unknown link');
});
