---
status: superseded by ADR-0008
---

# Training Load is heart-rate based (TRIMP) for now

The Load Ratio needs one Training Load measure that covers both running and strength. To start, every Activity's Training Load is a heart-rate-based TRIMP score, because heart rate is the one signal both activity types reliably record. This is provisional: once the Personal API spike shows which fields exist, we may switch to Garmin's own training load or add session-RPE for strength.
