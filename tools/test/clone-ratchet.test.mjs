import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inlineScripts } from '../check-clones.mjs';
import { cloneBaseline, groupClones, unallowedClones } from '../lib/clone-ratchet.mjs';

const at = (name, start, position = start) => ({ name, start, startLoc: { position } });
const pair = (firstFile, secondFile, fragment = 'alpha beta gamma delta', tokens = 4) =>
  ({ format: 'javascript', tokens, fragment, firstFile, secondFile });
const group = (files, fragment = 'alpha beta gamma delta', tokens = 4) => ({ format: 'javascript', files, tokens, fragment });

test('groups detector pairs by fragment and counts each occurrence once', () => {
  const first = at('a.js', 1);
  const second = at('a.js', 20);
  const third = at('b.js', 1);
  const clones = groupClones([pair(first, second), pair(first, third), pair(second, third)]);
  assert.deepEqual(cloneBaseline(clones).clones, [group(['a.js', 'a.js', 'b.js'])]);
});

test('moving and reformatting clones within their files preserves the baseline', () => {
  const old = groupClones([pair(at('a.js', 1), at('b.js', 3))]);
  const moved = groupClones([pair(at('b.js', 90), at('a.js', 41), 'alpha\t beta \n gamma delta')]);
  assert.deepEqual(cloneBaseline(moved), cloneBaseline(old));
});

test('removing an anchor copy and shortening the fragment tightens the baseline', () => {
  const before = groupClones([pair(at('a.js', 1), at('b.js', 1)), pair(at('a.js', 1), at('c.js', 1))]);
  const after = groupClones([pair(at('b.js', 20), at('c.js', 25), 'alpha gamma delta', 3)]);
  const allowance = cloneBaseline(before).clones;
  assert.deepEqual(unallowedClones(after, allowance), []);
  assert.notDeepEqual(cloneBaseline(after), cloneBaseline(before));
  assert.deepEqual(unallowedClones(before, cloneBaseline(after).clones), before);
  assert.deepEqual(unallowedClones([], allowance), []);
});

test('rejects token growth, added occurrences, and unrelated clones even when shorter', () => {
  const allowance = [group(['a.js', 'b.js'])];
  for (const changed of [
    group(['a.js', 'b.js'], 'alpha beta gamma delta epsilon', 5),
    group(['a.js', 'b.js', 'c.js']),
    group(['a.js', 'a.js', 'b.js']),
    group(['a.js', 'c.js'], 'alpha gamma', 2),
    group(['a.js', 'b.js'], 'alpha unrelated', 2),
  ]) assert.deepEqual(unallowedClones([changed], allowance), [changed]);
});

test('matches shrinkage across overlapping allowances without accepting extra groups', () => {
  const files = ['a.js', 'b.js'];
  const allowance = [group(files), group(files, 'alpha beta epsilon', 3)];
  const short = group(files, 'alpha beta', 2);
  const other = group(files, 'beta gamma delta', 3);
  assert.deepEqual(unallowedClones([short, other], allowance), []);

  const extra = group(files, 'alpha delta', 2);
  assert.deepEqual(unallowedClones([short, other, extra], allowance), [extra]);
});

test('finds inline JavaScript with source offsets for clone diagnostics', () => {
  const prefix = [
    '<!-- <script>comment()</script> -->',
    '<title>🔥</title>',
    '<script src="/external.js"></script>',
    '<script type="application/json">{"kind":"data"}</script>',
    '<script type="module">',
  ].join('\r\n');
  assert.deepEqual(inlineScripts(`${prefix}\r\nrun();\r\n</script><script>other()</script>`), [
    { source: '\r\nrun();\r\n', lines: 4, bytes: Buffer.byteLength(prefix) },
    { source: 'other()', lines: 6, bytes: Buffer.byteLength(`${prefix}\r\nrun();\r\n</script><script>`) },
  ]);
});
