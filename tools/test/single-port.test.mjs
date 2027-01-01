import assert from 'node:assert/strict';
import { test } from 'node:test';
import { optOutReason, singlePortChange } from '../lib/single-port.mjs';

const ios = 'ios/BinfireCore/Sources/BinfireCore/Links.swift';
const android = 'android/core/src/main/kotlin/app/binfire/core/Links.kt';
const flutter = 'flutter/lib/transfer/scan.dart';
const rn = 'react-native/src/core/links.ts';

test('one port alone is flagged, whatever else changed beside it', () => {
  for (const [port, file] of [['iOS', ios], ['Android', android], ['Flutter', flutter], ['React Native', rn]]) {
    assert.deepEqual(singlePortChange([file]), { port, files: [file] });
    assert.deepEqual(singlePortChange([file, 'TASKS.md', 'flutter/test/links_test.dart', 'ios/App/Sources/App.swift'])?.port, port);
  }
});

test('a second port, the spec or a fixture clears it', () => {
  for (const other of [android, 'spec/links.md', 'shared/fixtures/links.json']) assert.equal(singlePortChange([ios, other]), null);
});

test('UI, tests and generated files are not logic', () => {
  for (const file of ['ios/App/Sources/App.swift', 'react-native/src/ui/theme.ts', 'android/core/src/test/kotlin/app/binfire/core/LinksTest.kt',
    'ios/BinfireCore/Sources/BinfireCore/LinkPath.swift', 'flutter/lib/core/protocol_constants.dart', 'react-native/src/generated/protocol.ts']) {
    assert.equal(singlePortChange([file]), null, file);
  }
});

test('a commit can say why', () => {
  assert.equal(optOutReason('Fix it\n\nSingle-port: Keychain only exists on iOS\n'), 'Keychain only exists on iOS');
  for (const text of ['Fix a single-port: bug', 'Single-port:\n\nmore', '']) assert.equal(optOutReason(text), null);
});
