#!/usr/bin/env node
// Run after configure --check. That check owns the generated files, while this
// one checks handwritten production core and transfer code.
import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { literalTokens } from './lib/literal-tokens.mjs';
import { protocol } from './lib/protocol.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sourceRoots = [
  'ios/BinfireCore/Sources',
  'android/core/src/main', 'android/transfer/src/main',
  'flutter/lib/core', 'flutter/lib/transfer',
  'react-native/src/core', 'react-native/src/transfer',
];
const generated = new Set([
  'ios/BinfireCore/Sources/BinfireCore/ProtocolConstants.swift',
  'android/core/src/main/kotlin/app/binfire/core/ProtocolConstants.kt',
  'flutter/lib/core/protocol_constants.dart',
  'react-native/src/generated/protocol.ts',
]);
const qualifier = { '.swift': 'ProtocolConstants', '.kt': 'ProtocolConstants', '.dart': 'protocol', '.ts': 'protocol', '.tsx': 'protocol' };

// Distinctive wire values can be identified anywhere in the scanned code.
// Shared numbers and field names need an owning module, or a token context
// when the same module also uses the number for unrelated operations.
const scoped = {
  envelopeFormatField: { modules: ['envelope'] },
  envelopeTypeField: { modules: ['envelope'] },
  envelopeSourceType: { modules: ['envelope'] },
  bleNonceBytes: {
    modules: ['ble'],
    before: /\b(?:\w*nonce(?:bytes|length|size|count)|\w*nonce \. (?:size|length|count))(?: : \w+)? (?:=|==|===|!=|!==|:)$/,
  },
  bleMaxControlBytes: { modules: ['ble'] },
  bleMaxMissingIndexes: { modules: ['ble'] },
  bleCodeDigits: {
    modules: ['ble'],
    before: /\b(?:padstart|padleft) \($|\bcount :$|\b(?:blecodedigits|codedigits)(?: : \w+)? (?:=|:)$/,
  },
  bundleMinHeaderBytes: {
    modules: ['bundle', 'transfer'],
    before: /\b(?:min(?:bundle)?header(?:bytes|length)|hlen|headerlength)(?: : \w+)? (?:=|:|<|<=|>|>=)$/,
  },
  bundleMaxHeaderBytes: { modules: ['bundle', 'transfer'] },
  bundleMaxNameLength: { modules: ['bundle', 'transfer'] },
  frameMagic: { modules: ['frames', 'transfer'] },
  frameVersion: {
    modules: ['frames', 'transfer'],
    before: /\b(?:frameversion|version)(?: : \w+)? (?:=|:)$|\[ 2 \](?: \. (?:toint|tolong|tobyte) \( \))? (?:=|==|===|!=|!==)(?: uint8 \()?$/,
  },
  qrChunkBytes: { modules: ['frames', 'scan', 'transfer'] },
  qrMaxFrameBase64Chars: { modules: ['scan'] },
  siteManifestVersion: {
    modules: ['sites', 'sitemanifest'],
    before: /\b(?:sitemanifestversion|manifestversion|version)(?: : \w+)? (?:=|:|==|===|!=|!==)$|\[ ["']version["'] \](?: \. asjsoninteger \( \))? (?:=|==|===|!=|!==)(?: \. number \()?$/,
  },
  siteManifestMaxBytes: { modules: ['sites', 'sitemanifest'] },
};

const keysByValue = new Map();
for (const [key, value] of Object.entries(protocol)) {
  const keys = keysByValue.get(value) ?? [];
  keys.push(key);
  keysByValue.set(value, keys);
}

export function findSpecLiterals(path, source) {
  const extension = extname(path);
  if (!Object.hasOwn(qualifier, extension) || generated.has(path)) return [];
  const module = basename(path, extension).toLowerCase().replaceAll('_', '');
  const tokens = literalTokens(source, extension);
  const findings = [];
  for (const [index, token] of tokens.entries()) {
    const candidates = keysByValue.get(token.value);
    if (!candidates) continue;
    for (const key of candidates) {
      const rule = scoped[key];
      if (rule && !rule.modules.includes(module)) continue;
      if (rule?.before) {
        const before = tokens.slice(Math.max(0, index - 14), index)
          .map(part => part.text.toLowerCase().replaceAll('_', '')).join(' ');
        if (!rule.before.test(before)) continue;
      }
      const line = source.slice(0, token.offset).split(/\r\n|\r|\n/).length;
      findings.push({ path, line, key, literal: token.text, replacement: `${qualifier[extension]}.${key}` });
    }
  }
  return findings;
}

function* sourceFiles(directory) {
  for (const entry of readdirSync(resolve(root, directory), { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) yield* sourceFiles(path);
    else if (entry.isFile() && Object.hasOwn(qualifier, extname(path)) && !generated.has(path)) yield path;
  }
}

function main() {
  const files = sourceRoots.flatMap(directory => [...sourceFiles(directory)]).sort();
  let count = 0;
  for (const path of files) {
    for (const finding of findSpecLiterals(path, readFileSync(resolve(root, path), 'utf8'))) {
      console.error(`${path}:${finding.line}: ${finding.literal} duplicates ${finding.key}. Use ${finding.replacement}.`);
      count++;
    }
  }
  if (count > 0) process.exitCode = 1;
  else console.log(`spec literals: checked ${files.length} core and transfer files`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) main();
