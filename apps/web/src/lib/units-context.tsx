import type { Units } from "@coach/core";
import { createContext, useContext, useState, type ReactNode } from "react";
import { useStatus } from "./queries";

const STORAGE_KEY = "coach.units";

interface UnitsState {
  units: Units;
  /** Saves the choice on this device; it then wins over the Athlete Profile. */
  setUnits: (units: Units) => void;
}

const UnitsContext = createContext<UnitsState | null>(null);

function savedUnits(): Units | undefined {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "metric" || saved === "imperial" ? saved : undefined;
  } catch {
    return undefined;
  }
}

/** Units for display: this device's choice, else the Athlete Profile's, else metric. */
export function UnitsProvider({ children }: { children: ReactNode }) {
  const profile = useStatus().data?.units;
  const [chosen, setChosen] = useState<Units | undefined>(savedUnits);

  const setUnits = (units: Units) => {
    setChosen(units);
    try {
      localStorage.setItem(STORAGE_KEY, units);
    } catch {
      // Private mode or storage full: the choice lasts for this visit only.
    }
  };

  return (
    <UnitsContext value={{ units: chosen ?? profile ?? "metric", setUnits }}>
      {children}
    </UnitsContext>
  );
}

export function useUnits(): UnitsState {
  const state = useContext(UnitsContext);
  if (!state) throw new Error("useUnits needs a <UnitsProvider>");
  return state;
}
