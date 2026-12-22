import { readFileSync } from 'node:fs';

export const linkPaths = JSON.parse(readFileSync(new URL('../../spec/link-paths.json', import.meta.url), 'utf8'));

export const linkPathRules = Object.entries(linkPaths).map(([kind, { segment, match, https }]) => ({
  kind, segment, segments: match === 'slug' ? 2 : 1, https: https.length > 0,
}));

export function httpsRegistrations(surface) {
  return Object.values(linkPaths).filter(row => row.https.includes(surface)).flatMap(row => {
    const base = { path: `/${row.segment}`, prefix: false, description: row.description };
    const withSlash = { ...base, path: `${base.path}/` };
    if (row.match === 'slug') return [{ ...withSlash, prefix: true }];
    return row.match === 'exact-or-slash' ? [base, withSlash] : [base];
  });
}
