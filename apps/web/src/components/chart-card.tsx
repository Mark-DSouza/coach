import { useId, type ReactElement, type ReactNode } from "react";
import { ResponsiveContainer } from "recharts";

/** A table view of a chart's data: every value reachable without hovering (dataviz). */
export function DataTable({
  columns,
  rows,
}: {
  columns: string[];
  rows: string[][];
}) {
  return (
    <table className="w-full text-sm tabular-nums">
      <thead>
        <tr className="border-b text-left text-muted-foreground">
          {columns.map((column, i) => (
            <th
              key={column}
              scope="col"
              className={
                i === 0 ? "py-1 font-normal" : "py-1 text-right font-normal"
              }
            >
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, r) => (
          <tr key={r} className="border-b last:border-0">
            {row.map((cell, i) => (
              <td key={i} className={i === 0 ? "py-1" : "py-1 text-right"}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * One chart: its title, the Recharts chart, and its data as a table behind "Show table".
 * With `empty` set, says that instead of drawing an empty chart.
 */
export function ChartCard({
  title,
  description,
  empty,
  table,
  children,
  height = 220,
}: {
  title: string;
  description?: ReactNode;
  /** Why there is nothing to draw, e.g. "No Easy Runs in this range." */
  empty?: string | false;
  table: { columns: string[]; rows: string[][] };
  children: ReactElement;
  height?: number;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-2 rounded-lg border bg-card p-4"
    >
      <h2 id={id} className="text-base font-medium">
        {title}
      </h2>
      {description && (
        <p className="text-sm text-muted-foreground">{description}</p>
      )}
      {empty ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <>
          <div style={{ height }} className="w-full">
            <ResponsiveContainer
              width="100%"
              height="100%"
              initialDimension={{ width: 320, height }}
            >
              {children}
            </ResponsiveContainer>
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">
              Show table
            </summary>
            <div className="mt-2">
              <DataTable {...table} />
            </div>
          </details>
        </>
      )}
    </section>
  );
}
