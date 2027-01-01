#!/usr/bin/env node
// Warns when a change touches one port's logic and no spec, fixture or other port. Never fails.
// Usage: node tools/check-single-port.mjs --base <revision>
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { optOutReason, singlePortChange } from './lib/single-port.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
const [flag, revision] = process.argv.slice(2);
if (flag !== '--base' || !revision || revision.startsWith('-')) {
  console.error('Usage: node tools/check-single-port.mjs --base <revision>');
  process.exit(2);
}
const base = git('merge-base', revision, 'HEAD').trim();
const found = singlePortChange(git('diff', '--name-only', '-z', base, 'HEAD').split('\0').filter(Boolean));
const reason = found && optOutReason(git('log', '--format=%B', `${base}..HEAD`));
if (!found) console.log('No single-port logic change.');
else if (reason) console.log(`Only ${found.port}'s logic changed, on purpose: ${reason}`);
else {
  const text = `Only ${found.port}'s logic changed (${found.files.join(', ')}). Do the other ports need it, or the spec and a fixture? `
    + 'If it is right for this port alone, say why in the commit message: "Single-port: <reason>".';
  // Workflow commands end at a line break and read % as an escape.
  console.log(process.env.GITHUB_ACTIONS ? `::warning title=One port changed::${text.replaceAll('%', '%25')}` : `Warning: ${text}`);
}
