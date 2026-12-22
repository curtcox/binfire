// A small lexer for the source forms used by the literal check. Quoted text,
// comments and regex bodies are consumed before looking for code literals.
const integerToken = /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*(?:\.[\d_]+)?|\.\d[\d_]*)(?:[eE][+-]?[\d_]+)?)(?:[uU][lL]?|[lLn])?/y;
const identifierToken = /[\p{ID_Start}_$][\p{ID_Continue}$]*/uy;
const operatorToken = /===|!==|==|!=|>=|<=|=>|\|\||&&|\?\?|[^\s]/y;
const regexStartsAfter = new Set(['=', '(', '[', '{', ',', ':', '?', '!', '&&', '||', '??', '=>', 'return', ';']);

function integerValue(raw) {
  const value = Number(raw.replaceAll('_', '').replace(/[uU][lL]?$|[lLn]$/, ''));
  return Number.isSafeInteger(value) ? value : undefined;
}

function stringValue(raw) {
  const escapes = /\\(?:u\{([\da-fA-F]+)\}|u([\da-fA-F]{4})|x([\da-fA-F]{2})|([\\'"`$]))/g;
  return raw.replace(escapes, (escape, braced, unicode, hex, punctuation) => {
    if (punctuation) return punctuation;
    const code = Number.parseInt(braced ?? unicode ?? hex, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : escape;
  });
}

export function literalTokens(source, extension) {
  const swift = extension === '.swift';
  const kotlin = extension === '.kt';
  const dart = extension === '.dart';
  const javascript = !swift && !kotlin && !dart;
  const stringOpening = swift ? /#*(?:"""|")/y
    : dart ? /r?(?:"""|'''|"|')/y
      : kotlin ? /"""|"|'/y : /"|'|`/y;
  const whitespace = /\s+/y;
  let cursor = 0;

  function read(pattern) {
    pattern.lastIndex = cursor;
    const match = pattern.exec(source)?.[0];
    if (match) cursor += match.length;
    return match;
  }

  function blockComment() {
    let depth = 1;
    cursor += 2;
    while (cursor < source.length && depth > 0) {
      if (source.startsWith('*/', cursor)) { depth--; cursor += 2; }
      else if (!javascript && source.startsWith('/*', cursor)) { depth++; cursor += 2; }
      else cursor++;
    }
  }

  function regexLiteral() {
    const pattern = /\/(?:\\[^\r\n]|\[(?:\\[^\r\n]|[^\]\\\r\n])*\]|[^/\[\\\r\n])+\/[a-z]*/y;
    return read(pattern);
  }

  function interpolation(open) {
    const close = open === '(' ? ')' : '}';
    let depth = 1;
    let previous = open;
    while (cursor < source.length && depth > 0) {
      const token = next(previous);
      if (!token) continue;
      if (token.text === open) depth++;
      if (token.text === close) depth--;
      previous = token.text;
    }
  }

  function quoted(opening) {
    const prefix = swift ? opening.match(/^#*/)[0] : dart && opening.startsWith('r') ? 'r' : '';
    const quotes = opening.slice(prefix.length);
    const close = quotes + (swift ? prefix : '');
    const raw = (dart && prefix === 'r') || (kotlin && quotes === '"""') || (swift && prefix !== '');
    const escape = swift ? `\\${prefix}` : '\\';
    const swiftInterpolation = `${escape}(`;
    const dollarInterpolation = quotes === '`' || kotlin && quotes !== "'" || dart && !raw;
    const contentStart = cursor;
    let interpolated = false;

    while (cursor < source.length) {
      if (source.startsWith(close, cursor)) {
        const content = source.slice(contentStart, cursor);
        cursor += close.length;
        return interpolated ? undefined : raw ? content : stringValue(content);
      }
      if (swift && source.startsWith(swiftInterpolation, cursor)) {
        cursor += swiftInterpolation.length;
        interpolated = true;
        interpolation('(');
      } else if (dollarInterpolation && source.startsWith('${', cursor)) {
        cursor += 2;
        interpolated = true;
        interpolation('{');
      } else if ((!raw || swift) && source.startsWith(escape, cursor)) {
        cursor += escape.length + 1;
      } else {
        if ((dart || kotlin) && dollarInterpolation && source[cursor] === '$' && /[A-Za-z_]/.test(source[cursor + 1] ?? '')) {
          interpolated = true;
        }
        cursor++;
      }
    }
  }

  function next(previous) {
    const offset = cursor;
    if (read(whitespace)) return;
    if (source.startsWith('//', cursor)) {
      while (cursor < source.length && source[cursor] !== '\n' && source[cursor] !== '\r') cursor++;
      return;
    }
    if (source.startsWith('/*', cursor)) { blockComment(); return; }
    if (javascript && source[cursor] === '/' && (!previous || regexStartsAfter.has(previous))) {
      const text = regexLiteral();
      if (text) return { text, offset };
    }
    const opening = read(stringOpening);
    if (opening) {
      const value = quoted(opening);
      return { text: source.slice(offset, cursor), offset, value };
    }
    const integer = read(integerToken);
    if (integer) return { text: integer, offset, value: integerValue(integer) };
    const text = read(identifierToken) ?? read(operatorToken);
    return { text, offset };
  }

  const tokens = [];
  while (cursor < source.length) {
    const token = next(tokens.at(-1)?.text);
    if (token) tokens.push(token);
  }
  return tokens;
}
