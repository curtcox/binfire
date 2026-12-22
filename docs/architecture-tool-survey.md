# Architecture checks for binfire

Use the generated specs and dependency-free repository checks for rules that
span ports. Use each port's parser for function metrics and import boundaries.
Use jscpd for token clones and Git for the pull request parity warning. The
December 20 findings are recorded in the [architecture task list](../TASKS.md#architecture).
The historical probes used a temporary archive of `9373065`, before the
protocol-generation and HashBin status cleanup commits.

## Review findings and proposed checks

| Finding | Check and CI placement | Evidence and limits |
| --- | --- | --- |
| Protocol constants copied into each port | `^literal-check` reads `spec/constants.json` in a dependency-free Node check in `shared.yml`. | At `9373065`, all four audio modules declared `140` and all four BLE modules embedded `binfire-ble-v1`. Regeneration checks detect a stale generated file. The literal check catches handwritten copies alongside a fresh generated file. |
| Link paths enumerated twice | `tools/configure.mjs --check` and `tools/test/link-paths.test.mjs` in `shared.yml`. | The historical generator used `LINK_PATHS` for Android and another list for AASA. Today `spec/link-paths.json` feeds both outputs, the web rewrites and the routers. The test covers the `/oauth` return, supported trailing slashes and the app prefix. Link-path coverage belongs here because the path definitions live separately from the scalar constants. |
| Repeated code | jscpd 5.4.4 in a clone-check CI step for each port and a shared scan of `tools/` with `shared/web/`. | The default scan found a whole copied fallback page and longer clones within the ports. A focused scan was required for the short HashBin status checks. |
| Oversized, procedural view models | SwiftLint, detekt, a Dart AST check, and ESLint in the respective port workflows. | `BinfireApp` exceeds function limits. `BinfireViewModel` exceeds the measured class limit even when its individual methods pass. |
| Core/UI imports enforced by convention | Port-local Flutter analyzer and React Native ESLint checks under `^core-import-lint`. Keep the Android pure-JVM build boundary and check Swift UI imports explicitly. | The forbidden dependency is a repo-specific rule. Generic lint and type checking accept an import whenever it is valid for the language and target. |
| Fixes landing in one port | `^single-port-check` compares the merge base with the PR head in `shared.yml`. | Historical commit `e54e121` touches Flutter logic and Flutter tests only. It qualifies for a warning when presented on its own. A PR that also contains the companion iOS, Android and React Native changes has a different changed-file set. |

Review inputs include the [historical generator](https://github.com/curtcox/binfire/blob/9373065/tools/configure.mjs), the [historical HashBin client](https://github.com/curtcox/binfire/blob/9373065/react-native/src/core/hashbin.ts), and the [Flutter-only change](https://github.com/curtcox/binfire/commit/e54e121).

## Literal check handoff

Read values by key from [spec/constants.json](../spec/constants.json) and keep
a small map from keys to protocol-owning modules. Scan production core and
pure transfer sources. Exempt the generated constants files by exact path and
use the existing freshness check for them. Report a path, line, spec key and
generated replacement for every match.

Match exact string and number tokens while skipping comments. Normalize
ordinary integer spellings such as separators, hex and Kotlin integer suffixes.
For common values such as `1`, match in the relevant protocol context, for
example the frame-version read or write. A global `1` ban would also flag
ordinary indexes and increments. Keep the first version scoped to literals and
explicitly covered syntax so its diagnostics have a clear meaning. Cover the
historical four-port audio and BLE copies, a generated reference, comments,
string delimiters and an unrelated use of `1` in tests. Keep third-party
parsers out of `tools/`.

## Clone check handoff

The [clone check](../tools/check-clones.mjs) now runs in shared CI. To run it
locally, install the pinned detector with
`npm install --global --ignore-scripts jscpd@5.4.4` and run
`node tools/check-clones.mjs`. After removing copies or shortening an existing
fragment, run `node tools/check-clones.mjs --update-baseline` and commit the
tighter [baseline](../tools/clone-baseline.json). The update checks that each
current group fits one existing allowance in both token count and number of
occurrences per file. CI also compares baseline changes against the base
revision, so editing the baseline cannot make room for growth.

Use pinned **jscpd 5.4.4** as a CI executable outside the `tools/` dependency
tree. Use separate scan groups for the four ports and one group containing
both `tools/` and `shared/web/`. Start with 5 lines and 50 tokens for broad
scans. Begin with source roots and exclude dependency trees, build outputs,
vendor files and exact generated copies such as `shared/web/404.html`.
`configure.mjs --check` verifies those generated copies. The shared scan also
reads inline JavaScript from web pages so those scripts can match copies in
`tools/`. Use the JSON report
for the comparison and keep cross-format comparison limited to related formats
such as JS and TS if a real pair warrants it. [jscpd supported formats](https://jscpd.dev/reference/supported-formats), [cross-format detection](https://jscpd.dev/guides/cross-format), [JSON report](https://jscpd.dev/reference/reporters/json)

In the review snapshot, jscpd reported the 145-line `404.html` / `index.html`
pair and clones in Swift (`Base64URL.swift` / `URLParts.swift`), Kotlin
(`BrowserScreen.kt` / `Sheets.kt`), Dart (`links.dart` / `scan.dart`) and
TypeScript (`bundle.ts` / `frames.ts`). The default React Native run missed
the repeated status checks. Scanning just `src/core/hashbin.ts` with
`--min-lines 1 --min-tokens 12` reported copies starting at lines 344 and 379.
Broad scans should keep the starting thresholds since smaller
matches also pick up incidental expressions.

The native jscpd baseline flagged a shorter pair in a scratch test because
shortening changed the fingerprint. The repo check instead groups jscpd's
reported pairs by fragment and records the file of each occurrence. Moving an
occurrence within its file keeps the same allowance. A shorter fragment fits
when its normalized tokens are a subsequence of the original and all its
occurrences are in the original files. An unrelated fragment requires a
different allowance even when it has fewer tokens.
[jscpd baseline behavior](https://jscpd.dev/guides/baseline)

## Per-port lint handoff

| Port | Tool and first rules | Historical check |
| --- | --- | --- |
| iOS | SwiftLint 0.65.1 on `ios.yml`. Use `function_body_length` and `cyclomatic_complexity`. Consider `type_body_length` for controller composition. | The two function rules found 14 issues across app and core sources. `Links.swift` had complexity 16 against 10 and `LZ.swift` had a 97-line function body against 50. [Function length](https://realm.github.io/SwiftLint/function_body_length.html), [complexity](https://realm.github.io/SwiftLint/cyclomatic_complexity.html), [configuration and baseline](https://github.com/realm/SwiftLint#configuration) |
| Android | Pin the detekt 1.23.8 standalone CLI and run it on app, core and transfer Kotlin in `android.yml` with JDK 17. Use `LongMethod`, `CyclomaticComplexMethod` and `LargeClass`. | At 60 lines and complexity 15, detekt flagged `Sheets` at 112 lines and complexity 22. `BinfireViewModel` passed those method rules and the 600-line class ceiling. It measured 446 against a 400 class ceiling, and `TooManyFunctions` reported 66 against 25. The standalone syntax check ran on current repo-era Kotlin sources without coupling the build to a detekt Gradle plugin compiled against a different Kotlin/AGP combination. [CLI](https://detekt.dev/docs/1.23.8/gettingstarted/cli/), [rules](https://detekt.dev/docs/1.23.8/rules/complexity/), [compatibility](https://detekt.dev/docs/introduction/compatibility/), [baseline](https://detekt.dev/docs/1.23.8/introduction/baseline/) |
| Flutter | Keep `flutter analyze` and add a Flutter-local Dart check using the `analyzer` package's public AST. Use function body spans and a branch-count visitor with coverage for nested closures and switch expressions. Run the check in `flutter.yml`. | The analyzer 10.1.0 scratch probe parsed the review sources and measured raw body spans of 85 lines for the library screen's `build` and 66 for the QR UI's `build`. Configure thresholds after choosing the line-count convention. The stock lint catalog leaves these metrics to custom checks. DCM provides both metrics, and its documented CI setup uses license credentials. The local AST check fits the existing workflow without those credentials. [Dart lint catalog](https://dart.dev/tools/linter-rules), [analyzer API](https://pub.dev/documentation/analyzer/latest/dart_analysis_utilities/parseString.html), [DCM metrics](https://dcm.dev/docs/metrics/), [DCM CI setup](https://dcm.dev/docs/getting-started/for-developers/teams-enterprise-plan/) |
| React Native | Use the repo's ESLint 9.39.5 and existing flat config in `react-native.yml`. Start with `max-lines-per-function` and `complexity`. | With blank lines and comments skipped for length, `BinfireApp` reported 379 lines against 60 and complexity 34 against 15. [Length rule](https://eslint.org/docs/latest/rules/max-lines-per-function), [complexity rule](https://eslint.org/docs/latest/rules/complexity), [bulk suppressions](https://eslint.org/docs/latest/use/suppressions) |

Use the probe limits to seed a baseline after calibrating against current
sources. Keep per-symbol metric limits where possible, so an already-exempt
method cannot grow while still producing the same one diagnostic. For tools
that suppress findings by signature or count, compare raw metrics or
unsuppressed diagnostics on already-exempt symbols as part of the ratchet.
Drop an allowance once a symbol passes. Keep the existing file-size guard for
large files that contain many otherwise small functions.

### Core import boundaries

- **Android** already isolates `core` and `transfer` in Kotlin/JVM modules.
  Keep those modules on the pure JVM test path and review new dependencies for
  UI packages. A detekt syntax rule can cover package or import restrictions
  if the Gradle boundary later needs reinforcement.
- **iOS** separates `BinfireCore` from app targets, but SwiftUI is available on
  its macOS test target. A SwiftUI import and `Text` return type typechecked
  in a scratch file on the same host. Add a core-scoped import rule for UIKit,
  AppKit and SwiftUI in the iOS workflow. SwiftLint supports custom rules with
  file and syntax matching. [SwiftLint custom rules](https://github.com/realm/SwiftLint#defining-custom-rules)
- **Flutter** can reuse the Dart AST check for import and export directives.
  Inspect conditional URIs as well as default URIs and normalize relative
  and `package:binfire/` paths before checking the layer. The scratch AST probe
  extracted both a conditional `../ui/window.dart` import and a Flutter export.
  An analyzer plugin is an option if editor diagnostics are valuable later.
  [Dart analyzer plugins](https://dart.dev/tools/analyzer-plugins)
- **React Native** can scope ESLint `no-restricted-imports` to core paths and
  reject UI modules, their subpaths and app UI directory imports. Extend the
  check to `require()` and dynamic `import()` with the corresponding CommonJS
  rule and a targeted syntax restriction. Keep pure dependencies such as the
  existing `qrcode/lib/core/` imports allowed. ESLint 9.39.5 already has the
  TypeScript import support introduced in 9.37. [Static imports](https://eslint.org/docs/latest/rules/no-restricted-imports), [CommonJS imports](https://eslint.org/docs/latest/rules/no-restricted-modules), [TypeScript support](https://typescript-eslint.io/rules/no-restricted-imports/)

## Single-port check and release reuse

Run a dependency-free Node wrapper over `git diff --name-status -z -M BASE...HEAD`
on `pull_request`, with both SHAs and their merge base available. Use the
event head SHA rather than the synthetic merge commit as `HEAD`. Classify
production logic by the four port roots. A test-only or generated-only
change does not count as a logic change, and a test in another port does not
by itself satisfy parity. Treat spec and shared fixture changes as evidence
of a shared contract change. Show both paths of a rename to the classifier.
Emit a GitHub warning for a one-port logic change with no shared evidence.
The task calls for an explicit commit-message opt-out. A Git trailer such as
`Binfire-Single-Port: <reason>` gives the check a structured reason to show in
its output. Exercise a one-port change, a multi-port change, a spec or fixture
change, and a platform-specific opt-out in tests. [Git diff](https://git-scm.com/docs/git-diff), [pull request event](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request), [warning annotations](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands#setting-a-warning-message)

For `^release-checks`, call the same pinned lint and shared-check commands from
the release workflow. Apply the parity check to the release comparison range
when both endpoints are available. Keep the per-port CI commands reusable so
local checks, pull requests and releases enforce the same thresholds.
