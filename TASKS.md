# binfire: work

The work list for this repository, in [Tasklines](https://github.com/curtcox/todo/blob/v0.1.0/docs/formats/tasklines.md):
what is done, what's next, and the owner inputs still needed. [PLAN.md](PLAN.md) holds the design and
the milestones' contents (§8); [spec/](spec/README.md) is the contract. Agents: see "Work tracking"
in [AGENTS.md](AGENTS.md). Verification runs and the history up to 2026-11-21 are in
[docs/progress-log.md](docs/progress-log.md).

A milestone is done only when all four ports pass it, so each milestone has a part per port
(`^M4-ios`, `^M4-android`, `^M4-flutter`, `^M4-rn`) and one for the shared spec and fixtures
(`^M4-shared`). Milestones land in order.

- @curt Owner can:decide,review,release,secrets,ops,legal
- @claude Coding agent can:swift,kotlin,dart,ts,js,tests,docs
- @fk Fragment Kit, in ../Tools-for-pages-with-state-in-URL-fragments
- @hashbin hashbin.org, in ../hashbin.org

## Milestones

Next up: M4 (QR and camera) in all four ports: Send → QR code (plans, export, multi-frame),
scanner sheet (live camera on devices, scan from image everywhere), ScanSession and received
bundles. Flows: qr-show, qr-multi, scan-image (`subflows/pick-latest-image.yaml` is a first guess
at the system photo pickers).

- [x] Spec and scaffolding ^M0
- [x] Browser core ^M1
- [/] Links in ^M2
  Done in all four ports; the shared part is partly done (see `^M2-shared`).
  - [/] Shared: fallback page live on `binfire.app`, Universal Links and App Links verified ^M2-shared needs:ops who:curt after:binfire-hosting,apple-team-id,android-cert
- [x] HashBin ^M3
- [/] QR and camera ^M4
  - [ ] iOS ^M4-ios
  - [ ] Android ^M4-android
  - [ ] Flutter ^M4-flutter
  - [ ] React Native ^M4-rn
  - [x] Shared ^M4-shared
- [ ] Send and files ^M5
  - [ ] iOS ^M5-ios after:M4
  - [ ] Android ^M5-android after:M4
  - [ ] Flutter ^M5-flutter after:M4
  - [ ] React Native ^M5-rn after:M4
  - [ ] Shared ^M5-shared after:M4,browser-path
- [ ] Packaged sites ^M6
  - [ ] iOS ^M6-ios after:M5
  - [ ] Android ^M6-android after:M5
  - [ ] Flutter ^M6-flutter after:M5
  - [ ] React Native ^M6-rn after:M5
  - [ ] Shared ^M6-shared after:M5
- [ ] Nearby ^M7
  - [ ] iOS ^M7-ios after:M6
  - [ ] Android ^M7-android after:M6
  - [ ] Flutter ^M7-flutter after:M6
  - [ ] React Native ^M7-rn after:M6
  - [ ] Shared ^M7-shared after:M6
- [ ] Host bridge ^M8
  - [ ] iOS ^M8-ios after:M7,fk-host-adapter
  - [ ] Android ^M8-android after:M7,fk-host-adapter
  - [ ] Flutter ^M8-flutter after:M7,fk-host-adapter
  - [ ] React Native ^M8-rn after:M7,fk-host-adapter
  - [ ] Shared ^M8-shared after:M7,fk-host-adapter
- [ ] Release ^M9
  - [ ] iOS ^M9-ios after:M8
  - [ ] Android ^M9-android after:M8
  - [ ] Flutter ^M9-flutter after:M8
  - [ ] React Native ^M9-rn after:M8
  - [ ] Shared ^M9-shared after:M8
  - [ ] Store listings and TestFlight / internal testing for each port that ships ^M9-stores needs:release who:curt #external after:store-ports,store-accounts

## Owner inputs

From PLAN.md §11. Placeholders in `config/binfire.config.json` stay until these arrive; never
invent values for them.

- [ ] Apple Team ID (`apple.teamId` is `TEAMID0000`), for a real AASA file ^apple-team-id needs:ops who:curt
- [ ] Android signing certificate SHA-256 (`android.sha256CertFingerprints` is empty), for `assetlinks.json` ^android-cert needs:ops,secrets who:curt
- [ ] Hosting for `binfire.app` static files ^binfire-hosting needs:ops who:curt #external
- [ ] HashBin binfire OAuth client registration (`hashbin.clientId` is empty), for native Save ^hashbin-client needs:ops who:curt #external
  Custom-scheme and `binfire.app` redirect URIs (PLAN.md §9, HashBin 1).
  Owner 2026-12-16 (asked in session): register only once the HashBin Publish design (^native-save-auth) settles the return URLs
- [x] Which port(s) ship to each store, or all four under distinct IDs ^store-ports needs:decide who:curt done:2026-12-16
  Owner 2026-12-16 (asked in session): the two native ports ship (Swift on the App Store, Kotlin on Google Play); Flutter and React Native stay as tested examples
- [ ] Apple Developer and Play Console accounts ^store-accounts needs:ops who:curt #external
- [x] Make `NSAllowsLocalNetworking` debug-only in every port, or keep it in store builds; decide before M9 ^ats-local needs:decide who:curt done:2026-12-16
  Owner 2026-12-16 (asked in session): keep it in store builds. Work: ^ats-reason
- [ ] Write the App Review reason for NSAllowsLocalNetworking ^ats-reason needs:docs

## Other repositories

Proposed in PLAN.md §9, when binfire needs them.

- [ ] Fragment Kit host adapter (`src/host/`): delegates share, QR, scan and save to an injected binfire bridge ^fk-host-adapter who:fk #external
  Needed for M8.

## Ecosystem principles

One task per declared deviation's plan (AGENTS.md, "Deviations"). When a task is done, remove
its deviation from AGENTS.md in the same commit.

- [ ] Read `/c#<CID>` content on the fallback page with a streaming cap, and verify it before use ^fallback-verify
  §6.1, §5.5. `shared/web/index.html` and `404.html` use an unbounded `r.arrayBuffer()` and parse the bytes without verifying the CID's length prefix and SHA-512.
- [ ] A browser viewer or importer for site manifests, and a browser-openable link sent with every `.binfire` file ^browser-path
  §12.2.1. Deliver it before shipping M5/M6 (PLAN.md §9.3): `^M5-shared` waits on it.
- [ ] Declare native OAuth Save as a deviation, or move to DBA grants or HashBin Publish ^native-save-auth needs:swift,kotlin,dart,ts
  §9.1. Long-lived tokens in the Keychain/Keystore today.
  Owner 2026-12-16 (asked in session): move to HashBin Publish, approved per save, with no stored token. Replace native OAuth in all four ports
