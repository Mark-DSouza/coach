# No database for training data: fetch Garmin live

The coach and the dashboard fetch Garmin data live from the Personal API on each request. We don't sync it into a store we own. This keeps v1 small. We accepted two risks: Garmin's rate limits aren't published, and questions covering long date ranges need many API calls.

Small operational state is allowed: the cached Garmin access token, OAuth login state, and the Athlete Profile. Revisit this decision (add a cache or store) if the spike or real use shows rate-limit errors or slow answers.
