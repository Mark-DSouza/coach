import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderDashboard, status } from "./render";

describe("Garmin key expiry banner", () => {
  it("warns when the key expires in under 30 days", async () => {
    renderDashboard({ routes: { "/api/status": status({ daysLeft: 12 }) } });

    const banner = await screen.findByRole("alert");
    expect(banner).toHaveTextContent(/Garmin key expires in 12 days/);
    expect(banner).toHaveTextContent("2027-01-15");
  });

  it("says 'tomorrow' and 'today' near the end", async () => {
    const tomorrow = renderDashboard({
      routes: { "/api/status": status({ daysLeft: 1 }) },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /expires tomorrow/,
    );
    tomorrow.unmount();

    renderDashboard({ routes: { "/api/status": status({ daysLeft: 0 }) } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/expires today/);
  });

  it("says the key has expired once the date has passed", async () => {
    renderDashboard({ routes: { "/api/status": status({ daysLeft: -3 }) } });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Garmin key expired on 2027-01-15/,
    );
  });

  it.each([30, 200, null])(
    "stays hidden with %s days left",
    async (daysLeft) => {
      // Imperial units show that /api/status has been read.
      renderDashboard({
        routes: { "/api/status": status({ daysLeft, units: "imperial" }) },
      });

      expect(
        await screen.findByRole("radio", { name: /mi/, checked: true }),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Garmin key/)).toBeNull();
    },
  );
});
