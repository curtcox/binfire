# binfire: work: archive

Finished tasks moved from [TASKS.md](TASKS.md) by `tasklines archive`. Their names are not reused there.

## Milestones

- [x] Spec and scaffolding ^M0
- [x] Browser core ^M1
- [x] HashBin ^M3

## Owner inputs

- [x] Make `NSAllowsLocalNetworking` debug-only in every port, or keep it in store builds; decide before M9 ^ats-local needs:decide who:curt done:2026-12-16
  Owner 2026-12-16 (asked in session): keep it in store builds. Work: ^ats-reason

## Ecosystem principles

- [x] Read `/c#<CID>` content on the fallback page with a streaming cap, and verify it before use ^fallback-verify who:claude done:2026-12-21
  §6.1, §5.5. `shared/web/index.html` and `404.html` use an unbounded `r.arrayBuffer()` and parse the bytes without verifying the CID's length prefix and SHA-512.
  Shared browser fallback passes all HashBin fetch vectors and verifies hinted CID links before redirecting; 34 shared tests pass.

## Architecture

- [x] One HTTP-status check in react-native hashbin.ts, and the same in other ports ^http-status-dedupe needs:ts,dart,kotlin,swift who:claude done:2026-12-21
  react-native/src/core/hashbin.ts repeats the 200..299 check five times; flutter and android repeat it in two files each.
  One 2xx predicate per port. iOS core, Android core and transfer, Flutter, and React Native tests passed, as did React Native lint and typecheck.
- [x] Drive every link-path list from one table, `/oauth` included ^link-paths-table needs:js after:spec-constants who:claude done:2026-12-21
  configure.mjs declares LINK_PATHS (line 23) but lists the AASA components again by hand (57-62), adding /oauth there only. Then the four links classifiers read the generated table.
  The spec link-path table drives all four port classifiers, Universal Links, App Links, and browser rewrites. Shared tests cover OAuth registration and routing. All four port suites passed.
