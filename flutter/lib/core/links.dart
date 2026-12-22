/// binfire link forms and the routing of any input text (spec/links.md).
library;

import 'cid.dart';
import 'config.dart';
import 'link_path.dart';
import 'errors.dart';
import 'registry.dart';
import 'state.dart';
import 'text.dart';
import 'url.dart';

export 'url.dart' show encodeURIComponent;

/// What to do with routed text.
enum RouteAction {
  /// Load `url` in the app's WebView.
  openApp('open-app'),

  /// Fetch and verify `cid`, then choose an app.
  loadCid('load-cid'),

  /// Load a site manifest by `cid`.
  openSite('open-site'),

  /// Show `text` with Open in browser / Copy. Never auto-navigate.
  showText('show-text'),

  /// A malformed binfire link (`error`).
  error('error');

  const RouteAction(this.code);

  /// The spec string, e.g. `open-app`.
  final String code;
}

/// Which binfire link path produced a route.
enum LinkKind {
  /// `/a/<slug>`.
  app,

  /// `/open#u=`.
  open,

  /// `/c#<cid>`.
  cid,

  /// `/s#<cid>`.
  site,
}

/// The result of [Links.route]. Only the fields for [action] are set.
class LinkRoute {
  const LinkRoute._(
    this.action, {
    this.app,
    this.url,
    this.state,
    this.cid,
    this.text,
    this.error,
    this.linkKind,
    this.viaCustomScheme = false,
    this.run,
  });

  /// What to do.
  final RouteAction action;

  /// App slug (`open-app`), or the hint for `load-cid` (may be `null`).
  final String? app;

  /// URL to load (`open-app`).
  final String? url;

  /// Classification of [url] (`open-app`): `state`, `run` and `view`.
  final StateInfo? state;

  /// The CID (`load-cid`, `open-site`).
  final String? cid;

  /// The text to show (`show-text`).
  final String? text;

  /// The error code (`error`).
  final String? error;

  /// The binfire link path this came from, or `null` if not a binfire link.
  final LinkKind? linkKind;

  /// Whether the binfire link used the custom scheme rather than `https`.
  final bool viaCustomScheme;

  /// `false` for a `load-cid` route from [Links.routeReceived]: the document
  /// opens at `withRunZero(canonicalOrigin#cid)`. `null` otherwise. For
  /// `open-app`, see [state].
  final bool? run;

  /// The route as the spec's JSON object, with only this action's fields.
  Map<String, Object?> toJson() => switch (action) {
        RouteAction.openApp => {
            'action': action.code,
            'app': app,
            'url': url,
            'state': state!.state.code,
            'run': state!.run,
            'view': state!.view,
          },
        RouteAction.loadCid => {'action': action.code, 'cid': cid, 'app': app, if (run != null) 'run': run},
        RouteAction.openSite => {'action': action.code, 'cid': cid},
        RouteAction.showText => {'action': action.code, 'text': text},
        RouteAction.error => {'action': action.code, 'error': error},
      };

  @override
  String toString() => 'LinkRoute(${toJson()})';
}

/// Routes input text and builds binfire links for one config and registry.
class Links {
  /// Creates a router for [config] and [registry].
  Links(this.config, this.registry)
      : _content = ParsedUrl.parse(config.hashbin.content);

  /// Domain, scheme, content host and limits.
  final BinfireConfig config;

  /// The app registry.
  final Registry registry;

  final ParsedUrl? _content;

  /// Routes any input text (links.md, `route(text)`).
  LinkRoute route(String input) => _route(input, allowShare: true);

  /// Routes shared or pasted text, finding a link inside surrounding words
  /// (links.md, `routeShared(text)`).
  LinkRoute routeShared(String text) {
    final whole = _route(text, allowShare: false);
    if (whole.action != RouteAction.showText) return whole;
    final schemes = [config.scheme, config.ownScheme]
        .where((s) => s.isNotEmpty)
        .map((s) => '${s.toLowerCase()}://')
        .toList();
    for (final raw in text.split(RegExp('[\t\n\f\r ]+'))) {
      final token = _stripToken(raw);
      if (token.isEmpty) continue;
      final lower = token.toLowerCase();
      final bare = token.startsWith('#') ? token.substring(1) : token;
      if (lower.startsWith('https://') || lower.startsWith('http://') || schemes.any(lower.startsWith) || isCid(bare)) {
        final r = _route(token, allowShare: false);
        if (r.action != RouteAction.showText) return r;
      }
    }
    return LinkRoute._(RouteAction.showText, text: _trimAsciiWhitespace(text));
  }

