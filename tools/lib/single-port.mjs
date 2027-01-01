// Which port's logic a change touches. A fix to shared behaviour belongs in the spec or the
// fixtures, or in every port; one port alone usually means the others still have the bug.
const LOGIC = {
  iOS: /^ios\/BinfireCore\/Sources\//,
  Android: /^android\/(?:core|transfer)\/src\/main\//,
  Flutter: /^flutter\/lib\/(?:core|transfer)\//,
  'React Native': /^react-native\/src\/(?:core|transfer)\//,
};
const SHARED = /^(?:spec|shared\/(?:fixtures|registry|bridge))\//;
// tools/configure.mjs writes these from the spec and config.
const GENERATED = /\/(?:LinkPath|ProtocolConstants)\.(?:swift|kt)$|^flutter\/lib\/core\/(?:link_path|protocol_constants)\.dart$/;
const OPT_OUT = /^Single-port:[ \t]*(\S.*)$/m;

/** The one port whose logic changed alone, with the files; null when there is nothing to say. */
export function singlePortChange(files) {
  if (files.some(file => SHARED.test(file))) return null;
  const changed = Object.entries(LOGIC)
    .map(([port, pattern]) => ({ port, files: files.filter(file => pattern.test(file) && !GENERATED.test(file)) }))
    .filter(entry => entry.files.length);
  return changed.length === 1 ? changed[0] : null;
}

/** The reason given in a commit message line such as `Single-port: Keychain only exists on iOS`. */
export const optOutReason = messages => OPT_OUT.exec(messages)?.[1].trim() ?? null;
