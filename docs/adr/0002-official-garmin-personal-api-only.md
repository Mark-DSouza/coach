# Use only Garmin's official Personal API

Garmin data comes only from the official Garmin Connect **Personal API** (launched Oct 2026). It is read-only and pull-only: we exchange an API key for a 24-hour OAuth2 token, with no refresh token. We do not use the unofficial login libraries (`garth`, `python-garminconnect`, or community MCP servers built on them). Garmin's March 2026 login change broke those libraries, and their repeated failed logins have locked accounts for 48+ hours.

**Consequences:**

- We can't push workouts or plans to the watch, because the API has no Training or Courses access.
- Some metrics, such as HRV, Body Battery, Training Readiness and VO2 max, may be unavailable. The first spike confirms which ones exist.
- The API key lasts at most one year, so the dashboard has to warn before it expires.
