import { useId, type ReactNode } from "react";

/**
 * One figure with its label: a stat tile (dataviz). `value` undefined shows `missing` instead,
 * so a figure Garmin didn't provide is said, not hidden.
 */
export function StatTile({
  label,
  value,
  missing,
  children,
}: {
  label: string;
  value: string | undefined;
  missing?: string;
  /** Supporting lines: a delta, a baseline, a note. */
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-1 rounded-lg border bg-card p-4"
    >
      <h2 id={id} className="text-sm text-muted-foreground">
        {label}
      </h2>
      {value === undefined ? (
        <p className="text-base font-medium">
          {missing ?? `${label} not provided by Garmin`}
        </p>
      ) : (
        <p className="text-3xl font-semibold">{value}</p>
      )}
      <div className="flex flex-col gap-0.5 text-sm text-muted-foreground">
        {children}
      </div>
    </section>
  );
}
