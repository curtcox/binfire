# binfire: work

The work list for this repository, in [Tasklines](https://github.com/curtcox/todo/blob/82743030a7407ae35a89abcde853a261e8251a09134b2a2c74a07f55ff42eede/docs/formats/tasklines.md):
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
- @fragmentkit Fragment Kit, in ../Tools-for-pages-with-state-in-URL-fragments

## Milestones

Next up: M4 (QR and camera) in all four ports: Send → QR code (plans, export, multi-frame),
scanner sheet (live camera on devices, scan from image everywhere), ScanSession and received
bundles. Flows: qr-show, qr-multi, scan-image (`subflows/pick-latest-image.yaml` is a first guess
at the system photo pickers).

- [/] Links in ^M2
  Done in all four ports; the shared part is partly done (see `^M2-shared`).
  - [ ] Shared: fallback page live on `binfire.app`, Universal Links and App Links verified ^M2-shared needs:ops who:curt after:binfire-hosting,apple-team-id,android-cert start:2027-07-01
    Owner 2026-12-31 (asked in session): no native store apps in the first half of 2027; put this off until 2027-07-01. Building the ports can go on.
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
  - [ ] Store listings and TestFlight / internal testing for each port that ships ^M9-stores needs:release who:curt #external after:store-ports,store-accounts start:2027-07-01
    Owner 2026-12-31 (asked in session): no native store apps in the first half of 2027; put this off until 2027-07-01. Building the ports can go on.

## Owner inputs

From PLAN.md §11. Placeholders in `config/binfire.config.json` stay until these arrive; never
invent values for them.

- [ ] Apple Team ID (`apple.teamId` is `TEAMID0000`), for a real AASA file ^apple-team-id needs:ops who:curt start:2027-07-01
  Owner 2026-12-31 (asked in session): no native store apps in the first half of 2027; put this off until 2027-07-01. Building the ports can go on.
- [ ] Android signing certificate SHA-256 (`android.sha256CertFingerprints` is empty), for `assetlinks.json` ^android-cert needs:ops,secrets who:curt start:2027-07-01
  Owner 2026-12-31 (asked in session): no native store apps in the first half of 2027; put this off until 2027-07-01. Building the ports can go on.
- [ ] Hosting for `binfire.app` static files ^binfire-hosting needs:ops who:curt #external start:2027-07-01
  Owner 2026-12-31 (asked in session): not now; look again 2027-07-01.
- [ ] HashBin binfire OAuth client registration (`hashbin.clientId` is empty), for native Save ^hashbin-client needs:ops who:curt #external after:native-save-auth start:2027-07-01
  Custom-scheme and `binfire.app` redirect URIs (PLAN.md §9, HashBin 1).
  Owner 2026-12-16 (asked in session): register only once the HashBin Publish design (^native-save-auth) settles the return URLs
  Owner 2026-12-31 (asked in session): put off to 2027-07-01, since it waits on other work or a public launch. Agents may do the work it waits for before then.
- [x] Which port(s) ship to each store, or all four under distinct IDs ^store-ports needs:decide who:curt done:2026-12-16
  Owner 2026-12-16 (asked in session): the two native ports ship (Swift on the App Store, Kotlin on Google Play); Flutter and React Native stay as tested examples
- [ ] Apple Developer and Play Console accounts ^store-accounts needs:ops who:curt #external start:2027-07-01
  Owner 2026-12-31 (asked in session): no native store apps in the first half of 2027; put this off until 2027-07-01. Building the ports can go on.
- [x] Write the App Review reason for NSAllowsLocalNetworking ^ats-reason needs:docs done:2026-12-31
  Done 2026-12-31: docs/app-review.md has the text to send. Store builds never use the setting. React Native depends on two build variables staying unset, so check them before submitting.

## Other repositories

Proposed in PLAN.md §9, when binfire needs them.

- [ ] Fragment Kit host adapter (`src/host/`): delegates share, QR, scan and save to an injected binfire bridge ^fk-host-adapter who:fk #external
  Needed for M8.

## Ecosystem principles

One task per declared deviation's plan (AGENTS.md, "Deviations"). When a task is done, remove
its deviation from AGENTS.md in the same commit.

- [ ] A browser viewer or importer for site manifests, and a browser-openable link sent with every `.binfire` file ^browser-path
  §12.2.1. Deliver it before shipping M5/M6 (PLAN.md §9.3): `^M5-shared` waits on it.
- [ ] Declare native OAuth Save as a deviation, or move to DBA grants or HashBin Publish ^native-save-auth needs:swift,kotlin,dart,ts
  §9.1. Long-lived tokens in the Keychain/Keystore today.
  Owner 2026-12-16 (asked in session): move to HashBin Publish, approved per save, with no stored token. Replace native OAuth in all four ports

## Architecture

From the DRY and module-boundary review of 2026-12-20. Protocol constants and link paths now come
from shared specs. UI flow logic still needs conformance fixtures, and only convention stops a
fix landing in one port.

- [x] Generate protocol constants from one spec file into every port ^spec-constants needs:js,swift,kotlin,dart,ts who:claude done:2026-12-21
  E.g. spec/constants.json read by configure.mjs, emitted like react-native/src/generated/shared.ts: audio 140-byte limit, BLE label and code digits, link paths, envelope magic. Fixtures assert them; ports drop their literals.
  Generated Swift, Kotlin, Dart, TypeScript, and web constants from spec/constants.json. Shared checks and all four port suites passed, including the audio limit boundary fixture.
- [ ] Specify UI flow decisions as a table, with a generated fixture ^ui-flow-spec needs:docs,js
  State + event → sheet/action, in spec/ui.md (or JSON beside it), generator tools/fixtures/ui.mjs, fixture shared/fixtures/ui.json. Today the decisions live only in prose and in each port's view model.
- [ ] Move flow decisions into each port's core `ui` module and thin the view models ^ui-flow-ports needs:swift,kotlin,dart,ts after:ui-flow-spec
  Tested against shared/fixtures/ui.json. Largest today: android BinfireViewModel.kt 691 lines, react-native BinfireApp.tsx 580.
- [x] Enforce core-free-of-UI imports in Flutter and React Native ^core-import-lint needs:dart,ts done:2026-12-31
  iOS (BinfireCore package) and Android (pure-JVM core/transfer modules) already enforce it in the build; flutter/lib/core and react-native/src/core are only folders. Run in each port's CI workflow.
  Done 2026-12-31: core and transfer may import only listed packages: a Flutter test and a React Native lint rule, both run in CI.
- [x] Identify tools that would have flagged the 2026-12-20 review findings, per port and shared ^arch-tools-survey needs:js,docs who:claude done:2026-12-21
  Findings: hand-copied spec constants, link paths listed twice in configure.mjs, repeated code, oversized procedural view models, core/UI layering by convention, fixes landing in one port. Candidates: jscpd, SwiftLint, detekt, dart analyze, eslint. tools/ stays dependency-free; third-party linters run in port workflows.
  See docs/architecture-tool-survey.md. Historical SwiftLint, detekt, ESLint, jscpd and Dart AST probes verified coverage and gaps; the report specifies the shared and per-port checks.
- [x] Copy-paste detection in CI, with a ratchet baseline ^clone-check needs:js after:arch-tools-survey who:claude done:2026-12-21
  Within each port and across tools/ and shared/web. Baseline and --update-baseline like check-file-sizes.mjs, so existing clones may shrink but not grow.
  Shared CI runs jscpd 5.4.4 with a 21-group ratchet. All 48 shared tests pass; a scratch repository verified shared-script matches, tightening, and rejection of clone growth, extra copies, and baseline expansion.
- [x] A check that ports don't hard-code values defined in the spec constants file ^literal-check needs:js after:spec-constants,arch-tools-survey who:claude done:2026-12-21
  A dependency-free tools/ script, run by shared.yml: scan each port's core for literals equal to a spec/constants.json value outside the generated file.
  Shared CI and tools/check.mjs run tools/check-spec-literals.mjs. All 42 shared tests pass, 90 current sources pass, and the historical snapshot fails on copied constants in all four ports.
- [ ] Function-length and complexity limits in every port's lint, with a ratchet ^complexity-lint needs:swift,kotlin,dart,ts after:arch-tools-survey
  Would have flagged the large view models (BinfireViewModel.kt, BinfireApp.tsx). File-size limits alone push code to split, not to share.
- [x] Flag a change to one port's logic that touches no spec, fixture or other port ^single-port-check needs:js after:arch-tools-survey done:2026-12-31
  PR check in shared.yml, warning only, with an explicit opt-out line in the commit message for genuinely platform-specific fixes.
  Done 2026-12-31: tools/check-single-port.mjs runs in shared.yml on pushes and pull requests and only warns; `Single-port: <reason>` in a commit message opts out. It flags e54e121.
- [ ] Run every architecture check in the release build, not only on pull requests ^release-checks needs:js after:clone-check,literal-check,complexity-lint,single-port-check,core-import-lint
  No release workflow exists yet; add these to it as part of ^M9-shared.
- [x] Enforce the iOS core UI import boundary ^ios-core-import-lint needs:swift,tests done:2026-12-31
  The SwiftPM macOS target accepts SwiftUI. Add a core-only UI import check to ios.yml and test it with a forbidden import. See docs/architecture-tool-survey.md.
  Done 2026-12-31: CoreImportsTests lists what BinfireCore may import (CryptoKit, Foundation) and runs in the iOS workflow; it fails when a file imports SwiftUI.

## Diagnostics

- [x] Fragment Kit releases "Report a problem" (its ^diag-kit) ^diag-ready who:fragmentkit #external done:2026-12-27
  Finished in Tools-for-pages-with-state-in-URL-fragments as ^diag-kit on 2026-12-23 (tasklines audit --fix)
- [ ] "Report a problem": send a diagnostic log through SubEtha ^diagnostics needs:tests who:claude after:diag-ready
  What it must do and what to test: [problem reports](docs/problem-reports.md) (owner, 2026-12-22). In short: nothing is sent without agreement, the person sees it first, secrets are removed, and it works signed out.
