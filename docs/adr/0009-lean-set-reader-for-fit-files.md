# Read Strength Session Sets with a lean FIT reader, not the SDK

Strength Session Sets exist only in the original .FIT file. `packages/core` reads them with a small reader that decodes only the `set` messages and skips everything else. A full decode with Garmin's JavaScript FIT SDK cost about 53 ms of CPU in the spike, but Workers Free allows 10 ms per request. This amends ADR-0004, which said to read .FIT files with the SDK.

**Consequences:** the SDK stays as a dev dependency. Tests check the lean reader's output against it on the fixture files, so we don't have to trust a hand-written decoder blindly. If Garmin changes the FIT format, those tests will catch it.