  /// Routes text received over QR, BLE, audio or a bundle (links.md,
  /// `routeReceived`): received content never runs automatically.
  LinkRoute routeReceived(String text) {
    final r = route(text);
    switch (r.action) {
      case RouteAction.openApp:
        final url = withRunZero(r.url!);
        final s = classifyState(url);
        return LinkRoute._(
          RouteAction.openApp,
          app: r.app,
          url: url,
          state: StateInfo(state: r.state!.state, run: s.run, view: r.state!.view, cid: r.state!.cid, bytes: s.bytes),
          linkKind: r.linkKind,
          viaCustomScheme: r.viaCustomScheme,
        );
      case RouteAction.loadCid:
        return LinkRoute._(
          RouteAction.loadCid,
          cid: r.cid,
          app: r.app,
          linkKind: r.linkKind,
          viaCustomScheme: r.viaCustomScheme,
          run: false,
        );
      case RouteAction.openSite:
      case RouteAction.showText:
      case RouteAction.error:
        return r;
    }
  }

  LinkRoute _route(String input, {required bool allowShare}) {
    // Bound before anything else scans the input.
    final bound = config.limits.maxStateBytes + 4096;
    if (input.length > bound || utf8Length(input) > bound) return _error(ErrorCodes.tooLarge);
    final text = _trimAsciiWhitespace(input);
    for (var i = 0; i < text.length; i++) {
      final c = text.codeUnitAt(i);
      if (c < 0x20 || c == 0x7F) return LinkRoute._(RouteAction.showText, text: text);
    }

    // 1. A bare CID, optionally after '#'.
    final bare = text.startsWith('#') ? text.substring(1) : text;
    if (isCid(bare)) return LinkRoute._(RouteAction.loadCid, cid: bare);

    // 2. Not an absolute URL.
    final u = ParsedUrl.parse(text);
    if (u == null) return LinkRoute._(RouteAction.showText, text: text);

    // 3. binfire links.
    final custom = _isOwnOrPublicScheme(u.scheme);
    final https = u.scheme == 'https' && u.host == config.linkDomain.toLowerCase() && u.port == null;
    if (custom || https) return _routeLink(custom ? '${u.host}${u.path}' : u.path, u, custom, allowShare);

    // 4. https://<content host>/<CID>.
    final c = _content;
    if (c != null && u.scheme == c.scheme && u.host == c.host && u.port == c.port) {
      final basePath = c.path.endsWith('/') ? c.path : '${c.path}/';
      if (u.path.startsWith(basePath)) {
        final rest = u.path.substring(basePath.length);
        if (!rest.contains('/') && isCid(rest)) return LinkRoute._(RouteAction.loadCid, cid: rest);
      }
    }

    // 5. A registered app URL.
    final m = registry.match(text);
    if (m != null) return _openApp(m.app.slug, text);

    // 6. Anything else.
    return LinkRoute._(RouteAction.showText, text: text);
  }

  /// Whether lower-case [scheme] is `S` or this port's `O` (links.md).
  bool _isOwnOrPublicScheme(String scheme) =>
      scheme == config.scheme.toLowerCase() ||
      (config.ownScheme.isNotEmpty && scheme == config.ownScheme.toLowerCase());

