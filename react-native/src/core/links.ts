// binfire link forms and routing of any input text (spec/links.md).
import { linkPaths } from '../generated/link-paths';
import { utf8Length } from './bytes';
import { isCid } from './cid';
import { defaultContext, type BinfireContext } from './config';
import { appForSlug, appForUrl, matchApp } from './registry';
import { classifyState, type StateKind } from './state';
import { parseQuery, parseUrl, percentDecode, queryGet, queryHas, rawQuery, type ParsedUrl } from './url';

/** The result of `route`. Fields that don't apply to an action are absent. */
export type Route =
  | { action: 'open-app'; app: string; url: string; state: StateKind; run: boolean; view: string | null }
  | {
      action: 'load-cid';
      cid: string;
      app: string | null;
      /** `false` for received content (`routeReceived`): open with `withRunZero`. Absent otherwise. */
      run?: false;
    }
  | { action: 'open-site'; cid: string }
  | { action: 'show-text'; text: string }
  | { action: 'error'; error: 'too-large' | 'unknown-app' | 'bad-link' | 'unknown-link' | 'invalid-cid' };

/** JavaScript's `encodeURIComponent` (exactly; it is native in JS). */
export function encodeUriComponent(text: string): string {
  return encodeURIComponent(text);
}

const ASCII_WS = /^[\t\n\f\r ]+|[\t\n\f\r ]+$/g;

/** Trims ASCII whitespace (not other Unicode spaces) from both ends. */
export function trimAsciiWhitespace(text: string): string {
  return text.replace(ASCII_WS, '');
}

function openApp(app: string, url: string): Route {
  const { state, run, view } = classifyState(url);
  return { action: 'open-app', app, url, state, run, view };
}

/**
 * True when `scheme` (already lower-cased) is the public scheme S or this
 * port's own scheme O. Schemes compare case-insensitively.
 */
export function isBinfireScheme(scheme: string, ctx: BinfireContext = defaultContext): boolean {
  return scheme === ctx.config.scheme.toLowerCase() || scheme === ctx.config.ownScheme.toLowerCase();
}

/**
 * When `url` is a binfire link (scheme S or O, or https with host D), its path with
 * leading and trailing slashes removed; otherwise `null`.
 */
export function binfireLinkPath(url: ParsedUrl, ctx: BinfireContext = defaultContext): string | null {
  const { linkDomain } = ctx.config;
  let path: string;
  if (isBinfireScheme(url.scheme, ctx)) path = url.host + url.path;
  else if (url.scheme === 'https' && url.host === linkDomain.toLowerCase() && url.userinfo === null && url.port === '')
    path = url.path;
  else return null;
  return path.replace(/^\/+|\/+$/g, '');
}

const linkRules = Object.values(linkPaths);

function routeBinfireLink(url: ParsedUrl, path: string, ctx: BinfireContext, allowShare: boolean): Route {
  const segments = path.split('/');
  const rule = linkRules.find(rule => rule.segment === segments[0]);
  if (!rule || segments.length !== rule.segments || (!rule.https && !isBinfireScheme(url.scheme, ctx))) {
    return { action: 'error', error: 'unknown-link' };
  }
  if (rule.kind === 'app') {
    const app = appForSlug(segments[1], ctx.registry);
    if (!app) return { action: 'error', error: 'unknown-app' };
    let target = app.canonicalOrigin;
    if (url.query !== null) target += '?' + url.query;
    if (url.fragment !== null) target += '#' + url.fragment;
    return openApp(app.slug, target);
  }
  if (rule.kind === 'open') {
    const u = queryGet(parseQuery(url.fragment), 'u');
    if (u === null || !parseUrl(u)) return { action: 'error', error: 'bad-link' };
    const app = appForUrl(u, ctx.registry);
    return app ? openApp(app.slug, u) : { action: 'show-text', text: u };
  }
  if (rule.kind === 'share' && allowShare) {
    // Share extensions that can only open a URL hand text over as S://share#t=<text>.
    const t = queryGet(parseQuery(url.fragment), 't');
    if (t === null) return { action: 'error', error: 'bad-link' };
    return shareRoute(t, ctx, false);
  }
  if (rule.kind === 'cid' || rule.kind === 'site') {
    const cid = url.fragment;
    if (cid === null || !isCid(cid)) return { action: 'error', error: 'invalid-cid' };
    if (rule.kind === 'site') return { action: 'open-site', cid };
    const hint = queryGet(parseQuery(url.query), 'app');
    const app = hint !== null && appForSlug(hint, ctx.registry) ? hint : null;
    return { action: 'load-cid', cid, app };
  }
  return { action: 'error', error: 'unknown-link' };
}

