import { QueryState } from "@/components/query-state";
import { lastDays } from "@/lib/dates";
import { useWellness } from "@/lib/queries";
import { Placeholder, View } from "./view";

/** Last night against the 7 days before it. */
export const TODAY_DAYS = 8;

export function Today() {
  const wellness = useWellness(lastDays(TODAY_DAYS));
  return (
    <View title="Today">
      <QueryState query={wellness}>
        {(days) => (
          <Placeholder>
            Sleep, resting HR and HRV against the 7-day baseline. {days.length}{" "}
            days of Wellness loaded.
          </Placeholder>
        )}
      </QueryState>
    </View>
  );
}
