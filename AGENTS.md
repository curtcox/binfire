# AGENTS.md: orientation for anyone working in this repo

binfire is one product built as **four independent ports**: iOS, Android,
Flutter and React Native. The ports share specs, fixtures and configuration,
not runtime code.

Read in this order:

1. [PLAN.md](PLAN.md): what and why. The decisions in it are settled.
2. [TASKS.md](TASKS.md): what is done, what's next, and the owner inputs still needed
   (see "Work tracking").
3. [spec/](spec/README.md): the contract. If a spec and a port disagree, the
   spec wins.

## Repository map

| Path | What |
| --- | --- |
| `config/binfire.config.json` | The one file a fork edits: domain, scheme, IDs, HashBin, BLE UUIDs, limits |
| `spec/` | Specs (links, state, CID, transfer, site manifest, BLE, audio, bridge, UI) |
| `shared/registry/apps.json` | App registry (data only) |
| `shared/fixtures/*.json` | Conformance vectors. **Generated, never hand-edited** |
| `shared/bridge/binfire-bridge.js` | Injected host script (single source) |
| `shared/web/` | The `binfire.app` static site: fallback page, `.well-known`, `_redirects` |
| `tools/` | Node 20+ scripts with no dependencies (below) |
| `ios/` | Swift/SwiftUI. `project.yml` (XcodeGen) plus the `BinfireCore` Swift package |
| `android/` | Kotlin/Compose. Gradle modules `core`, `transfer` (pure JVM), `app` |
| `flutter/` | Dart. `lib/core`, `lib/transfer`, `lib/ui` |
| `react-native/` | Expo (TypeScript, CNG: no committed `ios/` or `android/`). `src/core`, `src/transfer`, `src/ui` |
| `maestro/` | UI flows shared by all four apps (IDs in `spec/ui.md`) |
| `.github/workflows/` | One workflow per port, plus `shared.yml` |

## Tools

```bash
node tools/configure.mjs          # apply config to every port (also copies registry/config/bridge)
node tools/configure.mjs --check  # CI: fail if generated outputs are stale
node tools/gen-fixtures.mjs       # regenerate shared/fixtures (reads sibling FK and 256t.org checkouts if present)
node tools/serve-web.mjs 8080     # preview shared/web locally (the "web" entry in .claude/launch.json)
node tools/check.mjs              # run every port's unit tests that this machine can run
node tools/check-file-sizes.mjs   # CI: fail on files over the per-type size limits
```

File size limits per type are in `tools/file-sizes.json`. Files that were
already too big are in `tools/file-size-baseline.json` (a ratchet): each may
shrink but not grow, and when one shrinks,
`node tools/check-file-sizes.mjs --update-baseline` must lock in the new size.
`--accept <path>` adds a deliberate exception. Enable the pre-push hook once
per clone with `git config core.hooksPath .githooks`. The hook also rejects
oversize files that are deleted again before the push, since they would stay
in history.

`configure.mjs` rewrites only the lines between
`>>> binfire:configure <name>` and `<<< binfire:configure <name>` markers in
hand-maintained files. Everything else in those files is yours to edit.

## Per-port commands

| Port | Unit tests (fixtures) | App build |
| --- | --- | --- |
| iOS | `cd ios/BinfireCore && swift test` | `cd ios && xcodegen generate && xcodebuild -project Binfire.xcodeproj -scheme Binfire -destination 'generic/platform=iOS Simulator' -derivedDataPath build CODE_SIGNING_ALLOWED=NO build` |
| Android | `cd android && ./gradlew :core:test :transfer:test` (JDK 17) | `./gradlew :app:assembleDebug` |
| Flutter | `cd flutter && flutter test` | `flutter build apk --debug` / `flutter build ios --simulator --no-codesign` |
| React Native | `cd react-native && npm test && npx tsc --noEmit` | `npx expo prebuild` then the native build (a dev build, not Expo Go) |

Android Gradle needs JDK 17:
`export JAVA_HOME=$(/usr/libexec/java_home -v 17)` on macOS.

## Rules

- **Spec first.** Change behaviour by editing `spec/`, then the generator
  (`tools/gen-fixtures.mjs`, one module per fixture file in `tools/fixtures/`),
  then regenerating fixtures, then all four ports.
  A milestone counts as done only when all four ports pass.
  CI warns when a change touches one port's logic alone. If that is right, add
  a line `Single-port: <reason>` to the commit message.
- **Every port reads `shared/fixtures/*.json` directly** from its unit tests,
  by relative path from the repo root. Don't copy fixtures into ports.
