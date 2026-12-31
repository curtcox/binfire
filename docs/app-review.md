# App Review: notes for the App Store

Text to have ready when an iOS build is submitted.

## Why the app sets `NSAllowsLocalNetworking`

All three iOS builds (Swift, Flutter, React Native) set it, in debug and store builds alike
(owner decision, 2026-12-16).

**If a reviewer asks, send this:**

> binfire connects only over HTTPS. We set NSAllowsLocalNetworking so that our development builds can
> test sign-in and saving against a server on the developer's own machine. The App Store build has no
> such address in it: it makes no plain-HTTP connection and does not look for devices on the local
> network. We do not use NSAllowsArbitraryLoads or any per-domain exception.

**Apple probably won't ask.** Its documentation names the App Transport Security keys that bring extra
review and need a reason, and this one isn't among them:
[Preventing Insecure Network Connections](https://developer.apple.com/documentation/security/preventing-insecure-network-connections)
(read 2026-12-31).

**What makes the text true:**

- Swift and Flutter compile the local-server override into debug builds only (`DebugOverrides` in
  `ios/App/Sources/HashBinServices.swift`, `kDebugMode` in `flutter/lib/main.dart`).
- React Native takes the address from `EXPO_PUBLIC_HASHBIN_API` and `EXPO_PUBLIC_HASHBIN_CONTENT` when it
  is built (`react-native/src/ui/hashbinPlatform.ts`). **Leave both unset for a store build**: nothing
  else keeps the address out.
- A plain `http://` link is shown as text and never opened (`shared/fixtures/links.json`).

Check both again before each submission. If a store build ever talks to a device on the local network,
change the text, and add `NSLocalNetworkUsageDescription`.
