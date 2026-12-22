// jscpd reports clone pairs. Group the pairs by fragment so dropping one
// occurrence still counts as shrinkage if jscpd picks a different anchor.
export function groupClones(duplicates) {
  const groups = new Map();
  for (const { format, tokens, fragment, firstFile, secondFile } of duplicates) {
    const signature = cloneSignature(fragment);
    const key = JSON.stringify([format, tokens, signature]);
    if (!groups.has(key)) groups.set(key, { format, tokens, fragment: signature, occurrences: new Map() });
    const { occurrences } = groups.get(key);
    for (const file of [firstFile, secondFile]) {
      occurrences.set(JSON.stringify([file.name, file.startLoc.position]), { path: file.name, line: file.start });
    }
  }
  return [...groups.values()].map(group => {
    const locations = [...group.occurrences.values()];
    return { format: group.format, tokens: group.tokens, fragment: group.fragment, files: locations.map(file => file.path).sort(), locations };
  });
}

// Ignore whitespace reformatting without merging neighboring identifiers.
function cloneSignature(fragment) {
  return (fragment.match(/[\p{ID_Continue}$]+|\S/gu) ?? []).join(' ');
}

function isSubsequence(needle, haystack) {
  let index = 0;
  for (const item of haystack) {
    if (item === needle[index]) index++;
  }
  return index === needle.length;
}

function fits(current, allowed) {
  return current.format === allowed.format && current.tokens <= allowed.tokens &&
    isSubsequence(current.files, allowed.files) &&
    (current.fragment === allowed.fragment || current.tokens < allowed.tokens &&
      isSubsequence(current.fragment.split(' '), allowed.fragment.split(' ')));
}

// Each allowance can cover only one current group. Reassign an earlier match
// when two smaller fragments fit the same allowance but only one has an alternative.
export function unallowedClones(current, baseline) {
  const candidates = current.map(clone => baseline.flatMap((allowed, index) => fits(clone, allowed) ? [index] : []));
  const matched = new Map();
  function assign(clone, visited) {
    for (const allowance of candidates[clone]) {
      if (visited.has(allowance)) continue;
      visited.add(allowance);
      if (matched.has(allowance) && !assign(matched.get(allowance), visited)) continue;
      matched.set(allowance, clone);
      return true;
    }
    return false;
  }
  return current.filter((_, index) => !assign(index, new Set()));
}

export function cloneBaseline(clones) {
  const entries = clones.map(({ format, tokens, fragment, files }) => ({ format, tokens, fragment, files }));
  entries.sort((a, b) => {
    const first = JSON.stringify(a);
    const second = JSON.stringify(b);
    return first < second ? -1 : first > second ? 1 : 0;
  });
  return { version: 1, clones: entries };
}