- **Module names match across ports:** `registry`, `links`, `cid`, `lz`,
  `envelope`, `state`, `library`, `sites`, `transfer`, `hashbin`, `bridge`,
  `ui`. Keep the core logic free of UI and platform imports, so the fast unit
  tests can run it. Each port checks this: Android in the build, iOS in
  `CoreImportsTests.swift`, Flutter in `test/core_imports_test.dart`, React
  Native in `eslint.config.js`. To let core use a new package, add it to that
  port's list.
- **binfire never rewrites app state.** Native code classifies URLs and does
  not edit documents.
- **Security rules** are in PLAN.md §10. Unregistered URLs are never
  auto-navigated. Received content opens with `run=0`. Every CID is verified.
  Every untrusted input is bounded before it is decoded. Tokens are stored
  only in the Keychain or Keystore.
- **Commit often**, on `main`, with messages prefixed by milestone
  (`M1: …`). Don't commit build outputs. Each port's `.gitignore` covers them.
- Placeholders that need owner input are tasks in TASKS.md, "Owner inputs". Never invent
  real values for them.

## Work tracking

Work is tracked in [TASKS.md](TASKS.md), a
[Tasklines](https://github.com/curtcox/todo/blob/82743030a7407ae35a89abcde853a261e8251a09134b2a2c74a07f55ff42eede/docs/formats/tasklines.md) list:
the only record of what is done, in progress and left.
Finished tasks are moved to [TASKS-done.md](TASKS-done.md) with `tl archive`, never by hand.
[PLAN.md](PLAN.md) and [spec/](spec/README.md) hold the design; tasks link to them.
Run the command line as `npx --yes github:curtcox/todo#82743030a7407ae35a89abcde853a261e8251a09134b2a2c74a07f55ff42eede` (below as `tl`).
Use it instead of editing the list by hand when it can make the change: its edits are read back and refused if anything else would change.

1. At the start, `tl next --who claude` lists what you can do (a hook prints it).
   `tl show REF` explains a task.
2. Before working on a listed task, claim it: `tl start REF --who claude`. Commit
   the claim on its own.
3. Add a note for the next session only when there is something it needs:
   `tl note REF "…"`, one line.
4. Finish with evidence, in the commit with the work: `tl done REF --note "…"`.
   Or give it back with a reason: `tl release REF --who claude --note "…"`. Name
   the task's `^id` in the commit message.
5. New work found along the way: `tl add "Title" [fields]`, with `after:` or
   `needs:` if it waits on something. Don't start it unless asked.

- When the owner answers a decision task in a session, tick it and quote the answer. "Not now"
  is an answer too: `tl defer REF --until DATE`, or `--after NAME` for what it waits for.
- `[/]` means someone is working on it now. When work stops, release it and say what is left.
- Put notes in single quotes, or the shell replaces `$` and backquotes.
- Never tick a task assigned to someone else, or tagged `#external`; add a note
  instead. Tasks needing secrets, dashboards, payment or legal decisions are
  `who:curt`: prepare what can be prepared in code, then say what is left.
- Never use `--force` to get past a refusal without saying why in a note.
- Steps within one session stay in the session's own todo list, not here.
- Never put secrets in the list. Name what is needed: `needs:"npm token"`.
- CI runs `tl check --strict`, so the list must stay free of warnings.

## Ecosystem principles

This repository is part of the 256t ecosystem and follows
[PRINCIPLES.md](https://github.com/curtcox/Tools-for-pages-with-state-in-URL-fragments/blob/main/PRINCIPLES.md).
Where these instructions and the principles disagree, the principles win unless a deviation below
says otherwise. Do not add an undeclared deviation: if a task needs one, ask the owner, and record
it here once approved (PRINCIPLES.md §13).

### Deviations

From the first audit against the default branch on 2026-12-09. Each entry is backed by evidence in
this repository; rules not yet checked are listed separately. Remove an entry when it is fixed.

- **§12.2.1** Some planned features have no browser path. `/s#<manifest CID>` packaged-site links show
  only "Open it in the binfire app", and `.binfire` bundle files (PLAN.md M5/M6) have no browser
  importer. Plan: before shipping M5/M6, deliver a browser viewer or importer for site manifests
  (PLAN.md §9.3), and always send a browser-openable link alongside a `.binfire` file. Task: `^browser-path`.
- **§9.1** Native Save signs in to HashBin with OAuth and keeps long-lived tokens in the
  Keychain/Keystore, instead of using DBA grants or HashBin Publish's per-save approval. Plan: owner
  to decide whether to declare this or move to DBA/Publish. Task: `^native-save-auth`.

Not yet audited: §5.5 and §6.2 in the native ports (CidCache, transfer reassembly), §5.7, §10.1
(disclosure of camera, BLE and microphone use), and the native config defaults for §3.2.1/§12.2.2.
