#!/usr/bin/env node
// Scan repository source with jscpd 5.4.4. The checked-in report is an upper
// bound on the size and occurrence count of each existing clone group.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cloneBaseline, groupClones, unallowedClones } from './lib/clone-ratchet.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const baselinePath = 'tools/clone-baseline.json';
const version = '5.4.4';
const groups = [['ios'], ['android'], ['flutter'], ['react-native'], ['tools', 'shared/web']];
const extensions = new Set('.swift .kt .kts .java .dart .ts .tsx .js .jsx .mjs .cjs .html .css .scss .m .mm .h .c .cc .cpp .rb .sh .py'.split(' '));
const generated = new Set([
  'android/app/src/main/assets/binfire/binfire-bridge.js',
  'android/core/src/main/kotlin/app/binfire/core/LinkPath.kt',
  'android/core/src/main/kotlin/app/binfire/core/ProtocolConstants.kt',
  'flutter/assets/binfire/binfire-bridge.js',
  'flutter/lib/core/link_path.dart',
  'flutter/lib/core/protocol_constants.dart',
  'ios/App/Resources/binfire-bridge.js',
  'ios/BinfireCore/Sources/BinfireCore/LinkPath.swift',
  'ios/BinfireCore/Sources/BinfireCore/ProtocolConstants.swift',
  'react-native/src/generated/link-paths.ts',
  'react-native/src/generated/protocol.ts',
  'react-native/src/generated/shared.ts',
  'shared/web/404.html',
  'shared/web/registry.js',
]);
const run = (command, args) => execFileSync(command, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const git = (...args) => run('git', args);

function sourceFiles(directories) {
  const paths = git('ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...directories).split('\0');
  return [...new Set(paths)].filter(path => {
    if (!extensions.has(extname(path)) || generated.has(path) || path.startsWith('tools/vendor/')) return false;
    const full = join(root, path);
    return existsSync(full) && lstatSync(full).isFile();
  }).sort();
}

function checkVersion() {
  let installed;
  try {
    installed = run('jscpd', ['--version']).trim();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    throw new Error(`Install the detector with npm install --global jscpd@${version}.`);
  }
  if (installed !== `jscpd ${version}`) throw new Error(`Expected jscpd ${version}. Found ${installed}.`);
}

export function inlineScripts(html) {
  const blocks = /<!--[\s\S]*?-->|<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  const scripts = [];
  for (const match of html.matchAll(blocks)) {
    const [, attributes, source] = match;
    if (!source?.trim() || /\ssrc(?:\s|=|$)/i.test(attributes)) continue;
    const type = /\stype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/i.exec(attributes);
    const language = (type?.[1] ?? type?.[2] ?? type?.[3] ?? '').trim().toLowerCase();
    if (language && !['module', 'text/javascript', 'application/javascript'].includes(language)) continue;
    const offset = match.index + match[0].indexOf('>') + 1;
    const prefix = html.slice(0, offset);
    scripts.push({ source, lines: prefix.split(/\r\n|\r|\n/).length - 1, bytes: Buffer.byteLength(prefix) });
  }
  return scripts;
}

function webScripts(files, scratch) {
  const origins = new Map();
  for (const file of files.filter(path => path.startsWith('shared/web/') && extname(path) === '.html')) {
    for (const { source, lines, bytes } of inlineScripts(readFileSync(join(root, file), 'utf8'))) {
      const path = join(scratch, `inline-${origins.size}.js`);
      writeFileSync(path, source);
      origins.set(path, { file, lines, bytes });
    }
  }
  return origins;
}

export function scanClones() {
  checkVersion();
  const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'binfire-clones-')));
  try {
    const config = join(scratch, 'config.json');
    writeFileSync(config, '{}');
    return groups.flatMap(directories => {
      const files = sourceFiles(directories);
      if (files.length === 0) throw new Error(`No sources in ${directories.join(', ')}.`);
      const origins = webScripts(files, scratch);
      run('jscpd', ['--config', config, '--min-lines', '5', '--min-tokens', '50', '--mode', 'mild', '--kind', 'exact',
        '--absolute', '--reporters', 'json', '--output', scratch, '--report-name', directories[0], '--', ...files, ...origins.keys()]);
      const report = JSON.parse(readFileSync(join(scratch, `${directories[0]}.json`), 'utf8'));
      if (!report.statistics.total.sources) throw new Error(`jscpd did not scan any files in ${directories.join(', ')}.`);
      for (const clone of report.duplicates) {
        for (const file of [clone.firstFile, clone.secondFile]) {
          const origin = origins.get(file.name);
          file.name = origin?.file ?? relative(root, file.name).split(sep).join('/');
          if (origin) {
            file.start += origin.lines;
            file.startLoc.position += origin.bytes;
          }
        }
      }
      return groupClones(report.duplicates);
    });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function parseBaseline(text) {
  const data = JSON.parse(text);
  if (data.version !== 1 || !Array.isArray(data.clones)) throw new Error(`Unsupported baseline in ${baselinePath}.`);
  return data;
}

function baselineAt(ref) {
  const revision = git('rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`).trim();
  const paths = git('ls-tree', '--name-only', '-r', revision, '--', baselinePath);
  return paths.trim() ? parseBaseline(git('show', `${revision}:${baselinePath}`)) : null;
}

function reject(clones, message) {
  if (clones.length === 0) return false;
  console.error(message);
  for (const clone of clones) {
    const files = clone.locations?.map(file => `${file.path}:${file.line}`) ?? clone.files;
    console.error(`  ${clone.format}, ${clone.tokens} tokens: ${files.join(' ↔ ')}`);
  }
  return true;
}

function main(args) {
  const update = args[0] === '--update-baseline';
  const base = args[0] === '--base' ? args[1] : null;
  if (args.length !== (update ? 1 : base ? 2 : 0)) throw new Error('Usage: node tools/check-clones.mjs [--update-baseline | --base REF]');
  const path = join(root, baselinePath);
  const baseline = parseBaseline(readFileSync(path, 'utf8'));
  const previous = base && baselineAt(base);
  if (previous && reject(unallowedClones(baseline.clones, previous.clones), 'The clone baseline adds or grows allowances compared with the base revision.')) return 1;

  const current = scanClones();
  if (reject(unallowedClones(current, baseline.clones), 'New or expanded clones exceed the checked-in baseline.')) return 1;
  const next = cloneBaseline(current);
  if (JSON.stringify(next) === JSON.stringify(baseline)) {
    console.log(`clone check: ${current.length} groups fit the baseline`);
    return 0;
  }
  if (!update) {
    console.error('Clones shrank or disappeared. Run node tools/check-clones.mjs --update-baseline and commit the smaller baseline.');
    return 1;
  }
  writeFileSync(path, JSON.stringify(next, null, 2) + '\n');
  console.log(`clone check: tightened baseline to ${current.length} groups`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`clone check: ${error.message}`);
    process.exitCode = 1;
  }
}