/** `https://<hashbin content host>/<CID>` → the CID, else `null`. */
function contentHostCid(url: ParsedUrl, ctx: BinfireContext): string | null {
  const content = parseUrl(ctx.config.hashbin.content);
  if (!content || url.scheme !== 'https' || content.scheme !== 'https') return null;
  if (url.host !== content.host || url.port !== content.port || url.userinfo !== null) return null;
  const cid = url.path.slice(1);
  return isCid(cid) ? cid : null;
}

/**
 * Routes any text that reached binfire (paste, share, link, scan, audio) to
 * an action. Never navigates by itself; unregistered URLs become `show-text`.
 */
export function route(input: string, ctx: BinfireContext = defaultContext): Route {
  return routeText(input, ctx, true);
}

function routeText(input: string, ctx: BinfireContext, allowShare: boolean): Route {
  // Bound before scanning, then trim, then refuse control characters.
  const limit = ctx.config.limits.maxStateBytes + 4096;
  if (input.length > limit || utf8Length(input) > limit) return { action: 'error', error: 'too-large' };
  const text = trimAsciiWhitespace(input);
  if (/[\u0000-\u001f\u007f]/.test(text)) return { action: 'show-text', text };

  // 1. A bare CID, optionally after `#`.
  const bare = text.startsWith('#') ? text.slice(1) : text;
  if (isCid(bare)) return { action: 'load-cid', cid: bare, app: null };

  // 2. Not an absolute URL.
  const url = parseUrl(text);
  if (!url) return { action: 'show-text', text };

  // 3. binfire links.
  const path = binfireLinkPath(url, ctx);
  if (path !== null) return routeBinfireLink(url, path, ctx, allowShare);

  // 4. A content-host URL naming a CID.
  const cid = contentHostCid(url, ctx);
  if (cid) return { action: 'load-cid', cid, app: null };

  // 5. A registered app URL, unchanged.
  const app = appForUrl(text, ctx.registry);
  if (app) return openApp(app.slug, text);

  // 6. Anything else.
  return { action: 'show-text', text };
}

/**
 * Routes text that arrived over QR, BLE, audio or a received bundle
 * (spec/links.md). Received content never runs by itself: `open-app` URLs
 * get `run=0` (unless they name `run`), and `load-cid` routes carry
 * `run: false`.
 */
export function routeReceived(text: string, ctx: BinfireContext = defaultContext): Route {
  const r = route(text, ctx);
  if (r.action === 'open-app') {
    const url = withRunZero(r.url);
    return { ...r, url, run: classifyState(url).run };
  }
  if (r.action === 'load-cid') return { ...r, run: false };
  return r;
}

