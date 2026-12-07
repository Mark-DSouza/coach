import { QueryState } from "@/components/query-state";
import { lastWeeks } from "@/lib/dates";
import { useActivities } from "@/lib/queries";
import { Placeholder, View } from "./view";
import { TREND_WEEKS } from "./running";

export function Load() {
  const activities = useActivities(lastWeeks(TREND_WEEKS));
  return (
    <View title="Load">
      <QueryState query={activities}>
        {() => (
          <Placeholder>
            Training Load per day and the Load Ratio, with the “ramping too
            fast” band.
          </Placeholder>
        )}
      </QueryState>
    </View>
  );
}
