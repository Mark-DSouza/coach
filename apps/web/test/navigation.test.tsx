import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderDashboard } from "./render";

describe("navigation between the five views", () => {
  it.each(["Running", "Load", "Strength", "Activities", "Today"])(
    "goes to %s",
    async (view) => {
      const user = userEvent.setup();
      renderDashboard({ path: "/strength" });
      const nav = within(
        await screen.findByRole("navigation", { name: "Views" }),
      );

      await user.click(nav.getByRole("link", { name: view }));

      expect(
        await screen.findByRole("heading", { name: view }),
      ).toBeInTheDocument();
    },
  );

  it("asks for each view's data with a date range", async () => {
    const { requests } = renderDashboard({ path: "/running" });

    await screen.findByRole("heading", { name: "Running" });
    await expect
      .poll(() => requests.find((r) => r.startsWith("/api/summary")))
      .toMatch(
        /^\/api\/summary\?start=\d{4}-\d{2}-\d{2}&end=\d{4}-\d{2}-\d{2}$/,
      );
  });

  it("opens an Activity's detail", async () => {
    const { requests } = renderDashboard({
      path: "/activities/1000000006",
      routes: {
        "/api/activities/1000000006": () =>
          Response.json({ id: 1000000006, kind: "run", name: "Morning Run" }),
      },
    });

    expect(
      await screen.findByRole("heading", { name: "Morning Run" }),
    ).toBeInTheDocument();
    expect(requests).toContain("/api/activities/1000000006");
  });
});
