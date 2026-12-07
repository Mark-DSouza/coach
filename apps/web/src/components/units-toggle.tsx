import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useUnits } from "@/lib/units-context";

export function UnitsToggle() {
  const { units, setUnits } = useUnits();
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      aria-label="Units"
      value={units}
      onValueChange={(value) => {
        if (value === "metric" || value === "imperial") setUnits(value);
      }}
    >
      <ToggleGroupItem value="metric" aria-label="km">
        km
      </ToggleGroupItem>
      <ToggleGroupItem value="imperial" aria-label="mi">
        mi
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
