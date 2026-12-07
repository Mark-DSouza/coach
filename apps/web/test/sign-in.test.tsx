import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderDashboard } from "./render";

const unauthorized = () =>
  Response.json({ error: "unauthorized" }, { status: 401 });

describe("signing in", () => {
  it("sends the Athlete to Google sign-in when /api says 401", async () => {
    const { onUnauthorized } = renderDashboard({
      routes: { "/api/status": unauthorized, "/api/wellness": unauthorized },
    });

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalled());
  });

  it("shows 'signing in' rather than an error while redirecting", async () => {
    renderDashboard({
      routes: { "/api/status": unauthorized, "/api/wellness": unauthorized },
    });

    expect(await screen.findAllByText(/signing in/i)).not.toHaveLength(0);
    expect(screen.queryByText(/couldn't|unavailable/i)).toBeNull();
  });

  it("stays put when signed in", async () => {
    const { onUnauthorized } = renderDashboard();

    await screen.findByRole("heading", { name: "Today" });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