  LinkRoute _routeLink(String rawPath, ParsedUrl u, bool custom, bool allowShare) {
    var start = 0;
    var end = rawPath.length;
    while (start < end && rawPath[start] == '/') {
      start++;
    }
    while (end > start && rawPath[end - 1] == '/') {
      end--;
    }
    final segments = rawPath.substring(start, end).split('/');
    LinkRoute err(String code, LinkKind? kind) =>
        LinkRoute._(RouteAction.error, error: code, linkKind: kind, viaCustomScheme: custom);

    final link = linkPathsBySegment[segments[0]];
    if (link == null || segments.length != link.segments || (!link.https && !custom)) {
      return err(ErrorCodes.unknownLink, null);
    }
    switch (link) {
      case LinkPath.app:
        final app = registry.bySlug(segments[1]);
        if (app == null) return err(ErrorCodes.unknownApp, LinkKind.app);
        final target = StringBuffer(app.canonicalOrigin);
        if (u.query != null) target.write('?${u.query}');
        if (u.fragment != null) target.write('#${u.fragment}');
        return _openApp(app.slug, target.toString(), kind: LinkKind.app, custom: custom);
      case LinkPath.open:
        final target = QueryParams.parse(u.fragment ?? '').get('u');
        if (u.fragment == null || target == null || ParsedUrl.parse(target) == null) {
          return err(ErrorCodes.badLink, LinkKind.open);
        }
        final m = registry.match(target);
        if (m == null) {
          return LinkRoute._(RouteAction.showText, text: target, linkKind: LinkKind.open, viaCustomScheme: custom);
        }
        return _openApp(m.app.slug, target, kind: LinkKind.open, custom: custom);
      case LinkPath.cid:
        final cid = u.fragment;
        if (cid == null || !isCid(cid)) return err(ErrorCodes.invalidCid, LinkKind.cid);
        final hint = QueryParams.parse(u.query).get('app');
        final app = hint != null && registry.bySlug(hint) != null ? hint : null;
        return LinkRoute._(RouteAction.loadCid, cid: cid, app: app, linkKind: LinkKind.cid, viaCustomScheme: custom);
      case LinkPath.share:
        // Only the custom scheme, and never nested inside shared text.
        if (!allowShare) return err(ErrorCodes.unknownLink, null);
        final t = QueryParams.parse(u.fragment ?? '').get('t');
        if (u.fragment == null || t == null) return err(ErrorCodes.badLink, null);
        return routeShared(t);
      case LinkPath.site:
        final cid = u.fragment;
        if (cid == null || !isCid(cid)) return err(ErrorCodes.invalidCid, LinkKind.site);
        return LinkRoute._(RouteAction.openSite, cid: cid, linkKind: LinkKind.site, viaCustomScheme: custom);
      case LinkPath.oauth:
        return err(ErrorCodes.unknownLink, null);
    }
  }

  LinkRoute _openApp(String slug, String url, {LinkKind? kind, bool custom = false}) => LinkRoute._(
        RouteAction.openApp,
        app: slug,
        url: url,
        state: classifyState(url),
        linkKind: kind,
        viaCustomScheme: custom,
      );

  LinkRoute _error(String code) => LinkRoute._(RouteAction.error, error: code);

  /// The shareable `https` link for a registered app [url], or `null` when
  /// [url] matches no app (links.md, `makeLink`). The short `/a/<slug>` form
  /// is used only for a canonical base-path URL whose raw query and fragment
  /// are URL-safe; anything else becomes `/open#u=`.
  String? makeLink(String url) {
    final m = registry.match(url);
    if (m == null) return null;
    final raw = splitRaw(url);
    if (m.isCanonical && m.isExactBasePath && _isUrlSafe(raw.query) && _isUrlSafe(raw.fragment)) {
      final out = StringBuffer('https://${config.linkDomain}/${LinkPath.app.segment}/${m.app.slug}');
      if (raw.query != null) out.write('?${raw.query}');
      if (raw.fragment != null) out.write('#${raw.fragment}');
      return out.toString();
    }
    return 'https://${config.linkDomain}/${LinkPath.open.segment}#u=${encodeURIComponent(url)}';
  }

  /// `https://D/c#<cid>`, or `https://D/c?app=<slug>#<cid>` with a [slug] hint.
  String makeCidLink(String cid, [String? slug]) => slug == null
      ? 'https://${config.linkDomain}/${LinkPath.cid.segment}#$cid'
      : 'https://${config.linkDomain}/${LinkPath.cid.segment}?app=$slug#$cid';

