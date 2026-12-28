# Problem reports

What "Report a problem" has to do (^diagnostics in [TASKS.md](../TASKS.md)). Not built yet.

## Owner decisions, 2026-12-22

An app sends a log only when the person agrees: they press "Report a problem", or accept the offer made after an error. They see exactly what will be sent first. Tokens, keys and message contents are always removed. Reports are encrypted on the sender's device; only the topic's owner, and agents the owner gives a read-only key, can read them. Everyone can report, signed in or not. An unpaid user can send 5 reports an hour and 20 a day from one device; a report sent in parts counts once.

## Building it

Take it from the pinned Fragment Kit release, set this app's topic in its configuration (none in a fork until its owner sets one), and record this app's own steps and errors. Leave out the document unless the person adds it; include which delivery route failed. Test that reporting works signed out, that planted secrets are removed, and that nothing is sent without agreement. Disclose it where the app says what it sends.
