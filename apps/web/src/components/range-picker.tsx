import { useSearchParams } from "react-router";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

export interface RangeOption {
  /** Number of days or weeks. */
  value: number;
  /** Accessible name, e.g. "12 weeks". */
  label: string;
  /** What the button shows, e.g. "12w". */
  short: string;
}

export const WEEK_OPTIONS: RangeOption[] = [4, 12, 26, 52].map((n) => ({
  value: n,
  label: `${n} weeks`,
  short: `${n}w`,
}));

export const DAY_OPTIONS: RangeOption[] = [7, 28, 90].map((n) => ({
  value: n,
  label: `${n} days`,
  short: `${n}d`,
}));

/**
 * The view's range, kept in the URL (`?range=26`) so it survives a reload and can be shared
 * between tabs of the PWA. Falls back to `fallback` for a missing or unknown value.
 */
export function useRange(
  options: RangeOption[],
  fallback: number,
): [number, (value: number) => void] {
  const [params, setParams] = useSearchParams();
  const asked = Number(params.get("range"));
  const value = options.some((o) => o.value === asked) ? asked : fallback;
  const setValue = (next: number) => {
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        updated.set("range", String(next));
        return updated;
      },
      { replace: true },
    );
  };
  return [value, setValue];
}

/** Date range presets in one row above the view's charts. */
export function RangePicker({
  options,
  value,
  onChange,
}: {
  options: RangeOption[];
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      aria-label="Range"
      className="self-start"
      value={String(value)}
      onValueChange={(next) => {
        if (next) onChange(Number(next));
      }}
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={String(option.value)}
          aria-label={option.label}
        >
          {option.short}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