  /// `https://D/s#<cid>` for a site manifest CID.
  String makeSiteLink(String cid) => 'https://${config.linkDomain}/${LinkPath.site.segment}#$cid';
}

const _rfc3986QueryChars = "-._~!\$&'()*+,;=:@/?";

/// Whether [s] holds only RFC 3986 query/fragment characters and `%XX`.
bool _isUrlSafe(String? s) {
  if (s == null) return true;
  for (var i = 0; i < s.length; i++) {
    final c = s.codeUnitAt(i);
    if ((c >= 0x41 && c <= 0x5A) || (c >= 0x61 && c <= 0x7A) || (c >= 0x30 && c <= 0x39)) continue;
    if (c == 0x25) {
      if (i + 2 < s.length && _isHex(s.codeUnitAt(i + 1)) && _isHex(s.codeUnitAt(i + 2))) {
        i += 2;
        continue;
      }
      return false;
    }
    if (c < 0x80 && _rfc3986QueryChars.contains(String.fromCharCode(c))) continue;
    return false;
  }
  return true;
}

bool _isHex(int c) => (c >= 0x30 && c <= 0x39) || (c >= 0x41 && c <= 0x46) || (c >= 0x61 && c <= 0x66);

const _leadingStrip = '<([{"\'';
const _trailingStrip = '>.,;:!?"\'';
const _closers = {')': '(', ']': '[', '}': '{'};

/// Strips wrapping punctuation from a shared-text token (links.md,
/// `routeShared` step 2).
String _stripToken(String token) {
  var start = 0;
  while (start < token.length && _leadingStrip.contains(token[start])) {
    start++;
  }
  var t = token.substring(start);
  while (true) {
    final before = t;
    var end = t.length;
    while (end > 0 && _trailingStrip.contains(t[end - 1])) {
      end--;
    }
    t = t.substring(0, end);
    while (t.isNotEmpty && _closers.containsKey(t[t.length - 1])) {
      final close = t[t.length - 1];
      final open = _closers[close]!;
      final closes = close.allMatches(t).length;
      final opens = open.allMatches(t).length;
      if (closes <= opens) break;
      t = t.substring(0, t.length - 1);
    }
    if (t == before) return t;
  }
}

bool _isAsciiWhitespace(int c) => c == 0x09 || c == 0x0A || c == 0x0C || c == 0x0D || c == 0x20;

String _trimAsciiWhitespace(String s) {
  var start = 0;
  var end = s.length;
  while (start < end && _isAsciiWhitespace(s.codeUnitAt(start))) {
    start++;
  }
  while (end > start && _isAsciiWhitespace(s.codeUnitAt(end - 1))) {
    end--;
  }
  return s.substring(start, end);
}

/// Adds `run=0` to [url]'s raw query unless the query already has a `run`
/// key (links.md, `withRunZero`). Used for received content. Nothing else in
/// the URL changes.
String withRunZero(String url) {
  final raw = splitRaw(url);
  if (raw.query != null && QueryParams.parse(raw.query).has('run')) return url;
  final hash = url.indexOf('#');
  final insert = raw.query == null ? '?run=0' : '&run=0';
  return hash < 0 ? '$url$insert' : '${url.substring(0, hash)}$insert${url.substring(hash)}';
}

/// Removes every `run` parameter from [url]'s raw query, keeping everything
/// else byte-for-byte. Drops the `?` when nothing is left. Used by **Run**
/// (ui.md), which reloads the same URL without `run`.
String withoutRun(String url) {
  final raw = splitRaw(url);
  if (raw.query == null) return url;
  final kept = raw.query!.split('&').where((part) {
    final eq = part.indexOf('=');
    return percentDecode(eq < 0 ? part : part.substring(0, eq)) != 'run';
  }).toList();
  final query = kept.join('&');
  final out = StringBuffer(raw.head);
  if (query.isNotEmpty) out.write('?$query');
  if (raw.fragment != null) out.write('#${raw.fragment}');
  return out.toString();
}
