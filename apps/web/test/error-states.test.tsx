import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { garminError, renderDashboard } from "./render";

// The Today view reads /api/wellness; any view shows the same messages.
describe("when Garmin can't give the data", () => {
  it("says Garmin is rate limiting, and when to try again", async () => {
    renderDashboard({
      routes: {
        "/api/wellness": garminError("rate-limited", 429, {
          retryAfterSeconds: 300,
        }),
      },
    });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/rate limit/i);
    expect(alert).toHaveTextContent(/5 minutes/);
  });

  it("says the Garmin key has expired and needs replacing", async () => {
    renderDashboard({ routes: { "/api/wellness": garminError("auth", 502) } });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/key/i);
    expect(alert).toHaveTextContent(/new Personal API key/i);
  });

  it("says Garmin is down", async () => {
    renderDashboard({
      routes: { "/api/wellness": garminError("unavailable", 503) },
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Garmin is unavailable/i,
    );
  });

  it("says the Dashboard's server couldn't be reached", async () => {
    renderDashboard({
      routes: {
        "/api/wellness": () => {
          throw new TypeError("Failed to fetch");
        },
      },
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /couldn't reach the Coach/i,
    );
  });

  it("says an Activity doesn't exist", async () => {
    renderDashboard({ path: "/activities/42" });

    expect(await screen.findByRole("alert")).toHaveTextContent(/not found/i);
  });
});
