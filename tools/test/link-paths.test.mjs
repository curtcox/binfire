import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const documentPaths = ['/open', '/open/', '/c', '/c/', '/s', '/s/'];

test('Universal Links and web rewrites include the HTTPS OAuth return', () => {
  const { applinks } = JSON.parse(read('shared/web/.well-known/apple-app-site-association'));
  const paths = ['/a/*', ...documentPaths, '/oauth'];
  assert.deepEqual(applinks.details[0].components.map(row => row['/']), paths);
  const redirects = read('shared/web/_redirects').trim().split('\n').filter(line => !line.startsWith('#'));
  assert.deepEqual(redirects, paths.map(path => `${path} /index.html 200`));
});

test('Android App Links use the same document paths in every port', () => {
  const manifestPaths = manifest => [...manifest.matchAll(/android:(pathPrefix|path)="([^"]+)"/g)]
    .map(([, kind, path]) => [kind, path]);
  const expected = [['pathPrefix', '/a/'], ...documentPaths.map(path => ['path', path])];
  for (const port of ['android', 'flutter/android']) {
    assert.deepEqual(manifestPaths(read(`${port}/app/src/main/AndroidManifest.xml`)), expected);
  }
  const { expo } = JSON.parse(read('react-native/app.json'));
  const { data } = expo.android.intentFilters.find(filter => filter.autoVerify);
  assert.deepEqual(data.map(({ path, pathPrefix }) => pathPrefix ? ['pathPrefix', pathPrefix] : ['path', path]), expected);
});
