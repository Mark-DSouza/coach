import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderDashboard, status } from "./render";

function unitsToggle() {
  return within(screen.getByRole("radiogroup", { name: "Units" }));
}

async function selectedUnits(): Promise<string> {
  await screen.findByRole("radiogroup", { name: "Units" });
  const checked = unitsToggle()
    .getAllByRole("radio")
    .find((radio) => radio.getAttribute("aria-checked") === "true");
  return checked?.textContent ?? "";
}

describe("units toggle", () => {
  it("starts from the Athlete Profile's units", async () => {
    renderDashboard({
      routes: { "/api/status": status({ units: "imperial" }) },
    });

    await expect.poll(selectedUnits).toBe("mi");
  });

  it("is saved on this device and wins over the Athlete Profile", async () => {
    const user = userEvent.setup();
    const first = renderDashboard({
      routes: { "/api/status": status({ units: "imperial" }) },
    });
    await expect.poll(selectedUnits).toBe("mi");

    await user.click(unitsToggle().getByRole("radio", { name: /km/ }));
    expect(await selectedUnits()).toBe("km");
    first.unmount();

    renderDashboard({
      routes: { "/api/status": status({ units: "imperial" }) },
    });
    await screen.findByRole("heading", { name: "Today" });
    expect(await selectedUnits()).toBe("km");
  });

  it("is metric when the Athlete Profile can't be read", async () => {
    renderDashboard({
      routes: {
        "/api/status": () => Response.json({ error: "oops" }, { status: 500 }),
      },
    });

    expect(await selectedUnits()).toBe("km");
  });
});
