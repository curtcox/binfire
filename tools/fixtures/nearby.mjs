// ble.json and audio.json: BLE pairing codes and which texts fit an audio frame.
// Called by tools/gen-fixtures.mjs.
import * as R from '../lib/ref.mjs';
import { protocol } from '../lib/protocol.mjs';
import { linkPaths } from '../lib/link-paths.mjs';
import { D, write, cidA, cidB, enc } from './context.mjs';

export default function genNearby() {
  const zeroNonce = '00'.repeat(protocol.bleNonceBytes);
  const nonces = [[zeroNonce, zeroNonce], ['000102030405060708090a0b0c0d0e0f', 'f0e0d0c0b0a090807060504030201000'], ['ffffffffffffffffffffffffffffffff', '0123456789abcdef0123456789abcdef']];
  write('ble.json', { codes: nonces.map(([s, r]) => ({ senderNonceHex: s, receiverNonceHex: r, code: R.bleCode(s, r) })) });

  const appLink = `https://${D}/${linkPaths.app.segment}/python#`;
  const maxAudioLink = appLink + 'A'.repeat(protocol.audioMaxPayloadBytes - Buffer.byteLength(appLink));
  const audioPayloads = [
    [cidB, true], [cidA, true], [`https://${D}/${linkPaths.cid.segment}#${cidB}`, true], [`https://${D}/${linkPaths.site.segment}#${cidB}`, true],
    [appLink + cidA, true], [maxAudioLink, true], [maxAudioLink + 'A', false],
    [`https://${D}/${linkPaths.open.segment}#u=${enc('https://python.hashbin.page/#x')}`, false], ['https://example.com/', false],
    ['https://python.hashbin.page/#v1.abc', false], ['hello', false],
  ].map(([t, ok]) => ({ text: t, ok }));
  write('audio.json', { payloads: audioPayloads, waveforms: [] });
}
