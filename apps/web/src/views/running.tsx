import { QueryState } from "@/components/query-state";
import { lastWeeks } from "@/lib/dates";
import { useSummary } from "@/lib/queries";
import { Placeholder, View } from "./view";

export const TREND_WEEKS = 12;

export function Running() {
  const summary = useSummary(lastWeeks(TREND_WEEKS));
  return (
    <View title="Running">
      <QueryState query={summary}>
        {() => (
          <Placeholder>
            Weekly distance, long-run trend, easy-run pace and heart rate.
          </Placeholder>
        )}
      </QueryState>
    </View>
  );
}
