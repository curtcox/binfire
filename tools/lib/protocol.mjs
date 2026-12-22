import { readFileSync } from 'node:fs';

const constants = JSON.parse(readFileSync(new URL('../../spec/constants.json', import.meta.url), 'utf8'));

export const protocol = Object.freeze({
  ...constants,
  bleCodeModulus: 10 ** constants.bleCodeDigits,
});