const LEADING = /^[<([{"']+/;
const TRAILING = /[>.,;:!?"']+$/;
const BRACKETS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

/** Strips wrapping punctuation from a word of shared text (spec/links.md, routeShared). */
export function cleanSharedToken(token: string): string {
  let t = token.replace(LEADING, '');
  for (;;) {
    const before = t;
    t = t.replace(TRAILING, '');
    // Strip a closing bracket only while it is unbalanced, so `#print(1)` survives.
    while (t.length > 0 && BRACKETS[t[t.length - 1]]) {
      const close = t[t.length - 1];
      const open = BRACKETS[close];
      let opens = 0;
      let closes = 0;
      for (const ch of t) {
        if (ch === open) opens++;
        else if (ch === close) closes++;
      }
      if (closes <= opens) break;
      t = t.slice(0, -1);
    }
    if (t === before) return t;
  }
}

function shareRoute(text: string, ctx: BinfireContext, allowShare: boolean): Route {
  const whole = routeText(text, ctx, allowShare);
  if (whole.action !== 'show-text') return whole;
  const prefixes = [
    'https://',
    'http://',
    ctx.config.scheme.toLowerCase() + '://',
    ctx.config.ownScheme.toLowerCase() + '://',
  ];
  for (const raw of text.split(/[\t\n\f\r ]+/)) {
    const token = cleanSharedToken(raw);
    if (!token) continue;
    const lower = token.slice(0, 16).toLowerCase();
    const candidate = prefixes.some(p => lower.startsWith(p)) || isCid(token.startsWith('#') ? token.slice(1) : token);
    if (!candidate) continue;
    const r = routeText(token, ctx, allowShare);
    if (r.action !== 'show-text') return r;
  }
  return whole;
}

/**
 * Routes shared or pasted text, which often wraps a link in words: the whole
 * text first, then the first link-like word that routes to something.
 */
export function routeShared(text: string, ctx: BinfireContext = defaultContext): Route {
  return shareRoute(text, ctx, true);
}

// RFC 3986 query/fragment characters, plus `%` followed by two hex digits.
const URL_SAFE = /^(?:[A-Za-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9A-Fa-f]{2})*$/;
const isUrlSafe = (part: string | null): boolean => part === null || URL_SAFE.test(part);

/**
 * The shareable https link for a registered app URL, or `null` when the URL
 * matches no app. Canonical-origin URLs with the exact base path and a
 * URL-safe raw query and fragment shorten to `/a/<slug>`; everything else
 * uses `/open#u=`.
 */
export function makeLink(url: string, ctx: BinfireContext = defaultContext): string | null {
  const match = matchApp(url, ctx.registry);
  if (!match) return null;
  const D = ctx.config.linkDomain;
  const parsed = parseUrl(url)!;
  if (match.canonical && match.exactPath && isUrlSafe(parsed.query) && isUrlSafe(parsed.fragment)) {
    let link = `https://${D}/${linkPaths.app.segment}/${match.app.slug}`;
    if (parsed.query !== null) link += '?' + parsed.query;
    if (parsed.fragment !== null) link += '#' + parsed.fragment;
    return link;
  }
  return `https://${D}/${linkPaths.open.segment}#u=${encodeURIComponent(url)}`;
}

/** `https://D/c#<cid>`, or `https://D/c?app=<slug>#<cid>` with a hint. */
export function makeCidLink(cid: string, slug?: string | null, ctx: BinfireContext = defaultContext): string {
  const D = ctx.config.linkDomain;
  return slug ? `https://${D}/${linkPaths.cid.segment}?app=${encodeURIComponent(slug)}#${cid}` : `https://${D}/${linkPaths.cid.segment}#${cid}`;
}

/** `https://D/s#<cid>`. */
export function makeSiteLink(cid: string, ctx: BinfireContext = defaultContext): string {
  return `https://${ctx.config.linkDomain}/${linkPaths.site.segment}#${cid}`;
}

/** Splits `url` around its raw query: `[beforeQuestionMark, query | null, '#fragment' | '']`. */
function splitQuery(url: string): [string, string | null, string] {
  const hash = url.indexOf('#');
  const head = hash < 0 ? url : url.slice(0, hash);
  const tail = hash < 0 ? '' : url.slice(hash);
  const q = head.indexOf('?');
  return q < 0 ? [head, null, tail] : [head.slice(0, q), head.slice(q + 1), tail];
}

/**
 * For received content: adds `run=0` to the raw query unless the query
 * already has a `run` key. Nothing else in the URL changes.
 */
export function withRunZero(url: string): string {
  if (queryHas(parseQuery(rawQuery(url)), 'run')) return url;
  const [base, query, tail] = splitQuery(url);
  return query === null ? `${base}?run=0${tail}` : `${base}?${query}&run=0${tail}`;
}

/**
 * The same URL without any `run` parameter (what **Run** reloads). Other
 * query parts stay byte-for-byte; an emptied query loses its `?`.
 */
export function withoutRun(url: string): string {
  const [base, query, tail] = splitQuery(url);
  if (query === null) return url;
  const parts = query.split('&');
  const kept = parts.filter(part => {
    const eq = part.indexOf('=');
    const name = eq < 0 ? part : part.slice(0, eq);
    return percentDecode(name.replace(/\+/g, ' ')) !== 'run';
  });
  if (kept.length === parts.length) return url;
  return kept.length === 0 ? base + tail : `${base}?${kept.join('&')}${tail}`;
}
